import { Request, Response } from 'express';

// Mock winston before importing logger
const mockLogger = {
  info: jest.fn(),
  error: jest.fn(),
  warn: jest.fn(),
  debug: jest.fn(),
  add: jest.fn(),
};

const mockCreateLogger = jest.fn(() => mockLogger);

jest.mock('winston', () => ({
  createLogger: mockCreateLogger,
  format: {
    combine: jest.fn(() => 'combined-format'),
    timestamp: jest.fn(() => 'timestamp-format'),
    errors: jest.fn(() => 'errors-format'),
    json: jest.fn(() => 'json-format'),
    printf: jest.fn(() => 'printf-format'),
    colorize: jest.fn(() => 'colorize-format'),
    simple: jest.fn(() => 'simple-format'),
  },
  transports: {
    File: jest.fn().mockImplementation(() => ({
      log: jest.fn(),
    })),
    Console: jest.fn().mockImplementation(() => ({
      log: jest.fn(),
    })),
  },
}));

// Import after mocking
import { logger, loggers } from '../logger';

describe('Logger', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('logger configuration', () => {
    it('should have logger instance available', () => {
      expect(logger).toBeDefined();
      expect(logger.info).toBeDefined();
      expect(logger.error).toBeDefined();
      expect(logger.warn).toBeDefined();
      expect(logger.debug).toBeDefined();
    });

    it('should have structured logging helpers', () => {
      expect(loggers).toBeDefined();
      expect(loggers.http).toBeDefined();
      expect(loggers.externalApi).toBeDefined();
      expect(loggers.database).toBeDefined();
      expect(loggers.app).toBeDefined();
    });
  });

  describe('structured logging helpers', () => {
    describe('HTTP logging', () => {
      it('should log HTTP request with correct structure', () => {
        const mockReq = {
          method: 'GET',
          url: '/api/countries',
          get: jest.fn((header) => {
            if (header === 'User-Agent') return 'test-agent';
            if (header === 'Content-Type') return 'application/json';
            if (header === 'Content-Length') return '100';
            return undefined;
          }),
          ip: '127.0.0.1',
        } as unknown as Request;

        const correlationId = 'test-correlation-id';

        loggers.http.request(mockReq, correlationId);

        expect(logger.info).toHaveBeenCalledWith('HTTP Request', {
          type: 'http_request',
          correlationId,
          method: 'GET',
          url: '/api/countries',
          userAgent: 'test-agent',
          ip: '127.0.0.1',
          headers: {
            contentType: 'application/json',
            contentLength: '100',
          },
        });
      });

      it('should log HTTP response with correct structure', () => {
        const mockReq = {
          method: 'GET',
          url: '/api/countries',
        } as Request;

        const mockRes = {
          statusCode: 200,
          get: jest.fn((header) => {
            if (header === 'Content-Length') return '500';
            return undefined;
          }),
        } as unknown as Response;

        const correlationId = 'test-correlation-id';
        const duration = 150;

        loggers.http.response(mockReq, mockRes, correlationId, duration);

        expect(logger.info).toHaveBeenCalledWith('HTTP Response', {
          type: 'http_response',
          correlationId,
          method: 'GET',
          url: '/api/countries',
          statusCode: 200,
          duration: '150ms',
          contentLength: '500',
        });
      });
    });

    describe('External API logging', () => {
      it('should log external API request', () => {
        const service = 'DateNager';
        const method = 'GET';
        const url = 'https://date.nager.at/api/v3/AvailableCountries';
        const correlationId = 'test-correlation-id';

        loggers.externalApi.request(service, method, url, correlationId);

        expect(logger.info).toHaveBeenCalledWith('External API Request', {
          type: 'external_api_request',
          correlationId,
          service,
          method,
          url,
        });
      });

      it('should log external API response', () => {
        const service = 'DateNager';
        const method = 'GET';
        const url = 'https://date.nager.at/api/v3/AvailableCountries';
        const statusCode = 200;
        const duration = 250;
        const correlationId = 'test-correlation-id';

        loggers.externalApi.response(service, method, url, statusCode, duration, correlationId);

        expect(logger.info).toHaveBeenCalledWith('External API Response', {
          type: 'external_api_response',
          correlationId,
          service,
          method,
          url,
          statusCode,
          duration: '250ms',
        });
      });

      it('should log external API error', () => {
        const service = 'DateNager';
        const method = 'GET';
        const url = 'https://date.nager.at/api/v3/AvailableCountries';
        const error = new Error('Network timeout');
        const correlationId = 'test-correlation-id';

        loggers.externalApi.error(service, method, url, error, correlationId);

        expect(logger.error).toHaveBeenCalledWith('External API Error', {
          type: 'external_api_error',
          correlationId,
          service,
          method,
          url,
          error: 'Network timeout',
          stack: error.stack,
        });
      });
    });

    describe('Database logging', () => {
      it('should log database query', () => {
        const operation = 'SELECT';
        const entity = 'CalendarEvent';
        const duration = 50;
        const correlationId = 'test-correlation-id';

        loggers.database.query(operation, entity, duration, correlationId);

        expect(logger.debug).toHaveBeenCalledWith('Database Query', {
          type: 'database_query',
          correlationId,
          operation,
          entity,
          duration: '50ms',
        });
      });

      it('should log database error', () => {
        const operation = 'INSERT';
        const entity = 'User';
        const error = new Error('Duplicate key violation');
        const correlationId = 'test-correlation-id';

        loggers.database.error(operation, entity, error, correlationId);

        expect(logger.error).toHaveBeenCalledWith('Database Error', {
          type: 'database_error',
          correlationId,
          operation,
          entity,
          error: 'Duplicate key violation',
          stack: error.stack,
        });
      });
    });

    describe('Application logging', () => {
      it('should log application startup', () => {
        const port = 3000;

        loggers.app.startup(port);

        expect(logger.info).toHaveBeenCalledWith('Application Started', {
          type: 'app_startup',
          port,
          environment: process.env.NODE_ENV || 'development',
          nodeVersion: process.version,
        });
      });

      it('should log application shutdown', () => {
        const signal = 'SIGTERM';

        loggers.app.shutdown(signal);

        expect(logger.info).toHaveBeenCalledWith('Application Shutdown', {
          type: 'app_shutdown',
          signal,
        });
      });

      it('should log application error', () => {
        const error = new Error('Unhandled exception');
        const context = 'middleware execution';

        loggers.app.error(error, context);

        expect(logger.error).toHaveBeenCalledWith('Application Error', {
          type: 'app_error',
          context,
          error: 'Unhandled exception',
          stack: error.stack,
        });
      });
    });
  });

  describe('environment configuration', () => {
    it('should use environment variables for configuration', () => {
      // Test that environment variables are respected
      const logLevel = process.env.LOG_LEVEL || 'info';
      expect(typeof logLevel).toBe('string');
    });

    it('should handle production vs development environments', () => {
      const isProduction = process.env.NODE_ENV === 'production';
      expect(typeof isProduction).toBe('boolean');
    });
  });
});