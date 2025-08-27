import { config } from 'dotenv';
import { logger } from '../utils/logger';

// Load environment variables
config();

/**
 * Environment configuration interface
 */
export interface EnvironmentConfig {
  // Server Configuration
  PORT: number;
  NODE_ENV: 'development' | 'production' | 'test';
  LOG_LEVEL: 'error' | 'warn' | 'info' | 'debug';

  // Database Configuration
  DATABASE_URL?: string;
  DB_HOST?: string;
  DB_PORT?: number;
  DB_USERNAME?: string;
  DB_PASSWORD?: string;
  DB_DATABASE?: string;

  // Database Pool Configuration
  DB_POOL_MAX: number;
  DB_POOL_MIN: number;
  DB_IDLE_TIMEOUT: number;
  DB_CONNECTION_TIMEOUT: number;

  // Redis Configuration
  REDIS_URL?: string;
  REDIS_HOST?: string;
  REDIS_PORT?: number;
  REDIS_PASSWORD?: string;

  // External API Configuration
  DATE_NAGER_BASE_URL: string;
  COUNTRIES_NOW_BASE_URL: string;

  // API Configuration
  API_RATE_LIMIT: number;
  CACHE_TTL: number;

  // External API Resilience
  API_TIMEOUT: number;
  API_RETRY_ATTEMPTS: number;
  API_RETRY_DELAY: number;

  // Circuit Breaker Configuration
  CIRCUIT_BREAKER_FAILURE_THRESHOLD: number;
  CIRCUIT_BREAKER_RECOVERY_TIMEOUT: number;
  CIRCUIT_BREAKER_MONITORING_PERIOD: number;

  // Security Configuration
  CORS_ORIGIN: string;
  API_KEY_HEADER: string;

  // Health Check Configuration
  HEALTH_CHECK_DETAILED: boolean;
  HEALTH_CHECK_TIMEOUT: number;
}

/**
 * Validation error class for environment configuration
 */
export class EnvironmentValidationError extends Error {
  constructor(
    message: string,
    public missingVariables: string[] = []
  ) {
    super(message);
    this.name = 'EnvironmentValidationError';
  }
}

/**
 * Validate and parse environment variables
 */
