import request from 'supertest';
import { DataSource } from 'typeorm';
import { createTestApp } from '../helpers/testApp';
import { setupTestDatabase, cleanupTestDatabase } from '../helpers/testDatabase';
import { User } from '../../entities/User';
import { CalendarEvent } from '../../entities/CalendarEvent';

// Mock external APIs to avoid real API calls during integration tests
jest.mock('../../services/external/DateNagerApiService');
jest.mock('../../services/external/CountriesNowApiService');

describe('API Integration Tests', () => {
  let app: any;
  let dataSource: DataSource;
  let testUser: User;

  beforeAll(async () => {
    // Setup test database
    dataSource = await setupTestDatabase();
    
    // Create test app with real database connection
    app = await createTestApp(dataSource);
  });

  afterAll(async () => {
    await cleanupTestDatabase(dataSource);
  });

  beforeEach(async () => {
    // Clean database and create test user
    await dataSource.getRepository(CalendarEvent).clear();
    await dataSource.getRepository(User).clear();

    const userRepository = dataSource.getRepository(User);
    testUser = userRepository.create({
      email: 'test@example.com',
    });
    testUser = await userRepository.save(testUser);
  });

  describe('Countries API Integration', () => {
    it('should handle complete countries workflow', async () => {
      // Mock external API responses
      const { DateNagerApiService } = require('../../services/external/DateNagerApiService');
      const { CountriesNowApiService } = require('../../services/external/CountriesNowApiService');

      const mockCountries = [
        { countryCode: 'US', name: 'United States' },
        { countryCode: 'CA', name: 'Canada' },
      ];

      const mockBorders = [
        {
          commonName: 'Canada',
          officialName: 'Canada',
          countryCode: 'CA',
          region: 'Americas',
        },
      ];

      const mockPopulation = {
        country: 'United States',
        code: 'US',
        iso3: 'USA',
        populationCounts: [
          { year: 2020, value: 331002651 },
          { year: 2021, value: 332915073 },
        ],
      };

      const mockFlag = {
        name: 'United States',
        flag: 'https://example.com/us-flag.png',
        iso2: 'US',
        iso3: 'USA',
      };

      DateNagerApiService.prototype.getAvailableCountries = jest.fn().mockResolvedValue(mockCountries);
      DateNagerApiService.prototype.getCountryInfo = jest.fn().mockResolvedValue(mockBorders);
      CountriesNowApiService.prototype.getPopulationData = jest.fn().mockResolvedValue(mockPopulation);
      CountriesNowApiService.prototype.getFlagImage = jest.fn().mockResolvedValue(mockFlag);

      // Test 1: Get available countries
      const countriesResponse = await request(app)
        .get('/api/countries')
        .expect(200);

      expect(countriesResponse.body.success).toBe(true);
      expect(countriesResponse.body.data).toEqual(mockCountries);

      // Test 2: Get specific country info
      const countryInfoResponse = await request(app)
        .get('/api/countries/US')
        .expect(200);

      expect(countryInfoResponse.body.success).toBe(true);
      expect(countryInfoResponse.body.data).toMatchObject({
        countryCode: 'US',
        name: 'United States',
        borderCountries: mockBorders,
        populationData: mockPopulation.populationCounts,
        flagUrl: mockFlag.flag,
        dataAvailability: {
          borders: true,
          population: true,
          flag: true,
        },
      });

      // Test 3: Handle invalid country code
      await request(app)
        .get('/api/countries/INVALID')
        .expect(400);

      // Test 4: Handle non-existent country
      DateNagerApiService.prototype.getAvailableCountries = jest.fn().mockResolvedValue([]);
      
      await request(app)
        .get('/api/countries/XX')
        .expect(404);
    });

    it('should handle partial API failures gracefully', async () => {
      const { DateNagerApiService } = require('../../services/external/DateNagerApiService');
      const { CountriesNowApiService } = require('../../services/external/CountriesNowApiService');

      const mockCountries = [{ countryCode: 'US', name: 'United States' }];
      const mockBorders = [{ commonName: 'Canada', officialName: 'Canada', countryCode: 'CA', region: 'Americas' }];

      DateNagerApiService.prototype.getAvailableCountries = jest.fn().mockResolvedValue(mockCountries);
      DateNagerApiService.prototype.getCountryInfo = jest.fn().mockResolvedValue(mockBorders);
      CountriesNowApiService.prototype.getPopulationData = jest.fn().mockRejectedValue(new Error('Population API down'));
      CountriesNowApiService.prototype.getFlagImage = jest.fn().mockRejectedValue(new Error('Flag API down'));

      const response = await request(app)
        .get('/api/countries/US')
        .expect(200);

      expect(response.body.data.dataAvailability).toEqual({
        borders: true,
        population: false,
        flag: false,
      });
    });
  });

  describe('Calendar API Integration', () => {
    it('should handle complete calendar workflow', async () => {
      const { DateNagerApiService } = require('../../services/external/DateNagerApiService');

      const mockHolidays = [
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
      ];

      DateNagerApiService.prototype.getPublicHolidays = jest.fn().mockResolvedValue(mockHolidays);

      // Test 1: Add holidays to calendar
      const addHolidaysResponse = await request(app)
        .post(`/api/users/${testUser.id}/calendar/holidays`)
        .send({
          countryCode: 'US',
          year: 2024,
        })
        .expect(201);

      expect(addHolidaysResponse.body.success).toBe(true);
      expect(addHolidaysResponse.body.data).toHaveLength(2);
      expect(addHolidaysResponse.body.data[0]).toMatchObject({
        title: 'New Year\'s Day',
        countryCode: 'US',
        userId: testUser.id,
      });

      // Test 2: Get user calendar events
      const getEventsResponse = await request(app)
        .get(`/api/users/${testUser.id}/calendar/events`)
        .expect(200);

      expect(getEventsResponse.body.success).toBe(true);
      expect(getEventsResponse.body.data).toHaveLength(2);

      const eventId = getEventsResponse.body.data[0].id;

      // Test 3: Remove calendar event
      await request(app)
        .delete(`/api/users/${testUser.id}/calendar/events/${eventId}`)
        .expect(200);

      // Test 4: Verify event was removed
      const finalEventsResponse = await request(app)
        .get(`/api/users/${testUser.id}/calendar/events`)
        .expect(200);

      expect(finalEventsResponse.body.data).toHaveLength(1);
    });

    it('should filter holidays when specific holidays are requested', async () => {
      const { DateNagerApiService } = require('../../services/external/DateNagerApiService');

      const mockHolidays = [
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
      ];

      DateNagerApiService.prototype.getPublicHolidays = jest.fn().mockResolvedValue(mockHolidays);

      const response = await request(app)
        .post(`/api/users/${testUser.id}/calendar/holidays`)
        .send({
          countryCode: 'US',
          year: 2024,
          holidays: ['Christmas'],
        })
        .expect(201);

      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0].title).toBe('Christmas Day');
    });

    it('should handle user not found scenarios', async () => {
      const nonExistentUserId = '123e4567-e89b-12d3-a456-426614174999';

      // Test adding holidays for non-existent user
      await request(app)
        .post(`/api/users/${nonExistentUserId}/calendar/holidays`)
        .send({
          countryCode: 'US',
          year: 2024,
        })
        .expect(404);

      // Test getting events for non-existent user
      await request(app)
        .get(`/api/users/${nonExistentUserId}/calendar/events`)
        .expect(404);

      // Test removing event for non-existent user
      await request(app)
        .delete(`/api/users/${nonExistentUserId}/calendar/events/some-event-id`)
        .expect(404);
    });
  });

  describe('Users API Integration', () => {
    it('should handle complete user lifecycle', async () => {
      // Test 1: Create user
      const createUserResponse = await request(app)
        .post('/api/users')
        .send({
          email: 'newuser@example.com',
        })
        .expect(201);

      expect(createUserResponse.body.success).toBe(true);
      expect(createUserResponse.body.data.email).toBe('newuser@example.com');

      const userId = createUserResponse.body.data.id;

      // Test 2: Get user by ID
      const getUserResponse = await request(app)
        .get(`/api/users/${userId}`)
        .expect(200);

      expect(getUserResponse.body.data.email).toBe('newuser@example.com');

      // Test 3: Get all users
      const getAllUsersResponse = await request(app)
        .get('/api/users')
        .expect(200);

      expect(getAllUsersResponse.body.data.length).toBeGreaterThanOrEqual(2); // testUser + newUser

      // Test 4: Delete user
      await request(app)
        .delete(`/api/users/${userId}`)
        .expect(200);

      // Test 5: Verify user was deleted
      await request(app)
        .get(`/api/users/${userId}`)
        .expect(404);
    });

    it('should handle email validation and uniqueness', async () => {
      // Test invalid email formats
      const invalidEmails = [
        'invalid-email',
        'invalid@',
        '@invalid.com',
        '',
      ];

      for (const email of invalidEmails) {
        await request(app)
          .post('/api/users')
          .send({ email })
          .expect(400);
      }

      // Test duplicate email
      await request(app)
        .post('/api/users')
        .send({ email: testUser.email })
        .expect(409);
    });
  });

  describe('Error Handling Integration', () => {
    it('should handle validation errors consistently', async () => {
      // Test invalid UUID formats
      const invalidUUIDs = ['invalid', '123', 'not-a-uuid'];

      for (const invalidUUID of invalidUUIDs) {
        const response = await request(app)
          .get(`/api/users/${invalidUUID}`)
          .expect(400);

        expect(response.body.error.code).toBe('VALIDATION_ERROR');
      }
    });

    it('should handle external API failures gracefully', async () => {
      const { DateNagerApiService } = require('../../services/external/DateNagerApiService');
      
      DateNagerApiService.prototype.getAvailableCountries = jest.fn().mockRejectedValue(new Error('API down'));

      const response = await request(app)
        .get('/api/countries')
        .expect(503);

      expect(response.body.error.code).toBe('EXTERNAL_API_ERROR');
    });

    it('should handle database connection issues', async () => {
      // Simulate database connection issue by closing the connection
      await dataSource.destroy();

      const response = await request(app)
        .get(`/api/users/${testUser.id}`)
        .expect(500);

      expect(response.body.error.code).toBe('INTERNAL_ERROR');

      // Restore connection for cleanup
      dataSource = await setupTestDatabase();
    });
  });

  describe('Performance and Concurrency', () => {
    it('should handle concurrent requests efficiently', async () => {
      const { DateNagerApiService } = require('../../services/external/DateNagerApiService');
      
      const mockCountries = [{ countryCode: 'US', name: 'United States' }];
      DateNagerApiService.prototype.getAvailableCountries = jest.fn().mockResolvedValue(mockCountries);

      // Make 10 concurrent requests
      const promises = Array.from({ length: 10 }, () =>
        request(app).get('/api/countries')
      );

      const responses = await Promise.all(promises);

      responses.forEach(response => {
        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
      });
    });

    it('should handle large datasets efficiently', async () => {
      const { DateNagerApiService } = require('../../services/external/DateNagerApiService');

      // Create a large holiday dataset
      const largeHolidaySet = Array.from({ length: 50 }, (_, i) => ({
        date: `2024-${String(i % 12 + 1).padStart(2, '0')}-01`,
        localName: `Holiday ${i}`,
        name: `Holiday ${i}`,
        countryCode: 'US',
        fixed: true,
        global: true,
        types: ['Public'],
      }));

      DateNagerApiService.prototype.getPublicHolidays = jest.fn().mockResolvedValue(largeHolidaySet);

      const response = await request(app)
        .post(`/api/users/${testUser.id}/calendar/holidays`)
        .send({
          countryCode: 'US',
          year: 2024,
        })
        .expect(201);

      expect(response.body.data).toHaveLength(50);
    });
  });

  describe('Data Persistence Integration', () => {
    it('should persist data correctly across requests', async () => {
      const { DateNagerApiService } = require('../../services/external/DateNagerApiService');

      const mockHolidays = [
        {
          date: '2024-01-01',
          localName: 'New Year\'s Day',
          name: 'New Year\'s Day',
          countryCode: 'US',
          fixed: true,
          global: true,
          types: ['Public'],
        },
      ];

      DateNagerApiService.prototype.getPublicHolidays = jest.fn().mockResolvedValue(mockHolidays);

      // Add holiday
      await request(app)
        .post(`/api/users/${testUser.id}/calendar/holidays`)
        .send({
          countryCode: 'US',
          year: 2024,
        })
        .expect(201);

      // Verify persistence by querying database directly
      const calendarEventRepository = dataSource.getRepository(CalendarEvent);
      const events = await calendarEventRepository.find({
        where: { userId: testUser.id },
      });

      expect(events).toHaveLength(1);
      expect(events[0].title).toBe('New Year\'s Day');
      expect(events[0].countryCode).toBe('US');

      // Verify through API
      const response = await request(app)
        .get(`/api/users/${testUser.id}/calendar/events`)
        .expect(200);

      expect(response.body.data).toHaveLength(1);
    });

    it('should handle database transactions correctly', async () => {
      const { DateNagerApiService } = require('../../services/external/DateNagerApiService');

      // Create a scenario that might fail partway through
      const mockHolidays = Array.from({ length: 5 }, (_, i) => ({
        date: `2024-0${i + 1}-01`,
        localName: `Holiday ${i}`,
        name: `Holiday ${i}`,
        countryCode: 'US',
        fixed: true,
        global: true,
        types: ['Public'],
      }));

      DateNagerApiService.prototype.getPublicHolidays = jest.fn().mockResolvedValue(mockHolidays);

      // Add holidays successfully
      await request(app)
        .post(`/api/users/${testUser.id}/calendar/holidays`)
        .send({
          countryCode: 'US',
          year: 2024,
        })
        .expect(201);

      // Verify all holidays were added (transaction completed)
      const calendarEventRepository = dataSource.getRepository(CalendarEvent);
      const events = await calendarEventRepository.find({
        where: { userId: testUser.id },
      });

      expect(events).toHaveLength(5);
    });
  });
});