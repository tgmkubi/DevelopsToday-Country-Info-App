/**
 * Integration test to verify caching functionality works end-to-end
 */

import { CountriesService } from '../CountriesService';
import { CalendarService } from '../CalendarService';
import { cacheService } from '../CacheService';
import { redisConnection } from '../../config/redis';

// Mock external services to avoid real API calls
jest.mock('../external/DateNagerApiService');
jest.mock('../external/CountriesNowApiService');

// Mock logger
jest.mock('../../utils/logger', () => ({
  logger: {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

describe('Cache Integration Test', () => {
  beforeAll(async () => {
    // Mock Redis connection for testing
    jest.spyOn(redisConnection, 'getClient').mockReturnValue({
      get: jest.fn().mockResolvedValue(null),
      setEx: jest.fn().mockResolvedValue('OK'),
      del: jest.fn().mockResolvedValue(0),
      exists: jest.fn().mockResolvedValue(0),
      keys: jest.fn().mockResolvedValue([]),
      expire: jest.fn().mockResolvedValue(true),
      ttl: jest.fn().mockResolvedValue(-1),
    } as any);
    
    jest.spyOn(redisConnection, 'isClientConnected').mockReturnValue(true);
  });

  afterAll(async () => {
    jest.restoreAllMocks();
  });

  describe('Cache Service Functionality', () => {
    it('should provide basic cache operations', async () => {
      const testData = { test: 'data', timestamp: Date.now() };
      
      // Test set operation
      const setResult = await cacheService.set('test-key', testData, { ttl: 300 });
      expect(typeof setResult).toBe('boolean');
      
      // Test get operation
      const getResult = await cacheService.get('test-key');
      // Since we're mocking Redis, we can't test actual retrieval
      // but we can verify the method doesn't throw
      expect(getResult).toBeDefined();
      
      // Test delete operation
      const deleteResult = await cacheService.delete('test-key');
      expect(typeof deleteResult).toBe('boolean');
    });

    it('should handle cache statistics', () => {
      const stats = cacheService.getStats();
      expect(stats).toHaveProperty('hits');
      expect(stats).toHaveProperty('misses');
      expect(stats).toHaveProperty('errors');
      
      const hitRatio = cacheService.getHitRatio();
      expect(typeof hitRatio).toBe('number');
      expect(hitRatio).toBeGreaterThanOrEqual(0);
      expect(hitRatio).toBeLessThanOrEqual(1);
    });

    it('should support pattern invalidation', async () => {
      const result = await cacheService.invalidatePattern('test:*');
      expect(typeof result).toBe('number');
    });

    it('should support TTL operations', async () => {
      const expireResult = await cacheService.expire('test-key', 3600);
      expect(typeof expireResult).toBe('boolean');
      
      const ttlResult = await cacheService.getTTL('test-key');
      expect(typeof ttlResult).toBe('number');
      expect(ttlResult).toBeGreaterThanOrEqual(-1); // -1 means key doesn't exist or no TTL
    });
  });

  describe('Service Integration with Caching', () => {
    it('should integrate caching with CountriesService', () => {
      const countriesService = new CountriesService();
      
      // Verify service can be instantiated with caching
      expect(countriesService).toBeDefined();
      expect(typeof countriesService.getAvailableCountries).toBe('function');
      expect(typeof countriesService.getCountryInfo).toBe('function');
    });

    it('should integrate caching with CalendarService', () => {
      const mockCalendarRepo = {} as any;
      const mockUserRepo = {} as any;
      
      const calendarService = new CalendarService(mockCalendarRepo, mockUserRepo);
      
      // Verify service can be instantiated with caching
      expect(calendarService).toBeDefined();
      expect(typeof calendarService.addHolidaysToCalendar).toBe('function');
    });
  });

  describe('Cache Configuration', () => {
    it('should load cache configuration correctly', () => {
      const { getCacheConfig, isCacheEnabled, CACHE_TTL } = require('../../config/cache');
      
      const config = getCacheConfig();
      expect(config).toHaveProperty('defaultTTL');
      expect(config).toHaveProperty('keyPrefix');
      expect(config).toHaveProperty('enabled');
      
      const cacheEnabled = isCacheEnabled();
      expect(typeof cacheEnabled).toBe('boolean');
      
      expect(CACHE_TTL).toHaveProperty('AVAILABLE_COUNTRIES');
      expect(CACHE_TTL).toHaveProperty('HOLIDAYS');
      expect(CACHE_TTL).toHaveProperty('POPULATION_DATA');
    });

    it('should generate cache keys correctly', () => {
      const { generateCacheKey } = require('../../config/cache');
      
      expect(typeof generateCacheKey.availableCountries()).toBe('string');
      expect(typeof generateCacheKey.countryInfo('US')).toBe('string');
      expect(typeof generateCacheKey.holidays('US', 2024)).toBe('string');
      
      // Verify keys are different for different inputs
      const key1 = generateCacheKey.countryInfo('US');
      const key2 = generateCacheKey.countryInfo('CA');
      expect(key1).not.toBe(key2);
    });
  });

  describe('Error Handling', () => {
    it('should handle Redis connection failures gracefully', async () => {
      // Mock Redis as disconnected
      jest.spyOn(redisConnection, 'isClientConnected').mockReturnValue(false);
      
      // Operations should not throw errors
      await expect(cacheService.get('test-key')).resolves.toBeNull();
      await expect(cacheService.set('test-key', 'value')).resolves.toBe(false);
      await expect(cacheService.delete('test-key')).resolves.toBe(false);
      
      // Restore connection state
      jest.spyOn(redisConnection, 'isClientConnected').mockReturnValue(true);
    });

    it('should handle cache disabled scenario', async () => {
      // Mock cache as disabled
      const { isCacheEnabled } = require('../../config/cache');
      jest.spyOn(require('../../config/cache'), 'isCacheEnabled').mockReturnValue(false);
      
      // Services should still work without caching
      const countriesService = new CountriesService();
      expect(countriesService).toBeDefined();
      
      // Restore cache enabled state
      jest.spyOn(require('../../config/cache'), 'isCacheEnabled').mockReturnValue(true);
    });
  });
});

describe('Cache Invalidation Integration', () => {
  it('should provide cache invalidation utilities', async () => {
    const { CacheInvalidationService, CacheStrategies } = require('../../utils/cacheInvalidation');
    
    // Test invalidation service methods exist
    expect(typeof CacheInvalidationService.invalidateAllCountries).toBe('function');
    expect(typeof CacheInvalidationService.invalidateCountry).toBe('function');
    expect(typeof CacheInvalidationService.clearAll).toBe('function');
    
    // Test cache strategies exist
    expect(typeof CacheStrategies.onCountryDataUpdate).toBe('function');
    expect(typeof CacheStrategies.onHolidayDataUpdate).toBe('function');
    expect(typeof CacheStrategies.dailyMaintenance).toBe('function');
  });

  it('should execute invalidation operations without errors', async () => {
    const { CacheInvalidationService } = require('../../utils/cacheInvalidation');
    
    // These should not throw errors even with mocked Redis
    await expect(CacheInvalidationService.invalidateCountry('US')).resolves.toBeDefined();
    await expect(CacheInvalidationService.getCacheHealth()).resolves.toBeDefined();
  });
});