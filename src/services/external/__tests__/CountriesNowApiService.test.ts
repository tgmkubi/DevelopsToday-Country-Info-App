import axios from 'axios';
import { CountriesNowApiService, CountriesNowApiError } from '../CountriesNowApiService';

// Mock axios
jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

// Mock logger
jest.mock('../../../utils/logger', () => ({
  logger: {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

describe('CountriesNowApiService', () => {
  let service: CountriesNowApiService;
  let mockAxiosInstance: any;

  beforeEach(() => {
    // Reset all mocks
    jest.clearAllMocks();
    
    // Mock axios.create
    mockAxiosInstance = {
      post: jest.fn(),
      interceptors: {
        request: { use: jest.fn() },
        response: { use: jest.fn() },
      },
    };
    
    mockedAxios.create.mockReturnValue(mockAxiosInstance);
    
    // Set environment variables
    process.env.COUNTRIES_NOW_BASE_URL = 'https://countriesnow.space/api/v0.1';
    process.env.API_TIMEOUT = '5000';
    process.env.API_RETRY_ATTEMPTS = '3';
    process.env.API_RETRY_DELAY = '1000';
    
    service = new CountriesNowApiService();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('constructor', () => {
    it('should create axios instance with correct configuration', () => {
      expect(mockedAxios.create).toHaveBeenCalledWith({
        baseURL: 'https://countriesnow.space/api/v0.1',
        timeout: 5000,
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'CountryInfoAPI/1.0.0',
        },
      });
    });

    it('should setup request and response interceptors', () => {
      expect(mockAxiosInstance.interceptors.request.use).toHaveBeenCalled();
      expect(mockAxiosInstance.interceptors.response.use).toHaveBeenCalled();
    });
  });

  describe('getPopulationData', () => {
    it('should return population data successfully', async () => {
      const mockResponse = {
        error: false,
        msg: 'success',
        data: {
          country: 'United States',
          code: 'US',
          iso3: 'USA',
          populationCounts: [
            { year: '2020', value: '331002651' },
            { year: '2021', value: '332915073' },
          ],
        },
      };

      mockAxiosInstance.post.mockResolvedValueOnce({
        data: mockResponse,
        status: 200,
      });

      const result = await service.getPopulationData('United States');

      expect(mockAxiosInstance.post).toHaveBeenCalledWith('/countries/population', {
        country: 'United States',
      });
      expect(result.country).toBe('United States');
      expect(result.populationCounts).toHaveLength(2);
      expect(result.populationCounts[0]).toEqual({ year: 2020, value: 331002651 });
    });

    it('should throw error for empty country name', async () => {
      await expect(service.getPopulationData('')).rejects.toThrow(
        'Invalid country name. Must be a non-empty string.'
      );
    });

    it('should throw error for null country name', async () => {
      await expect(service.getPopulationData(null as any)).rejects.toThrow(
        'Invalid country name. Must be a non-empty string.'
      );
    });

    it('should handle API error response', async () => {
      const mockErrorResponse = {
        error: true,
        msg: 'Country not found',
        data: null,
      };

      mockAxiosInstance.post.mockResolvedValueOnce({
        data: mockErrorResponse,
        status: 200,
      });

      await expect(service.getPopulationData('Invalid Country')).rejects.toThrow(
        'Countries Now API getPopulationData error: Country not found'
      );
    });

    it('should transform population data correctly', async () => {
      const mockResponse = {
        error: false,
        msg: 'success',
        data: {
          country: 'Canada',
          code: 'CA',
          iso3: 'CAN',
          populationCounts: [
            { year: '2022', value: '38000000' },
            { year: '2020', value: '37000000' },
            { year: '2021', value: '37500000' },
          ],
        },
      };

      mockAxiosInstance.post.mockResolvedValueOnce({
        data: mockResponse,
        status: 200,
      });

      const result = await service.getPopulationData('Canada');

      // Should be sorted by year
      expect(result.populationCounts[0].year).toBe(2020);
      expect(result.populationCounts[1].year).toBe(2021);
      expect(result.populationCounts[2].year).toBe(2022);
    });

    it('should handle invalid population data gracefully', async () => {
      const mockResponse = {
        error: false,
        msg: 'success',
        data: {
          country: 'Test Country',
          code: 'TC',
          iso3: 'TST',
          populationCounts: [
            { year: 'invalid', value: '1000000' },
            { year: '2020', value: 'invalid' },
            { year: '2021', value: '2000000' },
          ],
        },
      };

      mockAxiosInstance.post.mockResolvedValueOnce({
        data: mockResponse,
        status: 200,
      });

      const result = await service.getPopulationData('Test Country');

      // Should filter out invalid data
      expect(result.populationCounts).toHaveLength(1);
      expect(result.populationCounts[0]).toEqual({ year: 2021, value: 2000000 });
    });
  });

  describe('getFlagImage', () => {
    it('should return flag data successfully', async () => {
      const mockResponse = {
        error: false,
        msg: 'success',
        data: {
          name: 'United States',
          flag: 'https://upload.wikimedia.org/wikipedia/en/a/a4/Flag_of_the_United_States.svg',
          iso2: 'US',
          iso3: 'USA',
        },
      };

      mockAxiosInstance.post.mockResolvedValueOnce({
        data: mockResponse,
        status: 200,
      });

      const result = await service.getFlagImage('United States');

      expect(mockAxiosInstance.post).toHaveBeenCalledWith('/countries/flag/images', {
        country: 'United States',
      });
      expect(result.name).toBe('United States');
      expect(result.flag).toContain('Flag_of_the_United_States.svg');
      expect(result.iso2).toBe('US');
    });

    it('should throw error for empty country name', async () => {
      await expect(service.getFlagImage('   ')).rejects.toThrow(
        'Invalid country name. Must be a non-empty string.'
      );
    });

    it('should handle API error response', async () => {
      const mockErrorResponse = {
        error: true,
        msg: 'Flag not found',
        data: null,
      };

      mockAxiosInstance.post.mockResolvedValueOnce({
        data: mockErrorResponse,
        status: 200,
      });

      await expect(service.getFlagImage('Invalid Country')).rejects.toThrow(
        'Countries Now API getFlagImage error: Flag not found'
      );
    });

    it('should handle missing data in response', async () => {
      const mockResponse = {
        error: false,
        msg: 'success',
        data: null,
      };

      mockAxiosInstance.post.mockResolvedValueOnce({
        data: mockResponse,
        status: 200,
      });

      await expect(service.getFlagImage('Test Country')).rejects.toThrow(
        'No flag data found for country: Test Country'
      );
    });
  });

  describe('getCountryData', () => {
    it('should return both population and flag data successfully', async () => {
      const mockPopulationResponse = {
        error: false,
        msg: 'success',
        data: {
          country: 'Canada',
          code: 'CA',
          iso3: 'CAN',
          populationCounts: [{ year: '2021', value: '38000000' }],
        },
      };

      const mockFlagResponse = {
        error: false,
        msg: 'success',
        data: {
          name: 'Canada',
          flag: 'https://upload.wikimedia.org/wikipedia/commons/d/d9/Flag_of_Canada_%28Pantone%29.svg',
          iso2: 'CA',
          iso3: 'CAN',
        },
      };

      mockAxiosInstance.post
        .mockResolvedValueOnce({ data: mockPopulationResponse, status: 200 })
        .mockResolvedValueOnce({ data: mockFlagResponse, status: 200 });

      const result = await service.getCountryData('Canada');

      expect(mockAxiosInstance.post).toHaveBeenCalledTimes(2);
      expect(result.population.country).toBe('Canada');
      expect(result.flag.name).toBe('Canada');
    });

    it('should handle partial failures gracefully', async () => {
      const mockPopulationResponse = {
        error: false,
        msg: 'success',
        data: {
          country: 'Test Country',
          code: 'TC',
          iso3: 'TST',
          populationCounts: [{ year: '2021', value: '1000000' }],
        },
      };

      mockAxiosInstance.post
        .mockResolvedValueOnce({ data: mockPopulationResponse, status: 200 })
        .mockRejectedValueOnce(new Error('Flag API error'));

      await expect(service.getCountryData('Test Country')).rejects.toThrow(CountriesNowApiError);
    });
  });

  describe('error handling', () => {
    it('should create CountriesNowApiError with correct properties', () => {
      const originalError = new Error('Original error');
      const apiError = new CountriesNowApiError('API failed', 500, originalError);

      expect(apiError.name).toBe('CountriesNowApiError');
      expect(apiError.message).toBe('API failed');
      expect(apiError.statusCode).toBe(500);
      expect(apiError.originalError).toBe(originalError);
    });

    it('should not retry on 4xx client errors', async () => {
      const error = {
        response: { status: 400, statusText: 'Bad Request' },
        config: { url: '/countries/population' },
      };
      mockAxiosInstance.post.mockRejectedValueOnce(error);

      await expect(service.getPopulationData('Test')).rejects.toThrow(
        'Countries Now API client error: 400 Bad Request'
      );
      expect(mockAxiosInstance.post).toHaveBeenCalledTimes(1);
    });
  });

  describe('circuit breaker integration', () => {
    it('should provide circuit breaker health status', () => {
      const isHealthy = service.isHealthy();
      expect(typeof isHealthy).toBe('boolean');
    });

    it('should provide circuit breaker statistics', () => {
      const stats = service.getCircuitBreakerStats();
      expect(stats).toHaveProperty('state');
      expect(stats).toHaveProperty('failureCount');
      expect(stats).toHaveProperty('successCount');
      expect(stats).toHaveProperty('totalRequests');
    });

    it('should allow manual circuit breaker reset', () => {
      expect(() => service.resetCircuitBreaker()).not.toThrow();
    });
  });

  describe('data transformation and validation', () => {
    it('should handle population data with mixed data types', async () => {
      const mockResponse = {
        error: false,
        msg: 'success',
        data: {
          country: 'Test Country',
          code: 'TC',
          iso3: 'TST',
          populationCounts: [
            { year: '2020', value: '1000000' },
            { year: 2021, value: 1100000 }, // Mixed types
            { year: '2022', value: '1200000' },
          ],
        },
      };

      mockAxiosInstance.post.mockResolvedValueOnce({
        data: mockResponse,
        status: 200,
      });

      const result = await service.getPopulationData('Test Country');

      expect(result.populationCounts).toEqual([
        { year: 2020, value: 1000000 },
        { year: 2021, value: 1100000 },
        { year: 2022, value: 1200000 },
      ]);
    });

    it('should filter out completely invalid population entries', async () => {
      const mockResponse = {
        error: false,
        msg: 'success',
        data: {
          country: 'Test Country',
          code: 'TC',
          iso3: 'TST',
          populationCounts: [
            { year: 'invalid', value: 'invalid' },
            { year: '2020', value: '1000000' },
            { year: null, value: '1100000' },
            { year: '2021', value: null },
          ],
        },
      };

      mockAxiosInstance.post.mockResolvedValueOnce({
        data: mockResponse,
        status: 200,
      });

      const result = await service.getPopulationData('Test Country');

      expect(result.populationCounts).toEqual([
        { year: 2020, value: 1000000 },
      ]);
    });

    it('should handle empty population data arrays', async () => {
      const mockResponse = {
        error: false,
        msg: 'success',
        data: {
          country: 'Test Country',
          code: 'TC',
          iso3: 'TST',
          populationCounts: [],
        },
      };

      mockAxiosInstance.post.mockResolvedValueOnce({
        data: mockResponse,
        status: 200,
      });

      const result = await service.getPopulationData('Test Country');

      expect(result.populationCounts).toEqual([]);
    });

    it('should handle non-array population data', async () => {
      const mockResponse = {
        error: false,
        msg: 'success',
        data: {
          country: 'Test Country',
          code: 'TC',
          iso3: 'TST',
          populationCounts: null,
        },
      };

      mockAxiosInstance.post.mockResolvedValueOnce({
        data: mockResponse,
        status: 200,
      });

      const result = await service.getPopulationData('Test Country');

      expect(result.populationCounts).toEqual([]);
    });
  });

  describe('performance and reliability', () => {
    it('should handle concurrent requests efficiently', async () => {
      const mockPopulationResponse = {
        error: false,
        msg: 'success',
        data: {
          country: 'United States',
          code: 'US',
          iso3: 'USA',
          populationCounts: [{ year: '2021', value: '331000000' }],
        },
      };

      mockAxiosInstance.post.mockResolvedValue({
        data: mockPopulationResponse,
        status: 200,
      });

      const promises = Array.from({ length: 5 }, () => 
        service.getPopulationData('United States')
      );
      const results = await Promise.all(promises);

      expect(results).toHaveLength(5);
      results.forEach(result => {
        expect(result.country).toBe('United States');
      });
    });

    it('should handle large population datasets', async () => {
      const largePopulationData = Array.from({ length: 100 }, (_, i) => ({
        year: (1920 + i).toString(),
        value: (1000000 + i * 10000).toString(),
      }));

      const mockResponse = {
        error: false,
        msg: 'success',
        data: {
          country: 'Large Country',
          code: 'LC',
          iso3: 'LCT',
          populationCounts: largePopulationData,
        },
      };

      mockAxiosInstance.post.mockResolvedValueOnce({
        data: mockResponse,
        status: 200,
      });

      const result = await service.getPopulationData('Large Country');

      expect(result.populationCounts).toHaveLength(100);
      expect(result.populationCounts[0].year).toBe(1920);
      expect(result.populationCounts[99].year).toBe(2019);
    });

    it('should handle timeout scenarios gracefully', async () => {
      const timeoutError = new Error('timeout of 5000ms exceeded');
      timeoutError.name = 'ECONNABORTED';
      mockAxiosInstance.post.mockRejectedValue(timeoutError);

      await expect(service.getPopulationData('Test Country')).rejects.toThrow(
        CountriesNowApiError
      );
    });

    it('should handle network connectivity issues', async () => {
      const networkError = new Error('Network Error');
      networkError.name = 'ENOTFOUND';
      
      mockAxiosInstance.post
        .mockRejectedValueOnce(networkError)
        .mockRejectedValueOnce(networkError)
        .mockRejectedValueOnce(networkError);

      await expect(service.getPopulationData('Test Country')).rejects.toThrow(
        'Countries Now API getPopulationData failed after 3 attempts'
      );
    });
  });

  describe('edge cases and boundary conditions', () => {
    it('should handle countries with special characters in names', async () => {
      const specialCountries = [
        'Côte d\'Ivoire',
        'São Tomé and Príncipe',
        'Bosnia and Herzegovina',
        'United States of America',
      ];

      const mockResponse = {
        error: false,
        msg: 'success',
        data: {
          country: 'Côte d\'Ivoire',
          code: 'CI',
          iso3: 'CIV',
          populationCounts: [{ year: '2021', value: '27000000' }],
        },
      };

      mockAxiosInstance.post.mockResolvedValue({
        data: mockResponse,
        status: 200,
      });

      for (const country of specialCountries) {
        const result = await service.getPopulationData(country);
        expect(mockAxiosInstance.post).toHaveBeenCalledWith('/countries/population', {
          country: country,
        });
      }
    });

    it('should handle API responses with extra fields', async () => {
      const mockResponse = {
        error: false,
        msg: 'success',
        data: {
          country: 'Test Country',
          code: 'TC',
          iso3: 'TST',
          populationCounts: [{ year: '2021', value: '1000000' }],
          extraField: 'should be ignored',
          anotherField: { nested: 'data' },
        },
      };

      mockAxiosInstance.post.mockResolvedValueOnce({
        data: mockResponse,
        status: 200,
      });

      const result = await service.getPopulationData('Test Country');

      expect(result).toHaveProperty('country');
      expect(result).toHaveProperty('code');
      expect(result).toHaveProperty('iso3');
      expect(result).toHaveProperty('populationCounts');
    });

    it('should handle malformed API error responses', async () => {
      const malformedResponse = {
        error: true,
        // Missing msg field
        data: null,
      };

      mockAxiosInstance.post.mockResolvedValueOnce({
        data: malformedResponse,
        status: 200,
      });

      await expect(service.getPopulationData('Test Country')).rejects.toThrow(
        'Countries Now API getPopulationData error: Unknown error'
      );
    });

    it('should validate country name input thoroughly', async () => {
      const invalidInputs = [
        '',
        '   ',
        '\t\n',
        null,
        undefined,
        123,
        {},
        [],
      ];

      for (const invalidInput of invalidInputs) {
        await expect(
          service.getPopulationData(invalidInput as any)
        ).rejects.toThrow('Invalid country name. Must be a non-empty string.');
      }
    });

    it('should handle server maintenance responses', async () => {
      const maintenanceError = {
        response: { status: 503, statusText: 'Service Unavailable' },
        config: { url: '/countries/population' },
      };

      mockAxiosInstance.post.mockRejectedValue(maintenanceError);

      await expect(service.getPopulationData('Test Country')).rejects.toThrow(
        CountriesNowApiError
      );
    });
  });
});