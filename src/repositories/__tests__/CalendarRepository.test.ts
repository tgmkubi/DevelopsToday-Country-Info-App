import { CalendarRepository, CalendarRepositoryError } from '../CalendarRepository';
import { CalendarEvent } from '../../entities/CalendarEvent';
import { User } from '../../entities/User';
import { Repository, EntityManager, SelectQueryBuilder, DeleteQueryBuilder } from 'typeorm';

// Mock the logger
jest.mock('../../utils/logger');

describe('CalendarRepository', () => {
    let calendarRepository: CalendarRepository;
    let mockCalendarEventRepository: jest.Mocked<Repository<CalendarEvent>>;
    let mockUserRepository: jest.Mocked<Repository<User>>;
    let mockQueryBuilder: jest.Mocked<SelectQueryBuilder<CalendarEvent>>;
    let mockDeleteQueryBuilder: jest.Mocked<DeleteQueryBuilder<CalendarEvent>>;

    const mockUser: User = {
        id: 'user-123',
        email: 'test@example.com',
        calendarEvents: [],
        createdAt: new Date(),
        updatedAt: new Date(),
    };

    const mockCalendarEvent: CalendarEvent = {
        id: 'event-123',
        userId: 'user-123',
        title: 'New Year\'s Day',
        date: new Date('2024-01-01'),
        countryCode: 'US',
        holidayType: 'Public',
        user: mockUser,
        createdAt: new Date(),
        updatedAt: new Date(),
    };

    beforeEach(() => {
        // Create mock query builders
        mockQueryBuilder = {
            where: jest.fn().mockReturnThis(),
            andWhere: jest.fn().mockReturnThis(),
            orderBy: jest.fn().mockReturnThis(),
            limit: jest.fn().mockReturnThis(),
            offset: jest.fn().mockReturnThis(),
            getMany: jest.fn(),
            getCount: jest.fn(),
        } as any;

        mockDeleteQueryBuilder = {
            delete: jest.fn().mockReturnThis(),
            where: jest.fn().mockReturnThis(),
            andWhere: jest.fn().mockReturnThis(),
            execute: jest.fn(),
        } as any;

        // Create mock repositories
        mockCalendarEventRepository = {
            save: jest.fn(),
            findOne: jest.fn(),
            delete: jest.fn(),
            createQueryBuilder: jest.fn(),
            manager: {
                transaction: jest.fn(),
            } as any,
        } as any;

        mockUserRepository = {
            findOne: jest.fn(),
        } as any;

        // Create repository instance
        calendarRepository = new CalendarRepository(mockCalendarEventRepository, mockUserRepository);

        // Reset all mocks
        jest.clearAllMocks();
    });

    describe('saveCalendarEvents', () => {
        it('should successfully save multiple calendar events', async () => {
            const events = [mockCalendarEvent];
            mockCalendarEventRepository.save.mockImplementation((entities: any) => Promise.resolve(entities));

            const result = await calendarRepository.saveCalendarEvents(events);

            expect(mockCalendarEventRepository.save).toHaveBeenCalledWith(events);
            expect(result).toEqual(events);
        });

        it('should throw CalendarRepositoryError when save fails', async () => {
            const events = [mockCalendarEvent];
            mockCalendarEventRepository.save.mockRejectedValue(new Error('Database error'));

            await expect(calendarRepository.saveCalendarEvents(events)).rejects.toThrow(
                new CalendarRepositoryError('Failed to save calendar events to database', 500)
            );
        });
    });

    describe('saveCalendarEvent', () => {
        it('should successfully save a single calendar event', async () => {
            mockCalendarEventRepository.save.mockImplementation((entity: any) => Promise.resolve(entity));

            const result = await calendarRepository.saveCalendarEvent(mockCalendarEvent);

            expect(mockCalendarEventRepository.save).toHaveBeenCalledWith(mockCalendarEvent);
            expect(result).toEqual(mockCalendarEvent);
        });

        it('should throw CalendarRepositoryError when save fails', async () => {
            mockCalendarEventRepository.save.mockRejectedValue(new Error('Database error'));

            await expect(calendarRepository.saveCalendarEvent(mockCalendarEvent)).rejects.toThrow(
                new CalendarRepositoryError('Failed to save calendar event to database', 500)
            );
        });
    });

    describe('findCalendarEventsByUserId', () => {
        beforeEach(() => {
            mockUserRepository.findOne.mockResolvedValue(mockUser);
            mockCalendarEventRepository.createQueryBuilder.mockReturnValue(mockQueryBuilder);
            mockQueryBuilder.getMany.mockResolvedValue([mockCalendarEvent]);
        });

        it('should successfully find calendar events by user ID', async () => {
            const result = await calendarRepository.findCalendarEventsByUserId('user-123');

            expect(mockUserRepository.findOne).toHaveBeenCalledWith({ where: { id: 'user-123' }, select: ['id'] });
            expect(mockCalendarEventRepository.createQueryBuilder).toHaveBeenCalledWith('event');
            expect(mockQueryBuilder.where).toHaveBeenCalledWith('event.userId = :userId', { userId: 'user-123' });
            expect(mockQueryBuilder.orderBy).toHaveBeenCalledWith('event.date', 'ASC');
            expect(result).toEqual([mockCalendarEvent]);
        });

        it('should apply date filters when provided', async () => {
            const startDate = new Date('2024-01-01');
            const endDate = new Date('2024-12-31');

            await calendarRepository.findCalendarEventsByUserId('user-123', {
                startDate,
                endDate,
            });

            expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith('event.date >= :startDate', { startDate });
            expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith('event.date <= :endDate', { endDate });
        });

        it('should apply country code filter when provided', async () => {
            await calendarRepository.findCalendarEventsByUserId('user-123', {
                countryCode: 'US',
            });

            expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith('event.countryCode = :countryCode', { countryCode: 'US' });
        });

        it('should apply pagination when provided', async () => {
            await calendarRepository.findCalendarEventsByUserId('user-123', {
                limit: 10,
                offset: 20,
            });

            expect(mockQueryBuilder.limit).toHaveBeenCalledWith(10);
            expect(mockQueryBuilder.offset).toHaveBeenCalledWith(20);
        });

        it('should throw CalendarRepositoryError when user does not exist', async () => {
            mockUserRepository.findOne.mockResolvedValue(null);

            await expect(calendarRepository.findCalendarEventsByUserId('non-existent-user')).rejects.toThrow(
                new CalendarRepositoryError('User not found: non-existent-user', 404)
            );
        });

        it('should throw CalendarRepositoryError when query fails', async () => {
            mockQueryBuilder.getMany.mockRejectedValue(new Error('Database error'));

            await expect(calendarRepository.findCalendarEventsByUserId('user-123')).rejects.toThrow(
                new CalendarRepositoryError('Failed to retrieve calendar events from database', 500)
            );
        });
    });

    describe('findCalendarEventById', () => {
        beforeEach(() => {
            mockUserRepository.findOne.mockResolvedValue(mockUser);
        });

        it('should successfully find calendar event by ID and user ID', async () => {
            mockCalendarEventRepository.findOne.mockResolvedValue(mockCalendarEvent);

            const result = await calendarRepository.findCalendarEventById('event-123', 'user-123');

            expect(mockUserRepository.findOne).toHaveBeenCalledWith({ where: { id: 'user-123' }, select: ['id'] });
            expect(mockCalendarEventRepository.findOne).toHaveBeenCalledWith({
                where: {
                    id: 'event-123',
                    userId: 'user-123',
                },
            });
            expect(result).toEqual(mockCalendarEvent);
        });

        it('should return null when event is not found', async () => {
            mockCalendarEventRepository.findOne.mockResolvedValue(null);

            const result = await calendarRepository.findCalendarEventById('non-existent-event', 'user-123');

            expect(result).toBeNull();
        });

        it('should throw CalendarRepositoryError when user does not exist', async () => {
            mockUserRepository.findOne.mockResolvedValue(null);

            await expect(calendarRepository.findCalendarEventById('event-123', 'non-existent-user')).rejects.toThrow(
                new CalendarRepositoryError('User not found: non-existent-user', 404)
            );
        });
    });

    describe('deleteCalendarEvent', () => {
        beforeEach(() => {
            mockUserRepository.findOne.mockResolvedValue(mockUser);
        });

        it('should successfully delete calendar event', async () => {
            mockCalendarEventRepository.delete.mockResolvedValue({ affected: 1, raw: {} });

            const result = await calendarRepository.deleteCalendarEvent('event-123', 'user-123');

            expect(mockUserRepository.findOne).toHaveBeenCalledWith({ where: { id: 'user-123' }, select: ['id'] });
            expect(mockCalendarEventRepository.delete).toHaveBeenCalledWith({
                id: 'event-123',
                userId: 'user-123',
            });
            expect(result).toBe(true);
        });

        it('should return false when event is not found', async () => {
            mockCalendarEventRepository.delete.mockResolvedValue({ affected: 0, raw: {} });

            const result = await calendarRepository.deleteCalendarEvent('non-existent-event', 'user-123');

            expect(result).toBe(false);
        });

        it('should throw CalendarRepositoryError when user does not exist', async () => {
            mockUserRepository.findOne.mockResolvedValue(null);

            await expect(calendarRepository.deleteCalendarEvent('event-123', 'non-existent-user')).rejects.toThrow(
                new CalendarRepositoryError('User not found: non-existent-user', 404)
            );
        });
    });

    describe('deleteCalendarEventsByUserId', () => {
        beforeEach(() => {
            mockUserRepository.findOne.mockResolvedValue(mockUser);
            mockCalendarEventRepository.createQueryBuilder.mockReturnValue(mockDeleteQueryBuilder as any);
            mockDeleteQueryBuilder.execute.mockResolvedValue({ affected: 2, raw: {} });
        });

        it('should successfully delete calendar events by user ID', async () => {
            const result = await calendarRepository.deleteCalendarEventsByUserId('user-123');

            expect(mockUserRepository.findOne).toHaveBeenCalledWith({ where: { id: 'user-123' }, select: ['id'] });
            expect(mockCalendarEventRepository.createQueryBuilder).toHaveBeenCalled();
            expect(mockDeleteQueryBuilder.delete).toHaveBeenCalled();
            expect(mockDeleteQueryBuilder.where).toHaveBeenCalledWith('userId = :userId', { userId: 'user-123' });
            expect(result).toBe(2);
        });

        it('should apply filters when provided', async () => {
            const startDate = new Date('2024-01-01');
            const endDate = new Date('2024-12-31');

            await calendarRepository.deleteCalendarEventsByUserId('user-123', {
                countryCode: 'US',
                startDate,
                endDate,
            });

            expect(mockDeleteQueryBuilder.andWhere).toHaveBeenCalledWith('countryCode = :countryCode', { countryCode: 'US' });
            expect(mockDeleteQueryBuilder.andWhere).toHaveBeenCalledWith('date >= :startDate', { startDate });
            expect(mockDeleteQueryBuilder.andWhere).toHaveBeenCalledWith('date <= :endDate', { endDate });
        });

        it('should throw CalendarRepositoryError when user does not exist', async () => {
            mockUserRepository.findOne.mockResolvedValue(null);

            await expect(calendarRepository.deleteCalendarEventsByUserId('non-existent-user')).rejects.toThrow(
                new CalendarRepositoryError('User not found: non-existent-user', 404)
            );
        });
    });

    describe('countCalendarEventsByUserId', () => {
        beforeEach(() => {
            mockUserRepository.findOne.mockResolvedValue(mockUser);
            mockCalendarEventRepository.createQueryBuilder.mockReturnValue(mockQueryBuilder);
            mockQueryBuilder.getCount.mockResolvedValue(5);
        });

        it('should successfully count calendar events by user ID', async () => {
            const result = await calendarRepository.countCalendarEventsByUserId('user-123');

            expect(mockUserRepository.findOne).toHaveBeenCalledWith({ where: { id: 'user-123' }, select: ['id'] });
            expect(mockCalendarEventRepository.createQueryBuilder).toHaveBeenCalledWith('event');
            expect(mockQueryBuilder.where).toHaveBeenCalledWith('event.userId = :userId', { userId: 'user-123' });
            expect(result).toBe(5);
        });

        it('should apply filters when provided', async () => {
            await calendarRepository.countCalendarEventsByUserId('user-123', {
                countryCode: 'US',
            });

            expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith('event.countryCode = :countryCode', { countryCode: 'US' });
        });

        it('should throw CalendarRepositoryError when user does not exist', async () => {
            mockUserRepository.findOne.mockResolvedValue(null);

            await expect(calendarRepository.countCalendarEventsByUserId('non-existent-user')).rejects.toThrow(
                new CalendarRepositoryError('User not found: non-existent-user', 404)
            );
        });
    });

    describe('userExists', () => {
        it('should return true when user exists', async () => {
            mockUserRepository.findOne.mockResolvedValue(mockUser);

            const result = await calendarRepository.userExists('user-123');

            expect(mockUserRepository.findOne).toHaveBeenCalledWith({
                where: { id: 'user-123' },
                select: ['id'],
            });
            expect(result).toBe(true);
        });

        it('should return false when user does not exist', async () => {
            mockUserRepository.findOne.mockResolvedValue(null);

            const result = await calendarRepository.userExists('non-existent-user');

            expect(result).toBe(false);
        });

        it('should throw CalendarRepositoryError when query fails', async () => {
            mockUserRepository.findOne.mockRejectedValue(new Error('Database error'));

            await expect(calendarRepository.userExists('user-123')).rejects.toThrow(
                new CalendarRepositoryError('Failed to validate user existence', 500)
            );
        });
    });

    describe('executeInTransaction', () => {
        it('should successfully execute operation in transaction', async () => {
            const mockOperation = jest.fn().mockResolvedValue('success');
            const mockManager = {} as EntityManager;
            (mockCalendarEventRepository.manager.transaction as jest.Mock).mockImplementation((operation: any) => operation(mockManager));

            const result = await calendarRepository.executeInTransaction(mockOperation);

            expect(mockCalendarEventRepository.manager.transaction).toHaveBeenCalled();
            expect(mockOperation).toHaveBeenCalledWith(mockManager);
            expect(result).toBe('success');
        });

        it('should throw CalendarRepositoryError when transaction fails', async () => {
            const mockOperation = jest.fn();
            (mockCalendarEventRepository.manager.transaction as jest.Mock).mockRejectedValue(new Error('Transaction error'));

            await expect(calendarRepository.executeInTransaction(mockOperation)).rejects.toThrow(
                new CalendarRepositoryError('Database transaction failed', 500)
            );
        });
    });
});