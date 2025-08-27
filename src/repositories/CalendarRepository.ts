import { Repository, EntityManager, FindOptionsWhere } from 'typeorm';
import { CalendarEvent } from '../entities/CalendarEvent';
import { User } from '../entities/User';
import { logger } from '../utils/logger';

export interface CalendarEventFilter {
  userId?: string;
  countryCode?: string;
  startDate?: Date;
  endDate?: Date;
}

export class CalendarRepositoryError extends Error {
  constructor(
    message: string,
    public statusCode?: number,
    public originalError?: Error
  ) {
    super(message);
    this.name = 'CalendarRepositoryError';
  }
}

export class CalendarRepository {
  private readonly calendarEventRepository: Repository<CalendarEvent>;
  private readonly userRepository: Repository<User>;

  constructor(
    calendarEventRepository: Repository<CalendarEvent>,
    userRepository: Repository<User>
  ) {
    this.calendarEventRepository = calendarEventRepository;
    this.userRepository = userRepository;
  }

  /**
   * Save calendar events to the database
   * @param events Calendar events to save
   * @returns Promise<CalendarEvent[]> Saved calendar events
   */
  async saveCalendarEvents(events: CalendarEvent[]): Promise<CalendarEvent[]> {
    try {
      logger.debug(`Saving ${events.length} calendar events to database`);

      const savedEvents = await this.calendarEventRepository.save(events);

      logger.info(`Successfully saved ${savedEvents.length} calendar events`);
      return savedEvents;
    } catch (error) {
      logger.error('Failed to save calendar events:', error);
      throw new CalendarRepositoryError(
        'Failed to save calendar events to database',
        500,
        error as Error
      );
    }
  }

  /**
   * Save a single calendar event to the database
   * @param event Calendar event to save
   * @returns Promise<CalendarEvent> Saved calendar event
   */
  async saveCalendarEvent(event: CalendarEvent): Promise<CalendarEvent> {
    try {
      logger.debug(
        `Saving calendar event: ${event.title} for user ${event.userId}`
      );

      const savedEvent = await this.calendarEventRepository.save(event);

      logger.info(`Successfully saved calendar event: ${savedEvent.id}`);
      return savedEvent;
    } catch (error) {
      logger.error('Failed to save calendar event:', error);
      throw new CalendarRepositoryError(
        'Failed to save calendar event to database',
        500,
        error as Error
      );
    }
  }

  /**
   * Find calendar events by user ID
   * @param userId User ID
   * @param options Additional filter options
   * @returns Promise<CalendarEvent[]> Calendar events
   */
  async findCalendarEventsByUserId(
    userId: string,
    options?: {
      startDate?: Date;
      endDate?: Date;
      countryCode?: string;
      limit?: number;
      offset?: number;
    }
  ): Promise<CalendarEvent[]> {
    try {
      logger.debug(`Finding calendar events for user ${userId}`, options);

      // Validate user exists
      await this.validateUserExists(userId);

      const queryBuilder = this.calendarEventRepository
        .createQueryBuilder('event')
        .where('event.userId = :userId', { userId })
        .orderBy('event.date', 'ASC');

      // Add optional filters
      if (options?.startDate) {
        queryBuilder.andWhere('event.date >= :startDate', {
          startDate: options.startDate,
        });
      }

      if (options?.endDate) {
        queryBuilder.andWhere('event.date <= :endDate', {
          endDate: options.endDate,
        });
      }

      if (options?.countryCode) {
        queryBuilder.andWhere('event.countryCode = :countryCode', {
          countryCode: options.countryCode,
        });
      }

      // Add pagination
      if (options?.limit) {
        queryBuilder.limit(options.limit);
      }

      if (options?.offset) {
        queryBuilder.offset(options.offset);
      }

      const events = await queryBuilder.getMany();

      logger.info(`Found ${events.length} calendar events for user ${userId}`);
      return events;
    } catch (error) {
      if (error instanceof CalendarRepositoryError) {
        throw error;
      }

      logger.error(`Failed to find calendar events for user ${userId}:`, error);
      throw new CalendarRepositoryError(
        'Failed to retrieve calendar events from database',
        500,
        error as Error
      );
    }
  }

  /**
   * Find a calendar event by ID and user ID (for ownership validation)
   * @param eventId Event ID
   * @param userId User ID
   * @returns Promise<CalendarEvent | null> Calendar event or null if not found
   */
  async findCalendarEventById(
    eventId: string,
    userId: string
  ): Promise<CalendarEvent | null> {
    try {
      logger.debug(`Finding calendar event ${eventId} for user ${userId}`);

      // Validate user exists
      await this.validateUserExists(userId);

      const event = await this.calendarEventRepository.findOne({
        where: {
          id: eventId,
          userId: userId,
        },
      });

      if (event) {
        logger.debug(`Found calendar event ${eventId} for user ${userId}`);
      } else {
        logger.debug(`Calendar event ${eventId} not found for user ${userId}`);
      }

      return event;
    } catch (error) {
      if (error instanceof CalendarRepositoryError) {
        throw error;
      }

      logger.error(
        `Failed to find calendar event ${eventId} for user ${userId}:`,
        error
      );
      throw new CalendarRepositoryError(
        'Failed to retrieve calendar event from database',
        500,
        error as Error
      );
    }
  }

