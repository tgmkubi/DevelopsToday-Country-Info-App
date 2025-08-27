import { Request, Response, NextFunction } from 'express';
import { Repository } from 'typeorm';
import { UsersController } from '../usersController';
import { UsersService, UsersServiceError } from '../../services/UsersService';
import { User } from '../../entities/User';

// Mock logger
jest.mock('../../utils/logger', () => ({
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

// Mock UsersService
jest.mock('../../services/UsersService');

describe('UsersController', () => {
  let usersController: UsersController;
  let mockUserRepository: jest.Mocked<Repository<User>>;
  let mockUsersService: jest.Mocked<UsersService>;
  let mockRequest: Partial<Request>;
  let mockResponse: Partial<Response>;
  let mockNext: NextFunction;

  const mockUser = {
    id: 'user-123',
    email: 'test@example.com',
    createdAt: new Date('2024-01-01T00:00:00Z'),
    updatedAt: new Date('2024-01-01T00:00:00Z'),
  };

  beforeEach(() => {
    // Create mock repository
    mockUserRepository = {} as jest.Mocked<Repository<User>>;

    // Create controller instance
    usersController = new UsersController(mockUserRepository);

    // Mock the UsersService
    mockUsersService = new UsersService(mockUserRepository) as jest.Mocked<UsersService>;
    (usersController as any).usersService = mockUsersService;

    // Create mock request, response, and next
    mockRequest = {
      params: {},
      body: {},
    };

    mockResponse = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
      end: jest.fn().mockReturnThis(),
    };

    mockNext = jest.fn();

    // Reset all mocks
    jest.clearAllMocks();
  });

  describe('getAllUsers', () => {
    it('should return all users successfully', async () => {
      const mockUsers = [mockUser];
      mockUsersService.getAllUsers.mockResolvedValue(mockUsers);

      await usersController.getAllUsers(mockRequest as any, mockResponse as Response, mockNext);

      expect(mockUsersService.getAllUsers).toHaveBeenCalled();
      expect(mockResponse.status).toHaveBeenCalledWith(200);
      expect(mockResponse.json).toHaveBeenCalledWith({
        success: true,
        data: mockUsers,
        message: 'Retrieved 1 users',
        timestamp: expect.any(String),
      });
    });

    it('should handle service errors', async () => {
      const serviceError = new UsersServiceError('Service error', 500);
      mockUsersService.getAllUsers.mockRejectedValue(serviceError);

      await usersController.getAllUsers(mockRequest as any, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalledWith(serviceError);
    });
  });

  describe('getUserById', () => {
    beforeEach(() => {
      mockRequest.params = { userId: 'user-123' };
    });

    it('should return user by ID successfully', async () => {
      mockUsersService.getUserById.mockResolvedValue(mockUser);

      await usersController.getUserById(mockRequest as any, mockResponse as Response, mockNext);

      expect(mockUsersService.getUserById).toHaveBeenCalledWith('user-123');
      expect(mockResponse.status).toHaveBeenCalledWith(200);
      expect(mockResponse.json).toHaveBeenCalledWith({
        success: true,
        data: mockUser,
        message: 'User retrieved successfully',
        timestamp: expect.any(String),
      });
    });

    it('should handle user not found error', async () => {
      const notFoundError = new UsersServiceError('User not found', 404);
      mockUsersService.getUserById.mockRejectedValue(notFoundError);

      await usersController.getUserById(mockRequest as any, mockResponse as Response, mockNext);

      expect(mockNext).toHaveBeenCalledWith(notFoundError);
    });
  });
});