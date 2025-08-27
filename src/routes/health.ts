import { Router, Request, Response } from 'express';
import { DatabaseConnection } from '../config/database';
import { redisConnection } from '../config/redis';
import { env } from '../config/environment';
import { logger } from '../utils/logger';
import axios from 'axios';

const router = Router();

/**
 * Health check response interface
 */
interface HealthCheckResponse {
  status: 'healthy' | 'unhealthy' | 'degraded';
  timestamp: string;
  uptime: number;
  version?: string;
  environment: string;
  services: {
    database: ServiceHealth;
    redis: ServiceHealth;
    externalApis: {
      dateNager: ServiceHealth;
      countriesNow: ServiceHealth;
    };
  };
  system?: {
    memory: {
      used: number;
      total: number;
      percentage: number;
    };
    cpu?: any;
  };
}

interface ServiceHealth {
  status: 'healthy' | 'unhealthy' | 'unknown';
  responseTime?: number;
  details?: any;
  error?: string;
}

/**
 * Check external API health
 */
async function checkExternalApiHealth(
  url: string,
  timeout: number = 5000
): Promise<ServiceHealth> {
  const startTime = Date.now();

  try {
    const response = await axios.get(url, {
      timeout,
      validateStatus: status => status < 500, // Accept 4xx as healthy (API is responding)
    });

    const responseTime = Date.now() - startTime;

    return {
      status: 'healthy',
      responseTime,
      details: {
        statusCode: response.status,
        url,
      },
    };
  } catch (error) {
    const responseTime = Date.now() - startTime;

    return {
      status: 'unhealthy',
      responseTime,
      error: error instanceof Error ? error.message : 'Unknown error',
      details: { url },
    };
  }
}

/**
 * Get system memory information
 */
function getSystemMemory() {
  const used = process.memoryUsage();
  const total = used.heapTotal;

  return {
    used: Math.round((used.heapUsed / 1024 / 1024) * 100) / 100, // MB
    total: Math.round((total / 1024 / 1024) * 100) / 100, // MB
    percentage: Math.round((used.heapUsed / total) * 100),
  };
}

/**
 * @swagger
 * /health:
 *   get:
 *     summary: Basic health check endpoint
 *     description: |
 *       Returns the current health status of the API server.
 *
 *       **Use Cases**:
 *       - Load balancer health checks
 *       - Basic monitoring and alerting
 *       - Quick service discovery
 *       - Deployment verification
 *     tags: [Health]
 *     responses:
 *       200:
 *         description: API is healthy and running
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: "Country Info API is running"
 *                 timestamp:
 *                   type: string
 *                   format: date-time
 *                   example: "2024-01-15T10:30:00.000Z"
 *                 uptime:
 *                   type: number
 *                   description: Server uptime in seconds
 *                   example: 3600
 *                 environment:
 *                   type: string
 *                   example: "development"
 *             examples:
 *               healthy:
 *                 summary: Healthy API response
 *                 value:
 *                   success: true
 *                   message: "Country Info API is running"
 *                   timestamp: "2024-01-15T10:30:00.000Z"
 *                   uptime: 3600
 *                   environment: "development"
 */
router.get('/', (req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    message: 'Country Info API is running',
    timestamp: new Date().toISOString(),
    uptime: Math.floor(process.uptime()),
    environment: env.NODE_ENV,
  });
});

