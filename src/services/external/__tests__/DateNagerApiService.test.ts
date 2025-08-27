import axios from 'axios';
import { DateNagerApiService, DateNagerApiError } from '../DateNagerApiService';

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

describe('DateNagerApiService', () => {
  let service: DateNagerApiService;
  let mockAxiosInstance: any;

  beforeEach(() => {
    // Reset all mocks
    jest.clearAllMocks();
    
    // Mock axios.create
    mockAxiosInstance = {
      get: jest.fn(),
      interceptors: {
        request: { use: jest.fn() },
        response: { use: jest.fn() },
      },
    };
    
    mockedAxios.create.mockReturnValue(mockAxiosInstance);
    
    // Set environment variables
    process.env.DATE_NAGER_BASE_URL = 'https://date.nager.at/api/v3';
    process.env.API_TIMEOUT = '5000';
    process.env.API_RETRY_ATTEMPTS = '3';
    process.env.API_RETRY_DELAY = '1000';
    
    service = new DateNagerApiService();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('constructor', () => {
    it('should create axios instance with correct configuration', () => {
      expect(mockedAxios.create).toHaveBeenCalledWith({
        baseURL: 'https://date.nager.at/api/v3',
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
describe('getAvailableCountries', () => {
    it('should return available countries successfully', async () => {
      const mockCountries = [
        { countryCode: 'US', name: 'United States' },
        { countryCode: 'CA', name: 'Canada' },
      ];

      mockAxiosInstance.get.mockResolvedValueOnce({
        data: mockCountries,
        status: 200,
      });

      const result = await service.getAvailableCountries();

      expect(mockAxiosInstance.get).toHaveBeenCalledWith('/AvailableCountries');
      expect(result).toEqual(mockCountries);
    });

    it('should throw DateNagerApiError on HTTP error', async () => {
      const error = new Error('Network error');
      mockAxiosInstance.get.mockRejectedValueOnce(error);

      await expect(service.getAvailableCountries()).rejects.toThrow(DateNagerApiError);
    });

    it('should not retry on 4xx client errors', async () => {
      const error = {
        response: { status: 404, statusText: 'Not Found' },
        config: { url: '/AvailableCountries' },
      };
      mockAxiosInstance.get.mockRejectedValueOnce(error);

      await expect(service.getAvailableCountries()).rejects.toThrow(
        'Date Nager API client error: 404 Not Found'
      );
      expect(mockAxiosInstance.get).toHaveBeenCalledTimes(1);
    });
  });

  describe('getCountryInfo', () => {
    it('should return country border information successfully', async () => {
      const mockBorders = [
        {
          commonName: 'Canada',
          officialName: 'Canada',
          countryCode: 'CA',
          region: 'Americas',
        },
      ];

      mockAxiosInstance.get.mockResolvedValueOnce({
        data: mockBorders,
        status: 200,
      });

      const result = await service.getCountryInfo('US');

      expect(mockAxiosInstance.get).toHaveBeenCalledWith('/CountryInfo/US');
      expect(result).toEqual(mockBorders);
    });

    it('should throw error for invalid country code', async () => {
      await expect(service.getCountryInfo('USA')).rejects.toThrow(
        'Invalid country code. Must be 2-letter ISO code.'
      );
    });

    it('should throw error for empty country code', async () => {
      await expect(service.getCountryInfo('')).rejects.toThrow(
        'Invalid country code. Must be 2-letter ISO code.'
      );
    });

    it('should convert country code to uppercase', async () => {
      mockAxiosInstance.get.mockResolvedValueOnce({
        data: [],
        status: 200,
      });

      await service.getCountryInfo('us');

      expect(mockAxiosInstance.get).toHaveBeenCalledWith('/CountryInfo/US');
    });
  });

  describe('getPublicHolidays', () => {
    it('should return public holidays successfully', async () => {
      const mockHolidays = [
        {
          date: '2024-01-01',
          localName: 'New Year\'s Day',
          name: 'New Year\'s Day',
          countryCode: 'US',
          fixed: true,
          global: true,
          counties: null,
          launchYear: null,
          types: ['Public'],
        },
      ];

      mockAxiosInstance.get.mockResolvedValueOnce({
        data: mockHolidays,
        status: 200,
      });

      const result = await service.getPublicHolidays(2024, 'US');

      expect(mockAxiosInstance.get).toHaveBeenCalledWith('/PublicHolidays/2024/US');
      expect(result).toEqual(mockHolidays);
    });

    it('should throw error for invalid country code', async () => {
      await expect(service.getPublicHolidays(2024, 'USA')).rejects.toThrow(
        'Invalid country code. Must be 2-letter ISO code.'
      );
    });

    it('should throw error for invalid year (too low)', async () => {
      await expect(service.getPublicHolidays(1999, 'US')).rejects.toThrow(
        'Invalid year. Must be between 2000 and 2030.'
      );
    });

    it('should throw error for invalid year (too high)', async () => {
      await expect(service.getPublicHolidays(2031, 'US')).rejects.toThrow(
        'Invalid year. Must be between 2000 and 2030.'
      );
    });

    it('should convert country code to uppercase', async () => {
      mockAxiosInstance.get.mockResolvedValueOnce({
        data: [],
        status: 200,
      });

      await service.getPublicHolidays(2024, 'us');

      expect(mockAxiosInstance.get).toHaveBeenCalledWith('/PublicHolidays/2024/US');
    });

    it('should handle network errors with retry logic', async () => {
      const networkError = new Error('Network timeout');
      mockAxiosInstance.get
        .mockRejectedValueOnce(networkError)
        .mockRejectedValueOnce(networkError)
        .mockResolvedValueOnce({
          data: [],
          status: 200,
        });

      const result = await service.getPublicHolidays(2024, 'US');

      expect(mockAxiosInstance.get).toHaveBeenCalledTimes(3);
      expect(result).toEqual([]);
    });
  });

  describe('error handling', () => {
    it('should create DateNagerApiError with correct properties', () => {
      const originalError = new Error('Original error');
      const apiError = new DateNagerApiError('API failed', 500, originalError);

      expect(apiError.name).toBe('DateNagerApiError');
      expect(apiError.message).toBe('API failed');
      expect(apiError.statusCode).toBe(500);
      expect(apiError.originalError).toBe(originalError);
    });

    it('should handle timeout errors correctly', async () => {
      const timeoutError = new Error('timeout of 5000ms exceeded');
      timeoutError.name = 'ECONNABORTED';
      mockAxiosInstance.get.mockRejectedValue(timeoutError);

      await expect(service.getAvailableCountries()).rejects.toThrow(DateNagerApiError);
    });

    it('should handle network errors with proper retry logic', async () => {
      const networkError = new Error('Network Error');
      networkError.name = 'ENOTFOUND';
      
      mockAxiosInstance.get
        .mockRejectedValueOnce(networkError)
        .mockRejectedValueOnce(networkError)
        .mockResolvedValueOnce({ data: [], status: 200 });

      const result = await service.getAvailableCountries();
      
      expect(mockAxiosInstance.get).toHaveBeenCalledTimes(3);
      expect(result).toEqual([]);
    });

    it('should handle malformed API responses', async () => {
      mockAxiosInstance.get.mockResolvedValue({
        data: null,
        status: 200,
      });

      const result = await service.getAvailableCountries();
      expect(result).toBeNull();
    });

    it('should handle rate limiting errors', async () => {
      const rateLimitError = {
        response: { status: 429, statusText: 'Too Many Requests' },
        config: { url: '/AvailableCountries' },
      };
      mockAxiosInstance.get.mockRejectedValue(rateLimitError);

      await expect(service.getAvailableCountries()).rejects.toThrow(
        'Date Nager API client error: 429 Too Many Requests'
      );
    });

    it('should handle server errors with retry logic', async () => {
      const serverError = {
        response: { status: 500, statusText: 'Internal Server Error' },
        config: { url: '/AvailableCountries' },
      };
      
      mockAxiosInstance.get
        .mockRejectedValueOnce(serverError)
        .mockRejectedValueOnce(serverError)
        .mockRejectedValueOnce(serverError);

      await expect(service.getAvailableCountries()).rejects.toThrow(
        'Date Nager API getAvailableCountries failed after 3 attempts'
      );
      expect(mockAxiosInstance.get).toHaveBeenCalledTimes(3);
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

  describe('performance and reliability', () => {
    it('should handle concurrent requests efficiently', async () => {
      const mockResponse = { data: [{ countryCode: 'US', name: 'United States' }], status: 200 };
      mockAxiosInstance.get.mockResolvedValue(mockResponse);

      const promises = Array.from({ length: 10 }, () => service.getAvailableCountries());
      const results = await Promise.all(promises);

      expect(results).toHaveLength(10);
      results.forEach(result => {
        expect(result).toEqual([{ countryCode: 'US', name: 'United States' }]);
      });
    });

    it('should respect timeout configuration', async () => {
      // Simulate a request that takes longer than timeout
      const timeoutPromise = new Promise((_, reject) => {
        setTimeout(() => reject(new Error('timeout of 5000ms exceeded')), 100);
      });
      
      mockAxiosInstance.get.mockImplementation(() => timeoutPromise);

      await expect(service.getAvailableCountries()).rejects.toThrow();
    });

    it('should handle large response payloads', async () => {
      const largeCountryList = Array.from({ length: 1000 }, (_, i) => ({
        countryCode: `C${i.toString().padStart(2, '0')}`,
        name: `Country ${i}`,
      }));

      mockAxiosInstance.get.mockResolvedValue({
        data: largeCountryList,
        status: 200,
      });

      const result = await service.getAvailableCountries();
      expect(result).toHaveLength(1000);
    });

    it('should handle empty responses gracefully', async () => {
      mockAxiosInstance.get.mockResolvedValue({
        data: [],
        status: 200,
      });

      const result = await service.getAvailableCountries();
      expect(result).toEqual([]);
    });
  });

  describe('edge cases and boundary conditions', () => {
    it('should handle special characters in country codes', async () => {
      mockAxiosInstance.get.mockResolvedValue({
        data: [],
        status: 200,
      });

      // Should still make the request even with unusual input
      await service.getCountryInfo('XX');
      expect(mockAxiosInstance.get).toHaveBeenCalledWith('/CountryInfo/XX');
    });

    it('should handle boundary years correctly', async () => {
      mockAxiosInstance.get.mockResolvedValue({
        data: [],
        status: 200,
      });

      // Test boundary years
      await service.getPublicHolidays(2000, 'US');
      await service.getPublicHolidays(2030, 'US');

      expect(mockAxiosInstance.get).toHaveBeenCalledWith('/PublicHolidays/2000/US');
      expect(mockAxiosInstance.get).toHaveBeenCalledWith('/PublicHolidays/2030/US');
    });

    it('should handle API response with missing fields', async () => {
      const incompleteHoliday = {
        date: '2024-01-01',
        name: 'New Year',
        // Missing other required fields
      };

      mockAxiosInstance.get.mockResolvedValue({
        data: [incompleteHoliday],
        status: 200,
      });

      const result = await service.getPublicHolidays(2024, 'US');
      expect(result).toEqual([incompleteHoliday]);
    });

    it('should handle unexpected response structure', async () => {
      mockAxiosInstance.get.mockResolvedValue({
        data: { unexpected: 'structure' },
        status: 200,
      });

      const result = await service.getAvailableCountries();
      expect(result).toEqual({ unexpected: 'structure' });
    });
  });
});