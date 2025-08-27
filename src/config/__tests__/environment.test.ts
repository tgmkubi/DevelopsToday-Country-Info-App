// Mock dotenv to prevent automatic loading
jest.mock('dotenv', () => ({
  config: jest.fn(),
}));

import { EnvironmentValidationError } from '../environment';

describe('Environment Configuration', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    // Reset environment variables and modules
    jest.resetModules();
    jest.clearAllMocks();
  });

  afterEach(() => {
    // Restore original environment
    process.env = originalEnv;
  });

  describe('Environment Validation', () => {
    it('should validate required environment variables', () => {
      // Clear all environment variables
      process.env = {};

      expect(() => {
        // Re-import to trigger validation
        jest.isolateModules(() => {
          require('../environment');
        });
      }).toThrow('Environment validation failed');
    });

    it('should accept valid DATABASE_URL format', () => {
      process.env = {
        DATABASE_URL: 'postgresql://user:pass@localhost:5432/testdb',
        DATE_NAGER_BASE_URL: 'https://date.nager.at/api/v3',
        COUNTRIES_NOW_BASE_URL: 'https://countriesnow.space/api/v0.1',
      };

      expect(() => {
        jest.isolateModules(() => {
          require('../environment');
        });
      }).not.toThrow();
    });

    it('should reject invalid DATABASE_URL format', () => {
      process.env = {
        DATABASE_URL: 'invalid-url',
        DATE_NAGER_BASE_URL: 'https://date.nager.at/api/v3',
        COUNTRIES_NOW_BASE_URL: 'https://countriesnow.space/api/v0.1',
      };

      expect(() => {
        jest.isolateModules(() => {
          require('../environment');
        });
      }).toThrow('DATABASE_URL must be in format');
    });

    it('should accept individual database configuration', () => {
      process.env = {
        DB_HOST: 'localhost',
        DB_PORT: '5432',
        DB_USERNAME: 'testuser',
        DB_PASSWORD: 'testpass',
        DB_DATABASE: 'testdb',
        DATE_NAGER_BASE_URL: 'https://date.nager.at/api/v3',
        COUNTRIES_NOW_BASE_URL: 'https://countriesnow.space/api/v0.1',
      };

      expect(() => {
        jest.isolateModules(() => {
          require('../environment');
        });
      }).not.toThrow();
    });

    it('should validate port numbers', () => {
      process.env = {
        DATABASE_URL: 'postgresql://user:pass@localhost:5432/testdb',
        DATE_NAGER_BASE_URL: 'https://date.nager.at/api/v3',
        COUNTRIES_NOW_BASE_URL: 'https://countriesnow.space/api/v0.1',
        PORT: '99999', // Invalid port
      };

      expect(() => {
        jest.isolateModules(() => {
          require('../environment');
        });
      }).toThrow('PORT must be at most 65535');
    });

    it('should validate NODE_ENV values', () => {
      process.env = {
        DATABASE_URL: 'postgresql://user:pass@localhost:5432/testdb',
        DATE_NAGER_BASE_URL: 'https://date.nager.at/api/v3',
        COUNTRIES_NOW_BASE_URL: 'https://countriesnow.space/api/v0.1',
        NODE_ENV: 'invalid',
      };

      expect(() => {
        jest.isolateModules(() => {
          require('../environment');
        });
      }).toThrow('NODE_ENV must be one of');
    });

    it('should use default values for optional variables', () => {
      process.env = {
        DATABASE_URL: 'postgresql://user:pass@localhost:5432/testdb',
        DATE_NAGER_BASE_URL: 'https://date.nager.at/api/v3',
        COUNTRIES_NOW_BASE_URL: 'https://countriesnow.space/api/v0.1',
      };

      expect(() => {
        jest.isolateModules(() => {
          const { env } = require('../environment');
          expect(env.PORT).toBe(3000);
          expect(env.API_RATE_LIMIT).toBe(100);
          expect(env.CACHE_TTL).toBe(3600);
        });
      }).not.toThrow();
    });
  });
});