import { CountriesService } from '../CountriesService';
import { cacheService } from '../CacheService';
import { DateNagerApiService, CountriesNowApiService } from '../external';
import { generateCacheKey, CACHE_TTL } from '../../config/cache';

// Mock external services
jest.mock('../external/DateNagerApiService');
jest.mock('../external/CountriesNowApiService');

// Mock cache service
jest.mock('../CacheService', () => ({
  cacheService: {
    get: jest.fn(),
    set: jest.fn(),
    getOrSet: jest.fn(),
  },
}));

// Mock cache config
jest.mock('../../config/cache', () => ({
  generateCacheKey: {
    availableCountries: jest.fn(() => 'countries:available'),
    countryBorders: jest.fn((code: string) => `countries:borders:${code}`),
    populationData: jest.fn((name: string) => `countries:population:${name}`),
    flagData: jest.fn((name: string) => `countries:flag:${name}`),
  },
  CACHE_TTL: {
    AVAILABLE_COUNTRIES: 86400,
    COUNTRY_BORDERS: 86400,
    POPULATION_DATA: 604800,
    FLAG_DATA: 2592000,
  },
  isCacheEnabled: jest.fn(() => true),
}));

// Mock logger
jest.mock('../../utils/logger', () => ({
  logger: {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

describe('CountriesService Caching Integration', () => {
  let countriesService: CountriesService;
  let mockDateNagerService: jest.Mocked<DateNagerApiService>;
  let mockCountriesNowService: jest.Mocked<CountriesNowApiService>;
  let mockCacheService: jest.Mocked<typeof cacheService>;

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Setup mocked services
    mockDateNagerService = new DateNagerApiService() as jest.Mocked<DateNagerApiService>;
    mockCountriesNowService = new CountriesNowApiService() as jest.Mocked<CountriesNowApiService>;
    mockCacheService = cacheService as jest.Mocked<typeof cacheService>;
    
    countriesService = new CountriesService();
    
    // Mock the private service instances
    (countriesService as any).dateNagerService = mockDateNagerService;
    (countriesService as any).countriesNowService = mockCountriesNowService;
  });

  describe('getAvailableCountries with caching', () => {
    const mockCountries = [
      { countryCode: 'US', name: 'United States' },
      { countryCode: 'CA', name: 'Canada' },
    ];

    it('should return cached countries when available', async () => {
      mockCacheService.get.mockResolvedValue(mockCountries);

      const result = await countriesService.getAvailableCountries();

      expect(result).toEqual(mockCountries);
      expect(mockCacheService.get).toHaveBeenCalledWith('countries:available');
      expect(mockDateNagerService.getAvailableCountries).not.toHaveBeenCalled();
      expect(mockCacheService.set).not.toHaveBeenCalled();
    });

    it('should fetch from API and cache when not in cache', async () => {
      mockCacheService.get.mockResolvedValue(null);
      mockDateNagerService.getAvailableCountries.mockResolvedValue(mockCountries);
      mockCacheService.set.mockResolvedValue(true);

      const result = await countriesService.getAvailableCountries();

      expect(result).toEqual(mockCountries);
      expect(mockCacheService.get).toHaveBeenCalledWith('countries:available');
      expect(mockDateNagerService.getAvailableCountries).toHaveBeenCalled();
      expect(mockCacheService.set).toHaveBeenCalledWith(
        'countries:available',
        mockCountries,
        { ttl: CACHE_TTL.AVAILABLE_COUNTRIES }
      );
    });

    it('should still work when caching fails', async () => {
      mockCacheService.get.mockResolvedValue(null);
      mockDateNagerService.getAvailableCountries.mockResolvedValue(mockCountries);
      mockCacheService.set.mockRejectedValue(new Error('Cache error'));

      const result = await countriesService.getAvailableCountries();

      expect(result).toEqual(mockCountries);
      expect(mockDateNagerService.getAvailableCountries).toHaveBeenCalled();
    });
  });

  describe('fetchBorderCountries with caching', () => {
    const mockBorders = [
      {
        commonName: 'Canada',
        officialName: 'Canada',
        countryCode: 'CA',
        region: 'Americas',
      },
    ];

    it('should return cached borders when available', async () => {
      mockCacheService.get.mockResolvedValue(mockBorders);

      const result = await (countriesService as any).fetchBorderCountries('US');

      expect(result).toEqual(mockBorders);
      expect(mockCacheService.get).toHaveBeenCalledWith('countries:borders:US');
      expect(mockDateNagerService.getCountryInfo).not.toHaveBeenCalled();
    });

    it('should fetch from API and cache when not in cache', async () => {
      mockCacheService.get.mockResolvedValue(null);
      mockDateNagerService.getCountryInfo.mockResolvedValue(mockBorders);
      mockCacheService.set.mockResolvedValue(true);

      const result = await (countriesService as any).fetchBorderCountries('US');

      expect(result).toEqual(mockBorders);
      expect(mockDateNagerService.getCountryInfo).toHaveBeenCalledWith('US');
      expect(mockCacheService.set).toHaveBeenCalledWith(
        'countries:borders:US',
        mockBorders,
        { ttl: CACHE_TTL.COUNTRY_BORDERS }
      );
    });
  });

  describe('fetchPopulationData with caching', () => {
    const mockPopulationData = {
      country: 'United States',
      code: 'US',
      iso3: 'USA',
      populationCounts: [
        { year: 2020, value: 331000000 },
        { year: 2021, value: 332000000 },
      ],
    };

    it('should return cached population data when available', async () => {
      mockCacheService.get.mockResolvedValue(mockPopulationData.populationCounts);

      const result = await (countriesService as any).fetchPopulationData('United States');

      expect(result).toEqual(mockPopulationData.populationCounts);
      expect(mockCacheService.get).toHaveBeenCalledWith('countries:population:united-states');
      expect(mockCountriesNowService.getPopulationData).not.toHaveBeenCalled();
    });

    it('should fetch from API and cache when not in cache', async () => {
      mockCacheService.get.mockResolvedValue(null);
      mockCountriesNowService.getPopulationData.mockResolvedValue(mockPopulationData);
      mockCacheService.set.mockResolvedValue(true);

      const result = await (countriesService as any).fetchPopulationData('United States');

      expect(result).toEqual(mockPopulationData.populationCounts);
      expect(mockCountriesNowService.getPopulationData).toHaveBeenCalledWith('United States');
      expect(mockCacheService.set).toHaveBeenCalledWith(
        'countries:population:united-states',
        mockPopulationData.populationCounts,
        { ttl: CACHE_TTL.POPULATION_DATA }
      );
    });
  });

  describe('fetchFlagData with caching', () => {
    const mockFlagData = {
      name: 'United States',
      flag: 'https://example.com/flag.png',
      iso2: 'US',
      iso3: 'USA',
    };

    it('should return cached flag data when available', async () => {
      mockCacheService.get.mockResolvedValue(mockFlagData.flag);

      const result = await (countriesService as any).fetchFlagData('United States');

      expect(result).toEqual(mockFlagData.flag);
      expect(mockCacheService.get).toHaveBeenCalledWith('countries:flag:united-states');
      expect(mockCountriesNowService.getFlagImage).not.toHaveBeenCalled();
    });

    it('should fetch from API and cache when not in cache', async () => {
      mockCacheService.get.mockResolvedValue(null);
      mockCountriesNowService.getFlagImage.mockResolvedValue(mockFlagData);
      mockCacheService.set.mockResolvedValue(true);

      const result = await (countriesService as any).fetchFlagData('United States');

      expect(result).toEqual(mockFlagData.flag);
      expect(mockCountriesNowService.getFlagImage).toHaveBeenCalledWith('United States');
      expect(mockCacheService.set).toHaveBeenCalledWith(
        'countries:flag:united-states',
        mockFlagData.flag,
        { ttl: CACHE_TTL.FLAG_DATA }
      );
    });
  });

  describe('cache key generation', () => {
    it('should generate correct cache keys', () => {
      const { generateCacheKey } = require('../../config/cache');
      
      expect(generateCacheKey.availableCountries()).toBe('countries:available');
      expect(generateCacheKey.countryBorders('US')).toBe('countries:borders:US');
      expect(generateCacheKey.populationData('United States')).toBe('countries:population:united-states');
      expect(generateCacheKey.flagData('United States')).toBe('countries:flag:united-states');
    });
  });
});

describe('CountriesService with caching disabled', () => {
  let countriesService: CountriesService;
  let mockDateNagerService: jest.Mocked<DateNagerApiService>;

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Mock cache as disabled
    const { isCacheEnabled } = require('../../config/cache');
    (isCacheEnabled as jest.Mock).mockReturnValue(false);
    
    mockDateNagerService = new DateNagerApiService() as jest.Mocked<DateNagerApiService>;
    countriesService = new CountriesService();
    (countriesService as any).dateNagerService = mockDateNagerService;
  });

  it('should skip cache when caching is disabled', async () => {
    const mockCountries = [{ countryCode: 'US', name: 'United States' }];
    mockDateNagerService.getAvailableCountries.mockResolvedValue(mockCountries);

    const result = await countriesService.getAvailableCountries();

    expect(result).toEqual(mockCountries);
    expect(cacheService.get).not.toHaveBeenCalled();
    expect(cacheService.set).not.toHaveBeenCalled();
    expect(mockDateNagerService.getAvailableCountries).toHaveBeenCalled();
  });
});