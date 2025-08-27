/**
 * Centralized validation schemas using express-validator
 * Provides consistent validation rules across all endpoints
 */

import { body, param, query } from 'express-validator';

// Common validation patterns
const COUNTRY_CODE_PATTERN = /^[A-Z]{2}$/;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMAIL_MAX_LENGTH = 255;
const YEAR_MIN = 2000;
const YEAR_MAX = 2030;

// Parameter Validation Schemas
export const validateCountryCodeParam = [
  param('countryCode')
    .matches(COUNTRY_CODE_PATTERN)
    .withMessage(
      'Country code must be exactly 2 uppercase letters (ISO 3166-1 alpha-2)'
    )
    .toUpperCase(),
];

export const validateUserIdParam = [
  param('userId')
    .matches(UUID_PATTERN)
    .withMessage('User ID must be a valid UUID'),
];

export const validateEventIdParam = [
  param('eventId')
    .matches(UUID_PATTERN)
    .withMessage('Event ID must be a valid UUID'),
];

// Body Validation Schemas
export const validateAddHolidaysRequest = [
  body('countryCode')
    .matches(COUNTRY_CODE_PATTERN)
    .withMessage(
      'Country code must be exactly 2 uppercase letters (ISO 3166-1 alpha-2)'
    )
    .toUpperCase(),
  body('year')
    .isInt({ min: YEAR_MIN, max: YEAR_MAX })
    .withMessage(`Year must be an integer between ${YEAR_MIN} and ${YEAR_MAX}`),
  body('holidays')
    .optional()
    .isArray({ min: 0 })
    .withMessage('Holidays must be an array')
    .custom((holidays: any[]) => {
      if (holidays && holidays.length > 0) {
        const invalidItems = holidays.filter(
          h => typeof h !== 'string' || h.trim().length === 0
        );
        if (invalidItems.length > 0) {
          throw new Error('All holidays must be non-empty strings');
        }
        if (holidays.length > 50) {
          throw new Error('Maximum 50 holidays allowed per request');
        }
      }
      return true;
    }),
];

export const validateCreateUserRequest = [
  body('email')
    .isEmail()
    .withMessage('Must be a valid email address')
    .normalizeEmail({
      gmail_remove_dots: false,
      gmail_remove_subaddress: false,
      outlookdotcom_remove_subaddress: false,
      yahoo_remove_subaddress: false,
      icloud_remove_subaddress: false,
    })
    .isLength({ min: 1, max: EMAIL_MAX_LENGTH })
    .withMessage(`Email must be between 1 and ${EMAIL_MAX_LENGTH} characters`),
];

// Query Parameter Validation Schemas
export const validatePaginationQuery = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer')
    .toInt(),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100')
    .toInt(),
];

export const validateDateRangeQuery = [
  query('startDate')
    .optional()
    .isISO8601()
    .withMessage('Start date must be in ISO 8601 format (YYYY-MM-DD)')
    .toDate(),
  query('endDate')
    .optional()
    .isISO8601()
    .withMessage('End date must be in ISO 8601 format (YYYY-MM-DD)')
    .toDate()
    .custom((endDate, { req }) => {
      if (req.query?.startDate && endDate < req.query.startDate) {
        throw new Error('End date must be after start date');
      }
      return true;
    }),
];

// Combined validation schemas for specific endpoints
export const countriesValidation = {
  getCountries: [],
  getCountryInfo: [...validateCountryCodeParam],
};

export const calendarValidation = {
  addHolidays: [...validateUserIdParam, ...validateAddHolidaysRequest],
  getCalendarEvents: [
    ...validateUserIdParam,
    ...validatePaginationQuery,
    ...validateDateRangeQuery,
  ],
  removeCalendarEvent: [...validateUserIdParam, ...validateEventIdParam],
};

export const usersValidation = {
  getAllUsers: [...validatePaginationQuery],
  getUserById: [...validateUserIdParam],
  createUser: [...validateCreateUserRequest],
  deleteUser: [...validateUserIdParam],
  checkUserExists: [...validateUserIdParam],
};

// Validation constants for reuse
export const VALIDATION_CONSTANTS = {
  COUNTRY_CODE_PATTERN,
  UUID_PATTERN,
  EMAIL_MAX_LENGTH,
  YEAR_MIN,
  YEAR_MAX,
  MAX_HOLIDAYS_PER_REQUEST: 50,
  MAX_PAGE_LIMIT: 100,
} as const;
