import { CalendarService, CalendarServiceError, AddHolidaysRequest } from '../CalendarService';
import { DateNagerApiService, DateNagerApiError, PublicHoliday } from '../external';
import { CalendarEvent } from '../../entities/CalendarEvent';
import { User } from '../../entities/User';
import { Repository } from 'typeorm';
import { cacheService } from '../CacheService';

// Mock the external dependencies
jest.mock('../external/DateNagerApiService');
jest.mock('../../utils/logger');
jest.mock('../CacheService');
jest.mock('../../config/cache', () => ({
  generateCacheKey: {
    holidays: (countryCode: string, year: number) => `cache:holidays:${countryCode}:${year}`,
  },
  CACHE_TTL: {
    HOLIDAYS: 86400,
  },
  isCacheEnabled: jest.fn(() => true),
}));

describe('CalendarService', () => {
  let calendarService: CalendarService;
  let mockCalendarEventRepository: jest.Mocked<Repository<CalendarEvent>>;
  let mockUserRepository: jest.Mocked<Repository<User>>;
  let mockDateNagerService: jest.Mocked<DateNagerApiService>;
  let mockCacheService: jest.Mocked<typeof cacheService>;

  const mockUser: User = {
    id: 'user-123',
    email: 'test@example.com',
    calendarEvents: [],
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const mockHolidays: PublicHoliday[] = [
    {
      date: '2024-01-01',
      localName: 'New Year\'s Day',
      name: 'New Year\'s Day',
      countryCode: 'US',
      fixed: true,
      global: true,
      types: ['Public'],
    },
    {
      date: '2024-12-25',
      localName: 'Christmas Day',
      name: 'Christmas Day',
      countryCode: 'US',
      fixed: true,
      global: true,
      types: ['Public'],
    },
    {
      date: '2024-07-04',
      localName: 'Independence Day',
      name: 'Independence Day',
      countryCode: 'US',
      fixed: true,
      global: true,
      types: ['Public'],
    },
  ];

  beforeEach(() => {
    // Create mock repositories
    mockCalendarEventRepository = {
      find: jest.fn(),
      findOne: jest.fn(),
      save: jest.fn(),
      delete: jest.fn(),
      create: jest.fn(),
      count: jest.fn(),
      remove: jest.fn(),
    } as any;

    mockUserRepository = {
      findOne: jest.fn(),
      find: jest.fn(),
      save: jest.fn(),
    } as any;

    // Mock cache service
    mockCacheService = {
      get: jest.fn(),
      set: jest.fn(),
      delete: jest.fn(),
      clear: jest.fn(),
    } as any;
    (cacheService as any) = mockCacheService;

    // Create service instance
    calendarService = new CalendarService(mockCalendarEventRepository, mockUserRepository);

    // Mock the DateNagerApiService
    mockDateNagerService = new DateNagerApiService() as jest.Mocked<DateNagerApiService>;
    (calendarService as any).dateNagerService = mockDateNagerService;

    // Reset all mocks
    jest.clearAllMocks();
  });

  describe('addHolidaysToCalendar', () => {
    const validRequest: AddHolidaysRequest = {
      countryCode: 'US',
      year: 2024,
    };

    beforeEach(() => {
      mockUserRepository.findOne.mockResolvedValue(mockUser);
      mockDateNagerService.getPublicHolidays.mockResolvedValue(mockHolidays);
      mockCalendarEventRepository.save.mockImplementation((events: any) => {
        if (Array.isArray(events)) {
          return Promise.resolve(events.map((event: any, index: number) => ({
            ...event,
            id: `event-${index}`,
            createdAt: new Date(),
            updatedAt: new Date(),
          })));
        }
        return Promise.resolve({
          ...events,
          id: 'event-single',
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      });
    });

    it('should successfully add all holidays to calendar when no specific holidays are requested', async () => {
      const result = await calendarService.addHolidaysToCalendar('user-123', validRequest);

      expect(mockUserRepository.findOne).toHaveBeenCalledWith({ where: { id: 'user-123' } });
      expect(mockDateNagerService.getPublicHolidays).toHaveBeenCalledWith(2024, 'US');
      expect(mockCalendarEventRepository.save).toHaveBeenCalled();
      expect(result).toHaveLength(3);
      expect(result[0].title).toBe('New Year\'s Day');
      expect(result[0].userId).toBe('user-123');
      expect(result[0].countryCode).toBe('US');
    });

    it('should filter holidays when specific holidays are requested', async () => {
      const requestWithSpecificHolidays: AddHolidaysRequest = {
        ...validRequest,
        holidays: ['Christmas', 'New Year'],
      };

      const result = await calendarService.addHolidaysToCalendar('user-123', requestWithSpecificHolidays);

      expect(result).toHaveLength(2);
      expect(result.some(event => event.title === 'Christmas Day')).toBe(true);
      expect(result.some(event => event.title === 'New Year\'s Day')).toBe(true);
      expect(result.some(event => event.title === 'Independence Day')).toBe(false);
    });

    it('should return empty array when no holidays match the filter', async () => {
      const requestWithNonMatchingHolidays: AddHolidaysRequest = {
        ...validRequest,
        holidays: ['Non-existent Holiday'],
      };

      const result = await calendarService.addHolidaysToCalendar('user-123', requestWithNonMatchingHolidays);

      expect(result).toHaveLength(0);
      expect(mockCalendarEventRepository.save).not.toHaveBeenCalled();
    });

    it('should throw CalendarServiceError when user does not exist', async () => {
      mockUserRepository.findOne.mockResolvedValue(null);

      await expect(
        calendarService.addHolidaysToCalendar('non-existent-user', validRequest)
      ).rejects.toThrow(new CalendarServiceError('User not found: non-existent-user', 404));
    });

    it('should throw CalendarServiceError with 400 status for invalid country code', async () => {
      const invalidRequest = { ...validRequest, countryCode: 'INVALID' };

      await expect(
        calendarService.addHolidaysToCalendar('user-123', invalidRequest)
      ).rejects.toThrow(new CalendarServiceError('Invalid country code. Must be 2-letter ISO code.', 400));
    });

    it('should throw CalendarServiceError with 400 status for invalid year', async () => {
      const invalidRequest = { ...validRequest, year: 1999 };

      await expect(
        calendarService.addHolidaysToCalendar('user-123', invalidRequest)
      ).rejects.toThrow(new CalendarServiceError('Invalid year. Must be between 2000 and 2030.', 400));
    });

    it('should throw CalendarServiceError with 400 status for invalid holidays array', async () => {
      const invalidRequest = { ...validRequest, holidays: ['valid', 123 as any] };

      await expect(
        calendarService.addHolidaysToCalendar('user-123', invalidRequest)
      ).rejects.toThrow(new CalendarServiceError('Invalid holidays. Must be an array of strings.', 400));
    });

    it('should throw CalendarServiceError with 503 status when external API fails', async () => {
      mockDateNagerService.getPublicHolidays.mockRejectedValue(
        new DateNagerApiError('API unavailable', 503)
      );

      await expect(
        calendarService.addHolidaysToCalendar('user-123', validRequest)
      ).rejects.toThrow(new CalendarServiceError('External API service unavailable for holidays', 503));
    });

    it('should throw CalendarServiceError with 500 status when database save fails', async () => {
      mockCalendarEventRepository.save.mockRejectedValue(new Error('Database error'));

      await expect(
        calendarService.addHolidaysToCalendar('user-123', validRequest)
      ).rejects.toThrow(new CalendarServiceError('Failed to save calendar events', 500));
    });

    it('should use cached holidays when available', async () => {
      const cachedHolidays = [mockHolidays[0]];
      mockCacheService.get.mockResolvedValue(cachedHolidays);

      const result = await calendarService.addHolidaysToCalendar('user-123', validRequest);

      expect(mockCacheService.get).toHaveBeenCalledWith('cache:holidays:US:2024');
      expect(mockDateNagerService.getPublicHolidays).not.toHaveBeenCalled();
      expect(result).toHaveLength(1);
    });

    it('should cache holidays after successful API call', async () => {
      mockCacheService.get.mockResolvedValue(null);

      await calendarService.addHolidaysToCalendar('user-123', validRequest);

      expect(mockCacheService.set).toHaveBeenCalledWith(
        'cache:holidays:US:2024',
        expect.any(Array),
        { ttl: 86400 }
      );
    });

    it('should handle duplicate holiday additions gracefully', async () => {
      // Simulate database constraint error for duplicate entries
      const duplicateError = new Error('Duplicate entry');
      duplicateError.name = 'QueryFailedError';
      mockCalendarEventRepository.save.mockRejectedValue(duplicateError);

      await expect(
        calendarService.addHolidaysToCalendar('user-123', validRequest)
      ).rejects.toThrow(CalendarServiceError);
    });

    it('should validate request data thoroughly', async () => {
      const invalidRequests = [
        { countryCode: '', year: 2024 },
        { countryCode: 'U', year: 2024 },
        { countryCode: 'USA', year: 2024 },
        { countryCode: 'US', year: 1999 },
        { countryCode: 'US', year: 2031 },
        { countryCode: 'US', year: 2024, holidays: [null] },
        { countryCode: 'US', year: 2024, holidays: [123] },
      ];

      for (const invalidRequest of invalidRequests) {
        await expect(
          calendarService.addHolidaysToCalendar('user-123', invalidRequest as any)
        ).rejects.toThrow(CalendarServiceError);
      }
    });

    it('should handle large holiday datasets efficiently', async () => {
      const largeHolidaySet = Array.from({ length: 100 }, (_, i) => ({
        date: `2024-${String(i % 12 + 1).padStart(2, '0')}-01`,
        localName: `Holiday ${i}`,
        name: `Holiday ${i}`,
        countryCode: 'US',
        fixed: true,
        global: true,
        types: ['Public'],
      }));

      mockDateNagerService.getPublicHolidays.mockResolvedValue(largeHolidaySet);

      const result = await calendarService.addHolidaysToCalendar('user-123', validRequest);

      expect(result).toHaveLength(100);
      expect(mockCalendarEventRepository.save).toHaveBeenCalledWith(expect.any(Array));
    });

    it('should handle concurrent holiday additions for same user', async () => {
      const promises = [
        calendarService.addHolidaysToCalendar('user-123', validRequest),
        calendarService.addHolidaysToCalendar('user-123', { ...validRequest, year: 2025 }),
        calendarService.addHolidaysToCalendar('user-123', { ...validRequest, countryCode: 'CA' }),
      ];

      const results = await Promise.all(promises);

      expect(results).toHaveLength(3);
      results.forEach(result => {
        expect(Array.isArray(result)).toBe(true);
      });
    });
  });

  describe('getUserCalendarEvents', () => {
    const mockCalendarEvents: CalendarEvent[] = [
      {
        id: 'event-1',
        userId: 'user-123',
        title: 'New Year\'s Day',
        date: new Date('2024-01-01'),
        countryCode: 'US',
        holidayType: 'Public',
        user: mockUser,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ];

    beforeEach(() => {
      mockUserRepository.findOne.mockResolvedValue(mockUser);
      mockCalendarEventRepository.find.mockResolvedValue(mockCalendarEvents);
    });

    it('should successfully retrieve user calendar events', async () => {
      const result = await calendarService.getUserCalendarEvents('user-123');

      expect(mockUserRepository.findOne).toHaveBeenCalledWith({ where: { id: 'user-123' } });
      expect(mockCalendarEventRepository.find).toHaveBeenCalledWith({
        where: { userId: 'user-123' },
        order: { date: 'ASC' },
      });
      expect(result).toEqual(mockCalendarEvents);
    });

    it('should throw CalendarServiceError when user does not exist', async () => {
      mockUserRepository.findOne.mockResolvedValue(null);

      await expect(
        calendarService.getUserCalendarEvents('non-existent-user')
      ).rejects.toThrow(new CalendarServiceError('User not found: non-existent-user', 404));
    });

    it('should throw CalendarServiceError when database query fails', async () => {
      mockCalendarEventRepository.find.mockRejectedValue(new Error('Database error'));

      await expect(
        calendarService.getUserCalendarEvents('user-123')
      ).rejects.toThrow(new CalendarServiceError('Failed to fetch calendar events', 500));
    });

    it('should return empty array when user has no events', async () => {
      mockCalendarEventRepository.find.mockResolvedValue([]);

      const result = await calendarService.getUserCalendarEvents('user-123');

      expect(result).toEqual([]);
      expect(mockCalendarEventRepository.find).toHaveBeenCalledWith({
        where: { userId: 'user-123' },
        order: { date: 'ASC' },
      });
    });

    it('should handle database connection issues gracefully', async () => {
      const connectionError = new Error('Connection timeout');
      connectionError.name = 'ConnectionError';
      mockCalendarEventRepository.find.mockRejectedValue(connectionError);

      await expect(
        calendarService.getUserCalendarEvents('user-123')
      ).rejects.toThrow(CalendarServiceError);
    });

    it('should validate user ID format', async () => {
      const invalidUserIds = ['', null, undefined, 123, {}];

      for (const invalidId of invalidUserIds) {
        mockUserRepository.findOne.mockResolvedValue(null);
        await expect(
          calendarService.getUserCalendarEvents(invalidId as any)
        ).rejects.toThrow(CalendarServiceError);
      }
    });
  });

  describe('removeCalendarEvent', () => {
    beforeEach(() => {
      mockUserRepository.findOne.mockResolvedValue(mockUser);
      mockCalendarEventRepository.delete.mockResolvedValue({ affected: 1, raw: {} });
    });

    it('should successfully remove calendar event', async () => {
      await calendarService.removeCalendarEvent('user-123', 'event-1');

      expect(mockUserRepository.findOne).toHaveBeenCalledWith({ where: { id: 'user-123' } });
      expect(mockCalendarEventRepository.delete).toHaveBeenCalledWith({
        id: 'event-1',
        userId: 'user-123',
      });
    });

    it('should throw CalendarServiceError when user does not exist', async () => {
      mockUserRepository.findOne.mockResolvedValue(null);

      await expect(
        calendarService.removeCalendarEvent('non-existent-user', 'event-1')
      ).rejects.toThrow(new CalendarServiceError('User not found: non-existent-user', 404));
    });

    it('should throw CalendarServiceError when event does not exist', async () => {
      mockCalendarEventRepository.delete.mockResolvedValue({ affected: 0, raw: {} });

      await expect(
        calendarService.removeCalendarEvent('user-123', 'non-existent-event')
      ).rejects.toThrow(new CalendarServiceError('Calendar event not found: non-existent-event', 404));
    });

    it('should throw CalendarServiceError when database delete fails', async () => {
      mockCalendarEventRepository.delete.mockRejectedValue(new Error('Database error'));

      await expect(
        calendarService.removeCalendarEvent('user-123', 'event-1')
      ).rejects.toThrow(new CalendarServiceError('Failed to remove calendar event', 500));
    });

    it('should handle concurrent event deletions', async () => {
      mockCalendarEventRepository.delete
        .mockResolvedValueOnce({ affected: 1, raw: {} })
        .mockResolvedValueOnce({ affected: 1, raw: {} })
        .mockResolvedValueOnce({ affected: 0, raw: {} }); // Already deleted

      const promises = [
        calendarService.removeCalendarEvent('user-123', 'event-1'),
        calendarService.removeCalendarEvent('user-123', 'event-2'),
        calendarService.removeCalendarEvent('user-123', 'event-3'),
      ];

      const results = await Promise.allSettled(promises);

      expect(results[0].status).toBe('fulfilled');
      expect(results[1].status).toBe('fulfilled');
      expect(results[2].status).toBe('rejected');
    });

    it('should validate event ownership', async () => {
      // The delete query includes userId, ensuring users can only delete their own events
      await calendarService.removeCalendarEvent('user-123', 'event-1');

      expect(mockCalendarEventRepository.delete).toHaveBeenCalledWith({
        id: 'event-1',
        userId: 'user-123',
      });
    });

    it('should handle malformed event IDs gracefully', async () => {
      const malformedIds = ['', null, undefined, 123, {}];

      for (const malformedId of malformedIds) {
        mockCalendarEventRepository.delete.mockResolvedValue({ affected: 0, raw: {} });
        await expect(
          calendarService.removeCalendarEvent('user-123', malformedId as any)
        ).rejects.toThrow(CalendarServiceError);
      }
    });
  });

  describe('private methods', () => {
    describe('filterHolidays', () => {
      it('should return all holidays when no specific holidays are provided', () => {
        const holidays = mockHolidays.map(h => ({
          date: h.date,
          localName: h.localName,
          name: h.name,
          countryCode: h.countryCode,
          fixed: h.fixed,
          global: h.global,
          types: h.types,
        }));

        const result = (calendarService as any).filterHolidays(holidays, undefined);
        expect(result).toHaveLength(3);
      });

      it('should filter holidays case-insensitively', () => {
        const holidays = mockHolidays.map(h => ({
          date: h.date,
          localName: h.localName,
          name: h.name,
          countryCode: h.countryCode,
          fixed: h.fixed,
          global: h.global,
          types: h.types,
        }));

        const result = (calendarService as any).filterHolidays(holidays, ['christmas', 'NEW YEAR']);
        expect(result).toHaveLength(2);
      });

      it('should match partial holiday names', () => {
        const holidays = mockHolidays.map(h => ({
          date: h.date,
          localName: h.localName,
          name: h.name,
          countryCode: h.countryCode,
          fixed: h.fixed,
          global: h.global,
          types: h.types,
        }));

        const result = (calendarService as any).filterHolidays(holidays, ['Independence']);
        expect(result).toHaveLength(1);
        expect(result[0].name).toBe('Independence Day');
      });

      it('should handle empty holiday arrays', () => {
        const result = (calendarService as any).filterHolidays([], ['Christmas']);
        expect(result).toEqual([]);
      });

      it('should handle special characters in holiday names', () => {
        const specialHolidays = [{
          date: '2024-12-25',
          localName: 'Noël',
          name: 'Christmas Day',
          countryCode: 'FR',
          fixed: true,
          global: true,
          types: ['Public'],
        }];

        const result = (calendarService as any).filterHolidays(specialHolidays, ['Noël']);
        expect(result).toHaveLength(1);
      });
    });

    describe('convertHolidaysToCalendarEvents', () => {
      it('should convert holidays to calendar events correctly', () => {
        const holidays = [mockHolidays[0]];
        const result = (calendarService as any).convertHolidaysToCalendarEvents('user-123', holidays);

        expect(result).toHaveLength(1);
        expect(result[0].userId).toBe('user-123');
        expect(result[0].title).toBe('New Year\'s Day');
        expect(result[0].date).toEqual(new Date('2024-01-01'));
        expect(result[0].countryCode).toBe('US');
        expect(result[0].holidayType).toBe('Public');
      });

      it('should handle holidays with multiple types', () => {
        const holidayWithMultipleTypes = {
          ...mockHolidays[0],
          types: ['Public', 'Bank', 'School'],
        };

        const result = (calendarService as any).convertHolidaysToCalendarEvents('user-123', [holidayWithMultipleTypes]);

        expect(result[0].holidayType).toBe('Public, Bank, School');
      });

      it('should handle invalid date formats gracefully', () => {
        const invalidHoliday = {
          ...mockHolidays[0],
          date: 'invalid-date',
        };

        const result = (calendarService as any).convertHolidaysToCalendarEvents('user-123', [invalidHoliday]);

        expect(result[0].date.toString()).toBe(new Date('invalid-date').toString()); // Both should be "Invalid Date"
      });
    });

    describe('validateUser', () => {
      it('should return user when found', async () => {
        mockUserRepository.findOne.mockResolvedValue(mockUser as any);
        const result = await (calendarService as any).validateUser('user-123');
        expect(result).toEqual(mockUser);
      });

      it('should return null when user not found', async () => {
        mockUserRepository.findOne.mockResolvedValue(null);
        const result = await (calendarService as any).validateUser('non-existent');
        expect(result).toBeNull();
      });

      it('should throw CalendarServiceError on database error', async () => {
        mockUserRepository.findOne.mockRejectedValue(new Error('DB error'));
        
        await expect(
          (calendarService as any).validateUser('user-123')
        ).rejects.toThrow(CalendarServiceError);
      });
    });

    describe('fetchHolidays', () => {
      it('should fetch and transform holidays correctly', async () => {
        mockCacheService.get.mockResolvedValue(null);
        mockDateNagerService.getPublicHolidays.mockResolvedValue(mockHolidays);
        mockCacheService.set.mockResolvedValue(true);
        
        const result = await (calendarService as any).fetchHolidays('US', 2024);

        expect(result).toHaveLength(3);
        expect(result[0].name).toBe('New Year\'s Day');
        expect(mockCacheService.set).toHaveBeenCalled();
      });

      it('should handle API errors correctly', async () => {
        mockCacheService.get.mockResolvedValue(null);
        mockDateNagerService.getPublicHolidays.mockRejectedValue(
          new DateNagerApiError('API error', 503)
        );

        await expect(
          (calendarService as any).fetchHolidays('US', 2024)
        ).rejects.toThrow(CalendarServiceError);
      });
    });
  });

  describe('integration scenarios', () => {
    const validRequest: AddHolidaysRequest = {
      countryCode: 'US',
      year: 2024,
    };

    it('should handle complete workflow with caching', async () => {
      // Setup mocks
      mockUserRepository.findOne.mockResolvedValue(mockUser as any);
      mockDateNagerService.getPublicHolidays.mockResolvedValue(mockHolidays);
      mockCalendarEventRepository.save.mockResolvedValue([
        { id: 'event-1', userId: 'user-123', title: 'New Year\'s Day', date: new Date('2024-01-01'), countryCode: 'US', holidayType: 'Public' },
        { id: 'event-2', userId: 'user-123', title: 'Independence Day', date: new Date('2024-07-04'), countryCode: 'US', holidayType: 'Public' },
        { id: 'event-3', userId: 'user-123', title: 'Christmas Day', date: new Date('2024-12-25'), countryCode: 'US', holidayType: 'Public' }
      ] as any);
      
      // First call - cache miss, API call, cache set
      mockCacheService.get.mockResolvedValueOnce(null);
      
      const result1 = await calendarService.addHolidaysToCalendar('user-123', validRequest);
      
      expect(mockDateNagerService.getPublicHolidays).toHaveBeenCalledTimes(1);
      expect(mockCacheService.set).toHaveBeenCalledTimes(1);
      
      // Second call - cache hit, no API call
      mockCacheService.get.mockResolvedValueOnce(mockHolidays);
      
      const result2 = await calendarService.addHolidaysToCalendar('user-123', validRequest);
      
      expect(mockDateNagerService.getPublicHolidays).toHaveBeenCalledTimes(1); // Still 1
      expect(result1).toHaveLength(result2.length);
    });

    it('should handle service degradation gracefully', async () => {
      // Setup mocks
      mockUserRepository.findOne.mockResolvedValue(mockUser as any);
      mockDateNagerService.getPublicHolidays.mockResolvedValue(mockHolidays);
      mockCalendarEventRepository.save.mockResolvedValue([
        { id: 'event-1', userId: 'user-123', title: 'New Year\'s Day', date: new Date('2024-01-01'), countryCode: 'US', holidayType: 'Public' },
        { id: 'event-2', userId: 'user-123', title: 'Independence Day', date: new Date('2024-07-04'), countryCode: 'US', holidayType: 'Public' },
        { id: 'event-3', userId: 'user-123', title: 'Christmas Day', date: new Date('2024-12-25'), countryCode: 'US', holidayType: 'Public' }
      ] as any);
      
      // Simulate cache service down but API working
      mockCacheService.get.mockRejectedValue(new Error('Cache down'));
      mockCacheService.set.mockRejectedValue(new Error('Cache down'));

      const result = await calendarService.addHolidaysToCalendar('user-123', validRequest);

      expect(result).toHaveLength(3);
      expect(mockDateNagerService.getPublicHolidays).toHaveBeenCalled();
    });

    it('should maintain data consistency across operations', async () => {
      // Setup mocks
      mockUserRepository.findOne.mockResolvedValue(mockUser as any);
      mockDateNagerService.getPublicHolidays.mockResolvedValue(mockHolidays);
      mockCalendarEventRepository.save.mockResolvedValue([
        { id: 'event-1', userId: 'user-123', title: 'New Year\'s Day', date: new Date('2024-01-01'), countryCode: 'US', holidayType: 'Public' },
        { id: 'event-2', userId: 'user-123', title: 'Independence Day', date: new Date('2024-07-04'), countryCode: 'US', holidayType: 'Public' },
        { id: 'event-3', userId: 'user-123', title: 'Christmas Day', date: new Date('2024-12-25'), countryCode: 'US', holidayType: 'Public' }
      ] as any);
      mockCalendarEventRepository.delete.mockResolvedValue({ affected: 1 } as any);
      
      // Add holidays
      const addResult = await calendarService.addHolidaysToCalendar('user-123', validRequest);
      
      // Get events
      mockCalendarEventRepository.find.mockResolvedValue(addResult);
      const getResult = await calendarService.getUserCalendarEvents('user-123');
      
      // Remove event
      await calendarService.removeCalendarEvent('user-123', addResult[0].id);
      
      expect(addResult).toHaveLength(3);
      expect(getResult).toEqual(addResult);
      expect(mockCalendarEventRepository.delete).toHaveBeenCalledWith({
        id: addResult[0].id,
        userId: 'user-123',
      });
    });
  });
});