import { logger } from '../utils/logger';
import { cacheService } from './CacheService';
import { generateCacheKey, CACHE_TTL, isCacheEnabled } from '../config/cache';
import {
  DateNagerApiService,
  DateNagerApiError,
  CountriesNowApiService,
  CountriesNowApiError,
  AvailableCountry,
  CountryBorder,
  PopulationDataPoint,
} from './external';

export interface Country {
  countryCode: string;
  name: string;
}

export interface BorderCountry {
  commonName: string;
  officialName: string;
  countryCode: string;
  region: string;
}

export interface CountryInfo {
  countryCode: string;
  name: string;
  borderCountries: BorderCountry[];
  populationData: PopulationDataPoint[];
  flagUrl: string;
  dataAvailability: {
    borders: boolean;
    population: boolean;
    flag: boolean;
  };
}

export class CountriesServiceError extends Error {
  constructor(
    message: string,
    public statusCode?: number,
    public originalError?: Error
  ) {
    super(message);
    this.name = 'CountriesServiceError';
  }
}

export class CountriesService {
  private readonly dateNagerService: DateNagerApiService;
  private readonly countriesNowService: CountriesNowApiService;

  constructor() {
    this.dateNagerService = new DateNagerApiService();
    this.countriesNowService = new CountriesNowApiService();
  } /**

   * Get list of available countries
   * @returns Promise<Country[]> List of available countries
   */
  async getAvailableCountries(): Promise<Country[]> {
    const cacheKey = generateCacheKey.availableCountries();

    try {
      // Try to get from cache first if caching is enabled
      if (isCacheEnabled()) {
        const cachedCountries = await cacheService.get<Country[]>(cacheKey);
        if (cachedCountries) {
          logger.debug('Retrieved available countries from cache');
          return cachedCountries;
        }
      }

      logger.info('Fetching available countries from external API');

      const countries = await this.dateNagerService.getAvailableCountries();

      // Transform to our internal format
      const transformedCountries: Country[] = countries.map(
        (country: AvailableCountry) => ({
          countryCode: country.countryCode,
          name: country.name,
        })
      );

      // Cache the result if caching is enabled
      if (isCacheEnabled()) {
        await cacheService.set(cacheKey, transformedCountries, {
          ttl: CACHE_TTL.AVAILABLE_COUNTRIES,
        });
        logger.debug('Cached available countries');
      }

      logger.info(
        `Successfully retrieved ${transformedCountries.length} available countries`
      );
      return transformedCountries;
    } catch (error) {
      logger.error('Failed to fetch available countries:', error);

      if (error instanceof DateNagerApiError) {
        throw new CountriesServiceError(
          'External API service unavailable for country list',
          503,
          error
        );
      }

      throw new CountriesServiceError(
        'Failed to retrieve available countries',
        500,
        error as Error
      );
    }
  } /**
  
 * Get comprehensive country information by aggregating data from multiple APIs
   * @param countryCode 2-letter country code (ISO 3166-1 alpha-2)
   * @returns Promise<CountryInfo> Aggregated country information
   */
  async getCountryInfo(countryCode: string): Promise<CountryInfo> {
    try {
      // Validate country code format
      if (
        !countryCode ||
        typeof countryCode !== 'string' ||
        countryCode.length !== 2
      ) {
        throw new CountriesServiceError(
          'Invalid country code. Must be 2-letter ISO code.',
          400
        );
      }

      const normalizedCountryCode = countryCode.toUpperCase();
      logger.info(`Fetching country info for ${normalizedCountryCode}`);

      // First, get the country name from available countries to use for Countries Now API
      let countryName: string;
      try {
        const availableCountries =
          await this.dateNagerService.getAvailableCountries();
        const country = availableCountries.find(
          c => c.countryCode === normalizedCountryCode
        );

        if (!country) {
          throw new CountriesServiceError(
            `Country not found: ${normalizedCountryCode}`,
            404
          );
        }

        countryName = country.name;
      } catch (error) {
        logger.error(
          `Failed to validate country code ${normalizedCountryCode}:`,
          error
        );
        throw new CountriesServiceError(
          `Country not found: ${normalizedCountryCode}`,
          404
        );
      }
      // Initialize response with defaults
      const countryInfo: CountryInfo = {
        countryCode: normalizedCountryCode,
        name: countryName,
        borderCountries: [],
        populationData: [],
        flagUrl: '',
        dataAvailability: {
          borders: false,
          population: false,
          flag: false,
        },
      };

      // Fetch data from multiple APIs in parallel, handling failures gracefully
      const [borderResult, populationResult, flagResult] =
        await Promise.allSettled([
          this.fetchBorderCountries(normalizedCountryCode),
          this.fetchPopulationData(countryName),
          this.fetchFlagData(countryName),
        ]);

      // Process border countries result
      if (borderResult.status === 'fulfilled') {
        countryInfo.borderCountries = borderResult.value;
        countryInfo.dataAvailability.borders = true;
        logger.debug(
          `Successfully fetched ${borderResult.value.length} border countries for ${normalizedCountryCode}`
        );
      } else {
        logger.warn(
          `Failed to fetch border countries for ${normalizedCountryCode}:`,
          borderResult.reason
        );
      }
      // Process population data result
      if (populationResult.status === 'fulfilled') {
        countryInfo.populationData = populationResult.value;
        countryInfo.dataAvailability.population = true;
        logger.debug(
          `Successfully fetched ${populationResult.value.length} population data points for ${normalizedCountryCode}`
        );
      } else {
        logger.warn(
          `Failed to fetch population data for ${normalizedCountryCode}:`,
          populationResult.reason
        );
      }

      // Process flag data result
      if (flagResult.status === 'fulfilled') {
        countryInfo.flagUrl = flagResult.value;
        countryInfo.dataAvailability.flag = true;
        logger.debug(
          `Successfully fetched flag URL for ${normalizedCountryCode}`
        );
      } else {
        logger.warn(
          `Failed to fetch flag data for ${normalizedCountryCode}:`,
          flagResult.reason
        );
      }

      // Check if we got at least some data
      const hasAnyData =
        countryInfo.dataAvailability.borders ||
        countryInfo.dataAvailability.population ||
        countryInfo.dataAvailability.flag;

      if (!hasAnyData) {
        logger.error(`No data available for country ${normalizedCountryCode}`);
        throw new CountriesServiceError(
          'Unable to retrieve country information from external services',
          503
        );
      }

      logger.info(
        `Successfully aggregated country info for ${normalizedCountryCode}`,
        {
          borders: countryInfo.dataAvailability.borders,
          population: countryInfo.dataAvailability.population,
          flag: countryInfo.dataAvailability.flag,
        }
      );

      return countryInfo;
    } catch (error) {
      if (error instanceof CountriesServiceError) {
        throw error;
      }

      logger.error(`Failed to fetch country info for ${countryCode}:`, error);
      throw new CountriesServiceError(
        'Failed to retrieve country information',
        500,
        error as Error
      );
    }
  }