function validateEnvironmentVariables(): EnvironmentConfig {
  const errors: string[] = [];
  const warnings: string[] = [];

  // Helper function to get required string variable
  const getRequiredString = (key: string): string => {
    const value = process.env[key];
    if (!value || value.trim() === '') {
      errors.push(`${key} is required`);
      return '';
    }
    return value.trim();
  };

  // Helper function to get optional string variable
  const getOptionalString = (
    key: string,
    defaultValue: string = ''
  ): string => {
    const value = process.env[key];
    return value ? value.trim() : defaultValue;
  };

  // Helper function to get required number variable
  const getRequiredNumber = (
    key: string,
    min?: number,
    max?: number
  ): number => {
    const value = process.env[key];
    if (!value) {
      errors.push(`${key} is required`);
      return 0;
    }
    const num = parseInt(value, 10);
    if (isNaN(num)) {
      errors.push(`${key} must be a valid number`);
      return 0;
    }
    if (min !== undefined && num < min) {
      errors.push(`${key} must be at least ${min}`);
    }
    if (max !== undefined && num > max) {
      errors.push(`${key} must be at most ${max}`);
    }
    return num;
  };

  // Helper function to get optional number variable
  const getOptionalNumber = (
    key: string,
    defaultValue: number,
    min?: number,
    max?: number
  ): number => {
    const value = process.env[key];
    if (!value) {
      return defaultValue;
    }
    const num = parseInt(value, 10);
    if (isNaN(num)) {
      warnings.push(
        `${key} is not a valid number, using default: ${defaultValue}`
      );
      return defaultValue;
    }
    if (min !== undefined && num < min) {
      warnings.push(
        `${key} is below minimum ${min}, using default: ${defaultValue}`
      );
      return defaultValue;
    }
    if (max !== undefined && num > max) {
      warnings.push(
        `${key} is above maximum ${max}, using default: ${defaultValue}`
      );
      return defaultValue;
    }
    return num;
  };

  // Helper function to get optional number variable with strict validation
  const getOptionalNumberStrict = (
    key: string,
    defaultValue: number,
    min?: number,
    max?: number
  ): number => {
    const value = process.env[key];
    if (!value) {
      return defaultValue;
    }
    const num = parseInt(value, 10);
    if (isNaN(num)) {
      errors.push(`${key} must be a valid number`);
      return defaultValue;
    }
    if (min !== undefined && num < min) {
      errors.push(`${key} must be at least ${min}`);
    }
    if (max !== undefined && num > max) {
      errors.push(`${key} must be at most ${max}`);
    }
    return num;
  };

  // Helper function to get boolean variable
  const getOptionalBoolean = (key: string, defaultValue: boolean): boolean => {
    const value = process.env[key];
    if (!value) {
      return defaultValue;
    }
    const lowerValue = value.toLowerCase().trim();
    if (lowerValue === 'true' || lowerValue === '1' || lowerValue === 'yes') {
      return true;
    }
    if (lowerValue === 'false' || lowerValue === '0' || lowerValue === 'no') {
      return false;
    }
    warnings.push(
      `${key} is not a valid boolean, using default: ${defaultValue}`
    );
    return defaultValue;
  };

  // Validate NODE_ENV
  const nodeEnv = getOptionalString('NODE_ENV', 'development');
  if (!['development', 'production', 'test'].includes(nodeEnv)) {
    errors.push('NODE_ENV must be one of: development, production, test');
  }

  // Validate LOG_LEVEL
  const logLevel = getOptionalString('LOG_LEVEL', 'info');
  if (!['error', 'warn', 'info', 'debug'].includes(logLevel)) {
    errors.push('LOG_LEVEL must be one of: error, warn, info, debug');
  }

  // Validate database configuration
  const databaseUrl = getOptionalString('DATABASE_URL');
  const dbHost = getOptionalString('DB_HOST');
  const dbUsername = getOptionalString('DB_USERNAME');
  const dbPassword = getOptionalString('DB_PASSWORD');
  const dbDatabase = getOptionalString('DB_DATABASE');

  // Either DATABASE_URL or individual DB variables must be provided
  if (!databaseUrl && (!dbHost || !dbUsername || !dbPassword || !dbDatabase)) {
    errors.push(
      'Either DATABASE_URL or all of (DB_HOST, DB_USERNAME, DB_PASSWORD, DB_DATABASE) must be provided'
    );
  }

  // Validate DATABASE_URL format if provided
  if (databaseUrl) {
    const urlPattern = /^postgresql:\/\/[^:]+:[^@]+@[^:]+:\d+\/\w+$/;
    if (!urlPattern.test(databaseUrl)) {
      errors.push(
        'DATABASE_URL must be in format: postgresql://username:password@host:port/database'
      );
    }
  }

  // Validate Redis configuration
  const redisUrl = getOptionalString('REDIS_URL');
  const redisHost = getOptionalString('REDIS_HOST');

  if (!redisUrl && !redisHost) {
    warnings.push(
      'Neither REDIS_URL nor REDIS_HOST provided, caching will be disabled'
    );
  }

  // Validate external API URLs
  const dateNagerUrl = getRequiredString('DATE_NAGER_BASE_URL');
  const countriesNowUrl = getRequiredString('COUNTRIES_NOW_BASE_URL');

  // Validate URL formats
  const urlPattern = /^https?:\/\/.+/;
  if (dateNagerUrl && !urlPattern.test(dateNagerUrl)) {
    errors.push('DATE_NAGER_BASE_URL must be a valid HTTP/HTTPS URL');
  }
  if (countriesNowUrl && !urlPattern.test(countriesNowUrl)) {
    errors.push('COUNTRIES_NOW_BASE_URL must be a valid HTTP/HTTPS URL');
  }

  // Build configuration object
  const config: EnvironmentConfig = {
    // Server Configuration
    PORT: getOptionalNumberStrict('PORT', 3000, 1, 65535),
    NODE_ENV: nodeEnv as 'development' | 'production' | 'test',
    LOG_LEVEL: logLevel as 'error' | 'warn' | 'info' | 'debug',

    // Database Configuration
    DATABASE_URL: databaseUrl || undefined,
    DB_HOST: dbHost || undefined,
    DB_PORT: getOptionalNumber('DB_PORT', 5432, 1, 65535),
    DB_USERNAME: dbUsername || undefined,
    DB_PASSWORD: dbPassword || undefined,
    DB_DATABASE: dbDatabase || undefined,

    // Database Pool Configuration
    DB_POOL_MAX: getOptionalNumber('DB_POOL_MAX', 10, 1, 100),
    DB_POOL_MIN: getOptionalNumber('DB_POOL_MIN', 2, 1, 50),
    DB_IDLE_TIMEOUT: getOptionalNumber('DB_IDLE_TIMEOUT', 30000, 1000),
    DB_CONNECTION_TIMEOUT: getOptionalNumber(
      'DB_CONNECTION_TIMEOUT',
      10000,
      1000
    ),

    // Redis Configuration
    REDIS_URL: redisUrl || undefined,
    REDIS_HOST: redisHost || undefined,
    REDIS_PORT: getOptionalNumber('REDIS_PORT', 6379, 1, 65535),
    REDIS_PASSWORD: getOptionalString('REDIS_PASSWORD'),

    // External API Configuration
    DATE_NAGER_BASE_URL: dateNagerUrl,
    COUNTRIES_NOW_BASE_URL: countriesNowUrl,

    // API Configuration
    API_RATE_LIMIT: getOptionalNumber('API_RATE_LIMIT', 100, 1, 10000),
    CACHE_TTL: getOptionalNumber('CACHE_TTL', 3600, 60),

    // External API Resilience
    API_TIMEOUT: getOptionalNumber('API_TIMEOUT', 5000, 1000, 60000),
    API_RETRY_ATTEMPTS: getOptionalNumber('API_RETRY_ATTEMPTS', 3, 0, 10),
    API_RETRY_DELAY: getOptionalNumber('API_RETRY_DELAY', 1000, 100, 10000),

    // Circuit Breaker Configuration
    CIRCUIT_BREAKER_FAILURE_THRESHOLD: getOptionalNumber(
      'CIRCUIT_BREAKER_FAILURE_THRESHOLD',
      5,
      1,
      100
    ),
    CIRCUIT_BREAKER_RECOVERY_TIMEOUT: getOptionalNumber(
      'CIRCUIT_BREAKER_RECOVERY_TIMEOUT',
      60000,
      1000
    ),
    CIRCUIT_BREAKER_MONITORING_PERIOD: getOptionalNumber(
      'CIRCUIT_BREAKER_MONITORING_PERIOD',
      300000,
      10000
    ),

    // Security Configuration
    CORS_ORIGIN: getOptionalString('CORS_ORIGIN', 'http://localhost:3000'),
    API_KEY_HEADER: getOptionalString('API_KEY_HEADER', 'X-API-Key'),

    // Health Check Configuration
    HEALTH_CHECK_DETAILED: getOptionalBoolean('HEALTH_CHECK_DETAILED', true),
    HEALTH_CHECK_TIMEOUT: getOptionalNumber(
      'HEALTH_CHECK_TIMEOUT',
      5000,
      1000,
      30000
    ),
  };

  // Log warnings
  if (warnings.length > 0) {
    warnings.forEach(warning =>
      logger.warn(`Environment validation warning: ${warning}`)
    );
  }

  // Throw error if there are validation errors
  if (errors.length > 0) {
    const errorMessage = `Environment validation failed:\n${errors.map(err => `  - ${err}`).join('\n')}`;
    throw new EnvironmentValidationError(errorMessage, errors);
  }

  return config;
}

/**
 * Validated environment configuration
 */
export const env = validateEnvironmentVariables();

/**
 * Log environment configuration (without sensitive data)
 */
export function logEnvironmentInfo(): void {
  logger.info('Environment configuration loaded:', {
    NODE_ENV: env.NODE_ENV,
    PORT: env.PORT,
    LOG_LEVEL: env.LOG_LEVEL,
    DATABASE_CONFIGURED: !!(
      env.DATABASE_URL ||
      (env.DB_HOST && env.DB_USERNAME)
    ),
    REDIS_CONFIGURED: !!(env.REDIS_URL || env.REDIS_HOST),
    EXTERNAL_APIS: {
      DATE_NAGER: !!env.DATE_NAGER_BASE_URL,
      COUNTRIES_NOW: !!env.COUNTRIES_NOW_BASE_URL,
    },
    POOL_CONFIG: {
      MAX: env.DB_POOL_MAX,
      MIN: env.DB_POOL_MIN,
    },
    CACHE_TTL: env.CACHE_TTL,
    API_TIMEOUT: env.API_TIMEOUT,
  });
}
