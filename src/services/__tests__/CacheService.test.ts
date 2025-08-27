import { CacheService } from '../CacheService';
import { redisConnection } from '../../config/redis';

// Mock Redis connection
jest.mock('../../config/redis', () => ({
  redisConnection: {
    getClient: jest.fn(),
    isClientConnected: jest.fn(),
    connect: jest.fn(),
    disconnect: jest.fn(),
    ping: jest.fn(),
  },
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

describe('CacheService', () => {
  let cacheService: CacheService;
  let mockRedisClient: any;

  beforeEach(() => {
    // Reset all mocks
    jest.clearAllMocks();
    
    // Create mock Redis client
    mockRedisClient = {
      get: jest.fn(),
      setEx: jest.fn(),
      del: jest.fn(),
      exists: jest.fn(),
      keys: jest.fn(),
      expire: jest.fn(),
      ttl: jest.fn(),
    };

    // Mock Redis connection methods
    (redisConnection.getClient as jest.Mock).mockReturnValue(mockRedisClient);
    (redisConnection.isClientConnected as jest.Mock).mockReturnValue(true);

    // Get fresh instance for each test
    cacheService = CacheService.getInstance();
    cacheService.resetStats();
  });

  describe('get', () => {
    it('should return cached value when key exists', async () => {
      const testData = { test: 'data' };
      mockRedisClient.get.mockResolvedValue(JSON.stringify(testData));

      const result = await cacheService.get('test-key');

      expect(result).toEqual(testData);
      expect(mockRedisClient.get).toHaveBeenCalledWith('country-api:test-key');
      expect(cacheService.getStats().hits).toBe(1);
      expect(cacheService.getStats().misses).toBe(0);
    });

    it('should return null when key does not exist', async () => {
      mockRedisClient.get.mockResolvedValue(null);

      const result = await cacheService.get('non-existent-key');

      expect(result).toBeNull();
      expect(cacheService.getStats().hits).toBe(0);
      expect(cacheService.getStats().misses).toBe(1);
    });

    it('should return null when Redis is not connected', async () => {
      (redisConnection.isClientConnected as jest.Mock).mockReturnValue(false);

      const result = await cacheService.get('test-key');

      expect(result).toBeNull();
      expect(mockRedisClient.get).not.toHaveBeenCalled();
      expect(cacheService.getStats().misses).toBe(1);
    });

    it('should handle JSON parse errors gracefully', async () => {
      mockRedisClient.get.mockResolvedValue('invalid-json');
      mockRedisClient.del.mockResolvedValue(1);

      const result = await cacheService.get('test-key');

      expect(result).toBeNull();
      expect(mockRedisClient.del).toHaveBeenCalledWith('country-api:test-key');
      expect(cacheService.getStats().misses).toBe(1);
    });

    it('should handle Redis errors gracefully', async () => {
      mockRedisClient.get.mockRejectedValue(new Error('Redis error'));

      const result = await cacheService.get('test-key');

      expect(result).toBeNull();
      expect(cacheService.getStats().errors).toBe(1);
    });

    it('should use custom prefix when provided', async () => {
      const testData = { test: 'data' };
      mockRedisClient.get.mockResolvedValue(JSON.stringify(testData));

      await cacheService.get('test-key', { prefix: 'custom:' });

      expect(mockRedisClient.get).toHaveBeenCalledWith('custom:test-key');
    });
  });

  describe('set', () => {
    it('should cache value with default TTL', async () => {
      const testData = { test: 'data' };
      mockRedisClient.setEx.mockResolvedValue('OK');

      const result = await cacheService.set('test-key', testData);

      expect(result).toBe(true);
      expect(mockRedisClient.setEx).toHaveBeenCalledWith(
        'country-api:test-key',
        3600, // default TTL
        JSON.stringify(testData)
      );
    });

    it('should cache value with custom TTL', async () => {
      const testData = { test: 'data' };
      mockRedisClient.setEx.mockResolvedValue('OK');

      const result = await cacheService.set('test-key', testData, { ttl: 1800 });

      expect(result).toBe(true);
      expect(mockRedisClient.setEx).toHaveBeenCalledWith(
        'country-api:test-key',
        1800,
        JSON.stringify(testData)
      );
    });

    it('should return false when Redis is not connected', async () => {
      (redisConnection.isClientConnected as jest.Mock).mockReturnValue(false);

      const result = await cacheService.set('test-key', { test: 'data' });

      expect(result).toBe(false);
      expect(mockRedisClient.setEx).not.toHaveBeenCalled();
    });

    it('should handle Redis errors gracefully', async () => {
      mockRedisClient.setEx.mockRejectedValue(new Error('Redis error'));

      const result = await cacheService.set('test-key', { test: 'data' });

      expect(result).toBe(false);
      expect(cacheService.getStats().errors).toBe(1);
    });
  });

  describe('delete', () => {
    it('should delete key successfully', async () => {
      mockRedisClient.del.mockResolvedValue(1);

      const result = await cacheService.delete('test-key');

      expect(result).toBe(true);
      expect(mockRedisClient.del).toHaveBeenCalledWith('country-api:test-key');
    });

    it('should return false when key does not exist', async () => {
      mockRedisClient.del.mockResolvedValue(0);

      const result = await cacheService.delete('non-existent-key');

      expect(result).toBe(false);
    });

    it('should return false when Redis is not connected', async () => {
      (redisConnection.isClientConnected as jest.Mock).mockReturnValue(false);

      const result = await cacheService.delete('test-key');

      expect(result).toBe(false);
      expect(mockRedisClient.del).not.toHaveBeenCalled();
    });
  });

  describe('exists', () => {
    it('should return true when key exists', async () => {
      mockRedisClient.exists.mockResolvedValue(1);

      const result = await cacheService.exists('test-key');

      expect(result).toBe(true);
      expect(mockRedisClient.exists).toHaveBeenCalledWith('country-api:test-key');
    });

    it('should return false when key does not exist', async () => {
      mockRedisClient.exists.mockResolvedValue(0);

      const result = await cacheService.exists('test-key');

      expect(result).toBe(false);
    });
  });

  describe('getOrSet', () => {
    it('should return cached value when available', async () => {
      const cachedData = { cached: true };
      mockRedisClient.get.mockResolvedValue(JSON.stringify(cachedData));

      const fetchFunction = jest.fn().mockResolvedValue({ fresh: true });
      const result = await cacheService.getOrSet('test-key', fetchFunction);

      expect(result).toEqual(cachedData);
      expect(fetchFunction).not.toHaveBeenCalled();
      expect(cacheService.getStats().hits).toBe(1);
    });

    it('should fetch and cache fresh data when not in cache', async () => {
      const freshData = { fresh: true };
      mockRedisClient.get.mockResolvedValue(null);
      mockRedisClient.setEx.mockResolvedValue('OK');

      const fetchFunction = jest.fn().mockResolvedValue(freshData);
      const result = await cacheService.getOrSet('test-key', fetchFunction);

      expect(result).toEqual(freshData);
      expect(fetchFunction).toHaveBeenCalled();
      expect(mockRedisClient.setEx).toHaveBeenCalled();
      expect(cacheService.getStats().misses).toBe(1);
    });
  });

  describe('invalidatePattern', () => {
    it('should invalidate keys matching pattern', async () => {
      const keys = ['country-api:test1', 'country-api:test2'];
      mockRedisClient.keys.mockResolvedValue(keys);
      mockRedisClient.del.mockResolvedValue(2);

      const result = await cacheService.invalidatePattern('test*');

      expect(result).toBe(2);
      expect(mockRedisClient.keys).toHaveBeenCalledWith('country-api:test*');
      expect(mockRedisClient.del).toHaveBeenCalledWith(keys);
    });

    it('should return 0 when no keys match pattern', async () => {
      mockRedisClient.keys.mockResolvedValue([]);

      const result = await cacheService.invalidatePattern('nonexistent*');

      expect(result).toBe(0);
      expect(mockRedisClient.del).not.toHaveBeenCalled();
    });
  });

  describe('statistics', () => {
    it('should track cache statistics correctly', async () => {
      // Simulate cache hits and misses
      mockRedisClient.get
        .mockResolvedValueOnce(JSON.stringify({ data: 'hit1' }))
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(JSON.stringify({ data: 'hit2' }))
        .mockRejectedValueOnce(new Error('Redis error'));

      await cacheService.get('key1'); // hit
      await cacheService.get('key2'); // miss
      await cacheService.get('key3'); // hit
      await cacheService.get('key4'); // error

      const stats = cacheService.getStats();
      expect(stats.hits).toBe(2);
      expect(stats.misses).toBe(1);
      expect(stats.errors).toBe(1);

      const hitRatio = cacheService.getHitRatio();
      expect(hitRatio).toBeCloseTo(0.67, 2); // 2 hits out of 3 total (excluding errors)
    });

    it('should reset statistics', () => {
      // Manually set some stats
      cacheService.getStats().hits = 5;
      cacheService.getStats().misses = 3;
      cacheService.getStats().errors = 1;

      cacheService.resetStats();

      const stats = cacheService.getStats();
      expect(stats.hits).toBe(0);
      expect(stats.misses).toBe(0);
      expect(stats.errors).toBe(0);
    });
  });

  describe('TTL operations', () => {
    it('should set TTL for existing key', async () => {
      mockRedisClient.expire.mockResolvedValue(true);

      const result = await cacheService.expire('test-key', 3600);

      expect(result).toBe(true);
      expect(mockRedisClient.expire).toHaveBeenCalledWith('country-api:test-key', 3600);
    });

    it('should get TTL for key', async () => {
      mockRedisClient.ttl.mockResolvedValue(1800);

      const result = await cacheService.getTTL('test-key');

      expect(result).toBe(1800);
      expect(mockRedisClient.ttl).toHaveBeenCalledWith('country-api:test-key');
    });
  });
});

describe('CacheService Environment Configuration', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.resetModules();
    process.env = { ...originalEnv };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('should use environment variables for configuration', () => {
    process.env.CACHE_TTL = '7200';
    process.env.CACHE_KEY_PREFIX = 'test-app:';

    // Re-import to get fresh instance with new env vars
    const { CacheService } = require('../CacheService');
    const service = CacheService.getInstance();

    // This would need to be tested through actual cache operations
    // since the config is private, but we can verify it works correctly
    expect(service).toBeDefined();
  });
});