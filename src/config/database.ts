import { DataSource, DataSourceOptions } from 'typeorm';
import path from 'path';
import { env } from './environment';
import { logger } from '../utils/logger';

/**
 * Get optimized database configuration options
 */
function getDatabaseConfig(): DataSourceOptions {
  const baseConfig: DataSourceOptions = {
    type: 'postgres',
    synchronize: false, // Always use migrations for schema changes
    logging:
      env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
    entities: [path.join(__dirname, '../entities/**/*.{ts,js}')],
    migrations: [path.join(__dirname, '../migrations/**/*.{ts,js}')],
    subscribers: [path.join(__dirname, '../subscribers/**/*.{ts,js}')],
    ssl: env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,

    // Optimized connection pool settings
    extra: {
      // Connection pool configuration
      max: env.DB_POOL_MAX, // Maximum number of connections in pool
      min: env.DB_POOL_MIN, // Minimum number of connections in pool

      // Timeout configurations
      idleTimeoutMillis: env.DB_IDLE_TIMEOUT, // Close idle connections after this time
      connectionTimeoutMillis: env.DB_CONNECTION_TIMEOUT, // Time to wait for connection

      // Additional optimizations
      acquireTimeoutMillis: 60000, // Time to wait for connection from pool
      createTimeoutMillis: 30000, // Time to wait for new connection creation
      destroyTimeoutMillis: 5000, // Time to wait for connection destruction
      reapIntervalMillis: 1000, // How often to check for idle connections
      createRetryIntervalMillis: 200, // Retry interval for connection creation

      // PostgreSQL specific optimizations
      statement_timeout: 30000, // 30 seconds statement timeout
      query_timeout: 30000, // 30 seconds query timeout
      application_name: 'country-info-api', // Application name for monitoring

      // Connection validation
      testOnBorrow: true, // Test connections before use
      validateOnCheckout: true, // Validate connections on checkout
    },

    // Additional TypeORM optimizations
    maxQueryExecutionTime: 5000, // Log slow queries (5 seconds)
    cache: {
      duration: 30000, // Cache query results for 30 seconds
      type: 'database',
      tableName: 'typeorm_metadata',
    },
  };

  // Use DATABASE_URL if provided, otherwise use individual config variables
  if (env.DATABASE_URL) {
    logger.info('Using DATABASE_URL for database connection');
    return {
      ...baseConfig,
      url: env.DATABASE_URL,
    };
  }

  logger.info('Using individual database configuration variables');
  return {
    ...baseConfig,
    host: env.DB_HOST,
    port: env.DB_PORT,
    username: env.DB_USERNAME,
    password: env.DB_PASSWORD,
    database: env.DB_DATABASE,
  };
}

// Create and export the DataSource instance
export const AppDataSource = new DataSource(getDatabaseConfig());

/**
 * Database connection manager with health monitoring
 */
export class DatabaseConnection {
  private static instance: DatabaseConnection;
  private isConnected = false;
  private connectionAttempts = 0;
  private maxRetries = 5;
  private retryDelay = 5000; // 5 seconds

  private constructor() {}

  static getInstance(): DatabaseConnection {
    if (!DatabaseConnection.instance) {
      DatabaseConnection.instance = new DatabaseConnection();
    }
    return DatabaseConnection.instance;
  }

  /**
   * Initialize database connection with retry logic
   */
  async initialize(): Promise<void> {
    if (this.isConnected) {
      logger.info('Database already connected');
      return;
    }

    while (this.connectionAttempts < this.maxRetries) {
      try {
        this.connectionAttempts++;
        logger.info(
          `Database connection attempt ${this.connectionAttempts}/${this.maxRetries}`
        );

        if (!AppDataSource.isInitialized) {
          await AppDataSource.initialize();
        }

        // Test the connection
        await this.healthCheck();

        this.isConnected = true;
        this.connectionAttempts = 0; // Reset on successful connection

        logger.info('Database connection established successfully', {
          poolSize: env.DB_POOL_MAX,
          minConnections: env.DB_POOL_MIN,
          database: env.DB_DATABASE || 'from_url',
        });

        return;
      } catch (error) {
        logger.error(
          `Database connection attempt ${this.connectionAttempts} failed:`,
          error
        );

        if (this.connectionAttempts >= this.maxRetries) {
          throw new Error(
            `Failed to connect to database after ${this.maxRetries} attempts: ${error}`
          );
        }

        logger.info(`Retrying database connection in ${this.retryDelay}ms...`);
        await new Promise(resolve => setTimeout(resolve, this.retryDelay));

        // Exponential backoff
        this.retryDelay = Math.min(this.retryDelay * 2, 30000); // Max 30 seconds
      }
    }
  }

  /**
   * Close database connection gracefully
   */
  async close(): Promise<void> {
    try {
      if (AppDataSource.isInitialized) {
        await AppDataSource.destroy();
        this.isConnected = false;
        logger.info('Database connection closed successfully');
      }
    } catch (error) {
      logger.error('Error during database closure:', error);
      throw error;
    }
  }

  /**
   * Check database health
   */
  async healthCheck(): Promise<{ status: string; details?: any }> {
    try {
      if (!AppDataSource.isInitialized) {
        return { status: 'disconnected' };
      }

      // Simple query to test connection
      const result = await AppDataSource.query('SELECT 1 as health_check');

      // Get connection pool stats if available
      const poolStats = {
        totalConnections: 0,
        idleConnections: 0,
        waitingClients: 0,
      };

      // Try to get pool stats safely
      try {
        const driver = AppDataSource.driver as any;
        if (driver?.master?.pool) {
          poolStats.totalConnections = driver.master.pool.totalCount || 0;
          poolStats.idleConnections = driver.master.pool.idleCount || 0;
          poolStats.waitingClients = driver.master.pool.waitingCount || 0;
        }
      } catch (error) {
        // Pool stats not available, use defaults
      }

      return {
        status: 'healthy',
        details: {
          connected: true,
          queryResult: result[0]?.health_check === 1,
          poolStats,
          database: env.DB_DATABASE || 'from_url',
        },
      };
    } catch (error) {
      logger.error('Database health check failed:', error);
      return {
        status: 'unhealthy',
        details: {
          error: error instanceof Error ? error.message : 'Unknown error',
          connected: false,
        },
      };
    }
  }

  /**
   * Get connection status
   */
  isHealthy(): boolean {
    return this.isConnected && AppDataSource.isInitialized;
  }
}

/**
 * Initialize database connection
 * @deprecated Use DatabaseConnection.getInstance().initialize() instead
 */
export const initializeDatabase = async (): Promise<void> => {
  const dbConnection = DatabaseConnection.getInstance();
  await dbConnection.initialize();
};

/**
 * Close database connection
 * @deprecated Use DatabaseConnection.getInstance().close() instead
 */
export const closeDatabase = async (): Promise<void> => {
  const dbConnection = DatabaseConnection.getInstance();
  await dbConnection.close();
};
