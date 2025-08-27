import request from 'supertest';
import express from 'express';
import countriesRouter from '../../routes/countries';

describe('Countries Routes Integration Tests', () => {
  let app: express.Application;

  beforeEach(() => {
    // Create Express app for testing
    app = express();
    app.use(express.json());
    app.use('/countries', countriesRouter);
    
    // Global error handler for testing
    app.use((error: any, req: any, res: any, next: any) => {
      res.status(500).json({
        success: false,
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Internal server error',
        },
        timestamp: new Date().toISOString(),
      });
    });
  });

  describe('Validation Tests', () => {
    it('should return 400 for invalid country code format (too long)', async () => {
      const response = await request(app)
        .get('/countries/USA')
        .expect(400);

      expect(response.body).toMatchObject({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid request parameters',
        },
      });
      expect(response.body.error.details).toBeDefined();
    });

    it('should return 400 for invalid country code format (too short)', async () => {
      const response = await request(app)
        .get('/countries/U')
        .expect(400);

      expect(response.body).toMatchObject({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid request parameters',
        },
      });
    });

    it('should return 400 for non-alphabetic country codes', async () => {
      const response = await request(app)
        .get('/countries/U1')
        .expect(400);

      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('should accept valid 2-letter country codes', async () => {
      // This will fail with external API calls, but validation should pass
      // We expect either 200 (success) or 503/404 (service errors), but not 400 (validation error)
      const response = await request(app)
        .get('/countries/US');

      expect(response.status).not.toBe(400);
      // The actual response will depend on external API availability
      expect([200, 404, 503]).toContain(response.status);
    });

    it('should handle case insensitive country codes', async () => {
      // Test that lowercase is converted to uppercase
      const response = await request(app)
        .get('/countries/us');

      expect(response.status).not.toBe(400);
      // The actual response will depend on external API availability
      expect([200, 404, 503]).toContain(response.status);
    });
  });

  describe('Route Structure Tests', () => {
    it('should handle GET /countries endpoint', async () => {
      const response = await request(app)
        .get('/countries');

      // Should not return 404 (route exists)
      expect(response.status).not.toBe(404);
      // The actual response will depend on external API availability
      expect([200, 503]).toContain(response.status);
    });

    it('should handle GET /countries/:countryCode endpoint', async () => {
      const response = await request(app)
        .get('/countries/US');

      // Should not return 404 for route structure (may return 404 for country not found)
      expect(response.status).not.toBe(404);
      // The actual response will depend on external API availability
      expect([200, 404, 503]).toContain(response.status);
    });

    it('should return 404 for invalid routes', async () => {
      await request(app)
        .get('/countries/US/invalid')
        .expect(404);
    });
  });
});