/**
 * @swagger
 * /health/detailed:
 *   get:
 *     summary: Detailed health check endpoint
 *     description: |
 *       Returns comprehensive health information including database, Redis,
 *       external APIs, and system metrics.
 *
 *       **Use Cases**:
 *       - Comprehensive monitoring dashboards
 *       - Troubleshooting and diagnostics
 *       - Performance monitoring
 *       - Dependency health tracking
 *
 *       **Status Levels**:
 *       - `healthy`: All services are operational
 *       - `degraded`: Some non-critical services are down
 *       - `unhealthy`: Critical services are down
 *     tags: [Health]
 *     responses:
 *       200:
 *         description: Detailed health information (may include degraded services)
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *                   enum: [healthy, degraded, unhealthy]
 *                   example: "healthy"
 *                 timestamp:
 *                   type: string
 *                   format: date-time
 *                 uptime:
 *                   type: number
 *                   description: Server uptime in seconds
 *                 environment:
 *                   type: string
 *                 services:
 *                   type: object
 *                   properties:
 *                     database:
 *                       type: object
 *                       properties:
 *                         status:
 *                           type: string
 *                           enum: [healthy, unhealthy, unknown]
 *                         responseTime:
 *                           type: number
 *                         details:
 *                           type: object
 *                     redis:
 *                       type: object
 *                       properties:
 *                         status:
 *                           type: string
 *                           enum: [healthy, unhealthy, unknown]
 *                         responseTime:
 *                           type: number
 *                     externalApis:
 *                       type: object
 *                       properties:
 *                         dateNager:
 *                           type: object
 *                         countriesNow:
 *                           type: object
 *                 system:
 *                   type: object
 *                   properties:
 *                     memory:
 *                       type: object
 *                       properties:
 *                         used:
 *                           type: number
 *                         total:
 *                           type: number
 *                         percentage:
 *                           type: number
 *       503:
 *         description: Service is unhealthy
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *                   example: "unhealthy"
 *                 timestamp:
 *                   type: string
 *                 services:
 *                   type: object
 */
