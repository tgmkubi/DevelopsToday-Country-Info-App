import express from 'express';
import { DataSource } from 'typeorm';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';

// Import routes
import countriesRouter from '../../routes/countries';
import calendarRouter from '../../routes/calendar';
import usersRouter from '../../routes/users';

// Import middleware
import { errorHandler } from '../../middleware/errorHandler';
import { requestLogger } from '../../middleware/logging';

export async function createTestApp(dataSource: DataSource): Promise<express.Application> {
  const app = express();

  // Security middleware
  app.use(helmet({
    contentSecurityPolicy: false, // Disable for testing
  }));

  app.use(cors({
    origin: process.env.CORS_ORIGIN || '*',
    credentials: true,
  }));

  // Rate limiting (more lenient for tests)
  const limiter = rateLimit({
    windowMs: 1 * 60 * 1000, // 1 minute
    max: 1000, // Much higher limit for tests
    message: {
      success: false,
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many requests, please try again later.',
      },
      timestamp: new Date().toISOString(),
    },
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.use('/api/', limiter);

  // Body parsing middleware
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  // Request logging (disabled for tests to reduce noise)
  if (process.env.NODE_ENV !== 'test') {
    app.use(requestLogger);
  }

  // Health check endpoint
  app.get('/health', (req, res) => {
    res.json({
      status: 'healthy',
      timestamp: new Date().toISOString(),
      database: dataSource.isInitialized ? 'connected' : 'disconnected',
    });
  });

  // API routes with database context
  app.use('/api/countries', countriesRouter);
  app.use('/api/users', usersRouter);
  app.use('/api/users', calendarRouter);

  // 404 handler for unknown routes
  app.use('*', (req, res) => {
    res.status(404).json({
      success: false,
      error: {
        code: 'ROUTE_NOT_FOUND',
        message: `Route ${req.method} ${req.originalUrl} not found`,
      },
      timestamp: new Date().toISOString(),
    });
  });

  // Global error handler
  app.use(errorHandler);

  return app;
}

export function createMinimalTestApp(): express.Application {
  const app = express();
  
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // Simple health check
  app.get('/health', (req, res) => {
    res.json({ status: 'ok' });
  });

  return app;
}