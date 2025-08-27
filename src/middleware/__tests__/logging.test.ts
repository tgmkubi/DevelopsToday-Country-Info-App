import { Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';
import {
  addCorrelationId,
  requestLogger,
  errorLogger,
  shouldSkipLogging,
  conditionalRequestLogger,
} from '../logging';
import { loggers } from '../../utils/logger';

// Mock uuid
jest.mock('uuid', () => ({
  v4: jest.fn(),
}));
const mockUuidv4 = uuidv4 as jest.MockedFunction<typeof uuidv4>;

// Mock loggers
jest.mock('../../utils/logger', () => ({
  loggers: {
    http: {
      request: jest.fn(),
      response: jest.fn(),
    },
    app: {
      error: jest.fn(),
    },
  },
}));

describe('Logging Middleware', () => {
  let mockReq: Partial<Request>;
  let mockRes: Partial<Response>;
  let mockNext: NextFunction;

  beforeEach(() => {
    jest.clearAllMocks();
    
    mockReq = {
      get: jest.fn(),
      method: 'GET',
      url: '/api/countries',
      ip: '127.0.0.1',
    } as any;
    
    mockRes = {
      set: jest.fn(),
      end: jest.fn(),
      statusCode: 200,
      get: jest.fn(),
    } as any;
    
    mockNext = jest.fn();
    mockUuidv4.mockReturnValue('generated-uuid' as any);
  });

  describe('addCorrelationId', () => {
    it('should generate new correlation ID when not provided in headers', () => {
      (mockReq.get as jest.Mock).mockReturnValue(undefined);

      addCorrelationId(mockReq as Request, mockRes as Response, mockNext);

      expect(mockReq.correlationId).toBe('generated-uuid');
      expect(mockReq.startTime).toBeDefined();
      expect(mockRes.set).toHaveBeenCalledWith('X-Correlation-ID', 'generated-uuid');
      expect(mockNext).toHaveBeenCalled();
    });

    it('should use existing correlation ID from headers', () => {
      const existingId = 'existing-correlation-id';
      (mockReq.get as jest.Mock).mockReturnValue(existingId);

      addCorrelationId(mockReq as Request, mockRes as Response, mockNext);

      expect(mockReq.correlationId).toBe(existingId);
      expect(mockRes.set).toHaveBeenCalledWith('X-Correlation-ID', existingId);
      expect(mockNext).toHaveBeenCalled();
    });

    it('should set start time for duration calculation', () => {
      const beforeTime = Date.now();
      
      addCorrelationId(mockReq as Request, mockRes as Response, mockNext);
      
      const afterTime = Date.now();
      expect(mockReq.startTime).toBeGreaterThanOrEqual(beforeTime);
      expect(mockReq.startTime).toBeLessThanOrEqual(afterTime);
    });
  });

  describe('requestLogger', () => {
    beforeEach(() => {
      mockReq.correlationId = 'test-correlation-id';
      mockReq.startTime = Date.now() - 100; // 100ms ago
    });

    it('should log incoming request', () => {
      requestLogger(mockReq as Request, mockRes as Response, mockNext);

      expect(loggers.http.request).toHaveBeenCalledWith(
        mockReq,
        'test-correlation-id'
      );
      expect(mockNext).toHaveBeenCalled();
    });

    it('should override res.end to log response', () => {
      const originalEnd = mockRes.end;
      
      requestLogger(mockReq as Request, mockRes as Response, mockNext);

      expect(mockRes.end).not.toBe(originalEnd);
      expect(typeof mockRes.end).toBe('function');
    });

    it('should log response when res.end is called', () => {
      requestLogger(mockReq as Request, mockRes as Response, mockNext);

      // Call the overridden end method
      (mockRes.end as jest.Mock)();

      expect(loggers.http.response).toHaveBeenCalledWith(
        mockReq,
        mockRes,
        'test-correlation-id',
        expect.any(Number)
      );
    });

    it('should calculate correct duration', () => {
      const startTime = Date.now() - 150; // 150ms ago
      mockReq.startTime = startTime;
      
      requestLogger(mockReq as Request, mockRes as Response, mockNext);
      
      // Mock Date.now to return a specific time for duration calculation
      const mockNow = startTime + 150;
      jest.spyOn(Date, 'now').mockReturnValue(mockNow);
      
      (mockRes.end as jest.Mock)();

      expect(loggers.http.response).toHaveBeenCalledWith(
        mockReq,
        mockRes,
        'test-correlation-id',
        150
      );
      
      jest.restoreAllMocks();
    });

    it('should call original res.end method', () => {
      const originalEnd = jest.fn();
      mockRes.end = originalEnd;
      
      requestLogger(mockReq as Request, mockRes as Response, mockNext);
      
      const chunk = 'response data';
      const encoding = 'utf8';
      const callback = jest.fn();
      
      (mockRes.end as jest.Mock)(chunk, encoding, callback);

      expect(originalEnd).toHaveBeenCalledWith(chunk, encoding, callback);
    });
  });

  describe('errorLogger', () => {
    it('should log error with correlation ID and request context', () => {
      const error = new Error('Test error');
      mockReq.correlationId = 'test-correlation-id';
      mockReq.method = 'POST';
      mockReq.url = '/api/users';

      errorLogger(error, mockReq as Request, mockRes as Response, mockNext);

      expect(loggers.app.error).toHaveBeenCalledWith(
        error,
        'Request: POST /api/users [test-correlation-id]'
      );
      expect(mockNext).toHaveBeenCalledWith(error);
    });

    it('should handle missing correlation ID gracefully', () => {
      const error = new Error('Test error');
      delete mockReq.correlationId;

      errorLogger(error, mockReq as Request, mockRes as Response, mockNext);

      expect(loggers.app.error).toHaveBeenCalledWith(
        error,
        'Request: GET /api/countries [undefined]'
      );
      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe('shouldSkipLogging', () => {
    it('should return true for health check endpoint', () => {
      const req = { path: '/health' } as Request;
      
      const result = shouldSkipLogging(req);
      
      expect(result).toBe(true);
    });

    it('should return true for metrics endpoint', () => {
      const req = { path: '/metrics' } as Request;
      
      const result = shouldSkipLogging(req);
      
      expect(result).toBe(true);
    });

    it('should return true for favicon.ico', () => {
      const req = { path: '/favicon.ico' } as Request;
      
      const result = shouldSkipLogging(req);
      
      expect(result).toBe(true);
    });

    it('should return false for regular API endpoints', () => {
      const req = { path: '/api/countries' } as Request;
      
      const result = shouldSkipLogging(req);
      
      expect(result).toBe(false);
    });

    it('should return false for root path', () => {
      const req = { path: '/' } as Request;
      
      const result = shouldSkipLogging(req);
      
      expect(result).toBe(false);
    });
  });

  describe('conditionalRequestLogger', () => {
    it('should skip logging for health check endpoint', () => {
      const req = { path: '/health' } as Request;
      
      conditionalRequestLogger(req, mockRes as Response, mockNext);
      
      expect(loggers.http.request).not.toHaveBeenCalled();
      expect(mockNext).toHaveBeenCalled();
    });

    it('should log for regular API endpoints', () => {
      const req = { 
        path: '/api/countries',
        correlationId: 'test-correlation-id',
        startTime: Date.now(),
        method: 'GET',
        url: '/api/countries',
        get: jest.fn(),
        ip: '127.0.0.1'
      } as any;
      
      conditionalRequestLogger(req, mockRes as Response, mockNext);
      
      expect(loggers.http.request).toHaveBeenCalledWith(
        req,
        'test-correlation-id'
      );
      expect(mockNext).toHaveBeenCalled();
    });

    it('should skip logging for metrics endpoint', () => {
      const req = { path: '/metrics' } as Request;
      
      conditionalRequestLogger(req, mockRes as Response, mockNext);
      
      expect(loggers.http.request).not.toHaveBeenCalled();
      expect(mockNext).toHaveBeenCalled();
    });
  });

  describe('integration with Express', () => {
    it('should work with Express request/response cycle', () => {
      // Simulate full middleware chain
      addCorrelationId(mockReq as Request, mockRes as Response, mockNext);
      
      expect(mockReq.correlationId).toBeDefined();
      expect(mockReq.startTime).toBeDefined();
      
      requestLogger(mockReq as Request, mockRes as Response, mockNext);
      
      expect(loggers.http.request).toHaveBeenCalled();
      
      // Simulate response
      (mockRes.end as jest.Mock)();
      
      expect(loggers.http.response).toHaveBeenCalled();
    });

    it('should preserve correlation ID through middleware chain', () => {
      const correlationId = 'persistent-id';
      (mockReq.get as jest.Mock).mockReturnValue(correlationId);
      
      addCorrelationId(mockReq as Request, mockRes as Response, mockNext);
      requestLogger(mockReq as Request, mockRes as Response, mockNext);
      
      expect(mockReq.correlationId).toBe(correlationId);
      expect(loggers.http.request).toHaveBeenCalledWith(
        mockReq,
        correlationId
      );
    });
  });
});