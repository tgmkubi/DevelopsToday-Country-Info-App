import { DatabaseConnection } from '../connection';

// Mock the logger to avoid console output during tests
jest.mock('../../utils/logger', () => ({
  logger: {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
    debug: jest.fn(),
  },
}));

// Mock the AppDataSource to avoid actual database configuration during tests
jest.mock('../../config/database', () => ({
  AppDataSource: {
    isInitialized: false,
    initialize: jest.fn(),
    destroy: jest.fn(),
    query: jest.fn(),
    options: {
      type: 'postgres',
      host: 'localhost',
      port: 5432,
      database: 'test',
      synchronize: false,
      logging: false,
    },
  },
}));

describe('DatabaseConnection', () => {
  let databaseConnection: DatabaseConnection;

  beforeEach(() => {
    databaseConnection = DatabaseConnection.getInstance();
    
    // Reset environment variables for each test
    delete process.env.DATABASE_URL;
    delete process.env.DB_HOST;
    delete process.env.DB_PORT;
    delete process.env.DB_USERNAME;
    delete process.env.DB_PASSWORD;
    delete process.env.DB_DATABASE;
  });

  afterEach(() => {
    // Reset mocks after each test
    jest.clearAllMocks();
  });

  describe('validateEnvironmentVariables', () => {
    it('should pass validation with valid DATABASE_URL', async () => {
      process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/testdb';
      
      await expect(databaseConnection.validateEnvironmentVariables()).resolves.not.toThrow();
    });

    it('should pass validation with individual DB variables', async () => {
      process.env.DB_HOST = 'localhost';
      process.env.DB_PORT = '5432';
      process.env.DB_USERNAME = 'user';
      process.env.DB_PASSWORD = 'pass';
      process.env.DB_DATABASE = 'testdb';
      
      await expect(databaseConnection.validateEnvironmentVariables()).resolves.not.toThrow();
    });

    it('should throw error with invalid DATABASE_URL format', async () => {
      process.env.DATABASE_URL = 'invalid-url';
      
      await expect(databaseConnection.validateEnvironmentVariables()).rejects.toThrow(
        'Invalid DATABASE_URL format'
      );
    });

    it('should throw error with missing required variables', async () => {
      // No environment variables set
      
      await expect(databaseConnection.validateEnvironmentVariables()).rejects.toThrow(
        'Missing required environment variables'
      );
    });

    it('should throw error with invalid port number', async () => {
      process.env.DB_HOST = 'localhost';
      process.env.DB_PORT = 'invalid';
      process.env.DB_USERNAME = 'user';
      process.env.DB_PASSWORD = 'pass';
      process.env.DB_DATABASE = 'testdb';
      
      await expect(databaseConnection.validateEnvironmentVariables()).rejects.toThrow(
        'DB_PORT must be a valid port number'
      );
    });
  });

  describe('singleton pattern', () => {
    it('should return the same instance', () => {
      const instance1 = DatabaseConnection.getInstance();
      const instance2 = DatabaseConnection.getInstance();
      
      expect(instance1).toBe(instance2);
    });
  });

  describe('getConnectionInfo', () => {
    it('should return not_initialized status when not connected', () => {
      const info = databaseConnection.getConnectionInfo();
      
      expect(info).toEqual({ status: 'not_initialized' });
    });
  });

  describe('isHealthy', () => {
    it('should return false when not initialized', async () => {
      const isHealthy = await databaseConnection.isHealthy();
      
      expect(isHealthy).toBe(false);
    });
  });
});