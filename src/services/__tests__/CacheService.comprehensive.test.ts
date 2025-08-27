import { CacheService, cacheService } from '../CacheService';
import { redisConnection } from '../../config/redis';

// Mock Redis connection
jest.mock('../../config/redis', () => ({
  redisConnection: {
    getClient: jest.fn(),
    isClientConnected: jest.fn(),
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
  let mockRedisClient: any;
  let service: CacheService;

  beforeEach(() => {
    // Create mock Redis client
    mockRedisClient = {
      get: jest.fn(),
      set: jest.fn(),
      setEx: jest.fn(),
      del: jest.fn(),
      exists: jest.fn(),
      keys: jest.fn(),
      expire: jest.fn(),
      ttl: jest.fn(),
    };

    // Mock Redis connection
    (redisConnection.getClient as jest.Mock).mockReturnValue(mockRedisClient);
    (redisConnection.isClientConnected as jest.Mock).mockReturnValue(true);

    // Get service instance and reset stats
    service = CacheService.getInstance();
    service.resetStats();

    // Reset all mocks
    jest.clearAllMocks();
  });

  describe('singleton pattern', () => {
    it('should return the same instance', () => {
      const instance1 = CacheService.getInstance();
      const instance2 = CacheService.getInstance();
      
      expect(instance1).toBe(instance2);
      expect(instance1).toBe(cacheService);
    });
  });

  describe('get method', () => {
    it('should return cached value when key exists', async () => {
      const testData = { test: 'data' };
      mockRedisClient.get.mockResolvedValue(JSON.stringify(testData));

      const result = await service.get('test-key');

      expect(result).toEqual(testData);
      expect(mockRedisClient.get).toHaveBeenCalledWith('country-api:test-key');
      expect(service.getStats().hits).toBe(1);
      expect(service.getStats().misses).toBe(0);
    });

    it('should return null when key does not exist', async () => {
      mockRedisClient.get.mockResolvedValue(null);

      const result = await service.get('non-existent-key');

      expect(result).toBeNull();
      expect(service.getStats().hits).toBe(0);
      expect(service.getStats().misses).toBe(1);
    });

    it('should handle JSON parse errors gracefully', async () => {
      mockRedisClient.get.mockResolvedValue('invalid-json');
      mockRedisClient.del.mockResolvedValue(1);

      const result = await service.get('corrupted-key');

      expect(result).toBeNull();
      expect(mockRedisClient.del).toHaveBeenCalledWith('country-api:corrupted-key');
      expect(service.getStats().misses).toBe(1);
    });

    it('should return null when Redis client is not available', async () => {
      (redisConnection.isClientConnected as jest.Mock).mockReturnValue(false);

      const result = await service.get('test-key');

      expect(result).toBeNull();
      expect(mockRedisClient.get).not.toHaveBeenCalled();
      expect(service.getStats().misses).toBe(1);
    });

    it('should handle Redis errors gracefully', async () => {
      const redisError = new Error('Redis connection failed');
      mockRedisClient.get.mockRejectedValue(redisError);

      const result = await service.get('test-key');

      expect(result).toBeNull();
      expect(service.getStats().errors).toBe(1);
    });

    it('should use custom prefix when provided', async () => {
      mockRedisClient.get.mockResolvedValue('"test-value"');

      await service.get('test-key', { prefix: 'custom:' });

      expect(mockRedisClient.get).toHaveBeenCalledWith('custom:test-key');
    });

    it('should handle complex data types', async () => {
      const complexData = {
        array: [1, 2, 3],
        nested: { object: true },
        date: '2024-01-01T00:00:00Z',
        number: 42,
        boolean: true,
        null: null,
      };
      mockRedisClient.get.mockResolvedValue(JSON.stringify(complexData));

      const result = await service.get('complex-key');

      expect(result).toEqual(complexData);
    });
  });

  describe('set method', () => {
    it('should set value with default TTL', async () => {
      const testData = { test: 'data' };
      mockRedisClient.setEx.mockResolvedValue('OK');

      const result = await service.set('test-key', testData);

      expect(result).toBe(true);
      expect(mockRedisClient.setEx).toHaveBeenCalledWith(
        'country-api:test-key',
        3600, // default TTL
        JSON.stringify(testData)
      );
    });

    it('should set value with custom TTL', async () => {
      const testData = { test: 'data' };
      mockRedisClient.setEx.mockResolvedValue('OK');

      const result = await service.set('test-key', testData, { ttl: 1800 });

      expect(result).toBe(true);
      expect(mockRedisClient.setEx).toHaveBeenCalledWith(
        'country-api:test-key',
        1800,
        JSON.stringify(testData)
      );
    });

    it('should return false when Redis client is not available', async () => {
      (redisConnection.isClientConnected as jest.Mock).mockReturnValue(false);

      const result = await service.set('test-key', 'test-value');

      expect(result).toBe(false);
      expect(mockRedisClient.setEx).not.toHaveBeenCalled();
    });

    it('should handle Redis errors gracefully', async () => {
      const redisError = new Error('Redis write failed');
      mockRedisClient.setEx.mockRejectedValue(redisError);

      const result = await service.set('test-key', 'test-value');

      expect(result).toBe(false);
      expect(service.getStats().errors).toBe(1);
    });

    it('should use custom prefix when provided', async () => {
      mockRedisClient.setEx.mockResolvedValue('OK');

      await service.set('test-key', 'test-value', { prefix: 'custom:' });

      expect(mockRedisClient.setEx).toHaveBeenCalledWith(
        'custom:test-key',
        3600,
        '"test-value"'
      );
    });

    it('should serialize different data types correctly', async () => {
      mockRedisClient.setEx.mockResolvedValue('OK');

      const testCases = [
        { value: 'string', expected: '"string"' },
        { value: 42, expected: '42' },
        { value: true, expected: 'true' },
        { value: null, expected: 'null' },
        { value: { object: true }, expected: '{"object":true}' },
        { value: [1, 2, 3], expected: '[1,2,3]' },
      ];

      for (const testCase of testCases) {
        await service.set('test-key', testCase.value);
        expect(mockRedisClient.setEx).toHaveBeenCalledWith(
          'country-api:test-key',
          3600,
          testCase.expected
        );
      }
    });
  });

  describe('delete method', () => {
    it('should delete existing key', async () => {
      mockRedisClient.del.mockResolvedValue(1);

      const result = await service.delete('test-key');

      expect(result).toBe(true);
      expect(mockRedisClient.del).toHaveBeenCalledWith('country-api:test-key');
    });

    it('should return false when key does not exist', async () => {
      mockRedisClient.del.mockResolvedValue(0);

      const result = await service.delete('non-existent-key');

      expect(result).toBe(false);
    });

    it('should return false when Redis client is not available', async () => {
      (redisConnection.isClientConnected as jest.Mock).mockReturnValue(false);

      const result = await service.delete('test-key');

      expect(result).toBe(false);
      expect(mockRedisClient.del).not.toHaveBeenCalled();
    });

    it('should handle Redis errors gracefully', async () => {
      const redisError = new Error('Redis delete failed');
      mockRedisClient.del.mockRejectedValue(redisError);

      const result = await service.delete('test-key');

      expect(result).toBe(false);
      expect(service.getStats().errors).toBe(1);
    });
  });

  describe('exists method', () => {
    it('should return true when key exists', async () => {
      mockRedisClient.exists.mockResolvedValue(1);

      const result = await service.exists('test-key');

      expect(result).toBe(true);
      expect(mockRedisClient.exists).toHaveBeenCalledWith('country-api:test-key');
    });

    it('should return false when key does not exist', async () => {
      mockRedisClient.exists.mockResolvedValue(0);

      const result = await service.exists('non-existent-key');

      expect(result).toBe(false);
    });

    it('should return false when Redis client is not available', async () => {
      (redisConnection.isClientConnected as jest.Mock).mockReturnValue(false);

      const result = await service.exists('test-key');

      expect(result).toBe(false);
      expect(mockRedisClient.exists).not.toHaveBeenCalled();
    });

    it('should handle Redis errors gracefully', async () => {
      const redisError = new Error('Redis exists failed');
      mockRedisClient.exists.mockRejectedValue(redisError);

      const result = await service.exists('test-key');

      expect(result).toBe(false);
      expect(service.getStats().errors).toBe(1);
    });
  });

  describe('getOrSet method', () => {
    it('should return cached value when available', async () => {
      const cachedData = { cached: true };
      mockRedisClient.get.mockResolvedValue(JSON.stringify(cachedData));

      const fetchFunction = jest.fn().mockResolvedValue({ fresh: true });
      const result = await service.getOrSet('test-key', fetchFunction);

      expect(result).toEqual(cachedData);
      expect(fetchFunction).not.toHaveBeenCalled();
      expect(service.getStats().hits).toBe(1);
    });

    it('should fetch and cache fresh data when not in cache', async () => {
      const freshData = { fresh: true };
      mockRedisClient.get.mockResolvedValue(null);
      mockRedisClient.setEx.mockResolvedValue('OK');

      const fetchFunction = jest.fn().mockResolvedValue(freshData);
      const result = await service.getOrSet('test-key', fetchFunction);

      expect(result).toEqual(freshData);
      expect(fetchFunction).toHaveBeenCalledTimes(1);
      expect(mockRedisClient.setEx).toHaveBeenCalledWith(
        'country-api:test-key',
        3600,
        JSON.stringify(freshData)
      );
      expect(service.getStats().misses).toBe(1);
    });

    it('should handle fetch function errors', async () => {
      mockRedisClient.get.mockResolvedValue(null);
      const fetchError = new Error('Fetch failed');
      const fetchFunction = jest.fn().mockRejectedValue(fetchError);

      await expect(service.getOrSet('test-key', fetchFunction)).rejects.toThrow(fetchError);
      expect(service.getStats().misses).toBe(1);
    });

    it('should not block on cache set failures', async () => {
      const freshData = { fresh: true };
      mockRedisClient.get.mockResolvedValue(null);
      mockRedisClient.setEx.mockRejectedValue(new Error('Cache set failed'));

      const fetchFunction = jest.fn().mockResolvedValue(freshData);
      const result = await service.getOrSet('test-key', fetchFunction);

      expect(result).toEqual(freshData);
      expect(fetchFunction).toHaveBeenCalledTimes(1);
    });
  });

  describe('invalidatePattern method', () => {
    it('should invalidate keys matching pattern', async () => {
      const matchingKeys = ['country-api:user:123', 'country-api:user:456'];
      mockRedisClient.keys.mockResolvedValue(matchingKeys);
      mockRedisClient.del.mockResolvedValue(2);

      const result = await service.invalidatePattern('user:*');

      expect(result).toBe(2);
      expect(mockRedisClient.keys).toHaveBeenCalledWith('country-api:user:*');
      expect(mockRedisClient.del).toHaveBeenCalledWith(matchingKeys);
    });

    it('should return 0 when no keys match pattern', async () => {
      mockRedisClient.keys.mockResolvedValue([]);

      const result = await service.invalidatePattern('nonexistent:*');

      expect(result).toBe(0);
      expect(mockRedisClient.del).not.toHaveBeenCalled();
    });

    it('should return 0 when Redis client is not available', async () => {
      (redisConnection.isClientConnected as jest.Mock).mockReturnValue(false);

      const result = await service.invalidatePattern('test:*');

      expect(result).toBe(0);
      expect(mockRedisClient.keys).not.toHaveBeenCalled();
    });

    it('should handle Redis errors gracefully', async () => {
      const redisError = new Error('Redis keys failed');
      mockRedisClient.keys.mockRejectedValue(redisError);

      const result = await service.invalidatePattern('test:*');

      expect(result).toBe(0);
      expect(service.getStats().errors).toBe(1);
    });
  });

  describe('clear method', () => {
    it('should clear all cache entries', async () => {
      const allKeys = ['country-api:key1', 'country-api:key2', 'country-api:key3'];
      mockRedisClient.keys.mockResolvedValue(allKeys);
      mockRedisClient.del.mockResolvedValue(3);

      const result = await service.clear();

      expect(result).toBe(3);
      expect(mockRedisClient.keys).toHaveBeenCalledWith('country-api:*');
      expect(mockRedisClient.del).toHaveBeenCalledWith(allKeys);
    });
  });

  describe('statistics methods', () => {
    it('should track cache statistics correctly', async () => {
      // Generate some cache hits and misses
      mockRedisClient.get
        .mockResolvedValueOnce('"hit1"')
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce('"hit2"')
        .mockRejectedValueOnce(new Error('Redis error'));

      await service.get('key1'); // hit
      await service.get('key2'); // miss
      await service.get('key3'); // hit
      await service.get('key4'); // error

      const stats = service.getStats();
      expect(stats.hits).toBe(2);
      expect(stats.misses).toBe(1);
      expect(stats.errors).toBe(1);
    });

    it('should calculate hit ratio correctly', async () => {
      mockRedisClient.get
        .mockResolvedValueOnce('"hit"')
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce('"hit"')
        .mockResolvedValueOnce(null);

      await service.get('key1'); // hit
      await service.get('key2'); // miss
      await service.get('key3'); // hit
      await service.get('key4'); // miss

      expect(service.getHitRatio()).toBe(0.5); // 2 hits out of 4 total
    });

    it('should return 0 hit ratio when no operations', () => {
      service.resetStats();
      expect(service.getHitRatio()).toBe(0);
    });

    it('should reset statistics correctly', () => {
      // Generate some stats
      service.getStats().hits = 5;
      service.getStats().misses = 3;
      service.getStats().errors = 1;

      service.resetStats();

      const stats = service.getStats();
      expect(stats.hits).toBe(0);
      expect(stats.misses).toBe(0);
      expect(stats.errors).toBe(0);
    });
  });

  describe('expire method', () => {
    it('should set TTL for existing key', async () => {
      mockRedisClient.expire.mockResolvedValue(1);

      const result = await service.expire('test-key', 1800);

      expect(result).toBe(true);
      expect(mockRedisClient.expire).toHaveBeenCalledWith('country-api:test-key', 1800);
    });

    it('should return false when key does not exist', async () => {
      mockRedisClient.expire.mockResolvedValue(0);

      const result = await service.expire('non-existent-key', 1800);

      expect(result).toBe(false);
    });

    it('should return false when Redis client is not available', async () => {
      (redisConnection.isClientConnected as jest.Mock).mockReturnValue(false);

      const result = await service.expire('test-key', 1800);

      expect(result).toBe(false);
      expect(mockRedisClient.expire).not.toHaveBeenCalled();
    });

    it('should handle Redis errors gracefully', async () => {
      const redisError = new Error('Redis expire failed');
      mockRedisClient.expire.mockRejectedValue(redisError);

      const result = await service.expire('test-key', 1800);

      expect(result).toBe(false);
      expect(service.getStats().errors).toBe(1);
    });
  });

  describe('getTTL method', () => {
    it('should return TTL for existing key', async () => {
      mockRedisClient.ttl.mockResolvedValue(1800);

      const result = await service.getTTL('test-key');

      expect(result).toBe(1800);
      expect(mockRedisClient.ttl).toHaveBeenCalledWith('country-api:test-key');
    });

    it('should return -1 when Redis client is not available', async () => {
      (redisConnection.isClientConnected as jest.Mock).mockReturnValue(false);

      const result = await service.getTTL('test-key');

      expect(result).toBe(-1);
      expect(mockRedisClient.ttl).not.toHaveBeenCalled();
    });

    it('should handle Redis errors gracefully', async () => {
      const redisError = new Error('Redis TTL failed');
      mockRedisClient.ttl.mockRejectedValue(redisError);

      const result = await service.getTTL('test-key');

      expect(result).toBe(-1);
      expect(service.getStats().errors).toBe(1);
    });
  });

  describe('performance and reliability', () => {
    it('should handle concurrent operations efficiently', async () => {
      mockRedisClient.get.mockResolvedValue('"cached-value"');
      mockRedisClient.setEx.mockResolvedValue('OK');

      const promises = [
        service.get('key1'),
        service.set('key2', 'value2'),
        service.get('key3'),
        service.delete('key4'),
        service.exists('key5'),
      ];

      const results = await Promise.all(promises);

      expect(results[0]).toBe('cached-value');
      expect(results[1]).toBe(true);
      expect(results[2]).toBe('cached-value');
      // Results for delete and exists depend on mock setup
    });

    it('should handle large data objects', async () => {
      const largeObject = {
        data: Array.from({ length: 1000 }, (_, i) => ({
          id: i,
          name: `Item ${i}`,
          description: `Description for item ${i}`.repeat(10),
        })),
      };

      mockRedisClient.setEx.mockResolvedValue('OK');
      mockRedisClient.get.mockResolvedValue(JSON.stringify(largeObject));

      const setResult = await service.set('large-key', largeObject);
      const getResult = await service.get('large-key');

      expect(setResult).toBe(true);
      expect(getResult).toEqual(largeObject);
    });

    it('should handle Redis connection recovery', async () => {
      // Simulate connection failure then recovery
      (redisConnection.isClientConnected as jest.Mock)
        .mockReturnValueOnce(false)
        .mockReturnValueOnce(true);

      mockRedisClient.get.mockResolvedValue('"recovered-value"');

      const result1 = await service.get('test-key');
      const result2 = await service.get('test-key');

      expect(result1).toBeNull();
      expect(result2).toBe('recovered-value');
    });
  });

  describe('edge cases and boundary conditions', () => {
    it('should handle empty string keys', async () => {
      mockRedisClient.get.mockResolvedValue('"empty-key-value"');

      const result = await service.get('');

      expect(result).toBe('empty-key-value');
      expect(mockRedisClient.get).toHaveBeenCalledWith('country-api:');
    });

    it('should handle special characters in keys', async () => {
      const specialKey = 'key:with:colons/and/slashes@and@symbols';
      mockRedisClient.get.mockResolvedValue('"special-value"');

      const result = await service.get(specialKey);

      expect(result).toBe('special-value');
      expect(mockRedisClient.get).toHaveBeenCalledWith(`country-api:${specialKey}`);
    });

    it('should handle zero TTL by using default TTL', async () => {
      mockRedisClient.setEx.mockResolvedValue('OK');

      const result = await service.set('test-key', 'test-value', { ttl: 0 });

      expect(result).toBe(true);
      // Zero TTL falls back to default TTL (3600) due to || operator
      expect(mockRedisClient.setEx).toHaveBeenCalledWith(
        'country-api:test-key',
        3600,
        '"test-value"'
      );
    });

    it('should handle negative TTL values', async () => {
      mockRedisClient.setEx.mockResolvedValue('OK');

      const result = await service.set('test-key', 'test-value', { ttl: -1 });

      expect(result).toBe(true);
      expect(mockRedisClient.setEx).toHaveBeenCalledWith(
        'country-api:test-key',
        -1,
        '"test-value"'
      );
    });

    it('should handle undefined and null values', async () => {
      mockRedisClient.setEx.mockResolvedValue('OK');

      await service.set('null-key', null);
      await service.set('undefined-key', undefined);

      expect(mockRedisClient.setEx).toHaveBeenNthCalledWith(
        1,
        'country-api:null-key',
        3600,
        'null'
      );
      expect(mockRedisClient.setEx).toHaveBeenNthCalledWith(
        2,
        'country-api:undefined-key',
        3600,
        undefined
      );
    });
  });
});