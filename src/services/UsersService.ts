import { Repository } from 'typeorm';
import { User } from '../entities/User';
import { logger } from '../utils/logger';

export class UsersServiceError extends Error {
  constructor(
    message: string,
    public statusCode?: number,
    public originalError?: Error
  ) {
    super(message);
    this.name = 'UsersServiceError';
  }
}

export interface CreateUserRequest {
  email: string;
}

export interface UserResponse {
  id: string;
  email: string;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Service for user validation and management operations
 * Handles user existence validation for calendar operations and basic user CRUD
 */
export class UsersService {
  private readonly userRepository: Repository<User>;

  constructor(userRepository: Repository<User>) {
    this.userRepository = userRepository;
  }

  /**
   * Validate that a user exists by ID
   * @param userId User ID to validate
   * @returns Promise<User> User entity if exists
   * @throws UsersServiceError if user not found or validation fails
   */
  async validateUserExists(userId: string): Promise<User> {
    try {
      logger.info(`Validating user existence for ID: ${userId}`);

      if (!userId || typeof userId !== 'string') {
        throw new UsersServiceError('Invalid user ID provided', 400);
      }

      const user = await this.userRepository.findOne({
        where: { id: userId },
        select: ['id', 'email', 'createdAt', 'updatedAt'],
      });

      if (!user) {
        logger.warn(`User not found: ${userId}`);
        throw new UsersServiceError(`User not found: ${userId}`, 404);
      }

      logger.info(`User validation successful for ID: ${userId}`);
      return user;
    } catch (error) {
      if (error instanceof UsersServiceError) {
        throw error;
      }

      logger.error(`Failed to validate user ${userId}:`, error);
      throw new UsersServiceError(
        'Failed to validate user existence',
        500,
        error as Error
      );
    }
  }

  /**
   * Get user by ID
   * @param userId User ID
   * @returns Promise<UserResponse> User data
   * @throws UsersServiceError if user not found
   */
  async getUserById(userId: string): Promise<UserResponse> {
    try {
      const user = await this.validateUserExists(userId);

      return {
        id: user.id,
        email: user.email,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      };
    } catch (error) {
      if (error instanceof UsersServiceError) {
        throw error;
      }

      logger.error(`Failed to get user ${userId}:`, error);
      throw new UsersServiceError(
        'Failed to retrieve user',
        500,
        error as Error
      );
    }
  }

  /**
   * Create a new user
   * @param request User creation request
   * @returns Promise<UserResponse> Created user data
   * @throws UsersServiceError if creation fails or email already exists
   */
  async createUser(request: CreateUserRequest): Promise<UserResponse> {
    try {
      logger.info(`Creating new user with email: ${request.email}`);

      // Validate email format
      if (
        !request.email ||
        typeof request.email !== 'string' ||
        !this.isValidEmail(request.email)
      ) {
        throw new UsersServiceError('Invalid email address provided', 400);
      }

      // Check if user with email already exists
      const existingUser = await this.userRepository.findOne({
        where: { email: request.email },
        select: ['id'],
      });

      if (existingUser) {
        throw new UsersServiceError(
          `User with email ${request.email} already exists`,
          409
        );
      }

      // Create new user
      const user = new User();
      user.email = request.email.toLowerCase().trim();

      const savedUser = await this.userRepository.save(user);

      logger.info(`Successfully created user with ID: ${savedUser.id}`);

      return {
        id: savedUser.id,
        email: savedUser.email,
        createdAt: savedUser.createdAt,
        updatedAt: savedUser.updatedAt,
      };
    } catch (error) {
      if (error instanceof UsersServiceError) {
        throw error;
      }

      logger.error(`Failed to create user with email ${request.email}:`, error);
      throw new UsersServiceError('Failed to create user', 500, error as Error);
    }
  }

  /**
   * Get all users (for admin purposes)
   * @returns Promise<UserResponse[]> List of all users
   */
  async getAllUsers(): Promise<UserResponse[]> {
    try {
      logger.info('Fetching all users');

      const users = await this.userRepository.find({
        select: ['id', 'email', 'createdAt', 'updatedAt'],
        order: { createdAt: 'DESC' },
      });

      logger.info(`Found ${users.length} users`);

      return users.map(user => ({
        id: user.id,
        email: user.email,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      }));
    } catch (error) {
      logger.error('Failed to fetch all users:', error);
      throw new UsersServiceError(
        'Failed to retrieve users',
        500,
        error as Error
      );
    }
  }

  /**
   * Delete a user by ID
   * @param userId User ID to delete
   * @throws UsersServiceError if user not found or deletion fails
   */
  async deleteUser(userId: string): Promise<void> {
    try {
      logger.info(`Deleting user with ID: ${userId}`);

      // Validate user exists first
      await this.validateUserExists(userId);

      const result = await this.userRepository.delete({ id: userId });

      if (result.affected === 0) {
        throw new UsersServiceError(`Failed to delete user: ${userId}`, 500);
      }

      logger.info(`Successfully deleted user with ID: ${userId}`);
    } catch (error) {
      if (error instanceof UsersServiceError) {
        throw error;
      }

      logger.error(`Failed to delete user ${userId}:`, error);
      throw new UsersServiceError('Failed to delete user', 500, error as Error);
    }
  }

  /**
   * Check if user exists by ID (returns boolean instead of throwing)
   * @param userId User ID to check
   * @returns Promise<boolean> True if user exists, false otherwise
   */
  async userExists(userId: string): Promise<boolean> {
    try {
      if (!userId || typeof userId !== 'string') {
        return false;
      }

      const user = await this.userRepository.findOne({
        where: { id: userId },
        select: ['id'],
      });

      return !!user;
    } catch (error) {
      logger.error(`Failed to check user existence for ${userId}:`, error);
      return false;
    }
  }

  /**
   * Validate email format
   * @param email Email to validate
   * @returns boolean True if valid email format
   */
  private isValidEmail(email: string): boolean {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }
}
