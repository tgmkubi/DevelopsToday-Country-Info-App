/**
 * Centralized API types for request/response interfaces
 * Provides type safety across all endpoints
 */

// Base API Response Types
export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
  timestamp: string;
}

export interface ErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: any;
  };
  timestamp: string;
}

export interface ValidationErrorDetail {
  field: string;
  message: string;
  value?: any;
}

// Countries API Types
export interface Country {
  countryCode: string;
  name: string;
}

export interface BorderCountry {
  commonName: string;
  officialName: string;
  countryCode: string;
  region: string;
}

export interface PopulationDataPoint {
  year: number;
  value: number;
}

export interface CountryInfo {
  countryCode: string;
  name: string;
  borderCountries: BorderCountry[];
  populationData: PopulationDataPoint[];
  flagUrl: string;
  dataAvailability: {
    borders: boolean;
    population: boolean;
    flag: boolean;
  };
}

// Countries Request/Response Types
export interface GetCountriesResponse extends ApiResponse<Country[]> {}

export interface GetCountryInfoParams {
  countryCode: string;
}

export interface GetCountryInfoResponse extends ApiResponse<CountryInfo> {}

// Calendar API Types
export interface AddHolidaysRequest {
  countryCode: string;
  year: number;
  holidays?: string[];
}

export interface CalendarEventResponse {
  id: string;
  userId: string;
  title: string;
  date: string; // ISO date string
  countryCode: string;
  holidayType: string;
  createdAt: string; // ISO date string
  updatedAt: string; // ISO date string
}

// Calendar Request/Response Types
export interface AddHolidaysParams {
  userId: string;
}

export interface AddHolidaysResponse
  extends ApiResponse<CalendarEventResponse[]> {}

export interface GetCalendarEventsParams {
  userId: string;
}

export interface GetCalendarEventsResponse
  extends ApiResponse<CalendarEventResponse[]> {}

export interface RemoveCalendarEventParams {
  userId: string;
  eventId: string;
}

export interface RemoveCalendarEventResponse extends ApiResponse<null> {}

// Users API Types
export interface CreateUserRequest {
  email: string;
}

export interface UserResponse {
  id: string;
  email: string;
  createdAt: string; // ISO date string
  updatedAt: string; // ISO date string
}

// Users Request/Response Types
export interface GetUsersResponse extends ApiResponse<UserResponse[]> {}

export interface GetUserParams {
  userId: string;
}

export interface GetUserResponse extends ApiResponse<UserResponse> {}

export interface CreateUserResponse extends ApiResponse<UserResponse> {}

export interface DeleteUserParams {
  userId: string;
}

export interface DeleteUserResponse extends ApiResponse<null> {}

export interface CheckUserExistsParams {
  userId: string;
}

// Error Code Enums
export enum ErrorCode {
  // Validation Errors
  VALIDATION_ERROR = 'VALIDATION_ERROR',

  // Countries Errors
  COUNTRY_NOT_FOUND = 'COUNTRY_NOT_FOUND',
  INVALID_COUNTRY_CODE = 'INVALID_COUNTRY_CODE',

  // Calendar Errors
  CALENDAR_EVENT_NOT_FOUND = 'CALENDAR_EVENT_NOT_FOUND',

  // Users Errors
  USER_NOT_FOUND = 'USER_NOT_FOUND',
  USER_ALREADY_EXISTS = 'USER_ALREADY_EXISTS',
  INVALID_REQUEST_DATA = 'INVALID_REQUEST_DATA',

  // External Service Errors
  EXTERNAL_SERVICE_UNAVAILABLE = 'EXTERNAL_SERVICE_UNAVAILABLE',

  // Generic Errors
  INTERNAL_ERROR = 'INTERNAL_ERROR',
  RATE_LIMIT_EXCEEDED = 'RATE_LIMIT_EXCEEDED',
}

// HTTP Status Codes
export enum HttpStatus {
  OK = 200,
  CREATED = 201,
  BAD_REQUEST = 400,
  NOT_FOUND = 404,
  CONFLICT = 409,
  TOO_MANY_REQUESTS = 429,
  INTERNAL_SERVER_ERROR = 500,
  SERVICE_UNAVAILABLE = 503,
}
