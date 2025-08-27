import { CountriesService, CountriesServiceError } from '../CountriesService';
import { DateNagerApiService, DateNagerApiError } from '../external/DateNagerApiService';
import { CountriesNowApiService, CountriesNowApiError } from '../external/CountriesNowApiService';
import { cacheService } from '../CacheService';

// Mock the external services and dependencies
jest.mock('../external/DateNagerApiService');
jest.mock('../external/CountriesNowApiService');
jest.mock('../../utils/logger');
jest.mock('../CacheService');
jest.mock('../../config/cache', () => ({
  generateCacheKey: {
    availableCountries: () => 'cache:countries:available',
    countryBorders: (code: string) => `cache:countries:borders:${code}`,
    populationData: (name: string) => `cache:countries:population:${name}`,
    flagData: (name: string) => `cache:countries:flag:${name}`,
  },
  CACHE_TTL: {
    AVAILABLE_COUNTRIES: 3600,
    COUNTRY_BORDERS: 3600,
    POPULATION_DATA: 3600,
    FLAG_DATA: 3600,
  },
  isCacheEnabled: jest.fn(() => true),
}));

const MockedDateNagerApiService = DateNagerApiService as jest.MockedClass<typeof DateNagerApiService>;
const MockedCountriesNowApiService = CountriesNowApiService as jest.MockedClass<typeof CountriesNowApiService>;
const mockCacheService = cacheService as jest.Mocked<typeof cacheService>;

