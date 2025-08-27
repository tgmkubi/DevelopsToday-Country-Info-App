import request from 'supertest';
import express from 'express';
import { Repository } from 'typeorm';
import { CalendarController } from '../calendarController';
import { CalendarService } from '../../services/CalendarService';
import { CalendarEvent } from '../../entities/CalendarEvent';
import { User } from '../../entities/User';

// Mock the dependencies
jest.mock('../../services/CalendarService');
jest.mock('../../utils/logger');

describe('CalendarController Integration Tests', () => {
  let app: express.Application;
  let mockCalendarEventRepository: jest.Mocked<Repository<CalendarEvent>>;
  let mockUserRepository: jest.Mocked<Repository<User>>;
  let mockCalendarService: jest.Mocked<CalendarService>;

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

    // Create Express app
    app = express();
    app.use(express.json());

    // Create controller instance
    const calendarController = new CalendarController(mockCalendarEventRepository, mockUserRepository);

    // Mock the CalendarService
    mockCalendarService = (calendarController as any).calendarService;

    // Set up routes
    app.post(
      '/users/:userId/calendar/holidays',
      CalendarController.validateAddHolidaysRequest,
      calendarController.addHolidaysToCalendar.bind(calendarController)
    );

    app.get(
      '/users/:userId/calendar/events',
      CalendarController.validateGetCalendarEventsRequest,
      calendarController.getUserCalendarEvents.bind(calendarController)
    );

    app.delete(
      '/users/:userId/calendar/events/:eventId',
      CalendarController.validateRemoveCalendarEventRequest,
      calendarController.removeCalendarEvent.bind(calendarController)
    );

    // Apply error handling middleware
    app.use(CalendarController.handleCalendarErrors);

    // Reset all mocks
    jest.clearAllMocks();
  });

  describe('POST /users/:userId/calendar/holidays', () => {
    const validRequest = {
      countryCode: 'US',
      year: 2024,
    };

    it('should successfully add holidays to calendar', async () => {
      mockCalendarService.addHolidaysToCalendar.mockResolvedValue([mockCalendarEvent]);

      const response = await request(app)
        .post('/users/123e4567-e89b-12d3-a456-426614174000/calendar/holidays')
        .send(validRequest)
        .expect(201);

      expect(response.body).toEqual({
        success: true,
        data: [expect.objectContaining({
          id: 'event-123',
          title: 'New Year\'s Day',
          userId: '123e4567-e89b-12d3-a456-426614174000',
        })],
        message: 'Successfully added 1 holidays to calendar',
        timestamp: expect.any(String),
      });

      expect(mockCalendarService.addHolidaysToCalendar).toHaveBeenCalledWith(
        '123e4567-e89b-12d3-a456-426614174000',
        validRequest
      );
    });

    it('should add holidays with specific holiday filter', async () => {
      const requestWithHolidays = {
        ...validRequest,
        holidays: ['Christmas', 'New Year'],
      };

      mockCalendarService.addHolidaysToCalendar.mockResolvedValue([mockCalendarEvent]);

      const response = await request(app)
        .post('/users/123e4567-e89b-12d3-a456-426614174000/calendar/holidays')
        .send(requestWithHolidays)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(mockCalendarService.addHolidaysToCalendar).toHaveBeenCalledWith(
        '123e4567-e89b-12d3-a456-426614174000',
        requestWithHolidays
      );
    });

    it('should return 400 for invalid user ID', async () => {
      const response = await request(app)
        .post('/users/invalid-uuid/calendar/holidays')
        .send(validRequest)
        .expect(400);

      expect(response.body).toEqual({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid request parameters',
          details: expect.arrayContaining([
            expect.objectContaining({
              msg: 'User ID must be a valid UUID',
            }),
          ]),
        },
        timestamp: expect.any(String),
      });
    });

    it('should return 400 for invalid country code', async () => {
      const invalidRequest = { ...validRequest, countryCode: 'INVALID' };

      const response = await request(app)
        .post('/users/123e4567-e89b-12d3-a456-426614174000/calendar/holidays')
        .send(invalidRequest)
        .expect(400);

      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(response.body.error.details).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            msg: 'Country code must be exactly 2 characters',
          }),
        ])
      );
    });

    it('should return 400 for invalid year', async () => {
      const invalidRequest = { ...validRequest, year: 1999 };

      const response = await request(app)
        .post('/users/123e4567-e89b-12d3-a456-426614174000/calendar/holidays')
        .send(invalidRequest)
        .expect(400);

      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(response.body.error.details).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            msg: 'Year must be between 2000 and 2030',
          }),
        ])
      );
    });

    it('should return 400 for invalid holidays array', async () => {
      const invalidRequest = { ...validRequest, holidays: ['valid', 123] };

      const response = await request(app)
        .post('/users/123e4567-e89b-12d3-a456-426614174000/calendar/holidays')
        .send(invalidRequest)
        .expect(400);

      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('should return 404 when user is not found', async () => {
      const CalendarServiceError = require('../../services/CalendarService').CalendarServiceError;
      mockCalendarService.addHolidaysToCalendar.mockRejectedValue(
        new CalendarServiceError('User not found: 123e4567-e89b-12d3-a456-426614174000', 404)
      );

      const response = await request(app)
        .post('/users/123e4567-e89b-12d3-a456-426614174000/calendar/holidays')
        .send(validRequest)
        .expect(404);

      expect(response.body).toEqual({
        success: false,
        error: {
          code: 'USER_NOT_FOUND',
          message: 'User not found: 123e4567-e89b-12d3-a456-426614174000',
        },
        timestamp: expect.any(String),
      });
    });
  });

  describe('GET /users/:userId/calendar/events', () => {
    it('should successfully retrieve user calendar events', async () => {
      mockCalendarService.getUserCalendarEvents.mockResolvedValue([mockCalendarEvent]);

      const response = await request(app)
        .get('/users/123e4567-e89b-12d3-a456-426614174000/calendar/events')
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        data: [expect.objectContaining({
          id: 'event-123',
          title: 'New Year\'s Day',
          userId: '123e4567-e89b-12d3-a456-426614174000',
        })],
        message: 'Retrieved 1 calendar events',
        timestamp: expect.any(String),
      });

      expect(mockCalendarService.getUserCalendarEvents).toHaveBeenCalledWith(
        '123e4567-e89b-12d3-a456-426614174000'
      );
    });

    it('should return empty array when user has no events', async () => {
      mockCalendarService.getUserCalendarEvents.mockResolvedValue([]);

      const response = await request(app)
        .get('/users/123e4567-e89b-12d3-a456-426614174000/calendar/events')
        .expect(200);

      expect(response.body.data).toEqual([]);
      expect(response.body.message).toBe('Retrieved 0 calendar events');
    });

    it('should return 400 for invalid user ID', async () => {
      const response = await request(app)
        .get('/users/invalid-uuid/calendar/events')
        .expect(400);

      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('should return 404 when user is not found', async () => {
      const CalendarServiceError = require('../../services/CalendarService').CalendarServiceError;
      mockCalendarService.getUserCalendarEvents.mockRejectedValue(
        new CalendarServiceError('User not found: 123e4567-e89b-12d3-a456-426614174000', 404)
      );

      const response = await request(app)
        .get('/users/123e4567-e89b-12d3-a456-426614174000/calendar/events')
        .expect(404);

      expect(response.body.error.code).toBe('USER_NOT_FOUND');
    });
  });

  describe('DELETE /users/:userId/calendar/events/:eventId', () => {
    it('should successfully remove calendar event', async () => {
      mockCalendarService.removeCalendarEvent.mockResolvedValue(undefined);

      const response = await request(app)
        .delete('/users/123e4567-e89b-12d3-a456-426614174000/calendar/events/456e7890-e89b-12d3-a456-426614174001')
        .expect(200);

      expect(response.body).toEqual({
        success: true,
        data: null,
        message: 'Calendar event successfully removed',
        timestamp: expect.any(String),
      });

      expect(mockCalendarService.removeCalendarEvent).toHaveBeenCalledWith(
        '123e4567-e89b-12d3-a456-426614174000',
        '456e7890-e89b-12d3-a456-426614174001'
      );
    });

    it('should return 400 for invalid user ID', async () => {
      const response = await request(app)
        .delete('/users/invalid-uuid/calendar/events/456e7890-e89b-12d3-a456-426614174001')
        .expect(400);

      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('should return 400 for invalid event ID', async () => {
      const response = await request(app)
        .delete('/users/123e4567-e89b-12d3-a456-426614174000/calendar/events/invalid-uuid')
        .expect(400);

      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('should return 404 when calendar event is not found', async () => {
      const CalendarServiceError = require('../../services/CalendarService').CalendarServiceError;
      mockCalendarService.removeCalendarEvent.mockRejectedValue(
        new CalendarServiceError('Calendar event not found: 456e7890-e89b-12d3-a456-426614174001', 404)
      );

      const response = await request(app)
        .delete('/users/123e4567-e89b-12d3-a456-426614174000/calendar/events/456e7890-e89b-12d3-a456-426614174001')
        .expect(404);

      expect(response.body.error.code).toBe('CALENDAR_EVENT_NOT_FOUND');
    });
  });
});