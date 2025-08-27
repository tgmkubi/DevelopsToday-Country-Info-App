#!/usr/bin/env ts-node

/**
 * Database setup script for development
 * This script initializes the database and runs migrations
 */

import { config } from 'dotenv';
import { initializeDatabase, shutdownDatabase } from '../src/database';
import { logger } from '../src/utils/logger';

// Load environment variables
config();

async function setupDatabase(): Promise<void> {
  try {
    logger.info('Starting database setup...');

    // Initialize database connection and run migrations
    await initializeDatabase();
    logger.info('Database setup completed successfully');

    // Shutdown gracefully
    await shutdownDatabase();
    logger.info('Database connection closed');

    process.exit(0);
  } catch (error) {
    logger.error('Database setup failed:', error);
    process.exit(1);
  }
}

// Run the setup if this script is executed directly
if (require.main === module) {
  setupDatabase();
}

export { setupDatabase };