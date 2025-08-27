/**
 * Tests for validation schemas
 * Ensures all validation rules work correctly
 */

import { Request } from 'express';
import { validationResult } from 'express-validator';
import {
  validateCountryCodeParam,
  validateUserIdParam,
  validateEventIdParam,
  validateAddHolidaysRequest,
  validateCreateUserRequest,
  validatePaginationQuery,
  validateDateRangeQuery,
  VALIDATION_CONSTANTS,
} from '../schemas';

// Mock request helper
const createMockRequest = (params: any = {}, body: any = {}, query: any = {}): Partial<Request> => ({
  params,
  body,
  query,
});

// Helper to run validation and get errors
const runValidation = async (validations: any[], req: Partial<Request>) => {
  for (const validation of validations) {
    await validation.run(req);
  }
  return validationResult(req as Request);
};

describe('Validation Schemas', () => {
  describe('validateCountryCodeParam', () => {
    it('should pass for valid 2-letter uppercase country codes', async () => {
      const req = createMockRequest({ countryCode: 'US' });
      const result = await runValidation(validateCountryCodeParam, req);
      expect(result.isEmpty()).toBe(true);
    });

    it('should convert lowercase country codes to uppercase', async () => {
      const req = createMockRequest({ countryCode: 'us' });
      await runValidation(validateCountryCodeParam, req);
      // The validation will fail because the pattern expects uppercase, but the transformation happens
      expect(req.params?.countryCode).toBe('US');
    });

    it('should fail for invalid country code length', async () => {
      const req = createMockRequest({ countryCode: 'USA' });
      const result = await runValidation(validateCountryCodeParam, req);
      expect(result.isEmpty()).toBe(false);
      expect(result.array()[0].msg).toContain('2 uppercase letters');
    });

    it('should fail for country codes with numbers', async () => {
      const req = createMockRequest({ countryCode: 'U1' });
      const result = await runValidation(validateCountryCodeParam, req);
      expect(result.isEmpty()).toBe(false);
    });

    it('should fail for empty country code', async () => {
      const req = createMockRequest({ countryCode: '' });
      const result = await runValidation(validateCountryCodeParam, req);
      expect(result.isEmpty()).toBe(false);
    });
  });

  describe('validateUserIdParam', () => {
    const validUUID = '123e4567-e89b-12d3-a456-426614174000';
    const invalidUUID = 'not-a-uuid';

    it('should pass for valid UUID', async () => {
      const req = createMockRequest({ userId: validUUID });
      const result = await runValidation(validateUserIdParam, req);
      expect(result.isEmpty()).toBe(true);
    });

    it('should fail for invalid UUID format', async () => {
      const req = createMockRequest({ userId: invalidUUID });
      const result = await runValidation(validateUserIdParam, req);
      expect(result.isEmpty()).toBe(false);
      expect(result.array()[0].msg).toContain('valid UUID');
    });

    it('should fail for empty UUID', async () => {
      const req = createMockRequest({ userId: '' });
      const result = await runValidation(validateUserIdParam, req);
      expect(result.isEmpty()).toBe(false);
    });
  });

  describe('validateEventIdParam', () => {
    const validUUID = '456e7890-e89b-12d3-a456-426614174001';

    it('should pass for valid event UUID', async () => {
      const req = createMockRequest({ eventId: validUUID });
      const result = await runValidation(validateEventIdParam, req);
      expect(result.isEmpty()).toBe(true);
    });

    it('should fail for invalid event UUID', async () => {
      const req = createMockRequest({ eventId: 'invalid-event-id' });
      const result = await runValidation(validateEventIdParam, req);
      expect(result.isEmpty()).toBe(false);
    });
  });

  describe('validateAddHolidaysRequest', () => {
    const validRequest = {
      countryCode: 'US',
      year: 2024,
      holidays: ['Christmas', 'New Year'],
    };

    it('should pass for valid add holidays request', async () => {
      const req = createMockRequest({}, validRequest);
      const result = await runValidation(validateAddHolidaysRequest, req);
      expect(result.isEmpty()).toBe(true);
    });

    it('should pass for request without optional holidays array', async () => {
      const req = createMockRequest({}, { countryCode: 'US', year: 2024 });
      const result = await runValidation(validateAddHolidaysRequest, req);
      expect(result.isEmpty()).toBe(true);
    });

    it('should pass for request with empty holidays array', async () => {
      const req = createMockRequest({}, { ...validRequest, holidays: [] });
      const result = await runValidation(validateAddHolidaysRequest, req);
      expect(result.isEmpty()).toBe(true);
    });

    it('should fail for invalid country code', async () => {
      const req = createMockRequest({}, { ...validRequest, countryCode: 'USA' });
      const result = await runValidation(validateAddHolidaysRequest, req);
      expect(result.isEmpty()).toBe(false);
    });

    it('should fail for year below minimum', async () => {
      const req = createMockRequest({}, { ...validRequest, year: 1999 });
      const result = await runValidation(validateAddHolidaysRequest, req);
      expect(result.isEmpty()).toBe(false);
      expect(result.array()[0].msg).toContain(`${VALIDATION_CONSTANTS.YEAR_MIN}`);
    });

    it('should fail for year above maximum', async () => {
      const req = createMockRequest({}, { ...validRequest, year: 2031 });
      const result = await runValidation(validateAddHolidaysRequest, req);
      expect(result.isEmpty()).toBe(false);
      expect(result.array()[0].msg).toContain(`${VALIDATION_CONSTANTS.YEAR_MAX}`);
    });

    it('should fail for non-string holidays', async () => {
      const req = createMockRequest({}, { ...validRequest, holidays: ['Christmas', 123] });
      const result = await runValidation(validateAddHolidaysRequest, req);
      expect(result.isEmpty()).toBe(false);
      expect(result.array()[0].msg).toContain('non-empty strings');
    });

    it('should fail for empty string holidays', async () => {
      const req = createMockRequest({}, { ...validRequest, holidays: ['Christmas', ''] });
      const result = await runValidation(validateAddHolidaysRequest, req);
      expect(result.isEmpty()).toBe(false);
    });

    it('should fail for too many holidays', async () => {
      const tooManyHolidays = Array(51).fill('Holiday');
      const req = createMockRequest({}, { ...validRequest, holidays: tooManyHolidays });
      const result = await runValidation(validateAddHolidaysRequest, req);
      expect(result.isEmpty()).toBe(false);
      expect(result.array()[0].msg).toContain('Maximum 50 holidays');
    });

    it('should fail for non-array holidays', async () => {
      const req = createMockRequest({}, { ...validRequest, holidays: 'not-an-array' });
      const result = await runValidation(validateAddHolidaysRequest, req);
      expect(result.isEmpty()).toBe(false);
      expect(result.array()[0].msg).toContain('array');
    });
  });

  describe('validateCreateUserRequest', () => {
    it('should pass for valid email', async () => {
      const req = createMockRequest({}, { email: 'test@example.com' });
      const result = await runValidation(validateCreateUserRequest, req);
      expect(result.isEmpty()).toBe(true);
    });

    it('should pass for email with subdomain', async () => {
      const req = createMockRequest({}, { email: 'user@mail.example.com' });
      const result = await runValidation(validateCreateUserRequest, req);
      expect(result.isEmpty()).toBe(true);
    });

    it('should normalize email format', async () => {
      const req = createMockRequest({}, { email: 'Test@Example.COM' });
      const result = await runValidation(validateCreateUserRequest, req);
      expect(result.isEmpty()).toBe(true);
      expect(req.body?.email).toBe('test@example.com');
    });

    it('should fail for invalid email format', async () => {
      const req = createMockRequest({}, { email: 'not-an-email' });
      const result = await runValidation(validateCreateUserRequest, req);
      expect(result.isEmpty()).toBe(false);
      expect(result.array()[0].msg).toContain('valid email');
    });

    it('should fail for empty email', async () => {
      const req = createMockRequest({}, { email: '' });
      const result = await runValidation(validateCreateUserRequest, req);
      expect(result.isEmpty()).toBe(false);
    });

    it('should fail for email exceeding maximum length', async () => {
      const longEmail = 'a'.repeat(250) + '@example.com'; // > 255 chars
      const req = createMockRequest({}, { email: longEmail });
      const result = await runValidation(validateCreateUserRequest, req);
      expect(result.isEmpty()).toBe(false);
      // Check that there's an error about length
      const errors = result.array();
      expect(errors.some(error => error.msg.includes('255') || error.msg.includes('characters'))).toBe(true);
    });
  });

  describe('validatePaginationQuery', () => {
    it('should pass for valid pagination parameters', async () => {
      const req = createMockRequest({}, {}, { page: '1', limit: '10' });
      const result = await runValidation(validatePaginationQuery, req);
      expect(result.isEmpty()).toBe(true);
      expect(req.query?.page).toBe(1);
      expect(req.query?.limit).toBe(10);
    });

    it('should pass when pagination parameters are omitted', async () => {
      const req = createMockRequest({}, {}, {});
      const result = await runValidation(validatePaginationQuery, req);
      expect(result.isEmpty()).toBe(true);
    });

    it('should fail for page less than 1', async () => {
      const req = createMockRequest({}, {}, { page: '0' });
      const result = await runValidation(validatePaginationQuery, req);
      expect(result.isEmpty()).toBe(false);
      expect(result.array()[0].msg).toContain('positive integer');
    });

    it('should fail for limit exceeding maximum', async () => {
      const req = createMockRequest({}, {}, { limit: '101' });
      const result = await runValidation(validatePaginationQuery, req);
      expect(result.isEmpty()).toBe(false);
      expect(result.array()[0].msg).toContain('between 1 and 100');
    });

    it('should fail for non-numeric pagination values', async () => {
      const req = createMockRequest({}, {}, { page: 'abc', limit: 'xyz' });
      const result = await runValidation(validatePaginationQuery, req);
      expect(result.isEmpty()).toBe(false);
      expect(result.array().length).toBe(2);
    });
  });

  describe('validateDateRangeQuery', () => {
    it('should pass for valid date range', async () => {
      const req = createMockRequest({}, {}, { 
        startDate: '2024-01-01', 
        endDate: '2024-12-31' 
      });
      const result = await runValidation(validateDateRangeQuery, req);
      expect(result.isEmpty()).toBe(true);
    });

    it('should pass when date parameters are omitted', async () => {
      const req = createMockRequest({}, {}, {});
      const result = await runValidation(validateDateRangeQuery, req);
      expect(result.isEmpty()).toBe(true);
    });

    it('should pass for only start date', async () => {
      const req = createMockRequest({}, {}, { startDate: '2024-01-01' });
      const result = await runValidation(validateDateRangeQuery, req);
      expect(result.isEmpty()).toBe(true);
    });

    it('should fail for invalid date format', async () => {
      const req = createMockRequest({}, {}, { startDate: '2024/01/01' });
      const result = await runValidation(validateDateRangeQuery, req);
      expect(result.isEmpty()).toBe(false);
      expect(result.array()[0].msg).toContain('ISO 8601');
    });

    it('should fail when end date is before start date', async () => {
      const req = createMockRequest({}, {}, { 
        startDate: '2024-12-31', 
        endDate: '2024-01-01' 
      });
      const result = await runValidation(validateDateRangeQuery, req);
      expect(result.isEmpty()).toBe(false);
      expect(result.array()[0].msg).toContain('End date must be after start date');
    });
  });

  describe('VALIDATION_CONSTANTS', () => {
    it('should have correct constant values', () => {
      expect(VALIDATION_CONSTANTS.YEAR_MIN).toBe(2000);
      expect(VALIDATION_CONSTANTS.YEAR_MAX).toBe(2030);
      expect(VALIDATION_CONSTANTS.EMAIL_MAX_LENGTH).toBe(255);
      expect(VALIDATION_CONSTANTS.MAX_HOLIDAYS_PER_REQUEST).toBe(50);
      expect(VALIDATION_CONSTANTS.MAX_PAGE_LIMIT).toBe(100);
    });

    it('should have valid regex patterns', () => {
      expect(VALIDATION_CONSTANTS.COUNTRY_CODE_PATTERN.test('US')).toBe(true);
      expect(VALIDATION_CONSTANTS.COUNTRY_CODE_PATTERN.test('us')).toBe(false);
      expect(VALIDATION_CONSTANTS.COUNTRY_CODE_PATTERN.test('USA')).toBe(false);
      
      const validUUID = '123e4567-e89b-12d3-a456-426614174000';
      const invalidUUID = 'not-a-uuid';
      expect(VALIDATION_CONSTANTS.UUID_PATTERN.test(validUUID)).toBe(true);
      expect(VALIDATION_CONSTANTS.UUID_PATTERN.test(invalidUUID)).toBe(false);
    });
  });
});