import { Router } from 'express';
import { UsersController } from '../controllers/usersController';
import { User } from '../entities/User';
import { databaseConnection } from '../database/connection';
import {
  handleValidationErrors,
  asyncHandler,
  validateJsonContentType,
  validateRequestBody,
} from '../validation';

// Repository factory function
const getRepositories = () => {
  const dataSource = databaseConnection.getDataSource();
  return {
    userRepository: dataSource.getRepository(User),
  };
};

// Create controller factory function
const createUsersController = () => {
  const { userRepository } = getRepositories();
  return new UsersController(userRepository);
};

// Create router
const router = Router();

/**
 * @swagger
 * components:
 *   schemas:
 *     User:
 *       type: object
 *       properties:
 *         id:
 *           type: string
 *           format: uuid
 *           description: Unique user identifier
 *         email:
 *           type: string
 *           format: email
 *           description: User email address
 *         createdAt:
 *           type: string
 *           format: date-time
 *           description: User creation timestamp
 *         updatedAt:
 *           type: string
 *           format: date-time
 *           description: User last update timestamp
 *     CreateUserRequest:
 *       type: object
 *       required:
 *         - email
 *       properties:
 *         email:
 *           type: string
 *           format: email
 *           description: User email address
 *           maxLength: 255
 *     ApiResponse:
 *       type: object
 *       properties:
 *         success:
 *           type: boolean
 *           description: Indicates if the request was successful
 *         data:
 *           description: Response data
 *         message:
 *           type: string
 *           description: Response message
 *         timestamp:
 *           type: string
 *           format: date-time
 *           description: Response timestamp
 *     ErrorResponse:
 *       type: object
 *       properties:
 *         success:
 *           type: boolean
 *           example: false
 *         error:
 *           type: object
 *           properties:
 *             code:
 *               type: string
 *               description: Error code
 *             message:
 *               type: string
 *               description: Error message
 *             details:
 *               description: Additional error details
 *         timestamp:
 *           type: string
 *           format: date-time
 *           description: Error timestamp
 */

/**
 * @swagger
 * /users:
 *   get:
 *     summary: Get all users
 *     description: |
 *       Retrieve a list of all users in the system.
 *
 *       **Use Cases**:
 *       - Admin user management
 *       - User directory display
 *       - System analytics
 *
 *       **Note**: In production, this endpoint should be protected with
 *       appropriate authentication and authorization.
 *     tags: [Users]
 *     responses:
 *       200:
 *         description: Successfully retrieved users
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/ApiResponse'
 *                 - type: object
 *                   properties:
 *                     data:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/User'
 *             examples:
 *               success:
 *                 summary: Successfully retrieved users
 *                 value:
 *                   success: true
 *                   data:
 *                     - id: "123e4567-e89b-12d3-a456-426614174000"
 *                       email: "user1@example.com"
 *                       createdAt: "2024-01-15T10:30:00.000Z"
 *                       updatedAt: "2024-01-15T10:30:00.000Z"
 *                     - id: "456e7890-e89b-12d3-a456-426614174001"
 *                       email: "user2@example.com"
 *                       createdAt: "2024-01-14T09:15:00.000Z"
 *                       updatedAt: "2024-01-14T09:15:00.000Z"
 *                   message: "Retrieved 2 users"
 *                   timestamp: "2024-01-15T10:30:00.000Z"
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.get(
  '/',
  UsersController.validateGetAllUsersRequest,
  handleValidationErrors,
  asyncHandler((req: any, res: any, next: any) => {
    const controller = createUsersController();
    controller.getAllUsers(req, res, next);
  })
);

/**
 * @swagger
 * /users:
 *   post:
 *     summary: Create a new user
 *     description: |
 *       Create a new user with the provided email address.
 *
 *       **Validation**:
 *       - Email must be valid format
 *       - Email must be unique (no duplicates)
 *       - Email length must not exceed 255 characters
 *
 *       **Use Cases**:
 *       - User registration
 *       - Admin user creation
 *       - System setup
 *     tags: [Users]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CreateUserRequest'
 *           examples:
 *             validUser:
 *               summary: Valid user creation request
 *               value:
 *                 email: "newuser@example.com"
 *     responses:
 *       201:
 *         description: User created successfully
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/ApiResponse'
 *                 - type: object
 *                   properties:
 *                     data:
 *                       $ref: '#/components/schemas/User'
 *             examples:
 *               success:
 *                 summary: Successfully created user
 *                 value:
 *                   success: true
 *                   data:
 *                     id: "123e4567-e89b-12d3-a456-426614174000"
 *                     email: "newuser@example.com"
 *                     createdAt: "2024-01-15T10:30:00.000Z"
 *                     updatedAt: "2024-01-15T10:30:00.000Z"
 *                   message: "User created successfully"
 *                   timestamp: "2024-01-15T10:30:00.000Z"
 *       400:
 *         $ref: '#/components/responses/BadRequest'
 *       409:
 *         $ref: '#/components/responses/Conflict'
 *       500:
 *         $ref: '#/components/responses/InternalServerError'
 */
router.post(
  '/',
  validateJsonContentType,
  validateRequestBody,
  UsersController.validateCreateUserRequest,
  handleValidationErrors,
  asyncHandler((req: any, res: any, next: any) => {
    const controller = createUsersController();
    controller.createUser(req, res, next);
  })
);

/**
 * @swagger
 * /users/{userId}:
 *   get:
 *     summary: Get user by ID
 *     description: Retrieve a specific user by their ID
 *     tags: [Users]
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: User ID
 *     responses:
 *       200:
 *         description: User retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/ApiResponse'
 *                 - type: object
 *                   properties:
 *                     data:
 *                       $ref: '#/components/schemas/User'
 *       400:
 *         description: Invalid user ID format
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       404:
 *         description: User not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get(
  '/:userId',
  UsersController.validateGetUserByIdRequest,
  handleValidationErrors,
  asyncHandler((req: any, res: any, next: any) => {
    const controller = createUsersController();
    controller.getUserById(req, res, next);
  })
);

/**
 * @swagger
 * /users/{userId}:
 *   head:
 *     summary: Check if user exists
 *     description: Check if a user exists by their ID (returns only status code)
 *     tags: [Users]
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: User ID
 *     responses:
 *       200:
 *         description: User exists
 *       400:
 *         description: Invalid user ID format
 *       404:
 *         description: User does not exist
 *       500:
 *         description: Internal server error
 */
router.head(
  '/:userId',
  UsersController.validateCheckUserExistsRequest,
  handleValidationErrors,
  asyncHandler((req: any, res: any, next: any) => {
    const controller = createUsersController();
    controller.checkUserExists(req, res, next);
  })
);

/**
 * @swagger
 * /users/{userId}:
 *   delete:
 *     summary: Delete user
 *     description: Delete a user by their ID
 *     tags: [Users]
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: User ID
 *     responses:
 *       200:
 *         description: User deleted successfully
 *         content:
 *           application/json:
 *             schema:
 *               allOf:
 *                 - $ref: '#/components/schemas/ApiResponse'
 *                 - type: object
 *                   properties:
 *                     data:
 *                       type: null
 *       400:
 *         description: Invalid user ID format
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       404:
 *         description: User not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.delete(
  '/:userId',
  UsersController.validateDeleteUserRequest,
  handleValidationErrors,
  asyncHandler((req: any, res: any, next: any) => {
    const controller = createUsersController();
    controller.deleteUser(req, res, next);
  })
);

// Apply error handling middleware
router.use(UsersController.handleUsersErrors);

export default router;
