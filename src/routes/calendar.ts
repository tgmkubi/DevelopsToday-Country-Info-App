import { Router, Request, Response, NextFunction } from 'express';
import { CalendarController } from '../controllers/calendarController';
import { CalendarEvent } from '../entities/CalendarEvent';
import { User } from '../entities/User';
import { Repository } from 'typeorm';
import { databaseConnection } from '../database/connection';
import {
  handleValidationErrors,
  asyncHandler,
  validateJsonContentType,
  validateRequestBody,
} from '../validation';

const router = Router();

// Function to get repositories (will be called when routes are accessed)
const getRepositories = () => {
  const dataSource = databaseConnection.getDataSource();
  return {
    calendarEventRepository: dataSource.getRepository(CalendarEvent),
    userRepository: dataSource.getRepository(User),
  };
};

// Create controller factory function
const createCalendarController = () => {
  const { calendarEventRepository, userRepository } = getRepositories();
  return new CalendarController(calendarEventRepository, userRepository);
};

/**
 * @swagger
 * /users/{userId}/calendar/holidays:
 *   post:
 *     summary: Add holidays to user's calendar
 *     description: |
 *       Adds national holidays from a specific country and year to a user's calendar.
 *       
 *       **Features**:
 *       - Fetches holidays from Date Nager API
 *       - Supports filtering to specific holidays
 *       - Prevents duplicate entries
 *       - Validates user existence before adding events
 *       
 *       **Filtering**: If the `holidays` array is provided, only holidays with matching
 *       names will be added. If omitted, all national holidays for the year will be added.
 *       
 *       **Use Cases**:
 *       - Bulk import national holidays
 *       - Add specific holidays of interest
 *       - Synchronize calendar with national holidays
 *     tags: [Calendar]
 *     parameters:
 *       - $ref: '#/components/parameters/UserId'
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/AddHolidaysRequest'
 *           examples:
 *             allHolidays:
 *               summary: Add all holidays for a year
 *               value:
 *                 countryCode: US
 *                 year: 2024
 *             specificHolidays:
 *               summary: Add specific holidays only
 *               value:
 *                 countryCode: US
 *                 year: 2024
 *                 holidays:
 *                   - Christmas Day
 *                   - New Year's Day
 *                   - Independence Day$'$'
     responses:
 *       201:
 *         description: Holidays successfully added to calendar
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/ApiResponse'
 *                 - type: object
 *                   properties:
 *                     data:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/CalendarEvent'
 *             examples:
 *               success:
 *                 summary: Successfully added holidays
 *                 value:
 *                   success: true
 *                   data:
 *                     - id: "123e4567-e89b-12d3-a456-426614174000"
 *                       userId: "456e7890-e89b-12d3-a456-426614174001"
 *                       title: "Christmas Day"
 *                       date: "2024-12-25T00:00:00.000Z"
 *                       countryCode: "US"
 *                       holidayType: "Public"
 *                       createdAt: "2024-01-15T10:30:00.000Z"
 *                       updatedAt: "2024-01-15T10:30:00.000Z"
 *                     - id: "789e0123-e89b-12d3-a456-426614174002"
 *                       userId: "456e7890-e89b-12d3-a456-426614174001"
 *                       title: "New Year's Day"
 *                       date: "2024-01-01T00:00:00.000Z"
 *                       countryCode: "US"
 *                       holidayType: "Public"
 *                       createdAt: "2024-01-15T10:30:00.000Z"
 *                       updatedAt: "2024-01-15T10:30:00.000Z"
 *                   message: "Successfully added 2 holidays to calendar"
 *                   timestamp: "2024-01-15T10:30:00.000Z"
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 *       503:
 *         $ref: '#/components/responses/ServiceUnavailable'
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.post(
  '/users/:userId/calendar/holidays',
  validateJsonContentType,
  validateRequestBody,
  CalendarController.validateAddHolidaysRequest,
  handleValidationErrors,
  asyncHandler((req: any, res: Response, next: NextFunction) => {
    const controller = createCalendarController();
    controller.addHolidaysToCalendar(req, res, next);
  })
); /**
 * @swagger
 * /users/{userId}/calendar/events:
 *   get:
 *     summary: Get user's calendar events
 *     description: |
 *       Retrieves all calendar events for a specific user, including holidays
 *       that have been added to their calendar.
 *
 *       **Features**:
 *       - Returns all events owned by the user
 *       - Includes complete event details
 *       - Ordered by event date
 *       - Validates user existence
 *
 *       **Use Cases**:
 *       - Display user's calendar
 *       - Export calendar data
 *       - Calendar synchronization
 *     tags: [Calendar]
 *     parameters:
 *       - $ref: '#/components/parameters/UserId'
 *     responses:
 *       200:
 *         description: Successfully retrieved user's calendar events
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/ApiResponse'
 *                 - type: object
 *                   properties:
 *                     data:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/CalendarEvent'
 *             examples:
 *               withEvents:
 *                 summary: User with calendar events
 *                 value:
 *                   success: true
 *                   data:
 *                     - id: "123e4567-e89b-12d3-a456-426614174000"
 *                       userId: "456e7890-e89b-12d3-a456-426614174001"
 *                       title: "Christmas Day"
 *                       date: "2024-12-25T00:00:00.000Z"
 *                       countryCode: "US"
 *                       holidayType: "Public"
 *                       createdAt: "2024-01-15T10:30:00.000Z"
 *                       updatedAt: "2024-01-15T10:30:00.000Z"
 *                     - id: "789e0123-e89b-12d3-a456-426614174002"
 *                       userId: "456e7890-e89b-12d3-a456-426614174001"
 *                       title: "New Year's Day"
 *                       date: "2024-01-01T00:00:00.000Z"
 *                       countryCode: "US"
 *                       holidayType: "Public"
 *                       createdAt: "2024-01-15T10:30:00.000Z"
 *                       updatedAt: "2024-01-15T10:30:00.000Z"
 *                   message: "Retrieved 2 calendar events"
 *                   timestamp: "2024-01-15T10:30:00.000Z"
 *               noEvents:
 *                 summary: User with no events
 *                 value:
 *                   success: true
 *                   data: []
 *                   message: "Retrieved 0 calendar events"
 *                   timestamp: "2024-01-15T10:30:00.000Z"
 *       404:
 *         $ref: '#/components/responses/NotFound'
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.get(
  '/users/:userId/calendar/events',
  CalendarController.validateGetCalendarEventsRequest,
  handleValidationErrors,
  asyncHandler((req: any, res: Response, next: NextFunction) => {
    const controller = createCalendarController();
    controller.getUserCalendarEvents(req, res, next);
  })
);

/**
 * @swagger
 * /users/{userId}/calendar/events/{eventId}:
 *   delete:
 *     summary: Remove a calendar event
 *     description: |
 *       Removes a specific calendar event from a user's calendar.
 *
 *       **Security**: Only the event owner can delete their events.
 *       The system validates that the event belongs to the specified user.
 *
 *       **Use Cases**:
 *       - Remove unwanted holidays
 *       - Clean up calendar events
 *       - Manage calendar content
 *     tags: [Calendar]
 *     parameters:
 *       - $ref: '#/components/parameters/UserId'
 *       - $ref: '#/components/parameters/EventId'
 *     responses:
 *       200:
 *         description: Calendar event successfully removed
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/ApiResponse'
 *                 - type: object
 *                   properties:
 *                     data:
 *                       type: null
 *             examples:
 *               success:
 *                 summary: Successfully removed event
 *                 value:
 *                   success: true
 *                   data: null
 *                   message: "Calendar event successfully removed"
 *                   timestamp: "2024-01-15T10:30:00.000Z"
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.delete(
  '/users/:userId/calendar/events/:eventId',
  CalendarController.validateRemoveCalendarEventRequest,
  handleValidationErrors,
  asyncHandler((req: any, res: Response, next: NextFunction) => {
    const controller = createCalendarController();
    controller.removeCalendarEvent(req, res, next);
  })
);

// Apply error handling middleware
router.use(CalendarController.handleCalendarErrors);

export default router;
