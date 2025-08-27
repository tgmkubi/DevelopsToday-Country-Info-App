/**
 * Integration tests for validation in controllers
 * Tests the complete validation flow from request to response
 */

import request from 'supertest';
import express from 'express';
import { CountriesController } from '../countriesController';
import { CalendarController } from '../calendarController';
import { UsersController } from '../usersController';
import { handleValidationErrors, validateJsonContentType, validateRequestBody } from '../../validation';

// Mock services
jest.mock('../../services/CountriesService');
jest.mock('../../services/CalendarService');
jest.mock('../../services/UsersService');

describe('Controller Validation Integration', () => {
  let app: express.Application;

  beforeEach(() => {
    app = express();
    app.use(express.json());
  });

  describe('Countries Controller Validation', () => {
    let countriesController: CountriesController;
    
    beforeEach(() => {
      countriesController = new CountriesController();
      
      app.get(
        '/countries/:countryCode',
        CountriesController.validateCountryCode,
        handleValidationErrors,
        (req: any, res: any, next: any) => countriesController.getCountryInfo(req, res, next)
      );
    });

    it('should return 400 for invalid country code format', async () => {
      const response = await request(app)
        .get('/countries/USA')
        .expect(400);

      expect(response.body).toMatchObject({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request validation failed',
        },
      });
    });
  });

  describe('Basic Validation Tests', () => {
    it('should validate JSON content type', async () => {
      app.post('/test', validateJsonContentType, (req, res) => res.json({ ok: true }));
      
      const response = await request(app)
        .post('/test')
        .set('Content-Type', 'text/plain')
        .send('plain text data')
        .expect(400);

      expect(response.body.error.message).toContain('Content-Type must be application/json');
    });

    it('should validate request body exists', async () => {
      app.post('/test', validateRequestBody, (req, res) => res.json({ ok: true }));
      
      const response = await request(app)
        .post('/test')
        .set('Content-Type', 'application/json')
        .expect(400);

      expect(response.body.error.message).toContain('Request body is required');
    });
  });
});