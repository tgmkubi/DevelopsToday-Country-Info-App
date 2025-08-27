import { Request, Response, NextFunction } from 'express';
import {
  CountriesService,
  CountriesServiceError,
} from '../services/CountriesService';
import { logger } from '../utils/logger';
import {
  ApiResponse,
  ErrorResponse,
  ErrorCode,
  HttpStatus,
  GetCountriesResponse,
  GetCountryInfoParams,
  GetCountryInfoResponse,
} from '../types/api';
import { countriesValidation } from '../validation/schemas';

export class CountriesController {
  private readonly countriesService: CountriesService;

  constructor() {
    this.countriesService = new CountriesService();
  }

  /**
   * Validation middleware for country code parameter
   */
  static validateCountryCode = countriesValidation.getCountryInfo; /**
   * Get list of available countries
   * GET /countries
   */
  async getAvailableCountries(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      logger.info('GET /countries - Fetching available countries');

      const countries = await this.countriesService.getAvailableCountries();

      const response: GetCountriesResponse = {
        success: true,
        data: countries,
        message: `Retrieved ${countries.length} available countries`,
        timestamp: new Date().toISOString(),
      };

      logger.info(
        `GET /countries - Successfully returned ${countries.length} countries`
      );
      res.status(HttpStatus.OK).json(response);
    } catch (error) {
      logger.error(
        'GET /countries - Error fetching available countries:',
        error
      );
      next(error);
    }
  }

  /**
   * Get detailed information about a specific country
   * GET /countries/:countryCode
   */
  async getCountryInfo(
    req: Request<GetCountryInfoParams>,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const { countryCode } = req.params;
      logger.info(
        `GET /countries/${countryCode} - Fetching country information`
      );

      const countryInfo =
        await this.countriesService.getCountryInfo(countryCode);

      const response: GetCountryInfoResponse = {
        success: true,
        data: countryInfo,
        message: `Retrieved information for ${countryInfo.name}`,
        timestamp: new Date().toISOString(),
      };

      logger.info(
        `GET /countries/${countryCode} - Successfully returned country info for ${countryInfo.name}`,
        {
          dataAvailability: countryInfo.dataAvailability,
        }
      );
      res.status(HttpStatus.OK).json(response);
    } catch (error) {
      logger.error(
        `GET /countries/${req.params.countryCode} - Error fetching country info:`,
        error
      );
      next(error);
    }
  }

  /**
   * Error handling middleware for Countries controller
   */
  static handleCountriesErrors = (
    error: any,
    req: Request,
    res: Response,
    next: NextFunction
  ) => {
    if (error instanceof CountriesServiceError) {
      const statusCode = error.statusCode || HttpStatus.INTERNAL_SERVER_ERROR;
      let errorCode: ErrorCode;

      switch (statusCode) {
        case HttpStatus.NOT_FOUND:
          errorCode = ErrorCode.COUNTRY_NOT_FOUND;
          break;
        case HttpStatus.BAD_REQUEST:
          errorCode = ErrorCode.INVALID_COUNTRY_CODE;
          break;
        case HttpStatus.SERVICE_UNAVAILABLE:
          errorCode = ErrorCode.EXTERNAL_SERVICE_UNAVAILABLE;
          break;
        default:
          errorCode = ErrorCode.INTERNAL_ERROR;
      }

      const errorResponse: ErrorResponse = {
        success: false,
        error: {
          code: errorCode,
          message: error.message,
        },
        timestamp: new Date().toISOString(),
      };

      return res.status(statusCode).json(errorResponse);
    }

    // Pass to global error handler for other errors
    next(error);
  };
}
