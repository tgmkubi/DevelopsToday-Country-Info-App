import { logger } from '../utils/logger';
import { cacheService } from './CacheService';
import { generateCacheKey, CACHE_TTL, isCacheEnabled } from '../config/cache';
import {
  DateNagerApiService,
  DateNagerApiError,
  PublicHoliday,
} from './external';
import { CalendarEvent } from '../entities/CalendarEvent';
import { User } from '../entities/User';
import { Repository } from 'typeorm';

export interface AddHolidaysRequest {
  countryCode: string;
  year: number;
  holidays?: string[];
}

export interface Holiday {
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

export class CalendarServiceError extends Error {
  constructor(
    message: string,
    public statusCode?: number,
    public originalError?: Error
  ) {
    super(message);
    this.name = 'CalendarServiceError';
  }
}

export class CalendarService {
  private readonly dateNagerService: DateNagerApiService;
  private readonly calendarEventRepository: Repository<CalendarEvent>;
  private readonly userRepository: Repository<User>;

  constructor(
    calendarEventRepository: Repository<CalendarEvent>,
    userRepository: Repository<User>
  ) {
    this.dateNagerService = new DateNagerApiService();
    this.calendarEventRepository = calendarEventRepository;
    this.userRepository = userRepository;
  }

  /**
   * Add holidays to a user's calendar
   * @param userId User ID
   * @param request Holiday request data
   * @returns Promise<CalendarEvent[]> Created calendar events
   */
  async addHolidaysToCalendar(
    userId: string,
    request: AddHolidaysRequest
  ): Promise<CalendarEvent[]> {
    try {
      // Validate user exists
      const user = await this.validateUser(userId);
      if (!user) {
        throw new CalendarServiceError(`User not found: ${userId}`, 404);
      }

      // Validate request data
      this.validateAddHolidaysRequest(request);

      logger.info(`Adding holidays to calendar for user ${userId}`, {
        countryCode: request.countryCode,
        year: request.year,
        specificHolidays: request.holidays?.length || 0,
      });

      // Fetch holidays from external API
      const holidays = await this.fetchHolidays(
        request.countryCode,
        request.year
      );

      // Filter holidays if specific ones are requested
      const filteredHolidays = this.filterHolidays(holidays, request.holidays);

      if (filteredHolidays.length === 0) {
        logger.warn(`No holidays found for request`, request);
        return [];
      }

      // Convert holidays to calendar events
      const calendarEvents = this.convertHolidaysToCalendarEvents(
        userId,
        filteredHolidays
      );

      // Save calendar events to database
      const savedEvents = await this.saveCalendarEvents(calendarEvents);

      logger.info(
        `Successfully added ${savedEvents.length} holidays to calendar for user ${userId}`
      );
      return savedEvents;
    } catch (error) {
      if (error instanceof CalendarServiceError) {
        throw error;
      }

      logger.error(
        `Failed to add holidays to calendar for user ${userId}:`,
        error
      );
      throw new CalendarServiceError(
        'Failed to add holidays to calendar',
        500,
        error as Error
      );
    }
  }

  /**
   * Get calendar events for a user
   * @param userId User ID
   * @returns Promise<CalendarEvent[]> User's calendar events
   */
  async getUserCalendarEvents(userId: string): Promise<CalendarEvent[]> {
    try {
      // Validate user exists
      const user = await this.validateUser(userId);
      if (!user) {
        throw new CalendarServiceError(`User not found: ${userId}`, 404);
      }

      logger.info(`Fetching calendar events for user ${userId}`);

      const events = await this.calendarEventRepository.find({
        where: { userId },
        order: { date: 'ASC' },
      });

      logger.info(`Found ${events.length} calendar events for user ${userId}`);
      return events;
    } catch (error) {
      if (error instanceof CalendarServiceError) {
        throw error;
      }

      logger.error(
        `Failed to fetch calendar events for user ${userId}:`,
        error
      );
      throw new CalendarServiceError(
        'Failed to fetch calendar events',
        500,
        error as Error
      );
    }
  }

  /**
   * Remove a calendar event
   * @param userId User ID
   * @param eventId Event ID
   */
  async removeCalendarEvent(userId: string, eventId: string): Promise<void> {
    try {
      // Validate user exists
      const user = await this.validateUser(userId);
      if (!user) {
        throw new CalendarServiceError(`User not found: ${userId}`, 404);
      }

      logger.info(`Removing calendar event ${eventId} for user ${userId}`);

      const result = await this.calendarEventRepository.delete({
        id: eventId,
        userId,
      });

      if (result.affected === 0) {
        throw new CalendarServiceError(
          `Calendar event not found: ${eventId}`,
          404
        );
      }

      logger.info(
        `Successfully removed calendar event ${eventId} for user ${userId}`
      );
    } catch (error) {
      if (error instanceof CalendarServiceError) {
        throw error;
      }

      logger.error(
        `Failed to remove calendar event ${eventId} for user ${userId}:`,
        error
      );
      throw new CalendarServiceError(
        'Failed to remove calendar event',
        500,
        error as Error
      );
    }
  }