  /**
   * Delete a calendar event by ID and user ID (for ownership validation)
   * @param eventId Event ID
   * @param userId User ID
   * @returns Promise<boolean> True if deleted, false if not found
   */
  async deleteCalendarEvent(eventId: string, userId: string): Promise<boolean> {
    try {
      logger.debug(`Deleting calendar event ${eventId} for user ${userId}`);

      // Validate user exists
      await this.validateUserExists(userId);

      const result = await this.calendarEventRepository.delete({
        id: eventId,
        userId: userId,
      });

      const deleted = (result.affected || 0) > 0;

      if (deleted) {
        logger.info(
          `Successfully deleted calendar event ${eventId} for user ${userId}`
        );
      } else {
        logger.debug(
          `Calendar event ${eventId} not found for deletion for user ${userId}`
        );
      }

      return deleted;
    } catch (error) {
      if (error instanceof CalendarRepositoryError) {
        throw error;
      }

      logger.error(
        `Failed to delete calendar event ${eventId} for user ${userId}:`,
        error
      );
      throw new CalendarRepositoryError(
        'Failed to delete calendar event from database',
        500,
        error as Error
      );
    }
  }

  /**
   * Delete multiple calendar events by user ID and optional filters
   * @param userId User ID
   * @param filters Optional filters for deletion
   * @returns Promise<number> Number of deleted events
   */
  async deleteCalendarEventsByUserId(
    userId: string,
    filters?: {
      countryCode?: string;
      startDate?: Date;
      endDate?: Date;
    }
  ): Promise<number> {
    try {
      logger.debug(`Deleting calendar events for user ${userId}`, filters);

      // Validate user exists
      await this.validateUserExists(userId);

      const queryBuilder = this.calendarEventRepository
        .createQueryBuilder()
        .delete()
        .where('userId = :userId', { userId });

      // Add optional filters
      if (filters?.countryCode) {
        queryBuilder.andWhere('countryCode = :countryCode', {
          countryCode: filters.countryCode,
        });
      }

      if (filters?.startDate) {
        queryBuilder.andWhere('date >= :startDate', {
          startDate: filters.startDate,
        });
      }

      if (filters?.endDate) {
        queryBuilder.andWhere('date <= :endDate', { endDate: filters.endDate });
      }

      const result = await queryBuilder.execute();
      const deletedCount = result.affected || 0;

      logger.info(
        `Successfully deleted ${deletedCount} calendar events for user ${userId}`
      );
      return deletedCount;
    } catch (error) {
      if (error instanceof CalendarRepositoryError) {
        throw error;
      }

      logger.error(
        `Failed to delete calendar events for user ${userId}:`,
        error
      );
      throw new CalendarRepositoryError(
        'Failed to delete calendar events from database',
        500,
        error as Error
      );
    }
  }

  /**
   * Count calendar events for a user
   * @param userId User ID
   * @param filters Optional filters for counting
   * @returns Promise<number> Number of events
   */
  async countCalendarEventsByUserId(
    userId: string,
    filters?: {
      countryCode?: string;
      startDate?: Date;
      endDate?: Date;
    }
  ): Promise<number> {
    try {
      logger.debug(`Counting calendar events for user ${userId}`, filters);

      // Validate user exists
      await this.validateUserExists(userId);

      const queryBuilder = this.calendarEventRepository
        .createQueryBuilder('event')
        .where('event.userId = :userId', { userId });

      // Add optional filters
      if (filters?.countryCode) {
        queryBuilder.andWhere('event.countryCode = :countryCode', {
          countryCode: filters.countryCode,
        });
      }

      if (filters?.startDate) {
        queryBuilder.andWhere('event.date >= :startDate', {
          startDate: filters.startDate,
        });
      }

      if (filters?.endDate) {
        queryBuilder.andWhere('event.date <= :endDate', {
          endDate: filters.endDate,
        });
      }

      const count = await queryBuilder.getCount();

      logger.debug(`Found ${count} calendar events for user ${userId}`);
      return count;
    } catch (error) {
      if (error instanceof CalendarRepositoryError) {
        throw error;
      }

      logger.error(
        `Failed to count calendar events for user ${userId}:`,
        error
      );
      throw new CalendarRepositoryError(
        'Failed to count calendar events from database',
        500,
        error as Error
      );
    }
  }

  /**
   * Check if a user exists in the database
   * @param userId User ID
   * @returns Promise<boolean> True if user exists
   */
  async userExists(userId: string): Promise<boolean> {
    try {
      const user = await this.userRepository.findOne({
        where: { id: userId },
        select: ['id'], // Only select ID for performance
      });

      return user !== null;
    } catch (error) {
      logger.error(`Failed to check if user ${userId} exists:`, error);
      throw new CalendarRepositoryError(
        'Failed to validate user existence',
        500,
        error as Error
      );
    }
  }

  /**
   * Validate that a user exists, throwing an error if not
   * @param userId User ID
   * @throws CalendarRepositoryError if user doesn't exist
   */
  private async validateUserExists(userId: string): Promise<void> {
    const exists = await this.userExists(userId);
    if (!exists) {
      throw new CalendarRepositoryError(`User not found: ${userId}`, 404);
    }
  }

  /**
   * Execute operations within a transaction
   * @param operation Function to execute within transaction
   * @returns Promise<T> Result of the operation
   */
  async executeInTransaction<T>(
    operation: (manager: EntityManager) => Promise<T>
  ): Promise<T> {
    try {
      return await this.calendarEventRepository.manager.transaction(operation);
    } catch (error) {
      logger.error('Transaction failed:', error);
      throw new CalendarRepositoryError(
        'Database transaction failed',
        500,
        error as Error
      );
    }
  }
}
