import { CalendarService } from '../CalendarService';
import { cacheService } from '../CacheService';
import { DateNagerApiService } from '../external';
import { generateCacheKey, CACHE_TTL } from '../../config/cache';
import { Repository } from 'typeorm';
import { CalendarEvent } from '../../entities/CalendarEvent';
import { User } from '../../entities/User';

// Mock external services
jest.mock('../external/DateNagerApiService');

// Mock cache service
jest.mock('../CacheService', () => ({
  cacheService: {
    get: jest.fn(),
    set: jest.fn(),
  },
}));

// Mock cache config
jest.mock('../../config/cache', () => ({
  generateCacheKey: {
    holidays: jest.fn((code: string, year: number) => `holidays:${code}:${year}`),
  },
  CACHE_TTL: {
    HOLIDAYS: 86400,
  },
  isCacheEnabled: jest.fn(() => true),
}));

// Mock logger
jest.mock('../../utils/logger', () => ({
  logger: {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

describe('CalendarService Caching Integration', () => {
  let calendarService: CalendarService;
  let mockDateNagerService: jest.Mocked<DateNagerApiService>;
  let mockCacheService: jest.Mocked<typeof cacheService>;
  let mockCalendarEventRepository: jest.Mocked<Repository<CalendarEvent>>;
  let mockUserRepository: jest.Mocked<Repository<User>>;

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Setup mocked services
    mockDateNagerService = new DateNagerApiService() as jest.Mocked<DateNagerApiService>;
    mockCacheService = cacheService as jest.Mocked<typeof cacheService>;
    
    // Mock repositories
    mockCalendarEventRepository = {
      save: jest.fn(),
      find: jest.fn(),
      findOne: jest.fn(),
      delete: jest.fn(),
    } as any;
    
    mockUserRepository = {
      findOne: jest.fn(),
    } as any;
    
    calendarService = new CalendarService(
      mockCalendarEventRepository,
      mockUserRepository
    );
    
    // Mock the private service instance
    (calendarService as any).dateNagerService = mockDateNagerService;
  });

  describe('fetchHolidays with caching', () => {
    const mockHolidays = [
      {
        date: '2024-01-01',
        localName: 'New Year\'s Day',
        name: 'New Year\'s Day',
        countryCode: 'US',
        fixed: true,
        global: true,
        counties: undefined,
        launchYear: undefined,
        types: ['Public'],
      },
      {
        date: '2024-07-04',
        localName: 'Independence Day',
        name: 'Independence Day',
        countryCode: 'US',
        fixed: true,
        global: true,
        counties: undefined,
        launchYear: 1776,
        types: ['Public'],
      },
    ];

    it('should return cached holidays when available', async () => {
      mockCacheService.get.mockResolvedValue(mockHolidays);

      const result = await (calendarService as any).fetchHolidays('US', 2024);

      expect(result).toEqual(mockHolidays);
      expect(mockCacheService.get).toHaveBeenCalledWith('holidays:US:2024');
      expect(mockDateNagerService.getPublicHolidays).not.toHaveBeenCalled();
      expect(mockCacheService.set).not.toHaveBeenCalled();
    });

    it('should fetch from API and cache when not in cache', async () => {
      mockCacheService.get.mockResolvedValue(null);
      mockDateNagerService.getPublicHolidays.mockResolvedValue(mockHolidays);
      mockCacheService.set.mockResolvedValue(true);

      const result = await (calendarService as any).fetchHolidays('US', 2024);

      expect(result).toEqual(mockHolidays);
      expect(mockCacheService.get).toHaveBeenCalledWith('holidays:US:2024');
      expect(mockDateNagerService.getPublicHolidays).toHaveBeenCalledWith(2024, 'US');
      expect(mockCacheService.set).toHaveBeenCalledWith(
        'holidays:US:2024',
        mockHolidays,
        { ttl: CACHE_TTL.HOLIDAYS }
      );
    });

    it('should still work when caching fails', async () => {
      mockCacheService.get.mockResolvedValue(null);
      mockDateNagerService.getPublicHolidays.mockResolvedValue(mockHolidays);
      mockCacheService.set.mockRejectedValue(new Error('Cache error'));

      const result = await (calendarService as any).fetchHolidays('US', 2024);

      expect(result).toEqual(mockHolidays);
      expect(mockDateNagerService.getPublicHolidays).toHaveBeenCalledWith(2024, 'US');
    });

    it('should handle API errors correctly', async () => {
      mockCacheService.get.mockResolvedValue(null);
      mockDateNagerService.getPublicHolidays.mockRejectedValue(new Error('API error'));

      await expect((calendarService as any).fetchHolidays('US', 2024))
        .rejects.toThrow('Failed to fetch holidays');
    });

    it('should transform API response correctly', async () => {
      const apiResponse = [
        {
          date: '2024-01-01',
          localName: 'New Year\'s Day',
          name: 'New Year\'s Day',
          countryCode: 'US',
          fixed: true,
          global: true,
          counties: ['NY', 'CA'],
          launchYear: 1900,
          types: ['Public', 'Bank'],
        },
      ];

      const expectedTransformed = [
        {
          date: '2024-01-01',
          localName: 'New Year\'s Day',
          name: 'New Year\'s Day',
          countryCode: 'US',
          fixed: true,
          global: true,
          counties: ['NY', 'CA'],
          launchYear: 1900,
          types: ['Public', 'Bank'],
        },
      ];

      mockCacheService.get.mockResolvedValue(null);
      mockDateNagerService.getPublicHolidays.mockResolvedValue(apiResponse);
      mockCacheService.set.mockResolvedValue(true);

      const result = await (calendarService as any).fetchHolidays('US', 2024);

      expect(result).toEqual(expectedTransformed);
      expect(mockCacheService.set).toHaveBeenCalledWith(
        'holidays:US:2024',
        expectedTransformed,
        { ttl: CACHE_TTL.HOLIDAYS }
      );
    });
  });

  describe('cache key generation for holidays', () => {
    it('should generate correct cache keys for different countries and years', () => {
      const { generateCacheKey } = require('../../config/cache');
      
      expect(generateCacheKey.holidays('US', 2024)).toBe('holidays:US:2024');
      expect(generateCacheKey.holidays('CA', 2023)).toBe('holidays:CA:2023');
      expect(generateCacheKey.holidays('GB', 2025)).toBe('holidays:GB:2025');
    });
  });

  describe('integration with addHolidaysToCalendar', () => {
    const mockUser = { id: 'user-123', email: 'test@example.com' };
    const mockHolidays = [
      {
        date: '2024-01-01',
        localName: 'New Year\'s Day',
        name: 'New Year\'s Day',
        countryCode: 'US',
        fixed: true,
        global: true,
        counties: undefined,
        launchYear: undefined,
        types: ['Public'],
      },
    ];

    it('should use cached holidays when adding to calendar', async () => {
      mockUserRepository.findOne.mockResolvedValue(mockUser as any);
      mockCacheService.get.mockResolvedValue(mockHolidays);
      mockCalendarEventRepository.save.mockResolvedValue([] as any);

      const request = {
        countryCode: 'US',
        year: 2024,
      };

      await calendarService.addHolidaysToCalendar('user-123', request);

      expect(mockCacheService.get).toHaveBeenCalledWith('holidays:US:2024');
      expect(mockDateNagerService.getPublicHolidays).not.toHaveBeenCalled();
    });

    it('should fetch and cache holidays when not in cache during calendar addition', async () => {
      mockUserRepository.findOne.mockResolvedValue(mockUser as any);
      mockCacheService.get.mockResolvedValue(null);
      mockDateNagerService.getPublicHolidays.mockResolvedValue(mockHolidays);
      mockCacheService.set.mockResolvedValue(true);
      mockCalendarEventRepository.save.mockResolvedValue([] as any);

      const request = {
        countryCode: 'US',
        year: 2024,
      };

      await calendarService.addHolidaysToCalendar('user-123', request);

      expect(mockCacheService.get).toHaveBeenCalledWith('holidays:US:2024');
      expect(mockDateNagerService.getPublicHolidays).toHaveBeenCalledWith(2024, 'US');
      expect(mockCacheService.set).toHaveBeenCalledWith(
        'holidays:US:2024',
        mockHolidays,
        { ttl: CACHE_TTL.HOLIDAYS }
      );
    });
  });
});

describe('CalendarService with caching disabled', () => {
  let calendarService: CalendarService;
  let mockDateNagerService: jest.Mocked<DateNagerApiService>;

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Mock cache as disabled
    const { isCacheEnabled } = require('../../config/cache');
    (isCacheEnabled as jest.Mock).mockReturnValue(false);
    
    mockDateNagerService = new DateNagerApiService() as jest.Mocked<DateNagerApiService>;
    
    const mockCalendarEventRepository = {} as Repository<CalendarEvent>;
    const mockUserRepository = {} as Repository<User>;
    
    calendarService = new CalendarService(
      mockCalendarEventRepository,
      mockUserRepository
    );
    (calendarService as any).dateNagerService = mockDateNagerService;
  });

  it('should skip cache when caching is disabled', async () => {
    const mockHolidays = [
      {
        date: '2024-01-01',
        localName: 'New Year\'s Day',
        name: 'New Year\'s Day',
        countryCode: 'US',
        fixed: true,
        global: true,
        counties: undefined,
        launchYear: undefined,
        types: ['Public'],
      },
    ];
    
    mockDateNagerService.getPublicHolidays.mockResolvedValue(mockHolidays);

    const result = await (calendarService as any).fetchHolidays('US', 2024);

    expect(result).toEqual(mockHolidays);
    expect(cacheService.get).not.toHaveBeenCalled();
    expect(cacheService.set).not.toHaveBeenCalled();
    expect(mockDateNagerService.getPublicHolidays).toHaveBeenCalledWith(2024, 'US');
  });
});