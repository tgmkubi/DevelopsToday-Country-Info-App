import request from 'supertest';
import express from 'express';
import healthRouter from '../health';
import { DatabaseConnection } from '../../config/database';
import { redisConnection } from '../../config/redis';

// Mock dependencies
jest.mock('../../config/database');
jest.mock('../../config/redis');
jest.mock('../../config/environment', () => ({
  env: {
    NODE_ENV: 'test',
    HEALTH_CHECK_DETAILED: true,
    HEALTH_CHECK_TIMEOUT: 5000,
    DATE_NAGER_BASE_URL: 'https://date.nager.at/api/v3',
    COUNTRIES_NOW_BASE_URL: 'https://countriesnow.space/api/v0.1',
  },
}));

const mockDatabaseConnection = DatabaseConnection as jest.Mocked<typeof DatabaseConnection>;
const mockRedisConnection = redisConnection as jest.Mocked<typeof redisConnection>;

describe('Health Routes', () => {
  let app: express.Application;

  beforeEach(() => {
    app = express();
    app.use('/health', healthRouter);
    
    // Reset mocks
    jest.clearAllMocks();
  });

  describe('GET /health', () => {
    it('should return basic health status', async () => {
      const response = await request(app)
        .get('/health')
        .expect(200);

      expect(response.body).toMatchObject({
        success: true,
        message: 'Country Info API is running',
        environment: 'test',
      });
      expect(response.body.timestamp).toBeDefined();
      expect(response.body.uptime).toBeGreaterThanOrEqual(0);
    });
  });

  describe('GET /health/live', () => {
    it('should return liveness status', async () => {
      const response = await request(app)
        .get('/health/live')
        .expect(200);

      expect(response.body).toMatchObject({
        alive: true,
      });
      expect(response.body.timestamp).toBeDefined();
      expect(response.body.uptime).toBeGreaterThanOrEqual(0);
    });
  });

  describe('GET /health/ready', () => {
    it('should return ready when database is healthy', async () => {
      const mockInstance = {
        isHealthy: jest.fn().mockReturnValue(true),
      };
      mockDatabaseConnection.getInstance.mockReturnValue(mockInstance as any);

      const response = await request(app)
        .get('/health/ready')
        .expect(200);

      expect(response.body).toMatchObject({
        ready: true,
      });
      expect(response.body.timestamp).toBeDefined();
    });

    it('should return not ready when database is unhealthy', async () => {
      const mockInstance = {
        isHealthy: jest.fn().mockReturnValue(false),
      };
      mockDatabaseConnection.getInstance.mockReturnValue(mockInstance as any);

      const response = await request(app)
        .get('/health/ready')
        .expect(503);

      expect(response.body).toMatchObject({
        ready: false,
        reason: 'Database not ready',
      });
    });
  });

  describe('GET /health/detailed', () => {
    it('should return detailed health status when all services are healthy', async () => {
      // Mock database health
      const mockInstance = {
        healthCheck: jest.fn().mockResolvedValue({
          status: 'healthy',
          details: { connected: true },
        }),
      };
      mockDatabaseConnection.getInstance.mockReturnValue(mockInstance as any);

      // Mock Redis health
      mockRedisConnection.ping.mockResolvedValue(true);
      mockRedisConnection.isClientConnected.mockReturnValue(true);

      const response = await request(app)
        .get('/health/detailed')
        .expect(200);

      expect(response.body.status).toBe('healthy');
      expect(response.body.services.database.status).toBe('healthy');
      expect(response.body.services.redis.status).toBe('healthy');
      expect(response.body.system.memory).toBeDefined();
    });

    it('should return degraded status when non-critical services are down', async () => {
      // Mock database as healthy (critical)
      const mockInstance = {
        healthCheck: jest.fn().mockResolvedValue({
          status: 'healthy',
          details: { connected: true },
        }),
      };
      mockDatabaseConnection.getInstance.mockReturnValue(mockInstance as any);

      // Mock Redis as unhealthy (non-critical)
      mockRedisConnection.ping.mockRejectedValue(new Error('Redis connection failed'));

      const response = await request(app)
        .get('/health/detailed')
        .expect(200);

      expect(response.body.status).toBe('degraded');
      expect(response.body.services.database.status).toBe('healthy');
      expect(response.body.services.redis.status).toBe('unhealthy');
    });

    it('should return unhealthy status when critical services are down', async () => {
      // Mock database as unhealthy (critical)
      const mockInstance = {
        healthCheck: jest.fn().mockResolvedValue({
          status: 'unhealthy',
          details: { error: 'Connection failed' },
        }),
      };
      mockDatabaseConnection.getInstance.mockReturnValue(mockInstance as any);

      const response = await request(app)
        .get('/health/detailed')
        .expect(503);

      expect(response.body.status).toBe('unhealthy');
      expect(response.body.services.database.status).toBe('unhealthy');
    });

    it('should handle database health check timeout', async () => {
      // Mock database health check that times out
      const mockInstance = {
        healthCheck: jest.fn().mockImplementation(() => 
          new Promise(resolve => setTimeout(resolve, 10000)) // Long timeout
        ),
      };
      mockDatabaseConnection.getInstance.mockReturnValue(mockInstance as any);

      const response = await request(app)
        .get('/health/detailed')
        .expect(503);

      expect(response.body.status).toBe('unhealthy');
      expect(response.body.services.database.status).toBe('unhealthy');
      expect(response.body.services.database.error).toContain('timeout');
    }, 10000); // Increase timeout for this test
  });

  describe('Environment Configuration', () => {
    it('should return 404 when detailed health checks are disabled', async () => {
      // Mock environment with detailed health checks disabled
      jest.doMock('../../config/environment', () => ({
        env: {
          NODE_ENV: 'test',
          HEALTH_CHECK_DETAILED: false,
        },
      }));

      // Re-import the router with new environment
      const { default: healthRouterDisabled } = await import('../health');
      const testApp = express();
      testApp.use('/health', healthRouterDisabled);

      const response = await request(testApp)
        .get('/health/detailed')
        .expect(404);

      expect(response.body.error.message).toBe('Detailed health checks are disabled');
    }, 10000); // Increase timeout for this test
  });
});