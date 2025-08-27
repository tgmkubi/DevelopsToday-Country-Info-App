import { DataSource } from 'typeorm';
import { User } from '../../entities/User';
import { CalendarEvent } from '../../entities/CalendarEvent';

let testDataSource: DataSource | null = null;

export async function setupTestDatabase(): Promise<DataSource> {
  if (testDataSource && testDataSource.isInitialized) {
    return testDataSource;
  }

  testDataSource = new DataSource({
    type: 'sqlite',
    database: ':memory:', // Use in-memory SQLite for tests
    entities: [User, CalendarEvent],
    synchronize: true, // Auto-create schema for tests
    logging: false, // Disable logging during tests
    dropSchema: true, // Drop schema on each connection
  });

  await testDataSource.initialize();
  return testDataSource;
}

export async function cleanupTestDatabase(dataSource?: DataSource): Promise<void> {
  const ds = dataSource || testDataSource;
  if (ds && ds.isInitialized) {
    await ds.destroy();
  }
  testDataSource = null;
}

export async function clearTestDatabase(dataSource: DataSource): Promise<void> {
  // Clear all tables in reverse order to handle foreign key constraints
  await dataSource.getRepository(CalendarEvent).clear();
  await dataSource.getRepository(User).clear();
}

export async function createTestUser(dataSource: DataSource, email: string = 'test@example.com'): Promise<User> {
  const userRepository = dataSource.getRepository(User);
  const user = userRepository.create({ email });
  return await userRepository.save(user);
}

export async function createTestCalendarEvent(
  dataSource: DataSource,
  userId: string,
  eventData: Partial<CalendarEvent> = {}
): Promise<CalendarEvent> {
  const calendarEventRepository = dataSource.getRepository(CalendarEvent);
  const event = calendarEventRepository.create({
    userId,
    title: 'Test Holiday',
    date: new Date('2024-01-01'),
    countryCode: 'US',
    holidayType: 'Public',
    ...eventData,
  });
  return await calendarEventRepository.save(event);
}