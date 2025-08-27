import request from 'supertest';
import express from 'express';
import { setupSwagger } from '../swagger';

describe('Swagger Configuration', () => {
  let app: express.Express;

  beforeEach(() => {
    app = express();
    setupSwagger(app);
  });

  describe('Swagger UI endpoint', () => {
    it('should serve Swagger UI at /api-docs', async () => {
      const response = await request(app)
        .get('/api-docs/')
        .expect(200);

      expect(response.text).toContain('swagger-ui');
      expect(response.headers['content-type']).toMatch(/text\/html/);
    });

    it('should redirect /api-docs to /api-docs/', async () => {
      const response = await request(app)
        .get('/api-docs')
        .expect(301);

      expect(response.headers.location).toBe('/api-docs/');
    });
  });

  describe('OpenAPI JSON endpoint', () => {
    it('should serve OpenAPI spec at /api-docs.json', async () => {
      const response = await request(app)
        .get('/api-docs.json')
        .expect(200);

      expect(response.headers['content-type']).toMatch(/application\/json/);
      expect(response.body).toHaveProperty('openapi', '3.0.0');
      expect(response.body).toHaveProperty('info');
      expect(response.body.info).toHaveProperty('title', 'Country Info API');
      expect(response.body.info).toHaveProperty('version', '1.0.0');
    });

    it('should include all required components in the spec', async () => {
      const response = await request(app)
        .get('/api-docs.json')
        .expect(200);

      const spec = response.body;

      // Check components
      expect(spec).toHaveProperty('components');
      expect(spec.components).toHaveProperty('schemas');
      expect(spec.components).toHaveProperty('parameters');
      expect(spec.components).toHaveProperty('responses');

      // Check key schemas
      expect(spec.components.schemas).toHaveProperty('ApiResponse');
      expect(spec.components.schemas).toHaveProperty('ErrorResponse');
      expect(spec.components.schemas).toHaveProperty('Country');
      expect(spec.components.schemas).toHaveProperty('CountryInfo');
      expect(spec.components.schemas).toHaveProperty('CalendarEvent');
      expect(spec.components.schemas).toHaveProperty('User');
      expect(spec.components.schemas).toHaveProperty('AddHolidaysRequest');
      expect(spec.components.schemas).toHaveProperty('CreateUserRequest');

      // Check parameters
      expect(spec.components.parameters).toHaveProperty('CountryCode');
      expect(spec.components.parameters).toHaveProperty('UserId');
      expect(spec.components.parameters).toHaveProperty('EventId');

      // Check common responses
      expect(spec.components.responses).toHaveProperty('BadRequest');
      expect(spec.components.responses).toHaveProperty('NotFound');
      expect(spec.components.responses).toHaveProperty('Conflict');
      expect(spec.components.responses).toHaveProperty('ServiceUnavailable');
      expect(spec.components.responses).toHaveProperty('InternalServerError');
    });

    it('should include all tags', async () => {
      const response = await request(app)
        .get('/api-docs.json')
        .expect(200);

      const spec = response.body;
      expect(spec).toHaveProperty('tags');
      
      const tagNames = spec.tags.map((tag: any) => tag.name);
      expect(tagNames).toContain('Countries');
      expect(tagNames).toContain('Calendar');
      expect(tagNames).toContain('Users');
      expect(tagNames).toContain('Health');
    });

    it('should have proper server configuration', async () => {
      const response = await request(app)
        .get('/api-docs.json')
        .expect(200);

      const spec = response.body;
      expect(spec).toHaveProperty('servers');
      expect(Array.isArray(spec.servers)).toBe(true);
      expect(spec.servers.length).toBeGreaterThan(0);
      expect(spec.servers[0]).toHaveProperty('url');
      expect(spec.servers[0]).toHaveProperty('description');
    });
  });

  describe('Schema validation', () => {
    it('should have valid Country schema', async () => {
      const response = await request(app)
        .get('/api-docs.json')
        .expect(200);

      const countrySchema = response.body.components.schemas.Country;
      expect(countrySchema).toHaveProperty('type', 'object');
      expect(countrySchema).toHaveProperty('properties');
      expect(countrySchema.properties).toHaveProperty('countryCode');
      expect(countrySchema.properties).toHaveProperty('name');
      expect(countrySchema.properties.countryCode).toHaveProperty('pattern', '^[A-Z]{2}$');
      expect(countrySchema).toHaveProperty('required');
      expect(countrySchema.required).toContain('countryCode');
      expect(countrySchema.required).toContain('name');
    });

    it('should have valid ErrorResponse schema', async () => {
      const response = await request(app)
        .get('/api-docs.json')
        .expect(200);

      const errorSchema = response.body.components.schemas.ErrorResponse;
      expect(errorSchema).toHaveProperty('type', 'object');
      expect(errorSchema).toHaveProperty('properties');
      expect(errorSchema.properties).toHaveProperty('success');
      expect(errorSchema.properties).toHaveProperty('error');
      expect(errorSchema.properties).toHaveProperty('timestamp');
      expect(errorSchema.properties.success).toHaveProperty('example', false);
      expect(errorSchema.properties.error).toHaveProperty('properties');
      expect(errorSchema.properties.error.properties).toHaveProperty('code');
      expect(errorSchema.properties.error.properties).toHaveProperty('message');
    });

    it('should have valid AddHolidaysRequest schema', async () => {
      const response = await request(app)
        .get('/api-docs.json')
        .expect(200);

      const schema = response.body.components.schemas.AddHolidaysRequest;
      expect(schema).toHaveProperty('type', 'object');
      expect(schema).toHaveProperty('properties');
      expect(schema.properties).toHaveProperty('countryCode');
      expect(schema.properties).toHaveProperty('year');
      expect(schema.properties).toHaveProperty('holidays');
      expect(schema.properties.year).toHaveProperty('minimum', 2000);
      expect(schema.properties.year).toHaveProperty('maximum', 2030);
      expect(schema).toHaveProperty('required');
      expect(schema.required).toContain('countryCode');
      expect(schema.required).toContain('year');
      expect(schema.required).not.toContain('holidays'); // holidays is optional
    });
  });
});