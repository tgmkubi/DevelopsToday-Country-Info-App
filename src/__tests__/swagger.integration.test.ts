import request from 'supertest';
import express from 'express';
import { setupSwagger } from '../config/swagger';

describe('Swagger Integration', () => {
  let app: express.Express;

  beforeAll(() => {
    app = express();
    
    // Setup basic middleware
    app.use(express.json());
    
    // Setup Swagger
    setupSwagger(app);
    
    // Add a simple test route to verify the app is working
    app.get('/test', (req, res) => {
      res.json({ message: 'Test endpoint working' });
    });
  });

  describe('Swagger Documentation Access', () => {
    it('should serve Swagger UI without errors', async () => {
      const response = await request(app)
        .get('/api-docs/')
        .expect(200);

      // Check that it's serving HTML content
      expect(response.headers['content-type']).toMatch(/text\/html/);
      
      // Check for key Swagger UI elements
      expect(response.text).toContain('swagger-ui');
      expect(response.text).toContain('Country Info API');
    });

    it('should serve OpenAPI specification JSON', async () => {
      const response = await request(app)
        .get('/api-docs.json')
        .expect(200);

      expect(response.headers['content-type']).toMatch(/application\/json/);
      
      const spec = response.body;
      
      // Verify basic OpenAPI structure
      expect(spec.openapi).toBe('3.0.0');
      expect(spec.info.title).toBe('Country Info API');
      expect(spec.info.version).toBe('1.0.0');
      
      // Verify components are present
      expect(spec.components).toBeDefined();
      expect(spec.components.schemas).toBeDefined();
      expect(spec.components.parameters).toBeDefined();
      expect(spec.components.responses).toBeDefined();
    });

    it('should include comprehensive error response schemas', async () => {
      const response = await request(app)
        .get('/api-docs.json')
        .expect(200);

      const spec = response.body;
      const errorResponse = spec.components.schemas.ErrorResponse;
      
      expect(errorResponse).toBeDefined();
      expect(errorResponse.type).toBe('object');
      expect(errorResponse.properties.success.example).toBe(false);
      expect(errorResponse.properties.error).toBeDefined();
      expect(errorResponse.properties.error.properties.code).toBeDefined();
      expect(errorResponse.properties.error.properties.message).toBeDefined();
    });

    it('should include all API endpoint schemas', async () => {
      const response = await request(app)
        .get('/api-docs.json')
        .expect(200);

      const spec = response.body;
      const schemas = spec.components.schemas;
      
      // Country-related schemas
      expect(schemas.Country).toBeDefined();
      expect(schemas.CountryInfo).toBeDefined();
      expect(schemas.BorderCountry).toBeDefined();
      expect(schemas.PopulationDataPoint).toBeDefined();
      
      // Calendar-related schemas
      expect(schemas.CalendarEvent).toBeDefined();
      expect(schemas.AddHolidaysRequest).toBeDefined();
      
      // User-related schemas
      expect(schemas.User).toBeDefined();
      expect(schemas.CreateUserRequest).toBeDefined();
      
      // Base response schemas
      expect(schemas.ApiResponse).toBeDefined();
      expect(schemas.ErrorResponse).toBeDefined();
    });

    it('should include proper validation schemas', async () => {
      const response = await request(app)
        .get('/api-docs.json')
        .expect(200);

      const spec = response.body;
      
      // Check AddHolidaysRequest validation
      const addHolidaysSchema = spec.components.schemas.AddHolidaysRequest;
      expect(addHolidaysSchema.properties.countryCode.pattern).toBe('^[A-Z]{2}$');
      expect(addHolidaysSchema.properties.year.minimum).toBe(2000);
      expect(addHolidaysSchema.properties.year.maximum).toBe(2030);
      expect(addHolidaysSchema.required).toContain('countryCode');
      expect(addHolidaysSchema.required).toContain('year');
      expect(addHolidaysSchema.required).not.toContain('holidays'); // Optional field
      
      // Check User validation
      const createUserSchema = spec.components.schemas.CreateUserRequest;
      expect(createUserSchema.properties.email.format).toBe('email');
      expect(createUserSchema.properties.email.maxLength).toBe(255);
      expect(createUserSchema.required).toContain('email');
    });

    it('should include comprehensive error response examples', async () => {
      const response = await request(app)
        .get('/api-docs.json')
        .expect(200);

      const spec = response.body;
      const responses = spec.components.responses;
      
      // Check BadRequest response
      expect(responses.BadRequest).toBeDefined();
      expect(responses.BadRequest.content['application/json'].examples).toBeDefined();
      expect(responses.BadRequest.content['application/json'].examples.validationError).toBeDefined();
      
      // Check NotFound response
      expect(responses.NotFound).toBeDefined();
      expect(responses.NotFound.content['application/json'].examples).toBeDefined();
      expect(responses.NotFound.content['application/json'].examples.countryNotFound).toBeDefined();
      expect(responses.NotFound.content['application/json'].examples.userNotFound).toBeDefined();
      
      // Check ServiceUnavailable response
      expect(responses.ServiceUnavailable).toBeDefined();
      expect(responses.ServiceUnavailable.content['application/json'].examples).toBeDefined();
      expect(responses.ServiceUnavailable.content['application/json'].examples.externalServiceDown).toBeDefined();
    });

    it('should include proper parameter definitions', async () => {
      const response = await request(app)
        .get('/api-docs.json')
        .expect(200);

      const spec = response.body;
      const parameters = spec.components.parameters;
      
      // Check CountryCode parameter
      expect(parameters.CountryCode).toBeDefined();
      expect(parameters.CountryCode.name).toBe('countryCode');
      expect(parameters.CountryCode.in).toBe('path');
      expect(parameters.CountryCode.required).toBe(true);
      expect(parameters.CountryCode.schema.pattern).toBe('^[A-Z]{2}$');
      
      // Check UserId parameter
      expect(parameters.UserId).toBeDefined();
      expect(parameters.UserId.name).toBe('userId');
      expect(parameters.UserId.in).toBe('path');
      expect(parameters.UserId.required).toBe(true);
      expect(parameters.UserId.schema.format).toBe('uuid');
      
      // Check EventId parameter
      expect(parameters.EventId).toBeDefined();
      expect(parameters.EventId.name).toBe('eventId');
      expect(parameters.EventId.in).toBe('path');
      expect(parameters.EventId.required).toBe(true);
      expect(parameters.EventId.schema.format).toBe('uuid');
    });

    it('should include all API tags with descriptions', async () => {
      const response = await request(app)
        .get('/api-docs.json')
        .expect(200);

      const spec = response.body;
      const tags = spec.tags;
      
      expect(Array.isArray(tags)).toBe(true);
      expect(tags.length).toBeGreaterThanOrEqual(4);
      
      const tagNames = tags.map((tag: any) => tag.name);
      expect(tagNames).toContain('Countries');
      expect(tagNames).toContain('Calendar');
      expect(tagNames).toContain('Users');
      expect(tagNames).toContain('Health');
      
      // Check that each tag has a description
      tags.forEach((tag: any) => {
        expect(tag.description).toBeDefined();
        expect(typeof tag.description).toBe('string');
        expect(tag.description.length).toBeGreaterThan(0);
      });
    });
  });

  describe('Documentation Quality', () => {
    it('should have comprehensive API information', async () => {
      const response = await request(app)
        .get('/api-docs.json')
        .expect(200);

      const spec = response.body;
      const info = spec.info;
      
      expect(info.title).toBe('Country Info API');
      expect(info.version).toBe('1.0.0');
      expect(info.description).toBeDefined();
      expect(info.description.length).toBeGreaterThan(50); // Should have substantial description
      expect(info.contact).toBeDefined();
      expect(info.license).toBeDefined();
    });

    it('should have server configuration', async () => {
      const response = await request(app)
        .get('/api-docs.json')
        .expect(200);

      const spec = response.body;
      
      expect(spec.servers).toBeDefined();
      expect(Array.isArray(spec.servers)).toBe(true);
      expect(spec.servers.length).toBeGreaterThan(0);
      
      const server = spec.servers[0];
      expect(server.url).toBeDefined();
      expect(server.description).toBeDefined();
    });
  });
});