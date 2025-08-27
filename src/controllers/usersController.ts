import { Request, Response, NextFunction } from 'express';
import { UsersService, UsersServiceError } from '../services/UsersService';
import { User } from '../entities/User';
import { Repository } from 'typeorm';
import { logger } from '../utils/logger';
import {
  ApiResponse,
  ErrorResponse,
  ErrorCode,
  HttpStatus,
  CreateUserRequest,
  CreateUserResponse,
  GetUsersResponse,
  GetUserParams,
  GetUserResponse,
  DeleteUserParams,
  DeleteUserResponse,
  CheckUserExistsParams,
  UserResponse,
} from '../types/api';
import { usersValidation } from '../validation/schemas';

export class UsersController {
  private readonly usersService: UsersService;

  constructor(userRepository: Repository<User>) {
    this.usersService = new UsersService(userRepository);
  }

  /**
   * Validation middleware for get all users request
   */
  static validateGetAllUsersRequest = usersValidation.getAllUsers;

  /**
   * Validation middleware for get user by ID request
   */
  static validateGetUserByIdRequest = usersValidation.getUserById;

  /**
   * Validation middleware for create user request
   */
  static validateCreateUserRequest = usersValidation.createUser;

  /**
   * Validation middleware for delete user request
   */
  static validateDeleteUserRequest = usersValidation.deleteUser;

  /**
   * Validation middleware for check user exists request
   */
  static validateCheckUserExistsRequest = usersValidation.checkUserExists;

  /**
   * Get all users
   * GET /users
   */
  async getAllUsers(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      logger.info('GET /users - Fetching all users');

      const users = await this.usersService.getAllUsers();

      // Transform entities to response format
      const responseData: UserResponse[] = users.map(user => ({
        id: user.id,
        email: user.email,
        createdAt: user.createdAt.toISOString(),
        updatedAt: user.updatedAt.toISOString(),
      }));

      const response: GetUsersResponse = {
        success: true,
        data: responseData,
        message: `Retrieved ${users.length} users`,
        timestamp: new Date().toISOString(),
      };

      logger.info(`GET /users - Successfully returned ${users.length} users`);
      res.status(HttpStatus.OK).json(response);
    } catch (error) {
      logger.error('GET /users - Error fetching users:', error);
      next(error);
    }
  }

  /**
   * Get user by ID
   * GET /users/:userId
   */
  async getUserById(
    req: Request<GetUserParams>,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const { userId } = req.params;

      logger.info(`GET /users/${userId} - Fetching user by ID`);

      const user = await this.usersService.getUserById(userId);

      // Transform entity to response format
      const responseData: UserResponse = {
        id: user.id,
        email: user.email,
        createdAt: user.createdAt.toISOString(),
        updatedAt: user.updatedAt.toISOString(),
      };

      const response: GetUserResponse = {
        success: true,
        data: responseData,
        message: 'User retrieved successfully',
        timestamp: new Date().toISOString(),
      };

      logger.info(`GET /users/${userId} - Successfully returned user`);
      res.status(HttpStatus.OK).json(response);
    } catch (error) {
      logger.error(
        `GET /users/${req.params.userId} - Error fetching user:`,
        error
      );
      next(error);
    }
  }

  /**
   * Create a new user
   * POST /users
   */
  async createUser(
    req: Request<{}, any, CreateUserRequest>,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const createUserRequest: CreateUserRequest = req.body;

      logger.info(
        `POST /users - Creating new user with email: ${createUserRequest.email}`
      );

      const user = await this.usersService.createUser(createUserRequest);

      // Transform entity to response format
      const responseData: UserResponse = {
        id: user.id,
        email: user.email,
        createdAt: user.createdAt.toISOString(),
        updatedAt: user.updatedAt.toISOString(),
      };

      const response: CreateUserResponse = {
        success: true,
        data: responseData,
        message: 'User created successfully',
        timestamp: new Date().toISOString(),
      };

      logger.info(
        `POST /users - Successfully created user with ID: ${user.id}`
      );
      res.status(HttpStatus.CREATED).json(response);
    } catch (error) {
      logger.error(`POST /users - Error creating user:`, error);
      next(error);
    }
  }

  /**
   * Delete a user
   * DELETE /users/:userId
   */
  async deleteUser(
    req: Request<DeleteUserParams>,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const { userId } = req.params;

      logger.info(`DELETE /users/${userId} - Deleting user`);

      await this.usersService.deleteUser(userId);

      const response: DeleteUserResponse = {
        success: true,
        data: null,
        message: 'User deleted successfully',
        timestamp: new Date().toISOString(),
      };

      logger.info(`DELETE /users/${userId} - Successfully deleted user`);
      res.status(HttpStatus.OK).json(response);
    } catch (error) {
      logger.error(
        `DELETE /users/${req.params.userId} - Error deleting user:`,
        error
      );
      next(error);
    }
  }

  /**
   * Check if user exists (utility endpoint)
   * HEAD /users/:userId
   */
  async checkUserExists(
    req: Request<CheckUserExistsParams>,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const { userId } = req.params;

      logger.info(`HEAD /users/${userId} - Checking user existence`);

      const exists = await this.usersService.userExists(userId);

      if (exists) {
        logger.info(`HEAD /users/${userId} - User exists`);
        res.status(HttpStatus.OK).end();
      } else {
        logger.info(`HEAD /users/${userId} - User does not exist`);
        res.status(HttpStatus.NOT_FOUND).end();
      }
    } catch (error) {
      logger.error(
        `HEAD /users/${req.params.userId} - Error checking user existence:`,
        error
      );
      next(error);
    }
  }

  /**
   * Error handling middleware for Users controller
   */
  static handleUsersErrors = (
    error: any,
    req: Request,
    res: Response,
    next: NextFunction
  ) => {
    if (error instanceof UsersServiceError) {
      const statusCode = error.statusCode || HttpStatus.INTERNAL_SERVER_ERROR;
      let errorCode: ErrorCode;

      switch (statusCode) {
        case HttpStatus.NOT_FOUND:
          errorCode = ErrorCode.USER_NOT_FOUND;
          break;
        case HttpStatus.BAD_REQUEST:
          errorCode = ErrorCode.INVALID_REQUEST_DATA;
          break;
        case HttpStatus.CONFLICT:
          errorCode = ErrorCode.USER_ALREADY_EXISTS;
          break;
        default:
          errorCode = ErrorCode.INTERNAL_ERROR;
      }

      const errorResponse: ErrorResponse = {
        success: false,
        error: {
          code: errorCode,
          message: error.message,
        },
        timestamp: new Date().toISOString(),
      };

      return res.status(statusCode).json(errorResponse);
    }

    // Pass to global error handler for other errors
    next(error);
  };
}
