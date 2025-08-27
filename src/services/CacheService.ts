import { redisConnection } from '../config/redis';
import { logger } from '../utils/logger';

export interface CacheOptions {
  ttl?: number; // Time to live in seconds
  prefix?: string; // Key prefix
}

export interface CacheStats {
  hits: number;
  misses: number;
  errors: number;
}

export class CacheService {
  private static instance: CacheService;
  private stats: CacheStats = { hits: 0, misses: 0, errors: 0 };
  private defaultTTL: number;
  private keyPrefix: string;

  private constructor() {
    this.defaultTTL = parseInt(process.env.CACHE_TTL || '3600', 10); // 1 hour default
    this.keyPrefix = process.env.CACHE_KEY_PREFIX || 'country-api:';
  }

  public static getInstance(): CacheService {
    if (!CacheService.instance) {
      CacheService.instance = new CacheService();
    }
    return CacheService.instance;
  }

  /**
   * Generate a cache key with prefix
   */
  private generateKey(key: string, prefix?: string): string {
    const finalPrefix = prefix || this.keyPrefix;
    return `${finalPrefix}${key}`;
  }

  /**
   * Get value from cache
   */
  async get<T>(key: string, options?: CacheOptions): Promise<T | null> {
    try {
      const client = redisConnection.getClient();
      if (!client || !redisConnection.isClientConnected()) {
        logger.debug('Redis client not available, cache miss');
        this.stats.misses++;
        return null;
      }

      const cacheKey = this.generateKey(key, options?.prefix);
      const value = await client.get(cacheKey);

      if (value === null) {
        logger.debug(`Cache miss for key: ${cacheKey}`);
        this.stats.misses++;
        return null;
      }

      logger.debug(`Cache hit for key: ${cacheKey}`);
      this.stats.hits++;

      try {
        return JSON.parse(value as string) as T;
      } catch (parseError) {
        logger.warn(
          `Failed to parse cached value for key ${cacheKey}:`,
          parseError
        );
        // Remove corrupted cache entry
        await this.delete(key, options);
        this.stats.misses++;
        return null;
      }
    } catch (error) {
      logger.error(`Cache get error for key ${key}:`, error);
      this.stats.errors++;
      return null;
    }
  }

  /**
   * Set value in cache
   */
  async set<T>(
    key: string,
    value: T,
    options?: CacheOptions
  ): Promise<boolean> {
    try {
      const client = redisConnection.getClient();
      if (!client || !redisConnection.isClientConnected()) {
        logger.debug('Redis client not available, skipping cache set');
        return false;
      }

      const cacheKey = this.generateKey(key, options?.prefix);
      const ttl = options?.ttl || this.defaultTTL;
      const serializedValue = JSON.stringify(value);

      await client.setEx(cacheKey, ttl, serializedValue);

      logger.debug(`Cache set for key: ${cacheKey}, TTL: ${ttl}s`);
      return true;
    } catch (error) {
      logger.error(`Cache set error for key ${key}:`, error);
      this.stats.errors++;
      return false;
    }
  }

  /**
   * Delete value from cache
   */
  async delete(key: string, options?: CacheOptions): Promise<boolean> {
    try {
      const client = redisConnection.getClient();
      if (!client || !redisConnection.isClientConnected()) {
        logger.debug('Redis client not available, skipping cache delete');
        return false;
      }

      const cacheKey = this.generateKey(key, options?.prefix);
      const result = await client.del(cacheKey);

      logger.debug(`Cache delete for key: ${cacheKey}, deleted: ${result > 0}`);
      return result > 0;
    } catch (error) {
      logger.error(`Cache delete error for key ${key}:`, error);
      this.stats.errors++;
      return false;
    }
  }

  /**
   * Check if key exists in cache
   */
  async exists(key: string, options?: CacheOptions): Promise<boolean> {
    try {
      const client = redisConnection.getClient();
      if (!client || !redisConnection.isClientConnected()) {
        return false;
      }

      const cacheKey = this.generateKey(key, options?.prefix);
      const result = await client.exists(cacheKey);

      return result === 1;
    } catch (error) {
      logger.error(`Cache exists error for key ${key}:`, error);
      this.stats.errors++;
      return false;
    }
  }

  /**
   * Get or set pattern - get from cache, or execute function and cache result
   */
  async getOrSet<T>(
    key: string,
    fetchFunction: () => Promise<T>,
    options?: CacheOptions
  ): Promise<T> {
    // Try to get from cache first
    const cachedValue = await this.get<T>(key, options);
    if (cachedValue !== null) {
      return cachedValue;
    }

    // Execute function to get fresh data
    const freshValue = await fetchFunction();

    // Cache the result (don't await to avoid blocking)
    this.set(key, freshValue, options).catch(error => {
      logger.warn(`Failed to cache value for key ${key}:`, error);
    });

    return freshValue;
  }

  /**
   * Invalidate cache by pattern
   */
  async invalidatePattern(
    pattern: string,
    options?: CacheOptions
  ): Promise<number> {
    try {
      const client = redisConnection.getClient();
      if (!client || !redisConnection.isClientConnected()) {
        logger.debug(
          'Redis client not available, skipping pattern invalidation'
        );
        return 0;
      }

      const searchPattern = this.generateKey(pattern, options?.prefix);
      const keys = await client.keys(searchPattern);

      if (keys.length === 0) {
        logger.debug(`No keys found for pattern: ${searchPattern}`);
        return 0;
      }

      const result = await client.del(keys);
      logger.info(
        `Invalidated ${result} cache entries for pattern: ${searchPattern}`
      );

      return result;
    } catch (error) {
      logger.error(
        `Cache pattern invalidation error for pattern ${pattern}:`,
        error
      );
      this.stats.errors++;
      return 0;
    }
  }

  /**
   * Clear all cache entries with the configured prefix
   */
  async clear(): Promise<number> {
    return this.invalidatePattern('*');
  }

  /**
   * Get cache statistics
   */
  getStats(): CacheStats {
    return { ...this.stats };
  }

  /**
   * Reset cache statistics
   */
  resetStats(): void {
    this.stats = { hits: 0, misses: 0, errors: 0 };
  }

  /**
   * Get cache hit ratio
   */
  getHitRatio(): number {
    const total = this.stats.hits + this.stats.misses;
    return total > 0 ? this.stats.hits / total : 0;
  }

  /**
   * Set TTL for existing key
   */
  async expire(
    key: string,
    ttl: number,
    options?: CacheOptions
  ): Promise<boolean> {
    try {
      const client = redisConnection.getClient();
      if (!client || !redisConnection.isClientConnected()) {
        return false;
      }

      const cacheKey = this.generateKey(key, options?.prefix);
      const result = await client.expire(cacheKey, ttl);

      logger.debug(`Set TTL ${ttl}s for key: ${cacheKey}, success: ${result}`);
      return Boolean(result);
    } catch (error) {
      logger.error(`Cache expire error for key ${key}:`, error);
      this.stats.errors++;
      return false;
    }
  }

  /**
   * Get TTL for key
   */
  async getTTL(key: string, options?: CacheOptions): Promise<number> {
    try {
      const client = redisConnection.getClient();
      if (!client || !redisConnection.isClientConnected()) {
        return -1;
      }

      const cacheKey = this.generateKey(key, options?.prefix);
      const ttl = await client.ttl(cacheKey);

      return ttl;
    } catch (error) {
      logger.error(`Cache TTL error for key ${key}:`, error);
      this.stats.errors++;
      return -1;
    }
  }
}

// Export singleton instance
export const cacheService = CacheService.getInstance();
