import { DataSource, DataSourceOptions } from 'typeorm';
import { config } from 'dotenv';
import path from 'path';

// Load environment variables
config();

/**
 * TypeORM CLI configuration
 * This configuration is used by TypeORM CLI commands for migrations
 */
function getCliConfig(): DataSourceOptions {
  // Validate required environment variables
  if (!process.env.DATABASE_URL && (!process.env.DB_HOST || !process.env.DB_USERNAME || !process.env.DB_PASSWORD || !process.env.DB_DATABASE)) {
    throw new Error('Database configuration missing. Please set DATABASE_URL or individual DB_* environment variables.');
  }

  const baseConfig: DataSourceOptions = {
    type: 'postgres',
    synchronize: false, // Always false for migrations
    logging: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
    entities: [path.join(__dirname, 'src/entities/**/*.{ts,js}')],
    migrations: [path.join(__dirname, 'src/migrations/**/*.{ts,js}')],
    subscribers: [path.join(__dirname, 'src/subscribers/**/*.{ts,js}')],
    ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
  };

  // Use DATABASE_URL if provided, otherwise use individual config variables
  if (process.env.DATABASE_URL) {
    return {
      ...baseConfig,
      url: process.env.DATABASE_URL,
    };
  }

  return {
    ...baseConfig,
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT || '5432'),
    username: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_DATABASE,
  };
}

export default new DataSource(getCliConfig());