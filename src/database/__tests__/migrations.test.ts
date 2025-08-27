import { DataSource } from 'typeorm';
import { MigrationManager } from '../migrations';

// Mock the logger to avoid console output during tests
jest.mock('../../utils/logger', () => ({
  logger: {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
    debug: jest.fn(),
  },
}));

describe('MigrationManager', () => {
  let mockDataSource: jest.Mocked<DataSource>;
  let migrationManager: MigrationManager;

  beforeEach(() => {
    mockDataSource = {
      runMigrations: jest.fn(),
      undoLastMigration: jest.fn(),
      query: jest.fn(),
      migrations: [
        { name: 'Migration1' },
        { name: 'Migration2' },
        { name: undefined }, // Test undefined name handling
      ],
    } as any;

    migrationManager = new MigrationManager(mockDataSource);
  });

  describe('runMigrations', () => {
    it('should run migrations successfully', async () => {
      const mockMigrations = [
        { name: 'Migration1' },
        { name: 'Migration2' },
      ];
      mockDataSource.runMigrations.mockResolvedValue(mockMigrations as any);

      await migrationManager.runMigrations();

      expect(mockDataSource.runMigrations).toHaveBeenCalledWith({
        transaction: 'each',
      });
    });

    it('should handle no pending migrations', async () => {
      mockDataSource.runMigrations.mockResolvedValue([]);

      await migrationManager.runMigrations();

      expect(mockDataSource.runMigrations).toHaveBeenCalled();
    });

    it('should throw error when migration fails', async () => {
      const error = new Error('Migration failed');
      mockDataSource.runMigrations.mockRejectedValue(error);

      await expect(migrationManager.runMigrations()).rejects.toThrow(
        'Migration execution failed: Migration failed'
      );
    });
  });

  describe('revertLastMigration', () => {
    it('should revert last migration successfully', async () => {
      mockDataSource.undoLastMigration.mockResolvedValue(undefined);

      await migrationManager.revertLastMigration();

      expect(mockDataSource.undoLastMigration).toHaveBeenCalledWith({
        transaction: 'each',
      });
    });

    it('should throw error when revert fails', async () => {
      const error = new Error('Revert failed');
      mockDataSource.undoLastMigration.mockRejectedValue(error);

      await expect(migrationManager.revertLastMigration()).rejects.toThrow(
        'Migration revert failed: Revert failed'
      );
    });
  });

  describe('getExecutedMigrations', () => {
    it('should return list of executed migrations', async () => {
      const mockResult = [
        { name: 'Migration1' },
        { name: 'Migration2' },
      ];
      mockDataSource.query.mockResolvedValue(mockResult);

      const result = await migrationManager.getExecutedMigrations();

      expect(result).toEqual(['Migration1', 'Migration2']);
      expect(mockDataSource.query).toHaveBeenCalledWith(
        'SELECT name FROM typeorm_migrations ORDER BY timestamp ASC'
      );
    });

    it('should return empty array on error', async () => {
      mockDataSource.query.mockRejectedValue(new Error('Query failed'));

      const result = await migrationManager.getExecutedMigrations();

      expect(result).toEqual([]);
    });
  });

  describe('getPendingMigrations', () => {
    it('should return list of pending migrations', async () => {
      mockDataSource.query.mockResolvedValue([{ name: 'Migration1' }]);

      const result = await migrationManager.getPendingMigrations();

      expect(result).toEqual(['Migration2']); // Migration2 is pending
    });

    it('should filter out undefined migration names', async () => {
      mockDataSource.query.mockResolvedValue([]);

      const result = await migrationManager.getPendingMigrations();

      // Should only include defined migration names
      expect(result).toEqual(['Migration1', 'Migration2']);
    });

    it('should return empty array on error', async () => {
      // Mock getExecutedMigrations to throw error
      jest.spyOn(migrationManager, 'getExecutedMigrations').mockRejectedValue(new Error('Query failed'));

      const result = await migrationManager.getPendingMigrations();

      expect(result).toEqual([]);
    });
  });

  describe('migrationTableExists', () => {
    it('should return true when table exists', async () => {
      mockDataSource.query.mockResolvedValue([{ exists: true }]);

      const result = await migrationManager.migrationTableExists();

      expect(result).toBe(true);
    });

    it('should return false when table does not exist', async () => {
      mockDataSource.query.mockResolvedValue([{ exists: false }]);

      const result = await migrationManager.migrationTableExists();

      expect(result).toBe(false);
    });

    it('should return false on error', async () => {
      mockDataSource.query.mockRejectedValue(new Error('Query failed'));

      const result = await migrationManager.migrationTableExists();

      expect(result).toBe(false);
    });
  });

  describe('initializeMigrationSystem', () => {
    it('should create migration table when it does not exist', async () => {
      mockDataSource.query
        .mockResolvedValueOnce([{ exists: false }]) // migrationTableExists
        .mockResolvedValueOnce(undefined); // CREATE TABLE

      await migrationManager.initializeMigrationSystem();

      expect(mockDataSource.query).toHaveBeenCalledTimes(2);
    });

    it('should not create table when it already exists', async () => {
      mockDataSource.query.mockResolvedValueOnce([{ exists: true }]);

      await migrationManager.initializeMigrationSystem();

      expect(mockDataSource.query).toHaveBeenCalledTimes(1);
    });

    it('should throw error when initialization fails', async () => {
      mockDataSource.query.mockRejectedValue(new Error('Init failed'));

      await expect(migrationManager.initializeMigrationSystem()).rejects.toThrow(
        'Migration system initialization failed: Init failed'
      );
    });
  });
});