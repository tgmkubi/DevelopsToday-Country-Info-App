import { DataSource } from 'typeorm';
import { setupTestDatabase, cleanupTestDatabase, createTestUser, createTestCalendarEvent } from '../helpers/testDatabase';
import { User } from '../../entities/User';
import { CalendarEvent } from '../../entities/CalendarEvent';

describe('Database Integration Tests', () => {
  let dataSource: DataSource;

  beforeAll(async () => {
    dataSource = await setupTestDatabase();
  });

  afterAll(async () => {
    await cleanupTestDatabase(dataSource);
  });

  beforeEach(async () => {
    // Clear all data before each test
    await dataSource.getRepository(CalendarEvent).clear();
    await dataSource.getRepository(User).clear();
  });

  describe('User Entity Integration', () => {
    it('should create and retrieve users correctly', async () => {
      const userRepository = dataSource.getRepository(User);
      
      const user = userRepository.create({
        email: 'test@example.com',
      });
      
      const savedUser = await userRepository.save(user);
      
      expect(savedUser.id).toBeDefined();
      expect(savedUser.email).toBe('test@example.com');
      expect(savedUser.createdAt).toBeInstanceOf(Date);
      expect(savedUser.updatedAt).toBeInstanceOf(Date);
      
      const retrievedUser = await userRepository.findOne({
        where: { id: savedUser.id },
      });
      
      expect(retrievedUser).toEqual(savedUser);
    });

    it('should enforce email uniqueness', async () => {
      const userRepository = dataSource.getRepository(User);
      
      const user1 = userRepository.create({ email: 'unique@example.com' });
      await userRepository.save(user1);
      
      const user2 = userRepository.create({ email: 'unique@example.com' });
      
      await expect(userRepository.save(user2)).rejects.toThrow();
    });

    it('should handle user deletion with cascade', async () => {
      const user = await createTestUser(dataSource, 'cascade@example.com');
      const event = await createTestCalendarEvent(dataSource, user.id);
      
      const userRepository = dataSource.getRepository(User);
      const calendarEventRepository = dataSource.getRepository(CalendarEvent);
      
      // Verify both exist
      expect(await userRepository.findOne({ where: { id: user.id } })).toBeTruthy();
      expect(await calendarEventRepository.findOne({ where: { id: event.id } })).toBeTruthy();
      
      // Delete user
      await userRepository.delete({ id: user.id });
      
      // Verify user is deleted
      expect(await userRepository.findOne({ where: { id: user.id } })).toBeNull();
      
      // Calendar events should still exist (no cascade delete configured)
      expect(await calendarEventRepository.findOne({ where: { id: event.id } })).toBeTruthy();
    });
  });

  describe('CalendarEvent Entity Integration', () => {
    it('should create and retrieve calendar events correctly', async () => {
      const user = await createTestUser(dataSource);
      const calendarEventRepository = dataSource.getRepository(CalendarEvent);
      
      const event = calendarEventRepository.create({
        userId: user.id,
        title: 'New Year\'s Day',
        date: new Date('2024-01-01'),
        countryCode: 'US',
        holidayType: 'Public',
      });
      
      const savedEvent = await calendarEventRepository.save(event);
      
      expect(savedEvent.id).toBeDefined();
      expect(savedEvent.userId).toBe(user.id);
      expect(savedEvent.title).toBe('New Year\'s Day');
      expect(savedEvent.date).toEqual(new Date('2024-01-01'));
      expect(savedEvent.countryCode).toBe('US');
      expect(savedEvent.holidayType).toBe('Public');
      expect(savedEvent.createdAt).toBeInstanceOf(Date);
      expect(savedEvent.updatedAt).toBeInstanceOf(Date);
    });

    it('should handle multiple events for same user', async () => {
      const user = await createTestUser(dataSource);
      const calendarEventRepository = dataSource.getRepository(CalendarEvent);
      
      const events = [
        {
          userId: user.id,
          title: 'New Year\'s Day',
          date: new Date('2024-01-01'),
          countryCode: 'US',
          holidayType: 'Public',
        },
        {
          userId: user.id,
          title: 'Christmas Day',
          date: new Date('2024-12-25'),
          countryCode: 'US',
          holidayType: 'Public',
        },
      ];
      
      const savedEvents = await calendarEventRepository.save(events);
      
      expect(savedEvents).toHaveLength(2);
      
      const userEvents = await calendarEventRepository.find({
        where: { userId: user.id },
        order: { date: 'ASC' },
      });
      
      expect(userEvents).toHaveLength(2);
      expect(userEvents[0].title).toBe('New Year\'s Day');
      expect(userEvents[1].title).toBe('Christmas Day');
    });

    it('should handle date queries correctly', async () => {
      const user = await createTestUser(dataSource);
      const calendarEventRepository = dataSource.getRepository(CalendarEvent);
      
      const events = [
        {
          userId: user.id,
          title: 'Event 1',
          date: new Date('2024-01-01'),
          countryCode: 'US',
          holidayType: 'Public',
        },
        {
          userId: user.id,
          title: 'Event 2',
          date: new Date('2024-06-01'),
          countryCode: 'US',
          holidayType: 'Public',
        },
        {
          userId: user.id,
          title: 'Event 3',
          date: new Date('2024-12-01'),
          countryCode: 'US',
          holidayType: 'Public',
        },
      ];
      
      await calendarEventRepository.save(events);
      
      // Query events in date range
      const midYearEvents = await calendarEventRepository
        .createQueryBuilder('event')
        .where('event.userId = :userId', { userId: user.id })
        .andWhere('event.date >= :startDate', { startDate: new Date('2024-05-01') })
        .andWhere('event.date <= :endDate', { endDate: new Date('2024-12-31') })
        .orderBy('event.date', 'ASC')
        .getMany();
      
      expect(midYearEvents).toHaveLength(2);
      expect(midYearEvents[0].title).toBe('Event 2');
      expect(midYearEvents[1].title).toBe('Event 3');
    });
  });

  describe('Relationship Integration', () => {
    it('should handle user-calendar event relationships', async () => {
      const user = await createTestUser(dataSource);
      const event = await createTestCalendarEvent(dataSource, user.id);
      
      const userRepository = dataSource.getRepository(User);
      
      // Load user with calendar events
      const userWithEvents = await userRepository.findOne({
        where: { id: user.id },
        relations: ['calendarEvents'],
      });
      
      expect(userWithEvents).toBeTruthy();
      expect(userWithEvents!.calendarEvents).toHaveLength(1);
      expect(userWithEvents!.calendarEvents[0].id).toBe(event.id);
    });

    it('should handle multiple users with separate events', async () => {
      const user1 = await createTestUser(dataSource, 'user1@example.com');
      const user2 = await createTestUser(dataSource, 'user2@example.com');
      
      await createTestCalendarEvent(dataSource, user1.id, { title: 'User 1 Event' });
      await createTestCalendarEvent(dataSource, user2.id, { title: 'User 2 Event' });
      
      const calendarEventRepository = dataSource.getRepository(CalendarEvent);
      
      const user1Events = await calendarEventRepository.find({
        where: { userId: user1.id },
      });
      
      const user2Events = await calendarEventRepository.find({
        where: { userId: user2.id },
      });
      
      expect(user1Events).toHaveLength(1);
      expect(user2Events).toHaveLength(1);
      expect(user1Events[0].title).toBe('User 1 Event');
      expect(user2Events[0].title).toBe('User 2 Event');
    });
  });

  describe('Transaction Integration', () => {
    it('should handle successful transactions', async () => {
      const user = await createTestUser(dataSource);
      
      await dataSource.transaction(async (manager) => {
        const calendarEventRepository = manager.getRepository(CalendarEvent);
        
        const events = [
          {
            userId: user.id,
            title: 'Event 1',
            date: new Date('2024-01-01'),
            countryCode: 'US',
            holidayType: 'Public',
          },
          {
            userId: user.id,
            title: 'Event 2',
            date: new Date('2024-01-02'),
            countryCode: 'US',
            holidayType: 'Public',
          },
        ];
        
        await calendarEventRepository.save(events);
      });
      
      const calendarEventRepository = dataSource.getRepository(CalendarEvent);
      const savedEvents = await calendarEventRepository.find({
        where: { userId: user.id },
      });
      
      expect(savedEvents).toHaveLength(2);
    });

    it('should handle transaction rollbacks', async () => {
      const user = await createTestUser(dataSource);
      const calendarEventRepository = dataSource.getRepository(CalendarEvent);
      
      // First, create an event outside transaction
      await createTestCalendarEvent(dataSource, user.id, { title: 'Existing Event' });
      
      try {
        await dataSource.transaction(async (manager) => {
          const transactionRepository = manager.getRepository(CalendarEvent);
          
          // Create a valid event
          await transactionRepository.save({
            userId: user.id,
            title: 'Transaction Event',
            date: new Date('2024-01-01'),
            countryCode: 'US',
            holidayType: 'Public',
          });
          
          // Force an error to trigger rollback
          throw new Error('Forced transaction rollback');
        });
      } catch (error) {
        // Expected error
      }
      
      // Verify only the original event exists
      const events = await calendarEventRepository.find({
        where: { userId: user.id },
      });
      
      expect(events).toHaveLength(1);
      expect(events[0].title).toBe('Existing Event');
    });
  });

  describe('Performance Integration', () => {
    it('should handle bulk operations efficiently', async () => {
      const user = await createTestUser(dataSource);
      const calendarEventRepository = dataSource.getRepository(CalendarEvent);
      
      // Create 100 events
      const events = Array.from({ length: 100 }, (_, i) => ({
        userId: user.id,
        title: `Event ${i}`,
        date: new Date(`2024-${String((i % 12) + 1).padStart(2, '0')}-01`),
        countryCode: 'US',
        holidayType: 'Public',
      }));
      
      const startTime = Date.now();
      await calendarEventRepository.save(events);
      const endTime = Date.now();
      
      // Should complete within reasonable time (adjust threshold as needed)
      expect(endTime - startTime).toBeLessThan(5000); // 5 seconds
      
      const savedEvents = await calendarEventRepository.find({
        where: { userId: user.id },
      });
      
      expect(savedEvents).toHaveLength(100);
    });

    it('should handle concurrent operations', async () => {
      const users = await Promise.all([
        createTestUser(dataSource, 'concurrent1@example.com'),
        createTestUser(dataSource, 'concurrent2@example.com'),
        createTestUser(dataSource, 'concurrent3@example.com'),
      ]);
      
      const calendarEventRepository = dataSource.getRepository(CalendarEvent);
      
      // Create events concurrently for different users
      const promises = users.map((user, index) =>
        calendarEventRepository.save({
          userId: user.id,
          title: `Concurrent Event ${index}`,
          date: new Date('2024-01-01'),
          countryCode: 'US',
          holidayType: 'Public',
        })
      );
      
      const results = await Promise.all(promises);
      
      expect(results).toHaveLength(3);
      results.forEach((event, index) => {
        expect(event.title).toBe(`Concurrent Event ${index}`);
        expect(event.userId).toBe(users[index].id);
      });
    });
  });

  describe('Data Integrity Integration', () => {
    it('should maintain data consistency across operations', async () => {
      const user = await createTestUser(dataSource);
      const calendarEventRepository = dataSource.getRepository(CalendarEvent);
      
      // Create event
      const event = await createTestCalendarEvent(dataSource, user.id);
      
      // Update event
      await calendarEventRepository.update(
        { id: event.id },
        { title: 'Updated Event Title' }
      );
      
      // Verify update
      const updatedEvent = await calendarEventRepository.findOne({
        where: { id: event.id },
      });
      
      expect(updatedEvent!.title).toBe('Updated Event Title');
      expect(updatedEvent!.updatedAt.getTime()).toBeGreaterThan(event.updatedAt.getTime());
    });

    it('should handle edge cases in data types', async () => {
      const user = await createTestUser(dataSource);
      const calendarEventRepository = dataSource.getRepository(CalendarEvent);
      
      // Test with edge case dates
      const edgeCases = [
        new Date('2000-01-01'), // Y2K
        new Date('2024-02-29'), // Leap year
        new Date('2030-12-31'), // Future date
      ];
      
      for (const date of edgeCases) {
        const event = await calendarEventRepository.save({
          userId: user.id,
          title: `Edge Case Event ${date.getFullYear()}`,
          date,
          countryCode: 'US',
          holidayType: 'Public',
        });
        
        expect(event.date).toEqual(date);
      }
      
      const events = await calendarEventRepository.find({
        where: { userId: user.id },
        order: { date: 'ASC' },
      });
      
      expect(events).toHaveLength(3);
      expect(events[0].date.getFullYear()).toBe(2000);
      expect(events[2].date.getFullYear()).toBe(2030);
    });
  });
});