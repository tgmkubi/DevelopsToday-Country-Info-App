import { Request, Response, NextFunction } from 'express';
import { CountriesController } from '../countriesController';
import { CountriesService, CountriesServiceError } from '../../services/CountriesService';

// Mock the CountriesService
jest.mock('../../services/CountriesService');
jest.mock('../../utils/logger');

const MockedCountriesService = CountriesService as jest.MockedClass<typeof CountriesService>;

describe('CountriesController Unit Tests', () => {
  let controller: CountriesController;
  let mockCountriesService: jest.Mocked<CountriesService>;
  let mockRequest: Partial<Request>;
  let mockResponse: Partial<Response>;
  let mockNext: NextFunction;

  beforeEach(() => {
    jest.clearAllMocks();
    
    mockCountriesService = {
      getAvailableCountries: jest.fn(),
      getCountryInfo: jest.fn(),
    } as any;

    MockedCountriesService.mockImplementation(() => mockCountriesService);

    controller = new CountriesController();

    mockRequest = {};
    mockResponse = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };
    mockNext = jest.fn();
  });

  describe('getAvailableCountries', () => {
    it('should return available countries successfully', async () => {
      // Arrange
      const mockCountries = [
        { countryCode: 'US', name: 'United States' },
        { countryCode: 'CA', name: 'Canada' },
      ];
      mockCountriesService.getAvailableCountries.mockResolvedValue(mockCountries);

      // Act
      await controller.getAvailableCountries(
        mockRequest as any,
        mockResponse as Response,
        mockNext
      );

      // Assert
      expect(mockResponse.status).toHaveBeenCalledWith(200);
      expect(mockResponse.json).toHaveBeenCalledWith({
        success: true,
        data: mockCountries,
        message: 'Retrieved 2 available countries',
        timestamp: expect.any(String),
      });
      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should call next with error when service throws', async () => {
      // Arrange
      const error = new CountriesServiceError('Service error', 503);
      mockCountriesService.getAvailableCountries.mockRejectedValue(error);

      // Act
      await controller.getAvailableCountries(
        mockRequest as any,
        mockResponse as Response,
        mockNext
      );

      // Assert
      expect(mockNext).toHaveBeenCalledWith(error);
      expect(mockResponse.status).not.toHaveBeenCalled();
      expect(mockResponse.json).not.toHaveBeenCalled();
    });
  });

  describe('getCountryInfo', () => {
    beforeEach(() => {
      mockRequest.params = { countryCode: 'US' };
    });

    it('should return country info successfully', async () => {
      // Arrange
      const mockCountryInfo = {
        countryCode: 'US',
        name: 'United States',
        borderCountries: [],
        populationData: [],
        flagUrl: '',
        dataAvailability: { borders: false, population: false, flag: false },
      };
      mockCountriesService.getCountryInfo.mockResolvedValue(mockCountryInfo);

      // Act
      await controller.getCountryInfo(
        mockRequest as any,
        mockResponse as Response,
        mockNext
      );

      // Assert
      expect(mockResponse.status).toHaveBeenCalledWith(200);
      expect(mockResponse.json).toHaveBeenCalledWith({
        success: true,
        data: mockCountryInfo,
        message: 'Retrieved information for United States',
        timestamp: expect.any(String),
      });
      expect(mockCountriesService.getCountryInfo).toHaveBeenCalledWith('US');
    });

    it('should call next with error when service throws', async () => {
      // Arrange
      const error = new CountriesServiceError('Country not found', 404);
      mockCountriesService.getCountryInfo.mockRejectedValue(error);

      // Act
      await controller.getCountryInfo(
        mockRequest as any,
        mockResponse as Response,
        mockNext
      );

      // Assert
      expect(mockNext).toHaveBeenCalledWith(error);
      expect(mockResponse.status).not.toHaveBeenCalled();
      expect(mockResponse.json).not.toHaveBeenCalled();
    });
  });
});