router.get('/detailed', async (req: Request, res: Response) => {
  if (!env.HEALTH_CHECK_DETAILED) {
    return res.status(404).json({
      success: false,
      error: {
        code: 'NOT_FOUND',
        message: 'Detailed health checks are disabled',
      },
      timestamp: new Date().toISOString(),
    });
  }

  const startTime = Date.now();
  const healthResponse: HealthCheckResponse = {
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: Math.floor(process.uptime()),
    environment: env.NODE_ENV,
    services: {
      database: { status: 'unknown' },
      redis: { status: 'unknown' },
      externalApis: {
        dateNager: { status: 'unknown' },
        countriesNow: { status: 'unknown' },
      },
    },
    system: {
      memory: getSystemMemory(),
    },
  };

  try {
    // Check database health
    const dbStartTime = Date.now();
    try {
      const dbConnection = DatabaseConnection.getInstance();
      const dbHealth = await Promise.race([
        dbConnection.healthCheck(),
        new Promise<{ status: string; details?: any }>((_, reject) =>
          setTimeout(
            () => reject(new Error('Database health check timeout')),
            env.HEALTH_CHECK_TIMEOUT
          )
        ),
      ]);

      healthResponse.services.database = {
        status: dbHealth.status === 'healthy' ? 'healthy' : 'unhealthy',
        responseTime: Date.now() - dbStartTime,
        details: dbHealth.details,
      };
    } catch (error) {
      healthResponse.services.database = {
        status: 'unhealthy',
        responseTime: Date.now() - dbStartTime,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }

    // Check Redis health
    const redisStartTime = Date.now();
    try {
      await Promise.race([
        redisConnection.ping(),
        new Promise((_, reject) =>
          setTimeout(
            () => reject(new Error('Redis health check timeout')),
            env.HEALTH_CHECK_TIMEOUT
          )
        ),
      ]);

      healthResponse.services.redis = {
        status: 'healthy',
        responseTime: Date.now() - redisStartTime,
        details: {
          connected: redisConnection.isClientConnected(),
        },
      };
    } catch (error) {
      healthResponse.services.redis = {
        status: 'unhealthy',
        responseTime: Date.now() - redisStartTime,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }

    // Check external APIs in parallel
    const [dateNagerHealth, countriesNowHealth] = await Promise.allSettled([
      checkExternalApiHealth(
        `${env.DATE_NAGER_BASE_URL}/AvailableCountries`,
        env.HEALTH_CHECK_TIMEOUT
      ),
      checkExternalApiHealth(
        `${env.COUNTRIES_NOW_BASE_URL}/countries`,
        env.HEALTH_CHECK_TIMEOUT
      ),
    ]);

    healthResponse.services.externalApis.dateNager =
      dateNagerHealth.status === 'fulfilled'
        ? dateNagerHealth.value
        : {
            status: 'unhealthy',
            error: 'Health check failed',
          };

    healthResponse.services.externalApis.countriesNow =
      countriesNowHealth.status === 'fulfilled'
        ? countriesNowHealth.value
        : {
            status: 'unhealthy',
            error: 'Health check failed',
          };

    // Determine overall health status
    const criticalServices = [healthResponse.services.database];
    const nonCriticalServices = [
      healthResponse.services.redis,
      healthResponse.services.externalApis.dateNager,
      healthResponse.services.externalApis.countriesNow,
    ];

    const criticalUnhealthy = criticalServices.some(
      service => service.status === 'unhealthy'
    );
    const nonCriticalUnhealthy = nonCriticalServices.some(
      service => service.status === 'unhealthy'
    );

    if (criticalUnhealthy) {
      healthResponse.status = 'unhealthy';
    } else if (nonCriticalUnhealthy) {
      healthResponse.status = 'degraded';
    } else {
      healthResponse.status = 'healthy';
    }

    // Add total response time
    const totalResponseTime = Date.now() - startTime;
    logger.info('Health check completed', {
      status: healthResponse.status,
      responseTime: totalResponseTime,
      services: Object.keys(healthResponse.services).reduce((acc, key) => {
        acc[key] =
          healthResponse.services[key as keyof typeof healthResponse.services];
        return acc;
      }, {} as any),
    });

    // Return appropriate status code
    const statusCode = healthResponse.status === 'unhealthy' ? 503 : 200;
    res.status(statusCode).json(healthResponse);
  } catch (error) {
    logger.error('Health check failed:', error);

    healthResponse.status = 'unhealthy';
    res.status(503).json({
      ...healthResponse,
      error: error instanceof Error ? error.message : 'Health check failed',
    });
  }
});

/**
 * @swagger
 * /health/ready:
 *   get:
 *     summary: Readiness probe endpoint
 *     description: |
 *       Kubernetes-style readiness probe that checks if the service is ready to accept traffic.
 *       Returns 200 only when all critical services (database) are healthy.
 *
 *       **Use Cases**:
 *       - Kubernetes readiness probes
 *       - Load balancer backend health
 *       - Traffic routing decisions
 *     tags: [Health]
 *     responses:
 *       200:
 *         description: Service is ready to accept traffic
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 ready:
 *                   type: boolean
 *                   example: true
 *                 timestamp:
 *                   type: string
 *                   format: date-time
 *       503:
 *         description: Service is not ready
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 ready:
 *                   type: boolean
 *                   example: false
 *                 reason:
 *                   type: string
 *                 timestamp:
 *                   type: string
 */
router.get('/ready', async (req: Request, res: Response) => {
  try {
    // Check critical services only
    const dbConnection = DatabaseConnection.getInstance();
    const isReady = dbConnection.isHealthy();

    if (isReady) {
      res.status(200).json({
        ready: true,
        timestamp: new Date().toISOString(),
      });
    } else {
      res.status(503).json({
        ready: false,
        reason: 'Database not ready',
        timestamp: new Date().toISOString(),
      });
    }
  } catch (error) {
    res.status(503).json({
      ready: false,
      reason: error instanceof Error ? error.message : 'Unknown error',
      timestamp: new Date().toISOString(),
    });
  }
});

/**
 * @swagger
 * /health/live:
 *   get:
 *     summary: Liveness probe endpoint
 *     description: |
 *       Kubernetes-style liveness probe that checks if the service is alive.
 *       Always returns 200 unless the process is completely broken.
 *
 *       **Use Cases**:
 *       - Kubernetes liveness probes
 *       - Process monitoring
 *       - Container restart decisions
 *     tags: [Health]
 *     responses:
 *       200:
 *         description: Service is alive
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 alive:
 *                   type: boolean
 *                   example: true
 *                 timestamp:
 *                   type: string
 *                   format: date-time
 *                 uptime:
 *                   type: number
 */
router.get('/live', (req: Request, res: Response) => {
  res.status(200).json({
    alive: true,
    timestamp: new Date().toISOString(),
    uptime: Math.floor(process.uptime()),
  });
});

export default router;