  /**
   * Validate user exists
   * @param userId User ID
   * @returns Promise<User | null> User if exists, null otherwise
   */
  private async validateUser(userId: string): Promise<User | null> {
    try {
      return await this.userRepository.findOne({ where: { id: userId } });
    } catch (error) {
      logger.error(`Failed to validate user ${userId}:`, error);
      throw new CalendarServiceError(
        'Failed to validate user',
        500,
        error as Error
      );
    }
  }

  /**
   * Validate add holidays request
   * @param request Request data
   */
  private validateAddHolidaysRequest(request: AddHolidaysRequest): void {
    if (
      !request.countryCode ||
      typeof request.countryCode !== 'string' ||
      request.countryCode.length !== 2
    ) {
      throw new CalendarServiceError(
        'Invalid country code. Must be 2-letter ISO code.',
        400
      );
    }

    if (
      !request.year ||
      typeof request.year !== 'number' ||
      request.year < 2000 ||
      request.year > 2030
    ) {
      throw new CalendarServiceError(
        'Invalid year. Must be between 2000 and 2030.',
        400
      );
    }

    if (
      request.holidays &&
      (!Array.isArray(request.holidays) ||
        request.holidays.some(h => typeof h !== 'string'))
    ) {
      throw new CalendarServiceError(
        'Invalid holidays. Must be an array of strings.',
        400
      );
    }
  }

  /**
   * Fetch holidays from external API
   * @param countryCode Country code
   * @param year Year
   * @returns Promise<Holiday[]> List of holidays
   */
  private async fetchHolidays(
    countryCode: string,
    year: number
  ): Promise<Holiday[]> {
    const cacheKey = generateCacheKey.holidays(countryCode, year);

    try {
      // Try to get from cache first if caching is enabled
      if (isCacheEnabled()) {
        const cachedHolidays = await cacheService.get<Holiday[]>(cacheKey);
        if (cachedHolidays) {
          logger.debug(
            `Retrieved holidays for ${countryCode} ${year} from cache`
          );
          return cachedHolidays;
        }
      }

      const holidays = await this.dateNagerService.getPublicHolidays(
        year,
        countryCode
      );

      // Transform to our internal format
      const transformedHolidays = holidays.map((holiday: PublicHoliday) => ({
        date: holiday.date,
        localName: holiday.localName,
        name: holiday.name,
        countryCode: holiday.countryCode,
        fixed: holiday.fixed,
        global: holiday.global,
        counties: holiday.counties,
        launchYear: holiday.launchYear,
        types: holiday.types,
      }));

      // Cache the result if caching is enabled
      if (isCacheEnabled()) {
        await cacheService.set(cacheKey, transformedHolidays, {
          ttl: CACHE_TTL.HOLIDAYS,
        });
        logger.debug(`Cached holidays for ${countryCode} ${year}`);
      }

      return transformedHolidays;
    } catch (error) {
      logger.error(
        `Failed to fetch holidays for ${countryCode} in ${year}:`,
        error
      );

      if (error instanceof DateNagerApiError) {
        throw new CalendarServiceError(
          'External API service unavailable for holidays',
          503,
          error
        );
      }

      throw new CalendarServiceError(
        'Failed to fetch holidays',
        500,
        error as Error
      );
    }
  }

  /**
   * Filter holidays based on specific holiday names
   * @param holidays All holidays
   * @param specificHolidays Specific holiday names to filter by
   * @returns Holiday[] Filtered holidays
   */
  private filterHolidays(
    holidays: Holiday[],
    specificHolidays?: string[]
  ): Holiday[] {
    if (!specificHolidays || specificHolidays.length === 0) {
      return holidays;
    }

    // Case-insensitive filtering by holiday name or local name
    const normalizedSpecificHolidays = specificHolidays.map(h =>
      h.toLowerCase().trim()
    );

    return holidays.filter(holiday => {
      const normalizedName = holiday.name.toLowerCase();
      const normalizedLocalName = holiday.localName.toLowerCase();

      return normalizedSpecificHolidays.some(
        specificHoliday =>
          normalizedName.includes(specificHoliday) ||
          normalizedLocalName.includes(specificHoliday)
      );
    });
  }

  /**
   * Convert holidays to calendar events
   * @param userId User ID
   * @param holidays Holidays to convert
   * @returns CalendarEvent[] Calendar events
   */
  private convertHolidaysToCalendarEvents(
    userId: string,
    holidays: Holiday[]
  ): CalendarEvent[] {
    return holidays.map(holiday => {
      const event = new CalendarEvent();
      event.userId = userId;
      event.title = holiday.name;
      event.date = new Date(holiday.date);
      event.countryCode = holiday.countryCode;
      event.holidayType = holiday.types.join(', ');

      return event;
    });
  }

  /**
   * Save calendar events to database
   * @param events Calendar events to save
   * @returns Promise<CalendarEvent[]> Saved events
   */
  private async saveCalendarEvents(
    events: CalendarEvent[]
  ): Promise<CalendarEvent[]> {
    try {
      return await this.calendarEventRepository.save(events);
    } catch (error) {
      logger.error('Failed to save calendar events:', error);
      throw new CalendarServiceError(
        'Failed to save calendar events',
        500,
        error as Error
      );
    }
  }
}