  /**
   * Fetch border countries from Date Nager API
   * @param countryCode Country code
   * @returns Promise<BorderCountry[]> List of border countries
   */
  private async fetchBorderCountries(
    countryCode: string
  ): Promise<BorderCountry[]> {
    const cacheKey = generateCacheKey.countryBorders(countryCode);

    try {
      // Try to get from cache first if caching is enabled
      if (isCacheEnabled()) {
        const cachedBorders = await cacheService.get<BorderCountry[]>(cacheKey);
        if (cachedBorders) {
          logger.debug(
            `Retrieved border countries for ${countryCode} from cache`
          );
          return cachedBorders;
        }
      }

      const borders = await this.dateNagerService.getCountryInfo(countryCode);

      const transformedBorders = borders.map((border: CountryBorder) => ({
        commonName: border.commonName,
        officialName: border.officialName,
        countryCode: border.countryCode,
        region: border.region,
      }));

      // Cache the result if caching is enabled
      if (isCacheEnabled()) {
        await cacheService.set(cacheKey, transformedBorders, {
          ttl: CACHE_TTL.COUNTRY_BORDERS,
        });
        logger.debug(`Cached border countries for ${countryCode}`);
      }

      return transformedBorders;
    } catch (error) {
      logger.debug(`Border countries not available for ${countryCode}:`, error);
      throw error;
    }
  } /**
  
 * Fetch population data from Countries Now API
   * @param countryName Country name
   * @returns Promise<PopulationDataPoint[]> Population data points
   */
  private async fetchPopulationData(
    countryName: string
  ): Promise<PopulationDataPoint[]> {
    const cacheKey = generateCacheKey.populationData(countryName);

    try {
      // Try to get from cache first if caching is enabled
      if (isCacheEnabled()) {
        const cachedPopulation =
          await cacheService.get<PopulationDataPoint[]>(cacheKey);
        if (cachedPopulation) {
          logger.debug(
            `Retrieved population data for ${countryName} from cache`
          );
          return cachedPopulation;
        }
      }

      const populationData =
        await this.countriesNowService.getPopulationData(countryName);

      // Return the already transformed population data
      const transformedData = populationData.populationCounts;

      // Cache the result if caching is enabled
      if (isCacheEnabled()) {
        await cacheService.set(cacheKey, transformedData, {
          ttl: CACHE_TTL.POPULATION_DATA,
        });
        logger.debug(`Cached population data for ${countryName}`);
      }

      return transformedData;
    } catch (error) {
      logger.debug(`Population data not available for ${countryName}:`, error);
      throw error;
    }
  }

  /**
   * Fetch flag data from Countries Now API
   * @param countryName Country name
   * @returns Promise<string> Flag URL
   */
  private async fetchFlagData(countryName: string): Promise<string> {
    const cacheKey = generateCacheKey.flagData(countryName);

    try {
      // Try to get from cache first if caching is enabled
      if (isCacheEnabled()) {
        const cachedFlag = await cacheService.get<string>(cacheKey);
        if (cachedFlag) {
          logger.debug(`Retrieved flag data for ${countryName} from cache`);
          return cachedFlag;
        }
      }

      const flagData = await this.countriesNowService.getFlagImage(countryName);
      const flagUrl = flagData.flag;

      // Cache the result if caching is enabled
      if (isCacheEnabled()) {
        await cacheService.set(cacheKey, flagUrl, { ttl: CACHE_TTL.FLAG_DATA });
        logger.debug(`Cached flag data for ${countryName}`);
      }

      return flagUrl;
    } catch (error) {
      logger.debug(`Flag data not available for ${countryName}:`, error);
      throw error;
    }
  }
}