describe('CountriesService', () => {
  let countriesService: CountriesService;
  let mockDateNagerService: jest.Mocked<DateNagerApiService>;
  let mockCountriesNowService: jest.Mocked<CountriesNowApiService>;

  beforeEach(() => {
    jest.clearAllMocks();
    
    mockDateNagerService = {
      getAvailableCountries: jest.fn(),
      getCountryInfo: jest.fn(),
      getPublicHolidays: jest.fn(),
      getCircuitBreakerStats: jest.fn(),
      isHealthy: jest.fn(),
      resetCircuitBreaker: jest.fn(),
    } as any;

    mockCountriesNowService = {
      getPopulationData: jest.fn(),
      getFlagImage: jest.fn(),
      getCountryData: jest.fn(),
      getCircuitBreakerStats: jest.fn(),
      isHealthy: jest.fn(),
      resetCircuitBreaker: jest.fn(),
    } as any;

    mockCacheService.get = jest.fn();
    mockCacheService.set = jest.fn();
    mockCacheService.delete = jest.fn();
    mockCacheService.clear = jest.fn();

    MockedDateNagerApiService.mockImplementation(() => mockDateNagerService);
    MockedCountriesNowApiService.mockImplementation(() => mockCountriesNowService);

    countriesService = new CountriesService();
  });

  describe('getAvailableCountries', () => {
    it('should return list of available countries successfully', async () => {
      // Arrange
      const mockCountries = [
        { countryCode: 'US', name: 'United States' },
        { countryCode: 'CA', name: 'Canada' },
        { countryCode: 'GB', name: 'United Kingdom' },
      ];
      mockDateNagerService.getAvailableCountries.mockResolvedValue(mockCountries);

      // Act
      const result = await countriesService.getAvailableCountries();

      // Assert
      expect(result).toEqual([
        { countryCode: 'US', name: 'United States' },
        { countryCode: 'CA', name: 'Canada' },
        { countryCode: 'GB', name: 'United Kingdom' },
      ]);
      expect(mockDateNagerService.getAvailableCountries).toHaveBeenCalledTimes(1);
    });

    it('should throw CountriesServiceError with 503 status when Date Nager API fails', async () => {
      // Arrange
      const apiError = new DateNagerApiError('API unavailable', 503);
      mockDateNagerService.getAvailableCountries.mockRejectedValue(apiError);

      // Act & Assert
      await expect(countriesService.getAvailableCountries()).rejects.toThrow(CountriesServiceError);
      await expect(countriesService.getAvailableCountries()).rejects.toMatchObject({
        message: 'External API service unavailable for country list',
        statusCode: 503,
      });
    });

    it('should throw CountriesServiceError with 500 status for unexpected errors', async () => {
      // Arrange
      const unexpectedError = new Error('Network error');
      mockDateNagerService.getAvailableCountries.mockRejectedValue(unexpectedError);

      // Act & Assert
      await expect(countriesService.getAvailableCountries()).rejects.toThrow(CountriesServiceError);
      await expect(countriesService.getAvailableCountries()).rejects.toMatchObject({
        message: 'Failed to retrieve available countries',
        statusCode: 500,
      });
    });

    it('should return empty array when no countries are available', async () => {
      // Arrange
      mockDateNagerService.getAvailableCountries.mockResolvedValue([]);

      // Act
      const result = await countriesService.getAvailableCountries();

      // Assert
      expect(result).toEqual([]);
      expect(mockDateNagerService.getAvailableCountries).toHaveBeenCalledTimes(1);
    });

    it('should return cached countries when available', async () => {
      // Arrange
      const cachedCountries = [
        { countryCode: 'US', name: 'United States' },
        { countryCode: 'CA', name: 'Canada' },
      ];
      mockCacheService.get.mockResolvedValue(cachedCountries);

      // Act
      const result = await countriesService.getAvailableCountries();

      // Assert
      expect(result).toEqual(cachedCountries);
      expect(mockCacheService.get).toHaveBeenCalledWith('cache:countries:available');
      expect(mockDateNagerService.getAvailableCountries).not.toHaveBeenCalled();
    });

    it('should cache countries after successful API call', async () => {
      // Arrange
      const mockCountries = [
        { countryCode: 'US', name: 'United States' },
        { countryCode: 'CA', name: 'Canada' },
      ];
      mockCacheService.get.mockResolvedValue(null);
      mockDateNagerService.getAvailableCountries.mockResolvedValue(mockCountries);

      // Act
      const result = await countriesService.getAvailableCountries();

      // Assert
      expect(result).toEqual(mockCountries);
      expect(mockCacheService.set).toHaveBeenCalledWith(
        'cache:countries:available',
        mockCountries,
        { ttl: 3600 }
      );
    });

    it('should handle cache errors gracefully', async () => {
      // Arrange
      const mockCountries = [{ countryCode: 'US', name: 'United States' }];
      mockCacheService.get.mockRejectedValue(new Error('Cache error'));
      mockDateNagerService.getAvailableCountries.mockResolvedValue(mockCountries);

      // Act
      const result = await countriesService.getAvailableCountries();

      // Assert
      expect(result).toEqual(mockCountries);
      expect(mockDateNagerService.getAvailableCountries).toHaveBeenCalledTimes(1);
    });
  });

  describe('getCountryInfo', () => {
    const mockAvailableCountries = [
      { countryCode: 'US', name: 'United States' },
      { countryCode: 'CA', name: 'Canada' },
    ];

    const mockBorderCountries = [
      {
        commonName: 'Canada',
        officialName: 'Canada',
        countryCode: 'CA',
        region: 'Americas',
      },
      {
        commonName: 'Mexico',
        officialName: 'United Mexican States',
        countryCode: 'MX',
        region: 'Americas',
      },
    ];

    const mockPopulationData = {
      country: 'United States',
      code: 'US',
      iso3: 'USA',
      populationCounts: [
        { year: 2020, value: 331002651 },
        { year: 2021, value: 332915073 },
        { year: 2022, value: 334805269 },
      ],
    };

    const mockFlagData = {
      name: 'United States',
      flag: 'https://upload.wikimedia.org/wikipedia/en/a/a4/Flag_of_the_United_States.svg',
      iso2: 'US',
      iso3: 'USA',
    };

    beforeEach(() => {
      mockDateNagerService.getAvailableCountries.mockResolvedValue(mockAvailableCountries);
    });

    it('should return complete country info when all APIs succeed', async () => {
      // Arrange
      mockDateNagerService.getCountryInfo.mockResolvedValue(mockBorderCountries);
      mockCountriesNowService.getPopulationData.mockResolvedValue(mockPopulationData);
      mockCountriesNowService.getFlagImage.mockResolvedValue(mockFlagData);

      // Act
      const result = await countriesService.getCountryInfo('US');

      // Assert
      expect(result).toEqual({
        countryCode: 'US',
        name: 'United States',
        borderCountries: mockBorderCountries,
        populationData: mockPopulationData.populationCounts,
        flagUrl: mockFlagData.flag,
        dataAvailability: {
          borders: true,
          population: true,
          flag: true,
        },
      });

      expect(mockDateNagerService.getAvailableCountries).toHaveBeenCalledTimes(1);
      expect(mockDateNagerService.getCountryInfo).toHaveBeenCalledWith('US');
      expect(mockCountriesNowService.getPopulationData).toHaveBeenCalledWith('United States');
      expect(mockCountriesNowService.getFlagImage).toHaveBeenCalledWith('United States');
    });

    it('should return partial data when some APIs fail', async () => {
      // Arrange
      mockDateNagerService.getCountryInfo.mockResolvedValue(mockBorderCountries);
      mockCountriesNowService.getPopulationData.mockRejectedValue(new CountriesNowApiError('Population data not found'));
      mockCountriesNowService.getFlagImage.mockResolvedValue(mockFlagData);

      // Act
      const result = await countriesService.getCountryInfo('US');

      // Assert
      expect(result).toEqual({
        countryCode: 'US',
        name: 'United States',
        borderCountries: mockBorderCountries,
        populationData: [],
        flagUrl: mockFlagData.flag,
        dataAvailability: {
          borders: true,
          population: false,
          flag: true,
        },
      });
    });

    it('should throw 404 error for invalid country code', async () => {
      // Arrange
      mockDateNagerService.getAvailableCountries.mockResolvedValue(mockAvailableCountries);

      // Act & Assert
      await expect(countriesService.getCountryInfo('XX')).rejects.toThrow(CountriesServiceError);
      await expect(countriesService.getCountryInfo('XX')).rejects.toMatchObject({
        message: 'Country not found: XX',
        statusCode: 404,
      });
    });

    it('should throw 400 error for malformed country code', async () => {
      // Act & Assert
      await expect(countriesService.getCountryInfo('')).rejects.toThrow(CountriesServiceError);
      await expect(countriesService.getCountryInfo('')).rejects.toMatchObject({
        message: 'Invalid country code. Must be 2-letter ISO code.',
        statusCode: 400,
      });

      await expect(countriesService.getCountryInfo('USA')).rejects.toThrow(CountriesServiceError);
      await expect(countriesService.getCountryInfo('USA')).rejects.toMatchObject({
        message: 'Invalid country code. Must be 2-letter ISO code.',
        statusCode: 400,
      });
    });

    it('should throw 503 error when all external APIs fail', async () => {
      // Arrange
      mockDateNagerService.getCountryInfo.mockRejectedValue(new DateNagerApiError('API unavailable'));
      mockCountriesNowService.getPopulationData.mockRejectedValue(new CountriesNowApiError('API unavailable'));
      mockCountriesNowService.getFlagImage.mockRejectedValue(new CountriesNowApiError('API unavailable'));

      // Act & Assert
      await expect(countriesService.getCountryInfo('US')).rejects.toThrow(CountriesServiceError);
      await expect(countriesService.getCountryInfo('US')).rejects.toMatchObject({
        message: 'Unable to retrieve country information from external services',
        statusCode: 503,
      });
    });

    it('should handle case insensitive country codes', async () => {
      // Arrange
      mockDateNagerService.getCountryInfo.mockResolvedValue(mockBorderCountries);
      mockCountriesNowService.getPopulationData.mockResolvedValue(mockPopulationData);
      mockCountriesNowService.getFlagImage.mockResolvedValue(mockFlagData);

      // Act
      const result = await countriesService.getCountryInfo('us');

      // Assert
      expect(result.countryCode).toBe('US');
      expect(mockDateNagerService.getCountryInfo).toHaveBeenCalledWith('US');
    });

    it('should return country info with only borders when population and flag APIs fail', async () => {
      // Arrange
      mockDateNagerService.getCountryInfo.mockResolvedValue(mockBorderCountries);
      mockCountriesNowService.getPopulationData.mockRejectedValue(new CountriesNowApiError('Population API error'));
      mockCountriesNowService.getFlagImage.mockRejectedValue(new CountriesNowApiError('Flag API error'));

      // Act
      const result = await countriesService.getCountryInfo('US');

      // Assert
      expect(result).toEqual({
        countryCode: 'US',
        name: 'United States',
        borderCountries: mockBorderCountries,
        populationData: [],
        flagUrl: '',
        dataAvailability: {
          borders: true,
          population: false,
          flag: false,
        },
      });
    });

    it('should return country info with only population and flag when borders API fails', async () => {
      // Arrange
      mockDateNagerService.getCountryInfo.mockRejectedValue(new DateNagerApiError('Borders API error'));
      mockCountriesNowService.getPopulationData.mockResolvedValue(mockPopulationData);
      mockCountriesNowService.getFlagImage.mockResolvedValue(mockFlagData);

      // Act
      const result = await countriesService.getCountryInfo('US');

      // Assert
      expect(result).toEqual({
        countryCode: 'US',
        name: 'United States',
        borderCountries: [],
        populationData: mockPopulationData.populationCounts,
        flagUrl: mockFlagData.flag,
        dataAvailability: {
          borders: false,
          population: true,
          flag: true,
        },
      });
    });

    it('should throw 404 when country validation fails', async () => {
      // Arrange
      mockDateNagerService.getAvailableCountries.mockRejectedValue(new DateNagerApiError('API error'));

      // Act & Assert
      await expect(countriesService.getCountryInfo('US')).rejects.toThrow(CountriesServiceError);
      await expect(countriesService.getCountryInfo('US')).rejects.toMatchObject({
        message: 'Country not found: US',
        statusCode: 404,
      });
    });

    it('should use cached data for border countries when available', async () => {
      // Arrange
      const cachedBorders = [mockBorderCountries[0]];
      mockCacheService.get
        .mockResolvedValueOnce(null) // No cached available countries
        .mockResolvedValueOnce(cachedBorders) // Cached borders
        .mockResolvedValueOnce(null) // No cached population
        .mockResolvedValueOnce(null); // No cached flag
      
      mockCountriesNowService.getPopulationData.mockResolvedValue(mockPopulationData);
      mockCountriesNowService.getFlagImage.mockResolvedValue(mockFlagData);

      // Act
      const result = await countriesService.getCountryInfo('US');

      // Assert
      expect(result.borderCountries).toEqual(cachedBorders);
      expect(mockDateNagerService.getCountryInfo).not.toHaveBeenCalled();
    });

    it('should handle concurrent requests efficiently', async () => {
      // Arrange
      mockDateNagerService.getCountryInfo.mockResolvedValue(mockBorderCountries);
      mockCountriesNowService.getPopulationData.mockResolvedValue(mockPopulationData);
      mockCountriesNowService.getFlagImage.mockResolvedValue(mockFlagData);

      // Act
      const promises = [
        countriesService.getCountryInfo('US'),
        countriesService.getCountryInfo('US'),
        countriesService.getCountryInfo('US'),
      ];
      const results = await Promise.all(promises);

      // Assert
      expect(results).toHaveLength(3);
      results.forEach(result => {
        expect(result.countryCode).toBe('US');
        expect(result.dataAvailability.borders).toBe(true);
      });
    });

    it('should validate country code type safety', async () => {
      // Act & Assert
      await expect(countriesService.getCountryInfo(null as any)).rejects.toThrow(CountriesServiceError);
      await expect(countriesService.getCountryInfo(undefined as any)).rejects.toThrow(CountriesServiceError);
      await expect(countriesService.getCountryInfo(123 as any)).rejects.toThrow(CountriesServiceError);
    });

    it('should handle network timeouts gracefully', async () => {
      // Arrange
      const timeoutError = new Error('Network timeout');
      timeoutError.name = 'ECONNABORTED';
      mockDateNagerService.getCountryInfo.mockRejectedValue(timeoutError);
      mockCountriesNowService.getPopulationData.mockRejectedValue(timeoutError);
      mockCountriesNowService.getFlagImage.mockRejectedValue(timeoutError);

      // Act & Assert
      await expect(countriesService.getCountryInfo('US')).rejects.toThrow(CountriesServiceError);
      await expect(countriesService.getCountryInfo('US')).rejects.toMatchObject({
        statusCode: 503,
      });
    });

    it('should transform data correctly for different country formats', async () => {
      // Arrange
      const complexBorderData = [
        {
          commonName: 'United Kingdom of Great Britain and Northern Ireland',
          officialName: 'United Kingdom of Great Britain and Northern Ireland',
          countryCode: 'GB',
          region: 'Europe',
        },
      ];
      mockDateNagerService.getCountryInfo.mockResolvedValue(complexBorderData);
      mockCountriesNowService.getPopulationData.mockResolvedValue(mockPopulationData);
      mockCountriesNowService.getFlagImage.mockResolvedValue(mockFlagData);

      // Act
      const result = await countriesService.getCountryInfo('US');

      // Assert
      expect(result.borderCountries[0].commonName).toBe('United Kingdom of Great Britain and Northern Ireland');
      expect(result.borderCountries[0].countryCode).toBe('GB');
    });
  });

  describe('private method testing via public interface', () => {
    it('should handle fetchBorderCountries caching correctly', async () => {
      // This tests the private fetchBorderCountries method through getCountryInfo
      mockCacheService.get.mockResolvedValueOnce(null); // available countries cache miss
      mockCacheService.get.mockResolvedValueOnce(mockBorderCountries); // borders cache hit
      
      const result = await countriesService.getCountryInfo('US');
      
      expect(result.borderCountries).toEqual(mockBorderCountries);
      expect(result.dataAvailability.borders).toBe(true);
    });

    it('should handle fetchPopulationData transformation correctly', async () => {
      // Test population data transformation through getCountryInfo
      const complexPopulationData = {
        country: 'United States',
        code: 'US',
        iso3: 'USA',
        populationCounts: [
          { year: 2022, value: 334805269 },
          { year: 2020, value: 331002651 },
          { year: 2021, value: 332915073 },
        ],
      };
      
      mockDateNagerService.getCountryInfo.mockResolvedValue(mockBorderCountries);
      mockCountriesNowService.getPopulationData.mockResolvedValue(complexPopulationData);
      mockCountriesNowService.getFlagImage.mockResolvedValue(mockFlagData);

      const result = await countriesService.getCountryInfo('US');

      expect(result.populationData).toEqual(complexPopulationData.populationCounts);
      expect(result.dataAvailability.population).toBe(true);
    });

    it('should handle fetchFlagData caching correctly', async () => {
      // Test flag data caching through getCountryInfo
      mockCacheService.get.mockResolvedValueOnce(null); // available countries cache miss
      mockCacheService.get.mockResolvedValueOnce(null); // borders cache miss
      mockCacheService.get.mockResolvedValueOnce(null); // population cache miss
      mockCacheService.get.mockResolvedValueOnce('https://cached-flag-url.com'); // flag cache hit
      
      mockDateNagerService.getCountryInfo.mockResolvedValue(mockBorderCountries);
      mockCountriesNowService.getPopulationData.mockResolvedValue(mockPopulationData);

      const result = await countriesService.getCountryInfo('US');

      expect(result.flagUrl).toBe('https://cached-flag-url.com');
      expect(result.dataAvailability.flag).toBe(true);
      expect(mockCountriesNowService.getFlagImage).not.toHaveBeenCalled();
    });
  });

  describe('error handling and edge cases', () => {
    it('should handle malformed API responses gracefully', async () => {
      // Arrange
      mockDateNagerService.getCountryInfo.mockResolvedValue(null as any);
      mockCountriesNowService.getPopulationData.mockResolvedValue(null as any);
      mockCountriesNowService.getFlagImage.mockResolvedValue(null as any);

      // Act & Assert
      await expect(countriesService.getCountryInfo('US')).rejects.toThrow(CountriesServiceError);
    });

    it('should handle service unavailability correctly', async () => {
      // Arrange
      const serviceError = new CountriesServiceError('Service unavailable', 503);
      mockDateNagerService.getAvailableCountries.mockRejectedValue(serviceError);

      // Act & Assert
      await expect(countriesService.getCountryInfo('US')).rejects.toThrow(CountriesServiceError);
      await expect(countriesService.getCountryInfo('US')).rejects.toMatchObject({
        statusCode: 404, // Should be converted to 404 for country not found
      });
    });

    it('should maintain data consistency across partial failures', async () => {
      // Arrange
      mockDateNagerService.getCountryInfo.mockResolvedValue(mockBorderCountries);
      mockCountriesNowService.getPopulationData.mockRejectedValue(new Error('Population API down'));
      mockCountriesNowService.getFlagImage.mockRejectedValue(new Error('Flag API down'));

      // Act
      const result = await countriesService.getCountryInfo('US');

      // Assert
      expect(result.dataAvailability).toEqual({
        borders: true,
        population: false,
        flag: false,
      });
      expect(result.borderCountries).toEqual(mockBorderCountries);
      expect(result.populationData).toEqual([]);
      expect(result.flagUrl).toBe('');
    });
  });
});