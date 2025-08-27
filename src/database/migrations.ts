import { DataSource } from 'typeorm';
import { logger } from '../utils/logger';

export class MigrationManager {
  private dataSource: DataSource;

  constructor(dataSource: DataSource) {
    this.dataSource = dataSource;
  }

  /**
   * Run all pending migrations
   */
  public async runMigrations(): Promise<void> {
    try {
      logger.info('Starting database migrations...');

      const migrations = await this.dataSource.runMigrations({
        transaction: 'each', // Run each migration in its own transaction
      });

      if (migrations.length === 0) {
        logger.info('No pending migrations found');
      } else {
        logger.info(`Successfully ran ${migrations.length} migrations:`, {
          migrations: migrations.map(m => m.name),
        });
      }
    } catch (error) {
      logger.error('Migration failed:', error);
      throw new Error(
        `Migration execution failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Revert the last migration
   */
  public async revertLastMigration(): Promise<void> {
    try {
      logger.info('Reverting last migration...');

      await this.dataSource.undoLastMigration({
        transaction: 'each',
      });

      logger.info('Successfully reverted last migration');
    } catch (error) {
      logger.error('Migration revert failed:', error);
      throw new Error(
        `Migration revert failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  /**
   * Get list of executed migrations
   */
  public async getExecutedMigrations(): Promise<string[]> {
    try {
      const migrations = await this.dataSource.query(
        'SELECT name FROM typeorm_migrations ORDER BY timestamp ASC'
      );
      return migrations.map((m: any) => m.name);
    } catch (error) {
      logger.error('Failed to get executed migrations:', error);
      return [];
    }
  }

  /**
   * Get list of pending migrations
   */
  public async getPendingMigrations(): Promise<string[]> {
    try {
      const allMigrations = this.dataSource.migrations
        .map(m => m.name)
        .filter((name): name is string => name !== undefined);
      const executedMigrations = await this.getExecutedMigrations();

      return allMigrations.filter(name => !executedMigrations.includes(name));
    } catch (error) {
      logger.error('Failed to get pending migrations:', error);
      return [];
    }
  }

  /**
   * Check if migrations table exists
   */
  public async migrationTableExists(): Promise<boolean> {
    try {
      const result = await this.dataSource.query(`
        SELECT EXISTS (
          SELECT FROM information_schema.tables 
          WHERE table_schema = 'public' 
          AND table_name = 'typeorm_migrations'
        );
      `);
      return result[0]?.exists || false;
    } catch (error) {
      logger.error('Failed to check migration table existence:', error);
      return false;
    }
  }

  /**
   * Initialize migration system (create migrations table if needed)
   */
  public async initializeMigrationSystem(): Promise<void> {
    try {
      const tableExists = await this.migrationTableExists();

      if (!tableExists) {
        logger.info('Creating migrations table...');
        await this.dataSource.query(`
          CREATE TABLE IF NOT EXISTS typeorm_migrations (
            id SERIAL PRIMARY KEY,
            timestamp BIGINT NOT NULL,
            name VARCHAR(255) NOT NULL
          );
        `);
        logger.info('Migrations table created successfully');
      }
    } catch (error) {
      logger.error('Failed to initialize migration system:', error);
      throw new Error(
        `Migration system initialization failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }
}
