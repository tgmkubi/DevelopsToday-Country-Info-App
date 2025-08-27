import { Request, Response, NextFunction } from 'express';
import {
  CalendarService,
  CalendarServiceError,
} from '../services/CalendarService';
import { CalendarEvent } from '../entities/CalendarEvent';
import { User } from '../entities/User';
import { Repository } from 'typeorm';
import { logger } from '../utils/logger';
import {
  ApiResponse,
  ErrorResponse,
  ErrorCode,
  HttpStatus,
  AddHolidaysRequest,
  AddHolidaysParams,
  AddHolidaysResponse,
  GetCalendarEventsParams,
  GetCalendarEventsResponse,
  RemoveCalendarEventParams,
  RemoveCalendarEventResponse,
  CalendarEventResponse,
} from '../types/api';
import { calendarValidation } from '../validation/schemas';

export class CalendarController {
  private readonly calendarService: CalendarService;

  constructor(
    calendarEventRepository: Repository<CalendarEvent>,
    userRepository: Repository<User>
  ) {
    this.calendarService = new CalendarService(
      calendarEventRepository,
      userRepository
    );
  }

  /**
   * Validation middleware for add holidays request
   */
  static validateAddHolidaysRequest = calendarValidation.addHolidays;

  /**
   * Validation middleware for get calendar events request
   */
  static validateGetCalendarEventsRequest =
    calendarValidation.getCalendarEvents;

  /**
   * Validation middleware for remove calendar event request
   */
  static validateRemoveCalendarEventRequest =
    calendarValidation.removeCalendarEvent;

  /**
   * Add holidays to user's calendar
   * POST /users/:userId/calendar/holidays
   */
  async addHolidaysToCalendar(
    req: Request<AddHolidaysParams, any, AddHolidaysRequest>,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const { userId } = req.params;
      const holidaysRequest: AddHolidaysRequest = req.body;

      logger.info(
        `POST /users/${userId}/calendar/holidays - Adding holidays to calendar`,
        {
          countryCode: holidaysRequest.countryCode,
          year: holidaysRequest.year,
          specificHolidays: holidaysRequest.holidays?.length || 0,
        }
      );

      const calendarEvents = await this.calendarService.addHolidaysToCalendar(
        userId,
        holidaysRequest
      );

      // Transform entities to response format
      const responseData: CalendarEventResponse[] = calendarEvents.map(
        event => ({
          id: event.id,
          userId: event.userId,
          title: event.title,
          date: event.date.toISOString(),
          countryCode: event.countryCode,
          holidayType: event.holidayType,
          createdAt: event.createdAt.toISOString(),
          updatedAt: event.updatedAt.toISOString(),
        })
      );

      const response: AddHolidaysResponse = {
        success: true,
        data: responseData,
        message: `Successfully added ${calendarEvents.length} holidays to calendar`,
        timestamp: new Date().toISOString(),
      };

      logger.info(
        `POST /users/${userId}/calendar/holidays - Successfully added ${calendarEvents.length} holidays`
      );
      res.status(HttpStatus.CREATED).json(response);
    } catch (error) {
      logger.error(
        `POST /users/${req.params.userId}/calendar/holidays - Error adding holidays:`,
        error
      );
      next(error);
    }
  }

  /**
   * Get user's calendar events
   * GET /users/:userId/calendar/events
   */
  async getUserCalendarEvents(
    req: Request<GetCalendarEventsParams>,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const { userId } = req.params;

      logger.info(
        `GET /users/${userId}/calendar/events - Fetching calendar events`
      );

      const calendarEvents =
        await this.calendarService.getUserCalendarEvents(userId);

      // Transform entities to response format
      const responseData: CalendarEventResponse[] = calendarEvents.map(
        event => ({
          id: event.id,
          userId: event.userId,
          title: event.title,
          date: event.date.toISOString(),
          countryCode: event.countryCode,
          holidayType: event.holidayType,
          createdAt: event.createdAt.toISOString(),
          updatedAt: event.updatedAt.toISOString(),
        })
      );

      const response: GetCalendarEventsResponse = {
        success: true,
        data: responseData,
        message: `Retrieved ${calendarEvents.length} calendar events`,
        timestamp: new Date().toISOString(),
      };

      logger.info(
        `GET /users/${userId}/calendar/events - Successfully returned ${calendarEvents.length} events`
      );
      res.status(HttpStatus.OK).json(response);
    } catch (error) {
      logger.error(
        `GET /users/${req.params.userId}/calendar/events - Error fetching calendar events:`,
        error
      );
      next(error);
    }
  }

  /**
   * Remove a calendar event
   * DELETE /users/:userId/calendar/events/:eventId
   */
  async removeCalendarEvent(
    req: Request<RemoveCalendarEventParams>,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const { userId, eventId } = req.params;

      logger.info(
        `DELETE /users/${userId}/calendar/events/${eventId} - Removing calendar event`
      );

      await this.calendarService.removeCalendarEvent(userId, eventId);

      const response: RemoveCalendarEventResponse = {
        success: true,
        data: null,
        message: 'Calendar event successfully removed',
        timestamp: new Date().toISOString(),
      };

      logger.info(
        `DELETE /users/${userId}/calendar/events/${eventId} - Successfully removed calendar event`
      );
      res.status(HttpStatus.OK).json(response);
    } catch (error) {
      logger.error(
        `DELETE /users/${req.params.userId}/calendar/events/${req.params.eventId} - Error removing calendar event:`,
        error
      );
      next(error);
    }
  }

  /**
   * Error handling middleware for Calendar controller
   */
  static handleCalendarErrors = (
    error: any,
    req: Request,
    res: Response,
    next: NextFunction
  ) => {
    if (error instanceof CalendarServiceError) {
      const statusCode = error.statusCode || HttpStatus.INTERNAL_SERVER_ERROR;
      let errorCode: ErrorCode;

      switch (statusCode) {
        case HttpStatus.NOT_FOUND:
          errorCode = error.message.includes('User not found')
            ? ErrorCode.USER_NOT_FOUND
            : ErrorCode.CALENDAR_EVENT_NOT_FOUND;
          break;
        case HttpStatus.BAD_REQUEST:
          errorCode = ErrorCode.INVALID_REQUEST_DATA;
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
