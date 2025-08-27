/**
 * Cache configuration constants and utilities
 */

// Cache TTL values in seconds
export const CACHE_TTL = {
  // Country data changes infrequently
  AVAILABLE_COUNTRIES: 24 * 60 * 60, // 24 hours
  COUNTRY_INFO: 12 * 60 * 60, // 12 hours
  COUNTRY_BORDERS: 24 * 60 * 60, // 24 hours

  // Population data changes annually
  POPULATION_DATA: 7 * 24 * 60 * 60, // 7 days

  // Flag URLs rarely change
  FLAG_DATA: 30 * 24 * 60 * 60, // 30 days

  // Holiday data changes annually but may have updates
  HOLIDAYS: 24 * 60 * 60, // 24 hours

  // Short-term cache for frequently accessed data
  SHORT_TERM: 5 * 60, // 5 minutes

  // Medium-term cache
  MEDIUM_TERM: 60 * 60, // 1 hour

  // Long-term cache
  LONG_TERM: 24 * 60 * 60, // 24 hours
} as const;

// Cache key prefixes for different data types
export const CACHE_KEYS = {
  AVAILABLE_COUNTRIES: 'countries:available',
  COUNTRY_INFO: 'countries:info',
  COUNTRY_BORDERS: 'countries:borders',
  POPULATION_DATA: 'countries:population',
  FLAG_DATA: 'countries:flag',
  HOLIDAYS: 'holidays',
  USER_CALENDAR: 'calendar:user',
} as const;

// Cache key generators
export const generateCacheKey = {
  availableCountries: (): string => CACHE_KEYS.AVAILABLE_COUNTRIES,

  countryInfo: (countryCode: string): string =>
    `${CACHE_KEYS.COUNTRY_INFO}:${countryCode.toUpperCase()}`,

  countryBorders: (countryCode: string): string =>
    `${CACHE_KEYS.COUNTRY_BORDERS}:${countryCode.toUpperCase()}`,

  populationData: (countryName: string): string =>
    `${CACHE_KEYS.POPULATION_DATA}:${countryName.toLowerCase().replace(/\s+/g, '-')}`,

  flagData: (countryName: string): string =>
    `${CACHE_KEYS.FLAG_DATA}:${countryName.toLowerCase().replace(/\s+/g, '-')}`,

  holidays: (countryCode: string, year: number): string =>
    `${CACHE_KEYS.HOLIDAYS}:${countryCode.toUpperCase()}:${year}`,

  userCalendar: (userId: string): string =>
    `${CACHE_KEYS.USER_CALENDAR}:${userId}`,
};

// Cache invalidation patterns
export const CACHE_PATTERNS = {
  ALL_COUNTRIES: 'countries:*',
  COUNTRY_SPECIFIC: (countryCode: string) =>
    `countries:*:${countryCode.toUpperCase()}`,
  USER_SPECIFIC: (userId: string) => `*:user:${userId}`,
  HOLIDAYS_BY_COUNTRY: (countryCode: string) =>
    `${CACHE_KEYS.HOLIDAYS}:${countryCode.toUpperCase()}:*`,
  HOLIDAYS_BY_YEAR: (year: number) => `${CACHE_KEYS.HOLIDAYS}:*:${year}`,
} as const;

// Cache configuration for different environments
export const getCacheConfig = () => {
  const env = process.env.NODE_ENV || 'development';

  const baseConfig = {
    defaultTTL: parseInt(process.env.CACHE_TTL || '3600', 10),
    keyPrefix: process.env.CACHE_KEY_PREFIX || 'country-api:',
    enabled: process.env.CACHE_ENABLED !== 'false',
  };

  switch (env) {
    case 'test':
      return {
        ...baseConfig,
        defaultTTL: 60, // Short TTL for tests
        keyPrefix: 'test:country-api:',
      };

    case 'development':
      return {
        ...baseConfig,
        defaultTTL: 300, // 5 minutes for development
      };

    case 'production':
      return {
        ...baseConfig,
        defaultTTL: 3600, // 1 hour for production
      };

    default:
      return baseConfig;
  }
};

// Utility function to check if caching is enabled
export const isCacheEnabled = (): boolean => {
  return process.env.CACHE_ENABLED !== 'false';
};

// Utility function to get cache TTL for specific data type
export const getCacheTTL = (dataType: keyof typeof CACHE_TTL): number => {
  return CACHE_TTL[dataType];
};
