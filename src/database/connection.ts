import { DataSource } from 'typeorm';
import { AppDataSource } from '../config/database';
import { logger } from '../utils/logger';

export class DatabaseConnection {
  private static instance: DatabaseConnection;
  private dataSource: DataSource;

  private constructor() {
    this.dataSource = AppDataSource;
  }

  public static getInstance(): DatabaseConnection {
    if (!DatabaseConnection.instance) {
      DatabaseConnection.instance = new DatabaseConnection();
    }
    return DatabaseConnection.instance;
  }

  public async connect(): Promise<void> {
    try {
      if (!this.dataSource.isInitialized) {
        await this.dataSource.initialize();
        logger.info('Database connected successfully');

        // Run migrations in production
        if (process.env.NODE_ENV === 'production') {
          await this.dataSource.runMigrations();
          logger.info('Database migrations completed');
        }
      }
    } catch (error) {
      logger.error('Failed to connect to database:', error);
      throw new Error(
        `Database connection failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  public async disconnect(): Promise<void> {
    try {
      if (this.dataSource.isInitialized) {
        await this.dataSource.destroy();
        logger.info('Database disconnected successfully');
      }
    } catch (error) {
      logger.error('Failed to disconnect from database:', error);
      throw new Error(
        `Database disconnection failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  }

  public getDataSource(): DataSource {
    if (!this.dataSource.isInitialized) {
      throw new Error('Database not initialized. Call connect() first.');
    }
    return this.dataSource;
  }

  public async isHealthy(): Promise<boolean> {
    try {
      if (!this.dataSource.isInitialized) {
        return false;
      }

      // Simple health check query
      await this.dataSource.query('SELECT 1');
      return true;
    } catch (error) {
      logger.error('Database health check failed:', error);
      return false;
    }
  }

  public async validateEnvironmentVariables(): Promise<void> {
    // If DATABASE_URL is provided, it takes precedence
    if (process.env.DATABASE_URL) {
      const urlPattern = /^postgresql:\/\/[^:]+:[^@]+@[^:]+:\d+\/\w+$/;
      if (!urlPattern.test(process.env.DATABASE_URL)) {
        throw new Error(
          'Invalid DATABASE_URL format. Expected: postgresql://username:password@host:port/database'
        );
      }
      return;
    }

    // Otherwise, validate individual database configuration variables
    const requiredVars = [
      'DB_HOST',
      'DB_PORT',
      'DB_USERNAME',
      'DB_PASSWORD',
      'DB_DATABASE',
    ];

    const missingVars = requiredVars.filter(varName => !process.env[varName]);

    if (missingVars.length > 0) {
      throw new Error(
        `Missing required environment variables: ${missingVars.join(', ')}`
      );
    }

    // Validate port is a valid number
    const port = parseInt(process.env.DB_PORT || '5432');
    if (isNaN(port) || port < 1 || port > 65535) {
      throw new Error(
        'DB_PORT must be a valid port number between 1 and 65535'
      );
    }
  }

  /**
   * Get detailed database connection information for debugging
   */
  public getConnectionInfo(): object {
    if (!this.dataSource.isInitialized) {
      return { status: 'not_initialized' };
    }

    const options = this.dataSource.options;
    return {
      status: 'initialized',
      type: options.type,
      host: 'host' in options ? options.host : 'url_connection',
      port: 'port' in options ? options.port : 'url_connection',
      database: 'database' in options ? options.database : 'url_connection',
      synchronize: options.synchronize,
      logging: options.logging,
    };
  }
}

// Export singleton instance
export const databaseConnection = DatabaseConnection.getInstance();
