import { Request, Response, NextFunction } from 'express';
import { 
  errorHandler, 
  ValidationApiError, 
  NotFoundError, 
  ExternalApiError,
  RateLimitError,
  DatabaseError 
} from '../errorHandler';
import { DateNagerApiError } from '../../services/external/DateNagerApiService';
import { CountriesNowApiError } from '../../services/external/CountriesNowApiService';
import { logger } from '../../utils/logger';

// Mock logger
jest.mock('../../utils/logger', () => ({
  logger: {
    error: jest.fn(),
    warn: jest.fn(),
  },
}));

describe('Error Handler Middleware', () => {
  let mockRequest: Partial<Request>;
  let mockResponse: Partial<Response>;
  let mockNext: NextFunction;
  let jsonSpy: jest.SpyInstance;
  let statusSpy: jest.SpyInstance;

  beforeEach(() => {
    mockRequest = {
      url: '/test',
      method: 'GET',
      ip: '127.0.0.1',
      get: jest.fn().mockReturnValue('test-user-agent'),
    };

    jsonSpy = jest.fn();
    statusSpy = jest.fn().mockReturnValue({ json: jsonSpy });
    
    mockResponse = {
      status: statusSpy as any,
      json: jsonSpy as any,
    };

    mockNext = jest.fn();

    // Clear all mocks
    jest.clearAllMocks();
  });

  describe('Validation Errors', () => {
    it('should handle ValidationApiError with 400 status', () => {
      const validationDetails = [
        { field: 'email', message: 'Invalid email format', value: 'invalid-email' },
        { field: 'age', message: 'Must be a number', value: 'abc' },
      ];
      const error = new ValidationApiError('Validation failed', validationDetails);

      errorHandler(error, mockRequest as Request, mockResponse as Response, mockNext);

      expect(statusSpy).toHaveBeenCalledWith(400);
      expect(jsonSpy).toHaveBeenCalledWith({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request validation failed',
          details: validationDetails.map(detail => ({
            field: detail.field,
            message: detail.message,
            value: detail.value,
          })),
        },
        timestamp: expect.any(String),
      });
      expect(logger.warn).toHaveBeenCalled();
    });

    it('should handle express-validator errors array', () => {
      const error = {
        name: 'ValidationError',
        errors: [
          { path: 'countryCode', msg: 'Invalid country code', value: 'XYZ' },
        ],
      };

      errorHandler(error, mockRequest as Request, mockResponse as Response, mockNext);

      expect(statusSpy).toHaveBeenCalledWith(400);
      expect(jsonSpy).toHaveBeenCalledWith({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request validation failed',
          details: [{
            field: 'countryCode',
            message: 'Invalid country code',
            value: 'XYZ',
          }],
        },
        timestamp: expect.any(String),
      });
    });
  });

  describe('Not Found Errors', () => {
    it('should handle NotFoundError with 404 status', () => {
      const error = new NotFoundError('User not found');

      errorHandler(error, mockRequest as Request, mockResponse as Response, mockNext);

      expect(statusSpy).toHaveBeenCalledWith(404);
      expect(jsonSpy).toHaveBeenCalledWith({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'User not found',
        },
        timestamp: expect.any(String),
      });
      expect(logger.warn).toHaveBeenCalled();
    });
  });

  describe('External API Errors', () => {
    it('should handle DateNagerApiError with 503 status', () => {
      const error = new DateNagerApiError('API unavailable', 503);

      errorHandler(error, mockRequest as Request, mockResponse as Response, mockNext);

      expect(statusSpy).toHaveBeenCalledWith(503);
      expect(jsonSpy).toHaveBeenCalledWith({
        success: false,
        error: {
          code: 'EXTERNAL_API_ERROR',
          message: 'External service unavailable',
          details: {
            service: 'Date Nager API',
            originalMessage: 'API unavailable',
          },
        },
        timestamp: expect.any(String),
      });
      expect(logger.error).toHaveBeenCalled();
    });

    it('should handle CountriesNowApiError with 503 status', () => {
      const error = new CountriesNowApiError('Countries API failed', 503);

      errorHandler(error, mockRequest as Request, mockResponse as Response, mockNext);

      expect(statusSpy).toHaveBeenCalledWith(503);
      expect(jsonSpy).toHaveBeenCalledWith({
        success: false,
        error: {
          code: 'EXTERNAL_API_ERROR',
          message: 'External service unavailable',
          details: {
            service: 'Countries Now API',
            originalMessage: 'Countries API failed',
          },
        },
        timestamp: expect.any(String),
      });
    });

    it('should handle generic ExternalApiError', () => {
      const error = new ExternalApiError('Generic API error');

      errorHandler(error, mockRequest as Request, mockResponse as Response, mockNext);

      expect(statusSpy).toHaveBeenCalledWith(503);
      expect(jsonSpy).toHaveBeenCalledWith({
        success: false,
        error: {
          code: 'EXTERNAL_API_ERROR',
          message: 'External service unavailable',
          details: {
            originalMessage: 'Generic API error',
          },
        },
        timestamp: expect.any(String),
      });
    });

    it('should handle Axios errors', () => {
      const error = {
        isAxiosError: true,
        response: {
          status: 500,
          statusText: 'Internal Server Error',
        },
        message: 'Request failed',
      };

      errorHandler(error, mockRequest as Request, mockResponse as Response, mockNext);

      expect(statusSpy).toHaveBeenCalledWith(503);
      expect(jsonSpy).toHaveBeenCalledWith({
        success: false,
        error: {
          code: 'EXTERNAL_API_ERROR',
          message: 'External service error',
          details: {
            status: 500,
            statusText: 'Internal Server Error',
          },
        },
        timestamp: expect.any(String),
      });
    });
  });

  describe('Rate Limit Errors', () => {
    it('should handle RateLimitError with 429 status', () => {
      const error = new RateLimitError('Too many requests');

      errorHandler(error, mockRequest as Request, mockResponse as Response, mockNext);

      expect(statusSpy).toHaveBeenCalledWith(429);
      expect(jsonSpy).toHaveBeenCalledWith({
        success: false,
        error: {
          code: 'RATE_LIMIT_ERROR',
          message: 'Too many requests',
        },
        timestamp: expect.any(String),
      });
    });
  });

  describe('Database Errors', () => {
    it('should handle DatabaseError with 500 status', () => {
      const error = new DatabaseError('Connection failed');

      errorHandler(error, mockRequest as Request, mockResponse as Response, mockNext);

      expect(statusSpy).toHaveBeenCalledWith(500);
      expect(jsonSpy).toHaveBeenCalledWith({
        success: false,
        error: {
          code: 'DATABASE_ERROR',
          message: 'Database operation failed',
        },
        timestamp: expect.any(String),
      });
      expect(logger.error).toHaveBeenCalled();
    });

    it('should handle TypeORM QueryFailedError', () => {
      const error = {
        name: 'QueryFailedError',
        message: 'Query failed',
      };

      errorHandler(error, mockRequest as Request, mockResponse as Response, mockNext);

      expect(statusSpy).toHaveBeenCalledWith(500);
      expect(jsonSpy).toHaveBeenCalledWith({
        success: false,
        error: {
          code: 'DATABASE_ERROR',
          message: 'Database operation failed',
        },
        timestamp: expect.any(String),
      });
    });
  });

  describe('Authentication Errors', () => {
    it('should handle JWT errors with 401 status', () => {
      const error = {
        name: 'JsonWebTokenError',
        message: 'Invalid token',
      };

      errorHandler(error, mockRequest as Request, mockResponse as Response, mockNext);

      expect(statusSpy).toHaveBeenCalledWith(401);
      expect(jsonSpy).toHaveBeenCalledWith({
        success: false,
        error: {
          code: 'AUTHENTICATION_ERROR',
          message: 'Invalid or expired token',
        },
        timestamp: expect.any(String),
      });
    });

    it('should handle expired token errors', () => {
      const error = {
        name: 'TokenExpiredError',
        message: 'Token expired',
      };

      errorHandler(error, mockRequest as Request, mockResponse as Response, mockNext);

      expect(statusSpy).toHaveBeenCalledWith(401);
    });
  });

  describe('Generic Errors', () => {
    it('should handle unexpected errors with 500 status', () => {
      const error = new Error('Unexpected error');

      errorHandler(error, mockRequest as Request, mockResponse as Response, mockNext);

      expect(statusSpy).toHaveBeenCalledWith(500);
      expect(jsonSpy).toHaveBeenCalledWith({
        success: false,
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Internal server error',
        },
        timestamp: expect.any(String),
      });
      expect(logger.error).toHaveBeenCalled();
    });
  });

  describe('Logging Behavior', () => {
    it('should log client errors as warnings', () => {
      const error = new NotFoundError('Resource not found');

      errorHandler(error, mockRequest as Request, mockResponse as Response, mockNext);

      expect(logger.warn).toHaveBeenCalledWith('Client error:', expect.objectContaining({
        error: 'Resource not found',
        name: 'NotFoundError',
        url: '/test',
        method: 'GET',
      }));
    });

    it('should log server errors with stack trace', () => {
      const error = new Error('Internal error');

      errorHandler(error, mockRequest as Request, mockResponse as Response, mockNext);

      expect(logger.error).toHaveBeenCalledWith('Internal server error:', expect.objectContaining({
        error: 'Internal error',
        stack: expect.any(String),
        url: '/test',
        method: 'GET',
      }));
    });
  });
});