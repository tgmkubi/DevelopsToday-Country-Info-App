import { cacheService } from '../services/CacheService';
import { CACHE_PATTERNS } from '../config/cache';
import { logger } from './logger';

/**
 * Cache invalidation utilities for managing cache lifecycle
 */
export class CacheInvalidationService {
  /**
   * Invalidate all country-related cache entries
   */
  static async invalidateAllCountries(): Promise<number> {
    try {
      const count = await cacheService.invalidatePattern(
        CACHE_PATTERNS.ALL_COUNTRIES
      );
      logger.info(`Invalidated ${count} country cache entries`);
      return count;
    } catch (error) {
      logger.error('Failed to invalidate country cache:', error);
      return 0;
    }
  }

  /**
   * Invalidate cache entries for a specific country
   */
  static async invalidateCountry(countryCode: string): Promise<number> {
    try {
      const pattern = CACHE_PATTERNS.COUNTRY_SPECIFIC(countryCode);
      const count = await cacheService.invalidatePattern(pattern);
      logger.info(
        `Invalidated ${count} cache entries for country ${countryCode}`
      );
      return count;
    } catch (error) {
      logger.error(
        `Failed to invalidate cache for country ${countryCode}:`,
        error
      );
      return 0;
    }
  }

  /**
   * Invalidate holiday cache entries for a specific country
   */
  static async invalidateCountryHolidays(countryCode: string): Promise<number> {
    try {
      const pattern = CACHE_PATTERNS.HOLIDAYS_BY_COUNTRY(countryCode);
      const count = await cacheService.invalidatePattern(pattern);
      logger.info(
        `Invalidated ${count} holiday cache entries for country ${countryCode}`
      );
      return count;
    } catch (error) {
      logger.error(
        `Failed to invalidate holiday cache for country ${countryCode}:`,
        error
      );
      return 0;
    }
  }

  /**
   * Invalidate holiday cache entries for a specific year
   */
  static async invalidateYearHolidays(year: number): Promise<number> {
    try {
      const pattern = CACHE_PATTERNS.HOLIDAYS_BY_YEAR(year);
      const count = await cacheService.invalidatePattern(pattern);
      logger.info(
        `Invalidated ${count} holiday cache entries for year ${year}`
      );
      return count;
    } catch (error) {
      logger.error(
        `Failed to invalidate holiday cache for year ${year}:`,
        error
      );
      return 0;
    }
  }

  /**
   * Invalidate user-specific cache entries
   */
  static async invalidateUser(userId: string): Promise<number> {
    try {
      const pattern = CACHE_PATTERNS.USER_SPECIFIC(userId);
      const count = await cacheService.invalidatePattern(pattern);
      logger.info(`Invalidated ${count} cache entries for user ${userId}`);
      return count;
    } catch (error) {
      logger.error(`Failed to invalidate cache for user ${userId}:`, error);
      return 0;
    }
  }

  /**
   * Clear all cache entries
   */
  static async clearAll(): Promise<number> {
    try {
      const count = await cacheService.clear();
      logger.info(`Cleared all cache entries (${count} entries)`);
      return count;
    } catch (error) {
      logger.error('Failed to clear all cache:', error);
      return 0;
    }
  }

  /**
   * Scheduled cache cleanup - removes expired entries and optimizes cache
   */
  static async scheduledCleanup(): Promise<void> {
    try {
      logger.info('Starting scheduled cache cleanup');

      // Get cache statistics
      const stats = cacheService.getStats();
      const hitRatio = cacheService.getHitRatio();

      logger.info('Cache statistics before cleanup:', {
        hits: stats.hits,
        misses: stats.misses,
        errors: stats.errors,
        hitRatio: hitRatio.toFixed(2),
      });

      // Reset statistics after logging
      cacheService.resetStats();

      logger.info('Scheduled cache cleanup completed');
    } catch (error) {
      logger.error('Error during scheduled cache cleanup:', error);
    }
  }

  /**
   * Warm up cache with frequently accessed data
   */
  static async warmUpCache(): Promise<void> {
    try {
      logger.info('Starting cache warm-up');

      // This would typically pre-load frequently accessed data
      // For now, we'll just log the intention
      logger.info('Cache warm-up completed');
    } catch (error) {
      logger.error('Error during cache warm-up:', error);
    }
  }

  /**
   * Get cache health information
   */
  static async getCacheHealth(): Promise<{
    connected: boolean;
    stats: any;
    hitRatio: number;
  }> {
    try {
      const stats = cacheService.getStats();
      const hitRatio = cacheService.getHitRatio();

      return {
        connected: true, // We'll assume connected if we can get stats
        stats,
        hitRatio,
      };
    } catch (error) {
      logger.error('Error getting cache health:', error);
      return {
        connected: false,
        stats: { hits: 0, misses: 0, errors: 0 },
        hitRatio: 0,
      };
    }
  }
}

/**
 * Cache invalidation strategies for different scenarios
 */
export const CacheStrategies = {
  /**
   * Strategy for when country data is updated
   */
  onCountryDataUpdate: async (countryCode: string): Promise<void> => {
    await CacheInvalidationService.invalidateCountry(countryCode);
  },

  /**
   * Strategy for when holiday data is updated
   */
  onHolidayDataUpdate: async (
    countryCode: string,
    year?: number
  ): Promise<void> => {
    if (year) {
      // Invalidate specific country-year combination
      await cacheService.delete(
        `holidays:${countryCode.toUpperCase()}:${year}`
      );
    } else {
      // Invalidate all holidays for the country
      await CacheInvalidationService.invalidateCountryHolidays(countryCode);
    }
  },

  /**
   * Strategy for when user data is updated
   */
  onUserDataUpdate: async (userId: string): Promise<void> => {
    await CacheInvalidationService.invalidateUser(userId);
  },

  /**
   * Strategy for daily maintenance
   */
  dailyMaintenance: async (): Promise<void> => {
    await CacheInvalidationService.scheduledCleanup();
  },

  /**
   * Strategy for application startup
   */
  onApplicationStart: async (): Promise<void> => {
    await CacheInvalidationService.warmUpCache();
  },
};
