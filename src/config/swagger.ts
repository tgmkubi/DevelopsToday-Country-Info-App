import swaggerJsdoc from 'swagger-jsdoc';
import swaggerUi from 'swagger-ui-express';
import { Express } from 'express';

const options: swaggerJsdoc.Options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Country Info API',
      version: '1.0.0',
      description:
        'A comprehensive backend API that provides country information and enables users to manage national holidays in their personal calendars. The system integrates with multiple external APIs to deliver country data, population statistics, flag images, and holiday information.',
      contact: {
        name: 'API Support',
        email: 'support@countryinfo.api',
      },
      license: {
        name: 'ISC',
        url: 'https://opensource.org/licenses/ISC',
      },
    },
    servers: [
      {
        url: process.env.API_BASE_URL || 'http://localhost:3000',
        description: 'Development server',
      },
    ],
    components: {
      schemas: {
        // Base Response Schemas
        ApiResponse: {
          type: 'object',
          properties: {
            success: {
              type: 'boolean',
              description: 'Indicates if the request was successful',
            },
            data: {
              description: 'Response data (varies by endpoint)',
            },
            message: {
              type: 'string',
              description: 'Human-readable response message',
            },
            timestamp: {
              type: 'string',
              format: 'date-time',
              description: 'ISO timestamp of the response',
            },
          },
          required: ['success', 'data', 'timestamp'],
        },
        ErrorResponse: {
          type: 'object',
          properties: {
            success: {
              type: 'boolean',
              example: false,
              description: 'Always false for error responses',
            },
            error: {
              type: 'object',
              properties: {
                code: {
                  type: 'string',
                  description: 'Machine-readable error code',
                  enum: [
                    'VALIDATION_ERROR',
                    'COUNTRY_NOT_FOUND',
                    'INVALID_COUNTRY_CODE',
                    'CALENDAR_EVENT_NOT_FOUND',
                    'USER_NOT_FOUND',
                    'USER_ALREADY_EXISTS',
                    'INVALID_REQUEST_DATA',
                    'EXTERNAL_SERVICE_UNAVAILABLE',
                    'INTERNAL_ERROR',
                    'RATE_LIMIT_EXCEEDED',
                  ],
                },
                message: {
                  type: 'string',
                  description: 'Human-readable error message',
                },
                details: {
                  description: 'Additional error details (optional)',
                },
              },
              required: ['code', 'message'],
            },
            timestamp: {
              type: 'string',
              format: 'date-time',
              description: 'ISO timestamp of the error',
            },
          },
          required: ['success', 'error', 'timestamp'],
        },
        ValidationErrorDetail: {
          type: 'object',
          properties: {
            field: {
              type: 'string',
              description: 'Field name that failed validation',
            },
            message: {
              type: 'string',
              description: 'Validation error message',
            },
            value: {
              description: 'The invalid value that was provided',
            },
          },
          required: ['field', 'message'],
        },

        // Country Schemas
        Country: {
          type: 'object',
          properties: {
            countryCode: {
              type: 'string',
              pattern: '^[A-Z]{2}$',
              description: '2-letter country code (ISO 3166-1 alpha-2)',
              example: 'US',
            },
            name: {
              type: 'string',
              description: 'Country name',
              example: 'United States',
            },
          },
          required: ['countryCode', 'name'],
        },
        BorderCountry: {
          type: 'object',
          properties: {
            commonName: {
              type: 'string',
              description: 'Common name of the border country',
              example: 'Canada',
            },
            officialName: {
              type: 'string',
              description: 'Official name of the border country',
              example: 'Canada',
            },
            countryCode: {
              type: 'string',
              pattern: '^[A-Z]{2}$',
              description: '2-letter country code',
              example: 'CA',
            },
            region: {
              type: 'string',
              description: 'Geographic region',
              example: 'Americas',
            },
          },
          required: ['commonName', 'officialName', 'countryCode', 'region'],
        },
        PopulationDataPoint: {
          type: 'object',
          properties: {
            year: {
              type: 'integer',
              description: 'Year of the population data',
              example: 2023,
            },
            value: {
              type: 'integer',
              description: 'Population count for the year',
              example: 331900000,
            },
          },
          required: ['year', 'value'],
        },
        CountryInfo: {
          type: 'object',
          properties: {
            countryCode: {
              type: 'string',
              pattern: '^[A-Z]{2}$',
              description: '2-letter country code',
              example: 'US',
            },
            name: {
              type: 'string',
              description: 'Country name',
              example: 'United States',
            },
            borderCountries: {
              type: 'array',
              items: {
                $ref: '#/components/schemas/BorderCountry',
              },
              description: 'List of countries that share a border',
            },
            populationData: {
              type: 'array',
              items: {
                $ref: '#/components/schemas/PopulationDataPoint',
              },
              description: 'Historical population data suitable for charting',
            },
            flagUrl: {
              type: 'string',
              format: 'uri',
              description: 'URL to the country flag image',
              example: 'https://example.com/flags/us.png',
            },
            dataAvailability: {
              type: 'object',
              properties: {
                borders: {
                  type: 'boolean',
                  description: 'Whether border data is available',
                },
                population: {
                  type: 'boolean',
                  description: 'Whether population data is available',
                },
                flag: {
                  type: 'boolean',
                  description: 'Whether flag image is available',
                },
              },
              required: ['borders', 'population', 'flag'],
              description:
                'Indicates which data sources were successfully retrieved',
            },
          },
          required: [
            'countryCode',
            'name',
            'borderCountries',
            'populationData',
            'flagUrl',
            'dataAvailability',
          ],
        },

        // Calendar Schemas
        AddHolidaysRequest: {
          type: 'object',
          properties: {
            countryCode: {
              type: 'string',
              pattern: '^[A-Z]{2}$',
              description: '2-letter country code (ISO 3166-1 alpha-2)',
              example: 'US',
            },
            year: {
              type: 'integer',
              minimum: 2000,
              maximum: 2030,
              description: 'Year for which to fetch holidays',
              example: 2024,
            },
            holidays: {
              type: 'array',
              items: {
                type: 'string',
              },
              description:
                'Optional array of specific holiday names to filter. If not provided, all holidays will be added.',
              example: ['Christmas Day', "New Year's Day"],
            },
          },
          required: ['countryCode', 'year'],
        },
        CalendarEvent: {
          type: 'object',
          properties: {
            id: {
              type: 'string',
              format: 'uuid',
              description: 'Unique calendar event identifier',
              example: '123e4567-e89b-12d3-a456-426614174000',
            },
            userId: {
              type: 'string',
              format: 'uuid',
              description: 'ID of the user who owns this event',
              example: '456e7890-e89b-12d3-a456-426614174001',
            },
            title: {
              type: 'string',
              description: 'Holiday name/title',
              example: 'Christmas Day',
            },
            date: {
              type: 'string',
              format: 'date-time',
              description: 'Holiday date in ISO format',
              example: '2024-12-25T00:00:00.000Z',
            },
            countryCode: {
              type: 'string',
              pattern: '^[A-Z]{2}$',
              description: 'Country code for this holiday',
              example: 'US',
            },
            holidayType: {
              type: 'string',
              description: 'Type of holiday (e.g., Public, Bank, etc.)',
              example: 'Public',
            },
            createdAt: {
              type: 'string',
              format: 'date-time',
              description: 'When the event was created',
              example: '2024-01-15T10:30:00.000Z',
            },
            updatedAt: {
              type: 'string',
              format: 'date-time',
              description: 'When the event was last updated',
              example: '2024-01-15T10:30:00.000Z',
            },
          },
          required: [
            'id',
            'userId',
            'title',
            'date',
            'countryCode',
            'holidayType',
            'createdAt',
            'updatedAt',
          ],
        },

        // User Schemas
        CreateUserRequest: {
          type: 'object',
          properties: {
            email: {
              type: 'string',
              format: 'email',
              maxLength: 255,
              description: 'User email address (must be unique)',
              example: 'user@example.com',
            },
          },
          required: ['email'],
        },
        User: {
          type: 'object',
          properties: {
            id: {
              type: 'string',
              format: 'uuid',
              description: 'Unique user identifier',
              example: '123e4567-e89b-12d3-a456-426614174000',
            },
            email: {
              type: 'string',
              format: 'email',
              description: 'User email address',
              example: 'user@example.com',
            },
            createdAt: {
              type: 'string',
              format: 'date-time',
              description: 'When the user was created',
              example: '2024-01-15T10:30:00.000Z',
            },
            updatedAt: {
              type: 'string',
              format: 'date-time',
              description: 'When the user was last updated',
              example: '2024-01-15T10:30:00.000Z',
            },
          },
          required: ['id', 'email', 'createdAt', 'updatedAt'],
        },
      },
      parameters: {
        CountryCode: {
          name: 'countryCode',
          in: 'path',
          required: true,
          schema: {
            type: 'string',
            pattern: '^[A-Z]{2}$',
          },
          description: '2-letter country code (ISO 3166-1 alpha-2)',
          example: 'US',
        },
        UserId: {
          name: 'userId',
          in: 'path',
          required: true,
          schema: {
            type: 'string',
            format: 'uuid',
          },
          description: 'User ID',
          example: '123e4567-e89b-12d3-a456-426614174000',
        },
        EventId: {
          name: 'eventId',
          in: 'path',
          required: true,
          schema: {
            type: 'string',
            format: 'uuid',
          },
          description: 'Calendar event ID',
          example: '456e7890-e89b-12d3-a456-426614174001',
        },
      },
      responses: {
        BadRequest: {
          description: 'Bad Request - Invalid input data',
          content: {
            'application/json': {
              schema: {
                $ref: '#/components/schemas/ErrorResponse',
              },
              examples: {
                validationError: {
                  summary: 'Validation Error',
                  value: {
                    success: false,
                    error: {
                      code: 'VALIDATION_ERROR',
                      message: 'Invalid input data',
                      details: [
                        {
                          field: 'countryCode',
                          message:
                            'Country code must be exactly 2 uppercase letters',
                          value: 'usa',
                        },
                      ],
                    },
                    timestamp: '2024-01-15T10:30:00.000Z',
                  },
                },
              },
            },
          },
        },
        NotFound: {
          description: 'Resource not found',
          content: {
            'application/json': {
              schema: {
                $ref: '#/components/schemas/ErrorResponse',
              },
              examples: {
                countryNotFound: {
                  summary: 'Country Not Found',
                  value: {
                    success: false,
                    error: {
                      code: 'COUNTRY_NOT_FOUND',
                      message: 'Country with code "XX" not found',
                    },
                    timestamp: '2024-01-15T10:30:00.000Z',
                  },
                },
                userNotFound: {
                  summary: 'User Not Found',
                  value: {
                    success: false,
                    error: {
                      code: 'USER_NOT_FOUND',
                      message:
                        'User with ID "123e4567-e89b-12d3-a456-426614174000" not found',
                    },
                    timestamp: '2024-01-15T10:30:00.000Z',
                  },
                },
              },
            },
          },
        },
        Conflict: {
          description: 'Resource conflict',
          content: {
            'application/json': {
              schema: {
                $ref: '#/components/schemas/ErrorResponse',
              },
              examples: {
                userExists: {
                  summary: 'User Already Exists',
                  value: {
                    success: false,
                    error: {
                      code: 'USER_ALREADY_EXISTS',
                      message:
                        'User with email "user@example.com" already exists',
                    },
                    timestamp: '2024-01-15T10:30:00.000Z',
                  },
                },
              },
            },
          },
        },
        ServiceUnavailable: {
          description: 'External service unavailable',
          content: {
            'application/json': {
              schema: {
                $ref: '#/components/schemas/ErrorResponse',
              },
              examples: {
                externalServiceDown: {
                  summary: 'External Service Unavailable',
                  value: {
                    success: false,
                    error: {
                      code: 'EXTERNAL_SERVICE_UNAVAILABLE',
                      message:
                        'External service is temporarily unavailable. Please try again later.',
                    },
                    timestamp: '2024-01-15T10:30:00.000Z',
                  },
                },
              },
            },
          },
        },
        InternalServerError: {
          description: 'Internal server error',
          content: {
            'application/json': {
              schema: {
                $ref: '#/components/schemas/ErrorResponse',
              },
              examples: {
                internalError: {
                  summary: 'Internal Server Error',
                  value: {
                    success: false,
                    error: {
                      code: 'INTERNAL_ERROR',
                      message: 'An internal server error occurred',
                    },
                    timestamp: '2024-01-15T10:30:00.000Z',
                  },
                },
              },
            },
          },
        },
      },
    },
    tags: [
      {
        name: 'Countries',
        description:
          'Operations related to country information, including borders, population, and flags',
      },
      {
        name: 'Calendar',
        description:
          'Operations for managing user calendar events and holidays',
      },
      {
        name: 'Users',
        description: 'User management operations',
      },
      {
        name: 'Health',
        description: 'API health and status endpoints',
      },
    ],
  },
  apis: ['./src/routes/*.ts', './src/index.ts'],
};

const specs = swaggerJsdoc(options);

export const setupSwagger = (app: Express): void => {
  // Swagger UI setup
  app.use(
    '/api-docs',
    swaggerUi.serve,
    swaggerUi.setup(specs, {
      explorer: true,
      customCss: '.swagger-ui .topbar { display: none }',
      customSiteTitle: 'Country Info API Documentation',
      swaggerOptions: {
        docExpansion: 'none',
        filter: true,
        showRequestDuration: true,
      },
    })
  );

  // JSON endpoint for the OpenAPI spec
  app.get('/api-docs.json', (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.send(specs);
  });
};

export { specs };
