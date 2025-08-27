import request from 'supertest';
import express from 'express';
import { addCorrelationId, conditionalRequestLogger, errorLogger } from '../logging';
import { logger, loggers } from '../../utils/logger';

// Mock the logger to capture calls
jest.mock('../../utils/logger', () => ({
  logger: {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
    debug: jest.fn(),
  },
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

describe('Logging Integration Tests', () => {
  let app: express.Application;

  beforeEach(() => {
    jest.clearAllMocks();
    
    app = express();
    
    // Add logging middleware
    app.use(addCorrelationId);
    app.use(conditionalRequestLogger);
    
    // Test routes
    app.get('/api/test', (req, res) => {
      res.json({ message: 'success', correlationId: req.correlationId });
    });
    
    app.get('/health', (req, res) => {
      res.json({ status: 'healthy' });
    });
    
    app.get('/error', (req, res, next) => {
      const error = new Error('Test error');
      next(error);
    });
    
    // Error handling middleware
    app.use(errorLogger);
    app.use((error: Error, req: express.Request, res: express.Response, next: express.NextFunction) => {
      res.status(500).json({ error: error.message });
    });
  });

  describe('Request/Response Logging', () => {
    it('should log API requests and responses', async () => {
      const response = await request(app)
        .get('/api/test')
        .expect(200);

      // Verify correlation ID is returned
      expect(response.body.correlationId).toBeDefined();
      
      // Verify request was logged
      expect(loggers.http.request).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'GET',
          url: '/api/test',
        }),
        expect.any(String)
      );
      
      // Verify response was logged
      expect(loggers.http.response).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'GET',
          url: '/api/test',
        }),
        expect.objectContaining({
          statusCode: 200,
        }),
        expect.any(String),
        expect.any(Number)
      );
    });

    it('should skip logging for health check endpoints', async () => {
      await request(app)
        .get('/health')
        .expect(200);

      // Verify request was NOT logged
      expect(loggers.http.request).not.toHaveBeenCalled();
      expect(loggers.http.response).not.toHaveBeenCalled();
    });

    it('should use existing correlation ID from headers', async () => {
      const correlationId = 'existing-correlation-id';
      
      const response = await request(app)
        .get('/api/test')
        .set('X-Correlation-ID', correlationId)
        .expect(200);

      // Verify the same correlation ID is returned
      expect(response.body.correlationId).toBe(correlationId);
      expect(response.headers['x-correlation-id']).toBe(correlationId);
      
      // Verify logging used the same correlation ID
      expect(loggers.http.request).toHaveBeenCalledWith(
        expect.any(Object),
        correlationId
      );
    });
  });

  describe('Error Logging', () => {
    it('should log errors with correlation ID', async () => {
      await request(app)
        .get('/error')
        .expect(500);

      // Verify error was logged
      expect(loggers.app.error).toHaveBeenCalledWith(
        expect.any(Error),
        expect.stringContaining('Request: GET /error')
      );
    });
  });

  describe('Correlation ID Persistence', () => {
    it('should maintain correlation ID throughout request lifecycle', async () => {
      const correlationId = 'persistent-correlation-id';
      
      await request(app)
        .get('/api/test')
        .set('X-Correlation-ID', correlationId)
        .expect(200);

      // Verify the same correlation ID was used in both request and response logging
      expect(loggers.http.request).toHaveBeenCalledWith(
        expect.any(Object),
        correlationId
      );
      
      expect(loggers.http.response).toHaveBeenCalledWith(
        expect.any(Object),
        expect.any(Object),
        correlationId,
        expect.any(Number)
      );
    });
  });

  describe('Performance Metrics', () => {
    it('should log request duration', async () => {
      await request(app)
        .get('/api/test')
        .expect(200);

      // Verify response logging includes duration
      expect(loggers.http.response).toHaveBeenCalledWith(
        expect.any(Object),
        expect.any(Object),
        expect.any(String),
        expect.any(Number) // duration should be a number
      );
      
      // Get the duration from the call
      const responseCall = (loggers.http.response as jest.Mock).mock.calls[0];
      const duration = responseCall[3];
      
      // Duration should be a number (can be 0 for very fast requests)
      expect(typeof duration).toBe('number');
      expect(duration).toBeGreaterThanOrEqual(0);
    });
  });

  describe('HTTP Headers', () => {
    it('should log relevant request headers', async () => {
      await request(app)
        .get('/api/test')
        .set('User-Agent', 'test-agent')
        .set('Content-Type', 'application/json')
        .expect(200);

      // Verify request logging captured headers
      expect(loggers.http.request).toHaveBeenCalledWith(
        expect.objectContaining({
          get: expect.any(Function),
        }),
        expect.any(String)
      );
    });

    it('should include correlation ID in response headers', async () => {
      const response = await request(app)
        .get('/api/test')
        .expect(200);

      // Verify correlation ID is in response headers
      expect(response.headers['x-correlation-id']).toBeDefined();
      expect(typeof response.headers['x-correlation-id']).toBe('string');
    });
  });
});