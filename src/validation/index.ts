/**
 * Validation module exports
 * Centralized access to all validation schemas and middleware
 */

// Export validation schemas
export * from './schemas';

// Export validation middleware from middleware directory
export {
  handleValidationErrors,
  asyncHandler,
  validateJsonContentType,
  validateRequestBody,
} from '../middleware/validation';
