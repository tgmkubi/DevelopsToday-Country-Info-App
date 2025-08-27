import axios, { AxiosInstance, AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import { logger, loggers } from '../../utils/logger';
import { CircuitBreaker } from '../../utils/circuitBreaker';

// Extend axios config to include metadata
declare module 'axios' {
  interface InternalAxiosRequestConfig {
    metadata?: {
      startTime: number;
    };
  }
}

export interface AvailableCountry {
  countryCode: string;
  name: string;
}

export interface CountryBorder {
  commonName: string;
  officialName: string;
  countryCode: string;
  region: string;
}

export interface PublicHoliday {
  date: string;
  localName: string;
  name: string;
  countryCode: string;
  fixed: boolean;
  global: boolean;
  counties?: string[];
  launchYear?: number;
  types: string[];
}

export class DateNagerApiError extends Error {
  constructor(
    message: string,
    public statusCode?: number,
    public originalError?: Error
  ) {
    super(message);
    this.name = 'DateNagerApiError';
  }
}

export class DateNagerApiService {
  private readonly httpClient: AxiosInstance;
  private readonly baseUrl: string;
  private readonly timeout: number;
  private readonly retryAttempts: number;
  private readonly retryDelay: number;
  private readonly circuitBreaker: CircuitBreaker;

  constructor() {
    this.baseUrl = process.env.DATE_NAGER_BASE_URL || 'https://date.nager.at/api/v3';
    this.timeout = parseInt(process.env.API_TIMEOUT || '5000', 10);
    this.retryAttempts = parseInt(process.env.API_RETRY_ATTEMPTS || '3', 10);
    this.retryDelay = parseInt(process.env.API_RETRY_DELAY || '1000', 10);

    this.httpClient = axios.create({
      baseURL: this.baseUrl,
      timeout: this.timeout,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'CountryInfoAPI/1.0.0',
      },
    });

    this.setupInterceptors();

    // Initialize circuit breaker
    this.circuitBreaker = new CircuitBreaker('DateNagerAPI', {
      failureThreshold: parseInt(process.env.CIRCUIT_BREAKER_FAILURE_THRESHOLD || '5', 10),
      recoveryTimeout: parseInt(process.env.CIRCUIT_BREAKER_RECOVERY_TIMEOUT || '60000', 10),
      monitoringPeriod: parseInt(process.env.CIRCUIT_BREAKER_MONITORING_PERIOD || '300000', 10),
      expectedErrors: (error) => {
        // Only count server errors (5xx) and network errors as circuit breaker failures
        // Don't count client errors (4xx) as they indicate request issues, not service issues
        return !error.response || error.response.status >= 500;
      },
    });
  }

  private setupInterceptors(): void {
    // Request interceptor for structured logging
    this.httpClient.interceptors.request.use(
      (config) => {
        const startTime = Date.now();
        config.metadata = { startTime };
        
        loggers.externalApi.request(
          'DateNager',
          config.method?.toUpperCase() || 'GET',
          `${this.baseUrl}${config.url}`
        );
        return config;
      },
      (error) => {
        loggers.externalApi.error(
          'DateNager',
          'REQUEST_SETUP',
          error.config?.url || 'unknown',
          error
        );
        return Promise.reject(error);
      }
    );

    // Response interceptor for structured logging and error handling
    this.httpClient.interceptors.response.use(
      (response) => {
        const duration = Date.now() - (response.config.metadata?.startTime || Date.now());
        
        loggers.externalApi.response(
          'DateNager',
          response.config.method?.toUpperCase() || 'GET',
          `${this.baseUrl}${response.config.url}`,
          response.status,
          duration
        );
        return response;
      },
      (error) => {
        const duration = Date.now() - (error.config?.metadata?.startTime || Date.now());
        
        if (error.response) {
          loggers.externalApi.response(
            'DateNager',
            error.config.method?.toUpperCase() || 'GET',
            `${this.baseUrl}${error.config.url}`,
            error.response.status,
            duration
          );
        } else {
          loggers.externalApi.error(
            'DateNager',
            error.config?.method?.toUpperCase() || 'GET',
            `${this.baseUrl}${error.config?.url}`,
            error
          );
        }
        return Promise.reject(error);
      }
    );
  }

  private async makeRequestWithRetry<T>(
    requestFn: () => Promise<AxiosResponse<T>>,
    operation: string
  ): Promise<T> {
    return this.circuitBreaker.execute(async () => {
      let lastError: any;

      for (let attempt = 1; attempt <= this.retryAttempts; attempt++) {
        try {
          const response = await requestFn();
          return response.data;
        } catch (error: any) {
          lastError = error;
          
          if (error.response?.status >= 400 && error.response?.status < 500) {
            // Don't retry client errors (4xx)
            throw new DateNagerApiError(
              `Date Nager API client error: ${error.response.status} ${error.response.statusText}`,
              error.response.status,
              error
            );
          }

          if (attempt === this.retryAttempts) {
            break;
          }

          const delay = this.retryDelay * Math.pow(2, attempt - 1); // Exponential backoff
          logger.warn(`Date Nager API ${operation} attempt ${attempt} failed, retrying in ${delay}ms`);
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      }

      throw new DateNagerApiError(
        `Date Nager API ${operation} failed after ${this.retryAttempts} attempts`,
        lastError?.response?.status,
        lastError
      );
    });
  }

  /**
   * Get list of available countries from Date Nager API
   * @returns Promise<AvailableCountry[]> List of available countries
   */
  async getAvailableCountries(): Promise<AvailableCountry[]> {
    try {
      logger.info('Fetching available countries from Date Nager API');
      
      const data = await this.makeRequestWithRetry(
        () => this.httpClient.get<AvailableCountry[]>('/AvailableCountries'),
        'getAvailableCountries'
      );

      logger.info(`Successfully fetched ${data.length} available countries`);
      return data;
    } catch (error) {
      if (error instanceof DateNagerApiError) {
        throw error;
      }
      throw new DateNagerApiError('Failed to fetch available countries', undefined, error as Error);
    }
  }

  /**
   * Get country information including border countries
   * @param countryCode 2-letter country code (ISO 3166-1 alpha-2)
   * @returns Promise<CountryBorder[]> List of border countries
   */
  async getCountryInfo(countryCode: string): Promise<CountryBorder[]> {
    try {
      if (!countryCode || countryCode.length !== 2) {
        throw new DateNagerApiError('Invalid country code. Must be 2-letter ISO code.');
      }

      logger.info(`Fetching country info for ${countryCode} from Date Nager API`);
      
      const data = await this.makeRequestWithRetry(
        () => this.httpClient.get<CountryBorder[]>(`/CountryInfo/${countryCode.toUpperCase()}`),
        'getCountryInfo'
      );

      logger.info(`Successfully fetched country info for ${countryCode}`);
      return data;
    } catch (error) {
      if (error instanceof DateNagerApiError) {
        throw error;
      }
      throw new DateNagerApiError(
        `Failed to fetch country info for ${countryCode}`,
        undefined,
        error as Error
      );
    }
  }

  /**
   * Get public holidays for a specific country and year
   * @param year Year (between 2000-2030)
   * @param countryCode 2-letter country code (ISO 3166-1 alpha-2)
   * @returns Promise<PublicHoliday[]> List of public holidays
   */
  async getPublicHolidays(year: number, countryCode: string): Promise<PublicHoliday[]> {
    try {
      if (!countryCode || countryCode.length !== 2) {
        throw new DateNagerApiError('Invalid country code. Must be 2-letter ISO code.');
      }

      if (year < 2000 || year > 2030) {
        throw new DateNagerApiError('Invalid year. Must be between 2000 and 2030.');
      }

      logger.info(`Fetching public holidays for ${countryCode} in ${year} from Date Nager API`);
      
      const data = await this.makeRequestWithRetry(
        () => this.httpClient.get<PublicHoliday[]>(`/PublicHolidays/${year}/${countryCode.toUpperCase()}`),
        'getPublicHolidays'
      );

      logger.info(`Successfully fetched ${data.length} public holidays for ${countryCode} in ${year}`);
      return data;
    } catch (error) {
      if (error instanceof DateNagerApiError) {
        throw error;
      }
      throw new DateNagerApiError(
        `Failed to fetch public holidays for ${countryCode} in ${year}`,
        undefined,
        error as Error
      );
    }
  }

  /**
   * Get circuit breaker statistics for monitoring
   * @returns Circuit breaker stats
   */
  getCircuitBreakerStats() {
    return this.circuitBreaker.getStats();
  }

  /**
   * Check if the service is healthy (circuit breaker is closed)
   * @returns boolean indicating service health
   */
  isHealthy(): boolean {
    return this.circuitBreaker.isHealthy();
  }

  /**
   * Manually reset the circuit breaker
   */
  resetCircuitBreaker(): void {
    this.circuitBreaker.manualReset();
  }
}