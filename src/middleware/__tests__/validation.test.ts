/**
 * Tests for validation middleware
 * Ensures middleware functions work correctly
 */

import { Request, Response, NextFunction } from 'express';
import { validationResult } from 'express-validator';
import {
  handleValidationErrors,
  asyncHandler,
  validateJsonContentType,
  validateRequestBody,
} from '../validation';
import { ErrorCode, HttpStatus } from '../../types/api';

// Mock express-validator
jest.mock('express-validator', () => ({
  validationResult: jest.fn(),
}));

const mockValidationResult = validationResult as jest.MockedFunction<typeof validationResult>;

describe('Validation Middleware', () => {
  let mockRequest: Partial<Request>;
  let mockResponse: Partial<Response>;
  let mockNext: NextFunction;
  let mockJson: jest.Mock;
  let mockStatus: jest.Mock;

  beforeEach(() => {
    mockJson = jest.fn();
    mockStatus = jest.fn().mockReturnValue({ json: mockJson });
    
    mockRequest = {
      url: '/test',
      method: 'POST',
      body: {},
      params: {},
      query: {},
      get: jest.fn(),
    };
    
    mockResponse = {
      status: mockStatus,
      json: mockJson,
    };
    
    mockNext = jest.fn();
    
    jest.clearAllMocks();
  });

  describe('handleValidationErrors', () => {
    it('should call next() when no validation errors', () => {
      mockValidationResult.mockReturnValue({
        isEmpty: () => true,
        array: () => [],
      } as any);

      handleValidationErrors(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(mockStatus).not.toHaveBeenCalled();
    });

    it('should return error response when validation errors exist', () => {
      const mockErrors = [
        {
          type: 'field',
          path: 'email',
          msg: 'Invalid email format',
          value: 'invalid-email',
        },
        {
          type: 'field',
          path: 'age',
          msg: 'Age must be a number',
          value: 'not-a-number',
        },
      ];

      mockValidationResult.mockReturnValue({
        isEmpty: () => false,
        array: () => mockErrors,
      } as any);

      handleValidationErrors(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockStatus).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
      expect(mockJson).toHaveBeenCalledWith({
        success: false,
        error: {
          code: ErrorCode.VALIDATION_ERROR,
          message: 'Request validation failed',
          details: [
            {
              field: 'email',
              message: 'Invalid email format',
              value: 'invalid-email',
            },
            {
              field: 'age',
              message: 'Age must be a number',
              value: 'not-a-number',
            },
          ],
        },
        timestamp: expect.any(String),
      });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should handle unknown field type in validation errors', () => {
      const mockErrors = [
        {
          type: 'unknown',
          msg: 'Unknown error',
        },
      ];

      mockValidationResult.mockReturnValue({
        isEmpty: () => false,
        array: () => mockErrors,
      } as any);

      handleValidationErrors(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockJson).toHaveBeenCalledWith(
        expect.objectContaining({
          error: expect.objectContaining({
            details: [
              {
                field: 'unknown',
                message: 'Unknown error',
                value: undefined,
              },
            ],
          }),
        })
      );
    });
  });

  describe('asyncHandler', () => {
    it('should call the wrapped function and handle successful execution', async () => {
      const mockAsyncFunction = jest.fn().mockResolvedValue('success');
      const wrappedFunction = asyncHandler(mockAsyncFunction);

      await wrappedFunction(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockAsyncFunction).toHaveBeenCalledWith(mockRequest, mockResponse, mockNext);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should catch async errors and pass them to next()', async () => {
      const mockError = new Error('Async error');
      const mockAsyncFunction = jest.fn().mockRejectedValue(mockError);
      const wrappedFunction = asyncHandler(mockAsyncFunction);

      await wrappedFunction(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockAsyncFunction).toHaveBeenCalledWith(mockRequest, mockResponse, mockNext);
      expect(mockNext).toHaveBeenCalledWith(mockError);
    });

    it('should handle synchronous functions', () => {
      const mockSyncFunction = jest.fn().mockReturnValue('success');
      const wrappedFunction = asyncHandler(mockSyncFunction);

      wrappedFunction(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockSyncFunction).toHaveBeenCalledWith(mockRequest, mockResponse, mockNext);
      expect(mockNext).not.toHaveBeenCalled();
    });
  });

  describe('validateJsonContentType', () => {
    it('should call next() for GET requests', () => {
      mockRequest.method = 'GET';

      validateJsonContentType(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(mockStatus).not.toHaveBeenCalled();
    });

    it('should call next() for POST requests with correct content type', () => {
      mockRequest.method = 'POST';
      mockRequest.get = jest.fn().mockReturnValue('application/json');

      validateJsonContentType(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(mockStatus).not.toHaveBeenCalled();
    });

    it('should call next() for POST requests with charset in content type', () => {
      mockRequest.method = 'POST';
      mockRequest.get = jest.fn().mockReturnValue('application/json; charset=utf-8');

      validateJsonContentType(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(mockStatus).not.toHaveBeenCalled();
    });

    it('should return error for POST requests without content type', () => {
      mockRequest.method = 'POST';
      mockRequest.get = jest.fn().mockReturnValue(undefined);

      validateJsonContentType(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockStatus).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
      expect(mockJson).toHaveBeenCalledWith({
        success: false,
        error: {
          code: ErrorCode.VALIDATION_ERROR,
          message: 'Content-Type must be application/json',
        },
        timestamp: expect.any(String),
      });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should return error for POST requests with wrong content type', () => {
      mockRequest.method = 'POST';
      mockRequest.get = jest.fn().mockReturnValue('text/plain');

      validateJsonContentType(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockStatus).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should validate PUT requests', () => {
      mockRequest.method = 'PUT';
      mockRequest.get = jest.fn().mockReturnValue(undefined);

      validateJsonContentType(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockStatus).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    });

    it('should validate PATCH requests', () => {
      mockRequest.method = 'PATCH';
      mockRequest.get = jest.fn().mockReturnValue(undefined);

      validateJsonContentType(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockStatus).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    });
  });

  describe('validateRequestBody', () => {
    it('should call next() for GET requests', () => {
      mockRequest.method = 'GET';

      validateRequestBody(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(mockStatus).not.toHaveBeenCalled();
    });

    it('should call next() for POST requests with valid body', () => {
      mockRequest.method = 'POST';
      mockRequest.body = { email: 'test@example.com' };

      validateRequestBody(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalledTimes(1);
      expect(mockStatus).not.toHaveBeenCalled();
    });

    it('should return error for POST requests without body', () => {
      mockRequest.method = 'POST';
      mockRequest.body = undefined;

      validateRequestBody(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockStatus).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
      expect(mockJson).toHaveBeenCalledWith({
        success: false,
        error: {
          code: ErrorCode.VALIDATION_ERROR,
          message: 'Request body is required',
        },
        timestamp: expect.any(String),
      });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should return error for POST requests with empty body', () => {
      mockRequest.method = 'POST';
      mockRequest.body = {};

      validateRequestBody(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockStatus).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should validate PUT requests', () => {
      mockRequest.method = 'PUT';
      mockRequest.body = undefined;

      validateRequestBody(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockStatus).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    });

    it('should validate PATCH requests', () => {
      mockRequest.method = 'PATCH';
      mockRequest.body = {};

      validateRequestBody(mockRequest as Request, mockResponse as Response, mockNext);

      expect(mockStatus).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    });
  });
});