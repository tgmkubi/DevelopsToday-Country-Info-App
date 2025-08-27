import 'reflect-metadata';
import { User } from '../../entities/User';
import { CalendarEvent } from '../../entities/CalendarEvent';

describe('Entity Models', () => {
  describe('User Entity', () => {
    it('should create a User instance with correct properties', () => {
      const user = new User();
      user.email = 'test@example.com';

      expect(user.email).toBe('test@example.com');
      expect(user.calendarEvents).toBeUndefined(); // Not initialized until loaded from DB
    });

    it('should have correct TypeORM entity structure', () => {
      const user = new User();
      
      // Check that we can set properties that exist in the entity
      user.email = 'test@example.com';
      expect(user.email).toBe('test@example.com');
      
      // Check that the constructor works correctly
      expect(user).toBeInstanceOf(User);
    });
  });

  describe('CalendarEvent Entity', () => {
    it('should create a CalendarEvent instance with correct properties', () => {
      const event = new CalendarEvent();
      event.userId = '123e4567-e89b-12d3-a456-426614174000';
      event.title = 'New Year';
      event.date = new Date('2024-01-01');
      event.countryCode = 'US';
      event.holidayType = 'Public';

      expect(event.userId).toBe('123e4567-e89b-12d3-a456-426614174000');
      expect(event.title).toBe('New Year');
      expect(event.date).toEqual(new Date('2024-01-01'));
      expect(event.countryCode).toBe('US');
      expect(event.holidayType).toBe('Public');
    });

    it('should have correct TypeORM entity structure', () => {
      const event = new CalendarEvent();
      
      // Check that we can set properties that exist in the entity
      event.title = 'Test Holiday';
      event.countryCode = 'US';
      expect(event.title).toBe('Test Holiday');
      expect(event.countryCode).toBe('US');
      
      // Check that the constructor works correctly
      expect(event).toBeInstanceOf(CalendarEvent);
    });
  });

  describe('Entity Relationships', () => {
    it('should establish correct relationship between User and CalendarEvent', () => {
      const user = new User();
      user.id = '123e4567-e89b-12d3-a456-426614174000';
      user.email = 'test@example.com';

      const event = new CalendarEvent();
      event.userId = user.id;
      event.title = 'Christmas';
      event.date = new Date('2024-12-25');
      event.countryCode = 'US';
      event.holidayType = 'Public';
      event.user = user;

      expect(event.user).toBe(user);
      expect(event.userId).toBe(user.id);
    });
  });
});