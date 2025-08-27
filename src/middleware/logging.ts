import { Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { loggers } from '../utils/logger';

// Extend Request interface to include correlationId
declare global {
  namespace Express {
    interface Request {
      correlationId: string;
      startTime: number;
    }
  }
}

/**
 * Middleware to add correlation ID and start time to requests
 */
export const addCorrelationId = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  // Generate or use existing correlation ID from headers
  req.correlationId = (req.get('X-Correlation-ID') as string) || uuidv4();
  req.startTime = Date.now();

  // Add correlation ID to response headers
  res.set('X-Correlation-ID', req.correlationId);

  next();
};

/**
 * Middleware to log HTTP requests and responses
 */
export const requestLogger = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  // Log the incoming request
  loggers.http.request(req, req.correlationId);

  // Capture the original res.end method
  const originalEnd = res.end;

  // Override res.end to log the response
  res.end = function (chunk?: any, encoding?: any, cb?: any): Response {
    // Calculate request duration
    const duration = Date.now() - req.startTime;

    // Log the response
    loggers.http.response(req, res, req.correlationId, duration);

    // Call the original end method
    return originalEnd.call(this, chunk, encoding, cb);
  };

  next();
};

/**
 * Middleware to log errors with correlation ID
 */
export const errorLogger = (
  error: Error,
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  // Log the error with correlation ID
  loggers.app.error(
    error,
    `Request: ${req.method} ${req.url} [${req.correlationId}]`
  );

  next(error);
};

/**
 * Skip logging for health check and other monitoring endpoints
 */
export const shouldSkipLogging = (req: Request): boolean => {
  const skipPaths = ['/health', '/metrics', '/favicon.ico'];
  return skipPaths.includes(req.path);
};

/**
 * Conditional request logger that skips certain paths
 */
export const conditionalRequestLogger = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  if (shouldSkipLogging(req)) {
    return next();
  }

  return requestLogger(req, res, next);
};
