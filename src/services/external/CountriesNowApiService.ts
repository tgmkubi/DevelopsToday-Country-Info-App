import axios, { AxiosInstance, AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import { logger, loggers } from '../../utils/logger';
import { CircuitBreaker } from '../../utils/circuitBreaker';

// Extend axios config to include metadata
declare module 'axios' {
  interface InternalAxiosRequestConfig {
    metadata?: {
      startTime: number;
    };
  }
}

export interface PopulationDataPoint {
  year: number;
  value: number;
}

export interface PopulationData {
  country: string;
  code: string;
  iso3: string;
  populationCounts: PopulationDataPoint[];
}

export interface FlagData {
  name: string;
  flag: string;
  iso2: string;
  iso3: string;
}

export interface CountriesNowPopulationResponse {
  error: boolean;
  msg: string;
  data: PopulationData;
}

export interface CountriesNowFlagResponse {
  error: boolean;
  msg: string;
  data: FlagData;
}

export class CountriesNowApiError extends Error {
  constructor(
    message: string,
    public statusCode?: number,
    public originalError?: Error
  ) {
    super(message);
    this.name = 'CountriesNowApiError';
  }
}

export class CountriesNowApiService {
  private readonly httpClient: AxiosInstance;
  private readonly baseUrl: string;
  private readonly timeout: number;
  private readonly retryAttempts: number;
  private readonly retryDelay: number;
  private readonly circuitBreaker: CircuitBreaker;

  constructor() {
    this.baseUrl = process.env.COUNTRIES_NOW_BASE_URL || 'https://countriesnow.space/api/v0.1';
    this.timeout = parseInt(process.env.API_TIMEOUT || '5000', 10);
    this.retryAttempts = parseInt(process.env.API_RETRY_ATTEMPTS || '3', 10);
    this.retryDelay = parseInt(process.env.API_RETRY_DELAY || '1000', 10);

    this.httpClient = axios.create({
      baseURL: this.baseUrl,
      timeout: this.timeout,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'CountryInfoAPI/1.0.0',
      },
    });

    this.setupInterceptors();

    // Initialize circuit breaker
    this.circuitBreaker = new CircuitBreaker('CountriesNowAPI', {
      failureThreshold: parseInt(process.env.CIRCUIT_BREAKER_FAILURE_THRESHOLD || '5', 10),
      recoveryTimeout: parseInt(process.env.CIRCUIT_BREAKER_RECOVERY_TIMEOUT || '60000', 10),
      monitoringPeriod: parseInt(process.env.CIRCUIT_BREAKER_MONITORING_PERIOD || '300000', 10),
      expectedErrors: (error) => {
        // Only count server errors (5xx) and network errors as circuit breaker failures
        // Don't count client errors (4xx) as they indicate request issues, not service issues
        return !error.response || error.response.status >= 500;
      },
    });
  }

  private setupInterceptors(): void {
    // Request interceptor for structured logging
    this.httpClient.interceptors.request.use(
      (config) => {
        const startTime = Date.now();
        config.metadata = { startTime };
        
        loggers.externalApi.request(
          'CountriesNow',
          config.method?.toUpperCase() || 'POST',
          `${this.baseUrl}${config.url}`
        );
        return config;
      },
      (error) => {
        loggers.externalApi.error(
          'CountriesNow',
          'REQUEST_SETUP',
          error.config?.url || 'unknown',
          error
        );
        return Promise.reject(error);
      }
    );

    // Response interceptor for structured logging and error handling
    this.httpClient.interceptors.response.use(
      (response) => {
        const duration = Date.now() - (response.config.metadata?.startTime || Date.now());
        
        loggers.externalApi.response(
          'CountriesNow',
          response.config.method?.toUpperCase() || 'POST',
          `${this.baseUrl}${response.config.url}`,
          response.status,
          duration
        );
        return response;
      },
      (error) => {
        const duration = Date.now() - (error.config?.metadata?.startTime || Date.now());
        
        if (error.response) {
          loggers.externalApi.response(
            'CountriesNow',
            error.config.method?.toUpperCase() || 'POST',
            `${this.baseUrl}${error.config.url}`,
            error.response.status,
            duration
          );
        } else {
          loggers.externalApi.error(
            'CountriesNow',
            error.config?.method?.toUpperCase() || 'POST',
            `${this.baseUrl}${error.config?.url}`,
            error
          );
        }
        return Promise.reject(error);
      }
    );
  }

  private async makeRequestWithRetry<T>(
    requestFn: () => Promise<AxiosResponse<T>>,
    operation: string
  ): Promise<T> {
    return this.circuitBreaker.execute(async () => {
      let lastError: any;

      for (let attempt = 1; attempt <= this.retryAttempts; attempt++) {
        try {
          const response = await requestFn();
          return response.data;
        } catch (error: any) {
          lastError = error;
          
          if (error.response?.status >= 400 && error.response?.status < 500) {
            // Don't retry client errors (4xx)
            throw new CountriesNowApiError(
              `Countries Now API client error: ${error.response.status} ${error.response.statusText}`,
              error.response.status,
              error
            );
          }

          if (attempt === this.retryAttempts) {
            break;
          }

          const delay = this.retryDelay * Math.pow(2, attempt - 1); // Exponential backoff
          logger.warn(`Countries Now API ${operation} attempt ${attempt} failed, retrying in ${delay}ms`);
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      }

      throw new CountriesNowApiError(
        `Countries Now API ${operation} failed after ${this.retryAttempts} attempts`,
        lastError?.response?.status,
        lastError
      );
    });
  }

  /**
   * Validate and transform country name for API requests
   * @param country Country name
   * @returns Normalized country name
   */
  private validateAndNormalizeCountryName(country: string): string {
    if (!country || typeof country !== 'string' || country.trim().length === 0) {
      throw new CountriesNowApiError('Invalid country name. Must be a non-empty string.');
    }
    return country.trim();
  }

  /**
   * Validate API response and check for errors
   * @param response API response object
   * @param operation Operation name for error messages
   */
  private validateApiResponse(response: any, operation: string): void {
    if (response.error === true) {
      throw new CountriesNowApiError(
        `Countries Now API ${operation} error: ${response.msg || 'Unknown error'}`
      );
    }
  }

  /**
   * Transform population data to ensure proper format for charting
   * @param populationCounts Raw population data from API
   * @returns Transformed population data points
   */
  private transformPopulationData(populationCounts: any[]): PopulationDataPoint[] {
    if (!Array.isArray(populationCounts)) {
      return [];
    }

    return populationCounts
      .map((item) => ({
        year: parseInt(item.year, 10),
        value: parseInt(item.value, 10),
      }))
      .filter((item) => !isNaN(item.year) && !isNaN(item.value))
      .sort((a, b) => a.year - b.year); // Sort by year ascending
  }  /**

   * Get population data for a specific country
   * @param country Country name (e.g., "United States", "Canada")
   * @returns Promise<PopulationData> Population data with historical values
   */
  async getPopulationData(country: string): Promise<PopulationData> {
    try {
      const normalizedCountry = this.validateAndNormalizeCountryName(country);
      
      logger.info(`Fetching population data for ${normalizedCountry} from Countries Now API`);
      
      const response = await this.makeRequestWithRetry(
        () => this.httpClient.post<CountriesNowPopulationResponse>('/countries/population', {
          country: normalizedCountry,
        }),
        'getPopulationData'
      );

      this.validateApiResponse(response, 'getPopulationData');

      if (!response.data) {
        throw new CountriesNowApiError(`No population data found for country: ${normalizedCountry}`);
      }

      // Transform the population data for better usability
      const transformedData: PopulationData = {
        country: response.data.country,
        code: response.data.code,
        iso3: response.data.iso3,
        populationCounts: this.transformPopulationData(response.data.populationCounts),
      };

      logger.info(`Successfully fetched population data for ${normalizedCountry} with ${transformedData.populationCounts.length} data points`);
      return transformedData;
    } catch (error) {
      if (error instanceof CountriesNowApiError) {
        throw error;
      }
      throw new CountriesNowApiError(
        `Failed to fetch population data for ${country}`,
        undefined,
        error as Error
      );
    }
  }

  /**
   * Get flag image URL for a specific country
   * @param country Country name (e.g., "United States", "Canada")
   * @returns Promise<FlagData> Flag data with image URL
   */
  async getFlagImage(country: string): Promise<FlagData> {
    try {
      const normalizedCountry = this.validateAndNormalizeCountryName(country);
      
      logger.info(`Fetching flag image for ${normalizedCountry} from Countries Now API`);
      
      const response = await this.makeRequestWithRetry(
        () => this.httpClient.post<CountriesNowFlagResponse>('/countries/flag/images', {
          country: normalizedCountry,
        }),
        'getFlagImage'
      );

      this.validateApiResponse(response, 'getFlagImage');

      if (!response.data) {
        throw new CountriesNowApiError(`No flag data found for country: ${normalizedCountry}`);
      }

      logger.info(`Successfully fetched flag image for ${normalizedCountry}`);
      return response.data;
    } catch (error) {
      if (error instanceof CountriesNowApiError) {
        throw error;
      }
      throw new CountriesNowApiError(
        `Failed to fetch flag image for ${country}`,
        undefined,
        error as Error
      );
    }
  }

  /**
   * Get both population data and flag image for a country
   * @param country Country name
   * @returns Promise with both population and flag data
   */
  async getCountryData(country: string): Promise<{
    population: PopulationData;
    flag: FlagData;
  }> {
    try {
      const normalizedCountry = this.validateAndNormalizeCountryName(country);
      
      logger.info(`Fetching complete country data for ${normalizedCountry} from Countries Now API`);
      
      // Execute both requests in parallel for better performance
      const [populationData, flagData] = await Promise.all([
        this.getPopulationData(normalizedCountry),
        this.getFlagImage(normalizedCountry),
      ]);

      logger.info(`Successfully fetched complete country data for ${normalizedCountry}`);
      return {
        population: populationData,
        flag: flagData,
      };
    } catch (error) {
      if (error instanceof CountriesNowApiError) {
        throw error;
      }
      throw new CountriesNowApiError(
        `Failed to fetch country data for ${country}`,
        undefined,
        error as Error
      );
    }
  }

  /**
   * Get circuit breaker statistics for monitoring
   * @returns Circuit breaker stats
   */
  getCircuitBreakerStats() {
    return this.circuitBreaker.getStats();
  }

  /**
   * Check if the service is healthy (circuit breaker is closed)
   * @returns boolean indicating service health
   */
  isHealthy(): boolean {
    return this.circuitBreaker.isHealthy();
  }

  /**
   * Manually reset the circuit breaker
   */
  resetCircuitBreaker(): void {
    this.circuitBreaker.manualReset();
  }
}