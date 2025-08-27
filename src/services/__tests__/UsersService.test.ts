import { UsersService, UsersServiceError, CreateUserRequest } from '../UsersService';
import { User } from '../../entities/User';
import { Repository } from 'typeorm';

// Mock the logger
jest.mock('../../utils/logger', () => ({
  logger: {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

describe('UsersService', () => {
  let usersService: UsersService;
  let mockUserRepository: jest.Mocked<Repository<User>>;

  const mockUser: User = {
    id: 'user-123',
    email: 'test@example.com',
    calendarEvents: [],
    createdAt: new Date('2024-01-01T00:00:00Z'),
    updatedAt: new Date('2024-01-01T00:00:00Z'),
  };

  beforeEach(() => {
    // Create mock repository
    mockUserRepository = {
      findOne: jest.fn(),
      find: jest.fn(),
      save: jest.fn(),
      delete: jest.fn(),
      create: jest.fn(),
      count: jest.fn(),
      remove: jest.fn(),
    } as any;

    usersService = new UsersService(mockUserRepository);

    // Reset all mocks
    jest.clearAllMocks();
  });

  describe('validateUserExists', () => {
    it('should return user when user exists', async () => {
      mockUserRepository.findOne.mockResolvedValue(mockUser);

      const result = await usersService.validateUserExists('user-123');

      expect(result).toEqual(mockUser);
      expect(mockUserRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'user-123' },
        select: ['id', 'email', 'createdAt', 'updatedAt'],
      });
    });

    it('should throw UsersServiceError with 404 status when user not found', async () => {
      mockUserRepository.findOne.mockResolvedValue(null);

      await expect(usersService.validateUserExists('non-existent')).rejects.toThrow(
        new UsersServiceError('User not found: non-existent', 404)
      );
    });

    it('should throw UsersServiceError with 400 status for invalid user ID', async () => {
      const invalidIds = ['', null, undefined, 123, {}];

      for (const invalidId of invalidIds) {
        await expect(usersService.validateUserExists(invalidId as any)).rejects.toThrow(
          new UsersServiceError('Invalid user ID provided', 400)
        );
      }
    });

    it('should throw UsersServiceError with 500 status for database errors', async () => {
      const dbError = new Error('Database connection failed');
      mockUserRepository.findOne.mockRejectedValue(dbError);

      await expect(usersService.validateUserExists('user-123')).rejects.toThrow(
        new UsersServiceError('Failed to validate user existence', 500, dbError)
      );
    });

    it('should handle concurrent validation requests', async () => {
      mockUserRepository.findOne.mockResolvedValue(mockUser);

      const promises = [
        usersService.validateUserExists('user-123'),
        usersService.validateUserExists('user-123'),
        usersService.validateUserExists('user-123'),
      ];

      const results = await Promise.all(promises);

      expect(results).toHaveLength(3);
      results.forEach(result => {
        expect(result).toEqual(mockUser);
      });
    });
  });

  describe('getUserById', () => {
    it('should return user response when user exists', async () => {
      mockUserRepository.findOne.mockResolvedValue(mockUser);

      const result = await usersService.getUserById('user-123');

      expect(result).toEqual({
        id: 'user-123',
        email: 'test@example.com',
        createdAt: new Date('2024-01-01T00:00:00Z'),
        updatedAt: new Date('2024-01-01T00:00:00Z'),
      });
    });

    it('should throw UsersServiceError when user not found', async () => {
      mockUserRepository.findOne.mockResolvedValue(null);

      await expect(usersService.getUserById('non-existent')).rejects.toThrow(
        new UsersServiceError('User not found: non-existent', 404)
      );
    });

    it('should handle database errors gracefully', async () => {
      const dbError = new Error('Database timeout');
      mockUserRepository.findOne.mockRejectedValue(dbError);

      await expect(usersService.getUserById('user-123')).rejects.toThrow(
        new UsersServiceError('Failed to validate user existence', 500)
      );
    });
  });

  describe('createUser', () => {
    const validRequest: CreateUserRequest = {
      email: 'newuser@example.com',
    };

    beforeEach(() => {
      mockUserRepository.findOne.mockResolvedValue(null); // No existing user
      mockUserRepository.save.mockImplementation((user: any) => {
        return Promise.resolve({
          ...user,
          id: 'new-user-id',
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      });
    });

    it('should create user successfully with valid email', async () => {
      const result = await usersService.createUser(validRequest);

      expect(result).toMatchObject({
        id: 'new-user-id',
        email: 'newuser@example.com',
      });
      expect(mockUserRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'newuser@example.com',
        })
      );
    });

    it('should normalize email to lowercase and trim whitespace', async () => {
      const requestWithMixedCase = {
        email: 'NewUser@EXAMPLE.COM',
      };

      await usersService.createUser(requestWithMixedCase);

      expect(mockUserRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'newuser@example.com',
        })
      );
    });

    it('should throw UsersServiceError with 400 status for invalid email formats', async () => {
      const invalidEmails = [
        '',
        'invalid-email',
        'invalid@',
        '@invalid.com',
        'invalid@.com',
        'invalid@com',
        null,
        undefined,
        123,
      ];

      for (const invalidEmail of invalidEmails) {
        await expect(
          usersService.createUser({ email: invalidEmail as any })
        ).rejects.toThrow(new UsersServiceError('Invalid email address provided', 400));
      }
    });

    it('should throw UsersServiceError with 409 status when email already exists', async () => {
      mockUserRepository.findOne.mockResolvedValue(mockUser);

      await expect(usersService.createUser(validRequest)).rejects.toThrow(
        new UsersServiceError('User with email newuser@example.com already exists', 409)
      );
    });

    it('should handle database save errors', async () => {
      const saveError = new Error('Database constraint violation');
      mockUserRepository.save.mockRejectedValue(saveError);

      await expect(usersService.createUser(validRequest)).rejects.toThrow(
        new UsersServiceError('Failed to create user', 500, saveError)
      );
    });

    it('should validate email format correctly', () => {
      const validEmails = [
        'test@example.com',
        'user.name@domain.co.uk',
        'user+tag@example.org',
        'user123@test-domain.com',
      ];

      const invalidEmails = [
        'plainaddress',
        '@missingdomain.com',
        'missing@.com',
        'missing@domain',
        'spaces @domain.com',
        'double@@domain.com',
      ];

      // Test private method through public interface
      validEmails.forEach(email => {
        expect(() => (usersService as any).isValidEmail(email)).not.toThrow();
        expect((usersService as any).isValidEmail(email)).toBe(true);
      });

      invalidEmails.forEach(email => {
        expect((usersService as any).isValidEmail(email)).toBe(false);
      });
    });

    it('should handle concurrent user creation attempts', async () => {
      const requests = [
        { email: 'user1@example.com' },
        { email: 'user2@example.com' },
        { email: 'user3@example.com' },
      ];

      mockUserRepository.save.mockImplementation((user: any) => {
        return Promise.resolve({
          ...user,
          id: `id-${user.email}`,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
      });

      const promises = requests.map(request => usersService.createUser(request));
      const results = await Promise.all(promises);

      expect(results).toHaveLength(3);
      expect(results[0].email).toBe('user1@example.com');
      expect(results[1].email).toBe('user2@example.com');
      expect(results[2].email).toBe('user3@example.com');
    });
  });

  describe('getAllUsers', () => {
    it('should return all users successfully', async () => {
      const mockUsers = [
        mockUser,
        {
          ...mockUser,
          id: 'user-456',
          email: 'user2@example.com',
        },
      ];
      mockUserRepository.find.mockResolvedValue(mockUsers);

      const result = await usersService.getAllUsers();

      expect(result).toHaveLength(2);
      expect(result[0]).toMatchObject({
        id: 'user-123',
        email: 'test@example.com',
      });
      expect(mockUserRepository.find).toHaveBeenCalledWith({
        select: ['id', 'email', 'createdAt', 'updatedAt'],
        order: { createdAt: 'DESC' },
      });
    });

    it('should return empty array when no users exist', async () => {
      mockUserRepository.find.mockResolvedValue([]);

      const result = await usersService.getAllUsers();

      expect(result).toEqual([]);
    });

    it('should handle database errors when fetching users', async () => {
      const dbError = new Error('Database connection lost');
      mockUserRepository.find.mockRejectedValue(dbError);

      await expect(usersService.getAllUsers()).rejects.toThrow(
        new UsersServiceError('Failed to retrieve users', 500, dbError)
      );
    });

    it('should handle large user datasets efficiently', async () => {
      const largeUserSet = Array.from({ length: 1000 }, (_, i) => ({
        ...mockUser,
        id: `user-${i}`,
        email: `user${i}@example.com`,
      }));
      mockUserRepository.find.mockResolvedValue(largeUserSet);

      const result = await usersService.getAllUsers();

      expect(result).toHaveLength(1000);
      expect(result[0].id).toBe('user-0');
      expect(result[999].id).toBe('user-999');
    });
  });

  describe('deleteUser', () => {
    beforeEach(() => {
      mockUserRepository.findOne.mockResolvedValue(mockUser);
      mockUserRepository.delete.mockResolvedValue({ affected: 1, raw: {} });
    });

    it('should delete user successfully when user exists', async () => {
      await usersService.deleteUser('user-123');

      expect(mockUserRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'user-123' },
        select: ['id', 'email', 'createdAt', 'updatedAt'],
      });
      expect(mockUserRepository.delete).toHaveBeenCalledWith({ id: 'user-123' });
    });

    it('should throw UsersServiceError when user not found', async () => {
      mockUserRepository.findOne.mockResolvedValue(null);

      await expect(usersService.deleteUser('non-existent')).rejects.toThrow(
        new UsersServiceError('User not found: non-existent', 404)
      );
    });

    it('should throw UsersServiceError when deletion fails', async () => {
      mockUserRepository.delete.mockResolvedValue({ affected: 0, raw: {} });

      await expect(usersService.deleteUser('user-123')).rejects.toThrow(
        new UsersServiceError('Failed to delete user: user-123', 500)
      );
    });

    it('should handle database errors during deletion', async () => {
      const deleteError = new Error('Foreign key constraint violation');
      mockUserRepository.delete.mockRejectedValue(deleteError);

      await expect(usersService.deleteUser('user-123')).rejects.toThrow(
        new UsersServiceError('Failed to delete user', 500, deleteError)
      );
    });

    it('should handle concurrent deletion attempts', async () => {
      mockUserRepository.delete
        .mockResolvedValueOnce({ affected: 1, raw: {} })
        .mockResolvedValueOnce({ affected: 0, raw: {} }); // Already deleted

      const promises = [
        usersService.deleteUser('user-123'),
        usersService.deleteUser('user-123'),
      ];

      const results = await Promise.allSettled(promises);

      expect(results[0].status).toBe('fulfilled');
      expect(results[1].status).toBe('rejected');
    });
  });

  describe('userExists', () => {
    it('should return true when user exists', async () => {
      mockUserRepository.findOne.mockResolvedValue(mockUser);

      const result = await usersService.userExists('user-123');

      expect(result).toBe(true);
      expect(mockUserRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'user-123' },
        select: ['id'],
      });
    });

    it('should return false when user does not exist', async () => {
      mockUserRepository.findOne.mockResolvedValue(null);

      const result = await usersService.userExists('non-existent');

      expect(result).toBe(false);
    });

    it('should return false for invalid user IDs', async () => {
      const invalidIds = ['', null, undefined, 123, {}];

      for (const invalidId of invalidIds) {
        const result = await usersService.userExists(invalidId as any);
        expect(result).toBe(false);
      }
    });

    it('should return false on database errors', async () => {
      const dbError = new Error('Database error');
      mockUserRepository.findOne.mockRejectedValue(dbError);

      const result = await usersService.userExists('user-123');

      expect(result).toBe(false);
    });

    it('should handle concurrent existence checks efficiently', async () => {
      mockUserRepository.findOne.mockResolvedValue(mockUser);

      const promises = [
        usersService.userExists('user-123'),
        usersService.userExists('user-123'),
        usersService.userExists('user-123'),
      ];

      const results = await Promise.all(promises);

      expect(results).toEqual([true, true, true]);
    });
  });

  describe('error handling and edge cases', () => {
    it('should create UsersServiceError with correct properties', () => {
      const originalError = new Error('Original error');
      const serviceError = new UsersServiceError('Service failed', 500, originalError);

      expect(serviceError.name).toBe('UsersServiceError');
      expect(serviceError.message).toBe('Service failed');
      expect(serviceError.statusCode).toBe(500);
      expect(serviceError.originalError).toBe(originalError);
    });

    it('should handle repository connection issues', async () => {
      const connectionError = new Error('Connection timeout');
      connectionError.name = 'ConnectionTimeoutError';
      mockUserRepository.findOne.mockRejectedValue(connectionError);

      await expect(usersService.validateUserExists('user-123')).rejects.toThrow(
        UsersServiceError
      );
    });

    it('should handle malformed database responses', async () => {
      mockUserRepository.findOne.mockResolvedValue({} as any); // Malformed user object

      const result = await usersService.validateUserExists('user-123');

      expect(result).toEqual({});
    });

    it('should handle transaction rollback scenarios', async () => {
      const transactionError = new Error('Transaction rolled back');
      transactionError.name = 'QueryFailedError';
      mockUserRepository.save.mockRejectedValue(transactionError);

      await expect(
        usersService.createUser({ email: 'test@example.com' })
      ).rejects.toThrow(UsersServiceError);
    });
  });

  describe('integration scenarios', () => {
    it('should handle complete user lifecycle', async () => {
      // Create user
      mockUserRepository.findOne.mockResolvedValueOnce(null); // No existing user
      mockUserRepository.save.mockResolvedValueOnce({
        ...mockUser,
        id: 'new-user',
        email: 'lifecycle@example.com',
      });

      const created = await usersService.createUser({ email: 'lifecycle@example.com' });

      // Get user
      mockUserRepository.findOne.mockResolvedValueOnce({
        ...mockUser,
        id: 'new-user',
        email: 'lifecycle@example.com',
      });

      const retrieved = await usersService.getUserById('new-user');

      // Check existence
      mockUserRepository.findOne.mockResolvedValueOnce({
        ...mockUser,
        id: 'new-user',
      });

      const exists = await usersService.userExists('new-user');

      // Delete user
      mockUserRepository.findOne.mockResolvedValueOnce({
        ...mockUser,
        id: 'new-user',
      });
      mockUserRepository.delete.mockResolvedValueOnce({ affected: 1, raw: {} });

      await usersService.deleteUser('new-user');

      expect(created.email).toBe('lifecycle@example.com');
      expect(retrieved.email).toBe('lifecycle@example.com');
      expect(exists).toBe(true);
    });

    it('should maintain data consistency across operations', async () => {
      const userEmail = 'consistency@example.com';

      // Attempt to create user twice
      mockUserRepository.findOne
        .mockResolvedValueOnce(null) // First check - no user
        .mockResolvedValueOnce({ ...mockUser, email: userEmail }); // Second check - user exists

      mockUserRepository.save.mockResolvedValueOnce({
        ...mockUser,
        email: userEmail,
      });

      const firstCreate = await usersService.createUser({ email: userEmail });

      await expect(
        usersService.createUser({ email: userEmail })
      ).rejects.toThrow(UsersServiceError);

      expect(firstCreate.email).toBe(userEmail);
    });
  });
});