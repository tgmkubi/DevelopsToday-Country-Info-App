import { Request, Response, NextFunction } from 'express';
import { ValidationError, Result } from 'express-validator';
import { logger } from '../utils/logger';
import { DateNagerApiError } from '../services/external/DateNagerApiService';
import { CountriesNowApiError } from '../services/external/CountriesNowApiService';

export class ApiError extends Error {
  constructor(
    message: string,
    public statusCode?: number,
    public code?: string,
    public details?: unknown
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export class ValidationApiError extends Error {
  constructor(
    message: string,
    public details: any,
    public statusCode: number = 400
  ) {
    super(message);
    this.name = 'ValidationApiError';
  }
}

export class NotFoundError extends Error {
  constructor(message: string = 'Resource not found') {
    super(message);
    this.name = 'NotFoundError';
  }
}

export class ExternalApiError extends Error {
  constructor(
    message: string,
    public originalError?: Error,
    public statusCode: number = 503
  ) {
    super(message);
    this.name = 'ExternalApiError';
  }
}

export class RateLimitError extends Error {
  constructor(message: string = 'Too many requests') {
    super(message);
    this.name = 'RateLimitError';
  }
}

export class DatabaseError extends Error {
  constructor(
    message: string,
    public originalError?: Error
  ) {
    super(message);
    this.name = 'DatabaseError';
  }
}

export const errorHandler = (
  err: any,
  req: Request,
  res: Response,
  _next: NextFunction
) => {
  // Log error with appropriate detail level
  const logContext = {
    error: err.message,
    name: err.name,
    url: req.url,
    method: req.method,
    userAgent: req.get('User-Agent'),
    ip: req.ip,
    timestamp: new Date().toISOString(),
  };

  // Determine if this is a client error (4xx) or server error (5xx)
  const isClientError =
    (err.statusCode && err.statusCode >= 400 && err.statusCode < 500) ||
    err instanceof ValidationApiError ||
    err instanceof NotFoundError ||
    err.name === 'ValidationApiError' ||
    err.name === 'NotFoundError';

  // Log stack trace only for internal errors, not for client errors
  if (isClientError) {
    logger.warn('Client error:', logContext);
  } else {
    logger.error('Internal server error:', {
      ...logContext,
      stack: err.stack,
      originalError: err.originalError?.message,
    });
  }

  // Handle express-validator validation errors
  if (
    err instanceof ValidationApiError ||
    err.name === 'ValidationApiError' ||
    (err.errors && Array.isArray(err.errors))
  ) {
    const validationErrors = err.details || err.errors || [];
    return res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details: validationErrors.map((error: any) => ({
          field: error.field || error.path || error.param,
          message: error.msg || error.message,
          value: error.value,
        })),
      },
      timestamp: new Date().toISOString(),
    });
  }

  // Handle Not Found errors
  if (err instanceof NotFoundError || err.name === 'NotFoundError') {
    return res.status(404).json({
      success: false,
      error: {
        code: 'NOT_FOUND',
        message: err.message,
      },
      timestamp: new Date().toISOString(),
    });
  }

  // Handle External API errors (Date Nager API)
  if (err instanceof DateNagerApiError) {
    return res.status(err.statusCode || 503).json({
      success: false,
      error: {
        code: 'EXTERNAL_API_ERROR',
        message: 'External service unavailable',
        details: {
          service: 'Date Nager API',
          originalMessage: err.message,
        },
      },
      timestamp: new Date().toISOString(),
    });
  }

  // Handle External API errors (Countries Now API)
  if (err instanceof CountriesNowApiError) {
    return res.status(err.statusCode || 503).json({
      success: false,
      error: {
        code: 'EXTERNAL_API_ERROR',
        message: 'External service unavailable',
        details: {
          service: 'Countries Now API',
          originalMessage: err.message,
        },
      },
      timestamp: new Date().toISOString(),
    });
  }

  // Handle generic External API errors
  if (err instanceof ExternalApiError || err.name === 'ExternalApiError') {
    return res.status(err.statusCode || 503).json({
      success: false,
      error: {
        code: 'EXTERNAL_API_ERROR',
        message: 'External service unavailable',
        details: {
          originalMessage: err.message,
        },
      },
      timestamp: new Date().toISOString(),
    });
  }

  // Handle Rate Limit errors
  if (err instanceof RateLimitError || err.name === 'RateLimitError') {
    return res.status(429).json({
      success: false,
      error: {
        code: 'RATE_LIMIT_ERROR',
        message: err.message,
      },
      timestamp: new Date().toISOString(),
    });
  }

  // Handle Database errors
  if (
    err instanceof DatabaseError ||
    err.name === 'DatabaseError' ||
    err.name === 'QueryFailedError'
  ) {
    return res.status(500).json({
      success: false,
      error: {
        code: 'DATABASE_ERROR',
        message: 'Database operation failed',
      },
      timestamp: new Date().toISOString(),
    });
  }

  // Handle Axios/HTTP errors
  if (err.isAxiosError || err.response) {
    const statusCode = err.response?.status || 503;
    return res
      .status(statusCode >= 400 && statusCode < 500 ? statusCode : 503)
      .json({
        success: false,
        error: {
          code: 'EXTERNAL_API_ERROR',
          message: 'External service error',
          details: {
            status: err.response?.status,
            statusText: err.response?.statusText,
          },
        },
        timestamp: new Date().toISOString(),
      });
  }

  // Handle JWT/Authentication errors
  if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    return res.status(401).json({
      success: false,
      error: {
        code: 'AUTHENTICATION_ERROR',
        message: 'Invalid or expired token',
      },
      timestamp: new Date().toISOString(),
    });
  }

  // Handle generic ApiError
  if (err instanceof ApiError || err.statusCode) {
    const statusCode = err.statusCode || 500;
    const errorCode =
      err.code || (statusCode >= 500 ? 'INTERNAL_ERROR' : 'CLIENT_ERROR');

    return res.status(statusCode).json({
      success: false,
      error: {
        code: errorCode,
        message: err.message || 'An error occurred',
        ...(err.details && { details: err.details }),
      },
      timestamp: new Date().toISOString(),
    });
  }

  // Handle unexpected errors (fallback)
  const statusCode = 500;
  const errorResponse = {
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: 'Internal server error',
    },
    timestamp: new Date().toISOString(),
  };

  res.status(statusCode).json(errorResponse);
};
