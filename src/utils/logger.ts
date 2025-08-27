import winston from 'winston';
import { Request, Response } from 'express';

const logLevel = process.env.LOG_LEVEL || 'info';
const isProduction = process.env.NODE_ENV === 'production';

// Custom format for structured logging
const structuredFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.errors({ stack: true }),
  winston.format.json(),
  winston.format.printf(({ timestamp, level, message, service, ...meta }) => {
    return JSON.stringify({
      timestamp,
      level,
      service,
      message,
      ...meta,
    });
  })
);

// Console format for development
const consoleFormat = winston.format.combine(
  winston.format.timestamp({ format: 'HH:mm:ss' }),
  winston.format.colorize(),
  winston.format.printf(({ timestamp, level, message, service, ...meta }) => {
    const metaStr = Object.keys(meta).length
      ? JSON.stringify(meta, null, 2)
      : '';
    return `${timestamp} [${service}] ${level}: ${message} ${metaStr}`;
  })
);

export const logger = winston.createLogger({
  level: logLevel,
  format: structuredFormat,
  defaultMeta: { service: 'country-info-api' },
  transports: [
    // Error logs - separate file for errors only
    new winston.transports.File({
      filename: 'logs/error.log',
      level: 'error',
      maxsize: 5242880, // 5MB
      maxFiles: 5,
    }),
    // Combined logs - all levels
    new winston.transports.File({
      filename: 'logs/combined.log',
      maxsize: 5242880, // 5MB
      maxFiles: 5,
    }),
  ],
});

// Add console transport for non-production environments
if (!isProduction) {
  logger.add(
    new winston.transports.Console({
      format: consoleFormat,
    })
  );
}

// Structured logging helpers
export const loggers = {
  // HTTP request/response logging
  http: {
    request: (req: Request, correlationId: string) => {
      logger.info('HTTP Request', {
        type: 'http_request',
        correlationId,
        method: req.method,
        url: req.url,
        userAgent: req.get('User-Agent'),
        ip: req.ip,
        headers: {
          contentType: req.get('Content-Type'),
          contentLength: req.get('Content-Length'),
        },
      });
    },
    response: (
      req: Request,
      res: Response,
      correlationId: string,
      duration: number
    ) => {
      logger.info('HTTP Response', {
        type: 'http_response',
        correlationId,
        method: req.method,
        url: req.url,
        statusCode: res.statusCode,
        duration: `${duration}ms`,
        contentLength: res.get('Content-Length'),
      });
    },
  },

  // External API call logging
  externalApi: {
    request: (
      service: string,
      method: string,
      url: string,
      correlationId?: string
    ) => {
      logger.info('External API Request', {
        type: 'external_api_request',
        correlationId,
        service,
        method,
        url,
      });
    },
    response: (
      service: string,
      method: string,
      url: string,
      statusCode: number,
      duration: number,
      correlationId?: string
    ) => {
      logger.info('External API Response', {
        type: 'external_api_response',
        correlationId,
        service,
        method,
        url,
        statusCode,
        duration: `${duration}ms`,
      });
    },
    error: (
      service: string,
      method: string,
      url: string,
      error: Error,
      correlationId?: string
    ) => {
      logger.error('External API Error', {
        type: 'external_api_error',
        correlationId,
        service,
        method,
        url,
        error: error.message,
        stack: error.stack,
      });
    },
  },

  // Database operation logging
  database: {
    query: (
      operation: string,
      entity: string,
      duration?: number,
      correlationId?: string
    ) => {
      logger.debug('Database Query', {
        type: 'database_query',
        correlationId,
        operation,
        entity,
        duration: duration ? `${duration}ms` : undefined,
      });
    },
    error: (
      operation: string,
      entity: string,
      error: Error,
      correlationId?: string
    ) => {
      logger.error('Database Error', {
        type: 'database_error',
        correlationId,
        operation,
        entity,
        error: error.message,
        stack: error.stack,
      });
    },
  },

  // Application events
  app: {
    startup: (port: number) => {
      logger.info('Application Started', {
        type: 'app_startup',
        port,
        environment: process.env.NODE_ENV || 'development',
        nodeVersion: process.version,
      });
    },
    shutdown: (signal: string) => {
      logger.info('Application Shutdown', {
        type: 'app_shutdown',
        signal,
      });
    },
    error: (error: Error, context?: string) => {
      logger.error('Application Error', {
        type: 'app_error',
        context,
        error: error.message,
        stack: error.stack,
      });
    },
  },
};
