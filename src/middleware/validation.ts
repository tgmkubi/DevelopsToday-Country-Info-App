import { Request, Response, NextFunction } from 'express';
import { validationResult, ValidationError } from 'express-validator';
import {
  ErrorResponse,
  ValidationErrorDetail,
  ErrorCode,
  HttpStatus,
} from '../types/api';
import { logger } from '../utils/logger';

/**
 * Middleware to handle express-validator validation results
 * Returns standardized error response if validation fails
 */
export const handleValidationErrors = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    const validationErrors: ValidationErrorDetail[] = errors
      .array()
      .map((error: ValidationError) => ({
        field: error.type === 'field' ? (error as any).path : 'unknown',
        message: error.msg,
        value: error.type === 'field' ? (error as any).value : undefined,
      }));

    logger.warn('Validation failed', {
      url: req.url,
      method: req.method,
      errors: validationErrors,
      body: req.body,
      params: req.params,
      query: req.query,
    });

    const errorResponse: ErrorResponse = {
      success: false,
      error: {
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Request validation failed',
        details: validationErrors,
      },
      timestamp: new Date().toISOString(),
    };

    res.status(HttpStatus.BAD_REQUEST).json(errorResponse);
    return;
  }

  next();
};

/**
 * Async wrapper for route handlers to catch async errors
 * Ensures async errors are passed to error handling middleware
 */
export const asyncHandler = (fn: Function) => {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

/**
 * Middleware to validate request content type for JSON endpoints
 */
export const validateJsonContentType = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') {
    const contentType = req.get('Content-Type');

    if (!contentType || !contentType.includes('application/json')) {
      const errorResponse: ErrorResponse = {
        success: false,
        error: {
          code: ErrorCode.VALIDATION_ERROR,
          message: 'Content-Type must be application/json',
        },
        timestamp: new Date().toISOString(),
      };

      logger.warn('Invalid content type', {
        url: req.url,
        method: req.method,
        contentType,
      });

      res.status(HttpStatus.BAD_REQUEST).json(errorResponse);
      return;
    }
  }

  next();
};

/**
 * Middleware to validate request body size and structure
 */
export const validateRequestBody = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') {
    // Check if body exists for methods that require it
    if (!req.body || Object.keys(req.body).length === 0) {
      const errorResponse: ErrorResponse = {
        success: false,
        error: {
          code: ErrorCode.VALIDATION_ERROR,
          message: 'Request body is required',
        },
        timestamp: new Date().toISOString(),
      };

      logger.warn('Missing request body', {
        url: req.url,
        method: req.method,
      });

      res.status(HttpStatus.BAD_REQUEST).json(errorResponse);
      return;
    }
  }

  next();
};
