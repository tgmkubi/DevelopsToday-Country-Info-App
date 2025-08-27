import { Request, Response, NextFunction } from 'express';
import { Repository } from 'typeorm';
import { CalendarController } from '../calendarController';
import { CalendarService, CalendarServiceError } from '../../services/CalendarService';
import { CalendarEvent } from '../../entities/CalendarEvent';
import { User } from '../../entities/User';

// Mock the dependencies
jest.mock('../../services/CalendarService');
jest.mock('../../utils/logger');

describe('CalendarController Unit Tests', () => {
  let calendarController: CalendarController;
  let mockCalendarEventRepository: jest.Mocked<Repository<CalendarEvent>>;
  let mockUserRepository: jest.Mocked<Repository<User>>;
  let mockCalendarService: jest.Mocked<CalendarService>;
  let mockRequest: Partial<Request>;
  let mockResponse: Partial<Response>;
  let mockNext: NextFunction;

  const mockUser: User = {
    id: '123e4567-e89b-12d3-a456-426614174000',
    email: 'test@example.com',
    calendarEvents: [],
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const mockCalendarEvent: CalendarEvent = {
    id: 'event-123',
    userId: '123e4567-e89b-12d3-a456-426614174000',
    title: 'New Year\'s Day',
    date: new Date('2024-01-01'),
    countryCode: 'US',
    holidayType: 'Public',
    user: mockUser,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(() => {
    // Create mock repositories
    mockCalendarEventRepository = {} as jest.Mocked<Repository<CalendarEvent>>;
    mockUserRepository = {} as jest.Mocked<Repository<User>>;

    // Create controller instance
    calendarController = new CalendarController(mockCalendarEventRepository, mockUserRepository);

    // Mock the CalendarService
    mockCalendarService = (calendarController as any).calendarService;

    // Create mock request, response, and next function
    mockRequest = {
      params: {},
      body: {},
    };

    mockResponse = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };

    mockNext = jest.fn();

    // Reset all mocks
    jest.clearAllMocks();
  });

  describe('addHolidaysToCalendar', () => {
    beforeEach(() => {
      mockRequest.params = { userId: '123e4567-e89b-12d3-a456-426614174000' };
      mockRequest.body = {
        countryCode: 'US',
        year: 2024,
      };
    });

    it('should successfully add holidays to calendar', async () => {
      mockCalendarService.addHolidaysToCalendar.mockResolvedValue([mockCalendarEvent]);

      await calendarController.addHolidaysToCalendar(
        mockRequest as any,
        mockResponse as Response,
        mockNext
      );

      expect(mockCalendarService.addHolidaysToCalendar).toHaveBeenCalledWith(
        '123e4567-e89b-12d3-a456-426614174000',
        { countryCode: 'US', year: 2024 }
      );

      expect(mockResponse.status).toHaveBeenCalledWith(201);
      expect(mockResponse.json).toHaveBeenCalledWith({
        success: true,
        data: [mockCalendarEvent],
        message: 'Successfully added 1 holidays to calendar',
        timestamp: expect.any(String),
      });

      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should handle CalendarServiceError and call next', async () => {
      const error = new CalendarServiceError('User not found', 404);
      mockCalendarService.addHolidaysToCalendar.mockRejectedValue(error);

      await calendarController.addHolidaysToCalendar(
        mockRequest as any,
        mockResponse as Response,
        mockNext
      );

      expect(mockNext).toHaveBeenCalledWith(error);
      expect(mockResponse.status).not.toHaveBeenCalled();
      expect(mockResponse.json).not.toHaveBeenCalled();
    });

    it('should handle generic errors and call next', async () => {
      const error = new Error('Generic error');
      mockCalendarService.addHolidaysToCalendar.mockRejectedValue(error);

      await calendarController.addHolidaysToCalendar(
        mockRequest as any,
        mockResponse as Response,
        mockNext
      );

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe('getUserCalendarEvents', () => {
    beforeEach(() => {
      mockRequest.params = { userId: '123e4567-e89b-12d3-a456-426614174000' };
    });

    it('should successfully retrieve user calendar events', async () => {
      mockCalendarService.getUserCalendarEvents.mockResolvedValue([mockCalendarEvent]);

      await calendarController.getUserCalendarEvents(
        mockRequest as any,
        mockResponse as Response,
        mockNext
      );

      expect(mockCalendarService.getUserCalendarEvents).toHaveBeenCalledWith(
        '123e4567-e89b-12d3-a456-426614174000'
      );

      expect(mockResponse.status).toHaveBeenCalledWith(200);
      expect(mockResponse.json).toHaveBeenCalledWith({
        success: true,
        data: [mockCalendarEvent],
        message: 'Retrieved 1 calendar events',
        timestamp: expect.any(String),
      });

      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should return empty array when no events found', async () => {
      mockCalendarService.getUserCalendarEvents.mockResolvedValue([]);

      await calendarController.getUserCalendarEvents(
        mockRequest as any,
        mockResponse as Response,
        mockNext
      );

      expect(mockResponse.json).toHaveBeenCalledWith({
        success: true,
        data: [],
        message: 'Retrieved 0 calendar events',
        timestamp: expect.any(String),
      });
    });

    it('should handle CalendarServiceError and call next', async () => {
      const error = new CalendarServiceError('User not found', 404);
      mockCalendarService.getUserCalendarEvents.mockRejectedValue(error);

      await calendarController.getUserCalendarEvents(
        mockRequest as any,
        mockResponse as Response,
        mockNext
      );

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe('removeCalendarEvent', () => {
    beforeEach(() => {
      mockRequest.params = {
        userId: '123e4567-e89b-12d3-a456-426614174000',
        eventId: '456e7890-e89b-12d3-a456-426614174001',
      };
    });

    it('should successfully remove calendar event', async () => {
      mockCalendarService.removeCalendarEvent.mockResolvedValue(undefined);

      await calendarController.removeCalendarEvent(
        mockRequest as any,
        mockResponse as Response,
        mockNext
      );

      expect(mockCalendarService.removeCalendarEvent).toHaveBeenCalledWith(
        '123e4567-e89b-12d3-a456-426614174000',
        '456e7890-e89b-12d3-a456-426614174001'
      );

      expect(mockResponse.status).toHaveBeenCalledWith(200);
      expect(mockResponse.json).toHaveBeenCalledWith({
        success: true,
        data: null,
        message: 'Calendar event successfully removed',
        timestamp: expect.any(String),
      });

      expect(mockNext).not.toHaveBeenCalled();
    });

    it('should handle CalendarServiceError and call next', async () => {
      const error = new CalendarServiceError('Calendar event not found', 404);
      mockCalendarService.removeCalendarEvent.mockRejectedValue(error);

      await calendarController.removeCalendarEvent(
        mockRequest as any,
        mockResponse as Response,
        mockNext
      );

      expect(mockNext).toHaveBeenCalledWith(error);
    });
  });

  describe('Error handling middleware', () => {
    let mockError: any;
    let mockReq: Partial<Request>;
    let mockRes: Partial<Response>;
    let mockNextFunction: NextFunction;

    beforeEach(() => {
      mockReq = {};
      mockRes = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn().mockReturnThis(),
      };
      mockNextFunction = jest.fn();
    });

    it('should handle CalendarServiceError with user not found', () => {
      mockError = new CalendarServiceError('User not found: test-user', 404);

      CalendarController.handleCalendarErrors(
        mockError,
        mockReq as Request,
        mockRes as Response,
        mockNextFunction
      );

      expect(mockRes.status).toHaveBeenCalledWith(404);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        error: {
          code: 'USER_NOT_FOUND',
          message: 'User not found: test-user',
        },
        timestamp: expect.any(String),
      });

      expect(mockNextFunction).not.toHaveBeenCalled();
    });

    it('should handle CalendarServiceError with calendar event not found', () => {
      mockError = new CalendarServiceError('Calendar event not found: test-event', 404);

      CalendarController.handleCalendarErrors(
        mockError,
        mockReq as Request,
        mockRes as Response,
        mockNextFunction
      );

      expect(mockRes.status).toHaveBeenCalledWith(404);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        error: {
          code: 'CALENDAR_EVENT_NOT_FOUND',
          message: 'Calendar event not found: test-event',
        },
        timestamp: expect.any(String),
      });
    });

    it('should handle CalendarServiceError with validation error', () => {
      mockError = new CalendarServiceError('Invalid request data', 400);

      CalendarController.handleCalendarErrors(
        mockError,
        mockReq as Request,
        mockRes as Response,
        mockNextFunction
      );

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        error: {
          code: 'INVALID_REQUEST_DATA',
          message: 'Invalid request data',
        },
        timestamp: expect.any(String),
      });
    });

    it('should handle CalendarServiceError with external service error', () => {
      mockError = new CalendarServiceError('External service unavailable', 503);

      CalendarController.handleCalendarErrors(
        mockError,
        mockReq as Request,
        mockRes as Response,
        mockNextFunction
      );

      expect(mockRes.status).toHaveBeenCalledWith(503);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        error: {
          code: 'EXTERNAL_SERVICE_UNAVAILABLE',
          message: 'External service unavailable',
        },
        timestamp: expect.any(String),
      });
    });

    it('should handle CalendarServiceError with internal error', () => {
      mockError = new CalendarServiceError('Internal error', 500);

      CalendarController.handleCalendarErrors(
        mockError,
        mockReq as Request,
        mockRes as Response,
        mockNextFunction
      );

      expect(mockRes.status).toHaveBeenCalledWith(500);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Internal error',
        },
        timestamp: expect.any(String),
      });
    });

    it('should pass non-CalendarServiceError to next middleware', () => {
      mockError = new Error('Generic error');

      CalendarController.handleCalendarErrors(
        mockError,
        mockReq as Request,
        mockRes as Response,
        mockNextFunction
      );

      expect(mockNextFunction).toHaveBeenCalledWith(mockError);
      expect(mockRes.status).not.toHaveBeenCalled();
      expect(mockRes.json).not.toHaveBeenCalled();
    });
  });
});