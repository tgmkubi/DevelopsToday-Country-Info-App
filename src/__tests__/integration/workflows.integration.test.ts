import request from 'supertest';
import { DataSource } from 'typeorm';
import { createTestApp } from '../helpers/testApp';
import { setupTestDatabase, cleanupTestDatabase, createTestUser } from '../helpers/testDatabase';
import { User } from '../../entities/User';
import { CalendarEvent } from '../../entities/CalendarEvent';

// Mock external APIs
jest.mock('../../services/external/DateNagerApiService');
jest.mock('../../services/external/CountriesNowApiService');

describe('End-to-End Workflow Integration Tests', () => {
  let app: any;
  let dataSource: DataSource;

  beforeAll(async () => {
    dataSource = await setupTestDatabase();
    app = await createTestApp(dataSource);
  });

  afterAll(async () => {
    await cleanupTestDatabase(dataSource);
  });

  beforeEach(async () => {
    // Clear database
    await dataSource.getRepository(CalendarEvent).clear();
    await dataSource.getRepository(User).clear();

    // Reset mocks
    jest.clearAllMocks();
  });

  describe('Complete User Journey', () => {
    it('should handle complete user onboarding and calendar management workflow', async () => {
      // Mock external API responses
      const { DateNagerApiService } = require('../../services/external/DateNagerApiService');
      const { CountriesNowApiService } = require('../../services/external/CountriesNowApiService');

      const mockCountries = [
        { countryCode: 'US', name: 'United States' },
        { countryCode: 'CA', name: 'Canada' },
      ];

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
          date: '2024-07-04',
          localName: 'Independence Day',
          name: 'Independence Day',
          countryCode: 'US',
          fixed: true,
          global: true,
          types: ['Public'],
        },
      ];

      DateNagerApiService.prototype.getAvailableCountries = jest.fn().mockResolvedValue(mockCountries);
      DateNagerApiService.prototype.getPublicHolidays = jest.fn().mockResolvedValue(mockHolidays);

      // Step 1: User discovers available countries
      const countriesResponse = await request(app)
        .get('/api/countries')
        .expect(200);

      expect(countriesResponse.body.data).toEqual(mockCountries);

      // Step 2: User creates account
      const createUserResponse = await request(app)
        .post('/api/users')
        .send({ email: 'journey@example.com' })
        .expect(201);

      const userId = createUserResponse.body.data.id;
      expect(createUserResponse.body.data.email).toBe('journey@example.com');

      // Step 3: User adds holidays to their calendar
      const addHolidaysResponse = await request(app)
        .post(`/api/users/${userId}/calendar/holidays`)
        .send({
          countryCode: 'US',
          year: 2024,
        })
        .expect(201);

      expect(addHolidaysResponse.body.data).toHaveLength(2);

      // Step 4: User views their calendar
      const calendarResponse = await request(app)
        .get(`/api/users/${userId}/calendar/events`)
        .expect(200);

      expect(calendarResponse.body.data).toHaveLength(2);
      const eventIds = calendarResponse.body.data.map((event: any) => event.id);

      // Step 5: User removes one holiday
      await request(app)
        .delete(`/api/users/${userId}/calendar/events/${eventIds[0]}`)
        .expect(200);

      // Step 6: User verifies calendar update
      const updatedCalendarResponse = await request(app)
        .get(`/api/users/${userId}/calendar/events`)
        .expect(200);

      expect(updatedCalendarResponse.body.data).toHaveLength(1);

      // Step 7: User adds specific holidays
      const specificHolidaysResponse = await request(app)
        .post(`/api/users/${userId}/calendar/holidays`)
        .send({
          countryCode: 'US',
          year: 2024,
          holidays: ['Independence'],
        })
        .expect(201);

      expect(specificHolidaysResponse.body.data).toHaveLength(1);
      expect(specificHolidaysResponse.body.data[0].title).toBe('Independence Day');

      // Step 8: User views final calendar state
      const finalCalendarResponse = await request(app)
        .get(`/api/users/${userId}/calendar/events`)
        .expect(200);

      // Should have 2 events (1 remaining + 1 new Independence Day)
      expect(finalCalendarResponse.body.data).toHaveLength(2);
    });
  });

  describe('Multi-User Scenarios', () => {
    it('should handle multiple users with separate calendars', async () => {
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

      // Create two users
      const user1Response = await request(app)
        .post('/api/users')
        .send({ email: 'user1@example.com' })
        .expect(201);

      const user2Response = await request(app)
        .post('/api/users')
        .send({ email: 'user2@example.com' })
        .expect(201);

      const user1Id = user1Response.body.data.id;
      const user2Id = user2Response.body.data.id;

      // User 1 adds holidays
      await request(app)
        .post(`/api/users/${user1Id}/calendar/holidays`)
        .send({ countryCode: 'US', year: 2024 })
        .expect(201);

      // User 2 adds holidays
      await request(app)
        .post(`/api/users/${user2Id}/calendar/holidays`)
        .send({ countryCode: 'US', year: 2024 })
        .expect(201);

      // Verify each user has their own calendar
      const user1Calendar = await request(app)
        .get(`/api/users/${user1Id}/calendar/events`)
        .expect(200);

      const user2Calendar = await request(app)
        .get(`/api/users/${user2Id}/calendar/events`)
        .expect(200);

      expect(user1Calendar.body.data).toHaveLength(1);
      expect(user2Calendar.body.data).toHaveLength(1);

      // Verify users can't access each other's calendars
      const user1Event = user1Calendar.body.data[0];
      
      await request(app)
        .delete(`/api/users/${user2Id}/calendar/events/${user1Event.id}`)
        .expect(404); // Should not be able to delete other user's event
    });

    it('should handle concurrent user operations', async () => {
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

      // Create multiple users concurrently
      const userCreationPromises = Array.from({ length: 5 }, (_, i) =>
        request(app)
          .post('/api/users')
          .send({ email: `concurrent${i}@example.com` })
      );

      const userResponses = await Promise.all(userCreationPromises);
      
      userResponses.forEach(response => {
        expect(response.status).toBe(201);
      });

      const userIds = userResponses.map(response => response.body.data.id);

      // Add holidays concurrently for all users
      const holidayPromises = userIds.map(userId =>
        request(app)
          .post(`/api/users/${userId}/calendar/holidays`)
          .send({ countryCode: 'US', year: 2024 })
      );

      const holidayResponses = await Promise.all(holidayPromises);

      holidayResponses.forEach(response => {
        expect(response.status).toBe(201);
        expect(response.body.data).toHaveLength(1);
      });
    });
  });

  describe('Error Recovery Workflows', () => {
    it('should handle partial failures gracefully', async () => {
      const { DateNagerApiService } = require('../../services/external/DateNagerApiService');

      // Create user
      const userResponse = await request(app)
        .post('/api/users')
        .send({ email: 'recovery@example.com' })
        .expect(201);

      const userId = userResponse.body.data.id;

      // Simulate API failure
      DateNagerApiService.prototype.getPublicHolidays = jest.fn().mockRejectedValue(
        new Error('External API temporarily unavailable')
      );

      // Attempt to add holidays (should fail)
      await request(app)
        .post(`/api/users/${userId}/calendar/holidays`)
        .send({ countryCode: 'US', year: 2024 })
        .expect(503);

      // Verify no partial data was saved
      const calendarResponse = await request(app)
        .get(`/api/users/${userId}/calendar/events`)
        .expect(200);

      expect(calendarResponse.body.data).toHaveLength(0);

      // Restore API and retry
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

      // Retry adding holidays (should succeed)
      await request(app)
        .post(`/api/users/${userId}/calendar/holidays`)
        .send({ countryCode: 'US', year: 2024 })
        .expect(201);

      // Verify success
      const finalCalendarResponse = await request(app)
        .get(`/api/users/${userId}/calendar/events`)
        .expect(200);

      expect(finalCalendarResponse.body.data).toHaveLength(1);
    });

    it('should handle validation errors in workflow', async () => {
      // Create user
      const userResponse = await request(app)
        .post('/api/users')
        .send({ email: 'validation@example.com' })
        .expect(201);

      const userId = userResponse.body.data.id;

      // Test various validation errors
      const invalidRequests = [
        { countryCode: 'INVALID', year: 2024 }, // Invalid country code
        { countryCode: 'US', year: 1999 }, // Invalid year
        { countryCode: 'US', year: 2024, holidays: [123] }, // Invalid holidays array
      ];

      for (const invalidRequest of invalidRequests) {
        await request(app)
          .post(`/api/users/${userId}/calendar/holidays`)
          .send(invalidRequest)
          .expect(400);
      }

      // Verify no data was saved from invalid requests
      const calendarResponse = await request(app)
        .get(`/api/users/${userId}/calendar/events`)
        .expect(200);

      expect(calendarResponse.body.data).toHaveLength(0);

      // Test valid request works
      const { DateNagerApiService } = require('../../services/external/DateNagerApiService');
      DateNagerApiService.prototype.getPublicHolidays = jest.fn().mockResolvedValue([
        {
          date: '2024-01-01',
          localName: 'New Year\'s Day',
          name: 'New Year\'s Day',
          countryCode: 'US',
          fixed: true,
          global: true,
          types: ['Public'],
        },
      ]);

      await request(app)
        .post(`/api/users/${userId}/calendar/holidays`)
        .send({ countryCode: 'US', year: 2024 })
        .expect(201);
    });
  });

  describe('Data Consistency Workflows', () => {
    it('should maintain consistency across complex operations', async () => {
      const { DateNagerApiService } = require('../../services/external/DateNagerApiService');

      const mockHolidays = Array.from({ length: 10 }, (_, i) => ({
        date: `2024-${String(i + 1).padStart(2, '0')}-01`,
        localName: `Holiday ${i + 1}`,
        name: `Holiday ${i + 1}`,
        countryCode: 'US',
        fixed: true,
        global: true,
        types: ['Public'],
      }));

      DateNagerApiService.prototype.getPublicHolidays = jest.fn().mockResolvedValue(mockHolidays);

      // Create user
      const userResponse = await request(app)
        .post('/api/users')
        .send({ email: 'consistency@example.com' })
        .expect(201);

      const userId = userResponse.body.data.id;

      // Add large batch of holidays
      const addResponse = await request(app)
        .post(`/api/users/${userId}/calendar/holidays`)
        .send({ countryCode: 'US', year: 2024 })
        .expect(201);

      expect(addResponse.body.data).toHaveLength(10);

      // Verify all holidays were saved
      const calendarResponse = await request(app)
        .get(`/api/users/${userId}/calendar/events`)
        .expect(200);

      expect(calendarResponse.body.data).toHaveLength(10);

      // Remove holidays one by one and verify consistency
      const eventIds = calendarResponse.body.data.map((event: any) => event.id);

      for (let i = 0; i < 5; i++) {
        await request(app)
          .delete(`/api/users/${userId}/calendar/events/${eventIds[i]}`)
          .expect(200);

        const currentCalendarResponse = await request(app)
          .get(`/api/users/${userId}/calendar/events`)
          .expect(200);

        expect(currentCalendarResponse.body.data).toHaveLength(10 - i - 1);
      }

      // Final verification
      const finalCalendarResponse = await request(app)
        .get(`/api/users/${userId}/calendar/events`)
        .expect(200);

      expect(finalCalendarResponse.body.data).toHaveLength(5);
    });
  });

  describe('Performance Workflows', () => {
    it('should handle high-volume operations efficiently', async () => {
      const { DateNagerApiService } = require('../../services/external/DateNagerApiService');

      // Create large holiday dataset
      const largeHolidaySet = Array.from({ length: 100 }, (_, i) => ({
        date: `2024-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}`,
        localName: `Holiday ${i}`,
        name: `Holiday ${i}`,
        countryCode: 'US',
        fixed: true,
        global: true,
        types: ['Public'],
      }));

      DateNagerApiService.prototype.getPublicHolidays = jest.fn().mockResolvedValue(largeHolidaySet);

      // Create user
      const userResponse = await request(app)
        .post('/api/users')
        .send({ email: 'performance@example.com' })
        .expect(201);

      const userId = userResponse.body.data.id;

      // Measure performance of large operation
      const startTime = Date.now();

      const addResponse = await request(app)
        .post(`/api/users/${userId}/calendar/holidays`)
        .send({ countryCode: 'US', year: 2024 })
        .expect(201);

      const endTime = Date.now();
      const duration = endTime - startTime;

      expect(addResponse.body.data).toHaveLength(100);
      expect(duration).toBeLessThan(10000); // Should complete within 10 seconds

      // Verify data integrity
      const calendarResponse = await request(app)
        .get(`/api/users/${userId}/calendar/events`)
        .expect(200);

      expect(calendarResponse.body.data).toHaveLength(100);
    });
  });
});