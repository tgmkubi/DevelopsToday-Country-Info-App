import 'reflect-metadata';
import { databaseConnection } from './connection';
import { MigrationManager } from './migrations';
import { logger } from '../utils/logger';

export { databaseConnection } from './connection';
export { MigrationManager } from './migrations';
export { AppDataSource } from '../config/database';

/**
 * Initialize the database system
 * This function should be called during application startup
 */
export async function initializeDatabase(): Promise<void> {
  try {
    // Validate environment variables first
    await databaseConnection.validateEnvironmentVariables();
    logger.info('Database environment variables validated');

    // Connect to database
    await databaseConnection.connect();
    logger.info('Database connection established');

    // Initialize migration system
    const migrationManager = new MigrationManager(
      databaseConnection.getDataSource()
    );
    await migrationManager.initializeMigrationSystem();
    logger.info('Migration system initialized');

    // Run pending migrations in production
    if (process.env.NODE_ENV === 'production') {
      await migrationManager.runMigrations();
      logger.info('Production migrations completed');
    } else {
      // In development, just log pending migrations
      const pendingMigrations = await migrationManager.getPendingMigrations();
      if (pendingMigrations.length > 0) {
        logger.info(`Found ${pendingMigrations.length} pending migrations:`, {
          migrations: pendingMigrations,
        });
      }
    }
  } catch (error) {
    logger.error('Database initialization failed:', error);
    throw new Error(
      `Database initialization failed: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}

/**
 * Gracefully shutdown the database connection
 */
export async function shutdownDatabase(): Promise<void> {
  try {
    await databaseConnection.disconnect();
    logger.info('Database shutdown completed');
  } catch (error) {
    logger.error('Database shutdown failed:', error);
    throw error;
  }
}
