# API Documentation with Swagger

## Overview

The Country Info API provides comprehensive, interactive API documentation using Swagger UI and OpenAPI 3.0 specification. This documentation serves as both a reference guide and a testing interface, enabling developers to understand, explore, and integrate with the API efficiently.

## Accessing the Documentation

### Swagger UI (Interactive Documentation)
- **URL**: `http://localhost:3000/api-docs`
- **Description**: Interactive web interface for exploring and testing API endpoints
- **Features**:
  - 🧪 Try out API endpoints directly from the browser
  - 📖 View detailed request/response examples
  - 🔍 Explore data models and validation rules
  - 🏷️ Filter endpoints by functional tags
  - 📋 Copy curl commands for external testing
  - 🎨 Clean, responsive interface design

### OpenAPI JSON Specification
- **URL**: `http://localhost:3000/api-docs.json`
- **Description**: Raw OpenAPI 3.0 specification in JSON format
- **Use Cases**:
  - 📥 Import into API testing tools (Postman, Insomnia, Thunder Client)
  - 🛠️ Generate client SDKs in multiple languages
  - 🌐 Integrate with API gateways and management platforms
  - 🤖 Automated testing and contract validation
  - 📊 API analytics and monitoring setup

## Documentation Features

### Comprehensive Endpoint Coverage
- **Countries API**: Get available countries and detailed country information
- **Calendar API**: Manage user calendar events and holidays
- **Users API**: User management operations
- **Health API**: Service health checks

### Detailed Request/Response Examples
Each endpoint includes:
- Multiple request examples (success scenarios)
- Complete response examples with real data
- Error response examples for different failure cases
- Validation error examples with field-specific messages

### Data Model Documentation
- Complete schema definitions for all data types
- Validation rules and constraints
- Field descriptions and examples
- Relationship mappings between entities

### Error Handling Documentation
- Standardized error response format
- Comprehensive error code definitions
- Detailed error scenarios and solutions
- HTTP status code mappings

## API Tags and Organization

The API is organized into logical groups:

- **Countries**: Country information and data aggregation
- **Calendar**: Holiday management and calendar operations  
- **Users**: User management and authentication
- **Health**: Service monitoring and health checks

## Using the Documentation

### Interactive Testing
1. Navigate to `http://localhost:3000/api-docs`
2. Select an endpoint to explore
3. Click "Try it out" to test the endpoint
4. Fill in required parameters
5. Execute the request and view the response

### Integration with Tools
1. Copy the OpenAPI spec URL: `http://localhost:3000/api-docs.json`
2. Import into your preferred API tool
3. Use for client generation or automated testing

## Development Notes

The Swagger documentation is automatically generated from:
- JSDoc comments in route files
- TypeScript interfaces and types
- Validation schemas from express-validator
- Centralized configuration in `src/config/swagger.ts`

To update documentation, modify the JSDoc comments in the respective route files.