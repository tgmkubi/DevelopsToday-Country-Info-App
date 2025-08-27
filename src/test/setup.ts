// Jest setup file for global test configuration
import dotenv from 'dotenv';

// Load test environment variables
dotenv.config({ path: '.env.test' });

// Global test setup
beforeAll(async () => {
  // Global setup logic will be added here
});

afterAll(async () => {
  // Global cleanup logic will be added here
});
