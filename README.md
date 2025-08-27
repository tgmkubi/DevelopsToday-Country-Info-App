# Country Info API

A comprehensive backend API that provides country information and enables users to manage national holidays in their personal calendars. The system integrates with multiple external APIs to deliver country data, population statistics, flag images, and holiday information while maintaining a clean, well-documented REST API interface.

## 🚀 Features

- **Country Information**: Retrieve available countries and detailed country data
- **Border Countries**: Get information about neighboring countries
- **Population Data**: Historical population statistics suitable for charting
- **Flag Images**: Country flag URLs from external sources
- **Holiday Management**: Add national holidays to user calendars
- **External API Integration**: Seamless integration with Date Nager and Countries Now APIs
- **Caching Layer**: Redis-based caching for improved performance
- **Resilience Patterns**: Circuit breaker, retry logic, and timeout handling
- **Comprehensive Error Handling**: Standardized error responses and logging
- **API Documentation**: Interactive Swagger UI documentation
- **Full TypeScript Support**: Type-safe development experience

## 🛠 Tech Stack

- **Framework**: Express.js 5.x
- **Language**: TypeScript 5.x
- **Database**: PostgreSQL with TypeORM 0.3.x
- **Caching**: Redis 5.x
- **HTTP Client**: Axios with retry logic
- **Validation**: express-validator
- **Testing**: Jest with Supertest
- **Code Quality**: ESLint + Prettier
- **Documentation**: Swagger UI with swagger-jsdoc
- **Logging**: Winston
- **Security**: Helmet, CORS, Rate limiting

## 📋 Prerequisites

Before you begin, ensure you have the following installed:

- **Node.js** >= 16.0.0 (LTS recommended)
- **npm** >= 8.0.0
- **PostgreSQL** >= 12.0
- **Redis** >= 6.0

### System Requirements

- **Memory**: Minimum 512MB RAM (1GB+ recommended)
- **Storage**: At least 100MB free space
- **Network**: Internet connection for external API integration

## 🚀 Quick Start

### 1. Clone and Install

```bash
# Clone the repository
git clone <repository-url>
cd country-info-api

# Install dependencies
npm install
```

### 2. Environment Configuration

```bash
# Copy the example environment file
cp .env.example .env

# Edit the .env file with your configuration
# See "Environment Variables" section below for details
```

### 3. Database Setup

```bash
# Option 1: Run the automated setup script (recommended)
npm run db:setup

# Option 2: Manual setup
npm run migration:run
```

### 4. Start the Application

```bash
# Development mode (with hot reload)
npm run dev

# Production mode
npm run build
npm start
```

### 5. Verify Installation

```bash
# Check API health
curl http://localhost:3000/health

# View API documentation
open http://localhost:3000/api-docs
```

## 🗄️ Database Management

The application uses TypeORM for database management with PostgreSQL.

### Migration Commands

```bash
# Generate a new migration based on entity changes
npm run migration:generate -- src/migrations/MigrationName

# Create a new empty migration
npm run migration:create -- src/migrations/MigrationName

# Run pending migrations
npm run migration:run

# Revert the last migration
npm run migration:revert

# Show migration status
npm run migration:show

# Sync database schema (development only - use with caution)
npm run schema:sync

# Drop all database tables (⚠️ DESTRUCTIVE - be careful!)
npm run schema:drop
```

### Database Configuration Options

The application supports flexible database configuration:

#### Option 1: DATABASE_URL (Recommended for Production)
```env
DATABASE_URL=postgresql://username:password@host:port/database
```

#### Option 2: Individual Variables (Good for Development)
```env
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=username
DB_PASSWORD=password
DB_DATABASE=database_name
```

#### Connection Pool Settings
```env
DB_POOL_MAX=10          # Maximum connections (default: 10)
DB_POOL_MIN=2           # Minimum connections (default: 2)
DB_IDLE_TIMEOUT=30000   # Idle timeout in ms (default: 30000)
DB_CONNECTION_TIMEOUT=10000  # Connection timeout in ms (default: 10000)
```

## 🔧 Development Workflow

### Available Scripts

#### Development & Build
```bash
# Start development server with hot reload
npm run dev

# Build the project for production
npm run build

# Start production server
npm start

# Type check without emitting files
npm run typecheck
```

#### Testing
```bash
# Run all tests
npm test

# Run tests in watch mode (great for TDD)
npm run test:watch

# Run tests with coverage report
npm run test:coverage

# Test specific services
npm run test:redis      # Test Redis connection
npm run test:app        # Test app with Redis
npm run test:simple     # Simple Redis test
```

#### Code Quality
```bash
# Lint TypeScript files
npm run lint

# Fix linting issues automatically
npm run lint:fix

# Format code with Prettier
npm run format

# Check if code is properly formatted
npm run format:check
```

#### Database Operations
```bash
# Set up database (run migrations)
npm run db:setup

# Generate migration from entity changes
npm run migration:generate -- src/migrations/MigrationName

# Run pending migrations
npm run migration:run

# Revert last migration
npm run migration:revert
```

### Development Best Practices

1. **Always run tests before committing**:
   ```bash
   npm run test && npm run lint && npm run typecheck
   ```

2. **Use watch mode during development**:
   ```bash
   # Terminal 1: Development server
   npm run dev
   
   # Terminal 2: Test watcher
   npm run test:watch
   ```

3. **Check code coverage regularly**:
   ```bash
   npm run test:coverage
   open coverage/lcov-report/index.html
   ```

4. **Validate environment setup**:
   ```bash
   npm run test:redis  # Ensure Redis is working
   npm run db:setup    # Ensure database is ready
   ```

## 🏥 Health Checks & Monitoring

The API provides multiple health check endpoints for monitoring:

### Basic Health Check
```bash
curl http://localhost:3000/health
```

Response:
```json
{
  "success": true,
  "data": {
    "status": "healthy",
    "timestamp": "2024-01-15T10:30:00.000Z",
    "uptime": 3600.123,
    "environment": "development"
  }
}
```

### Detailed Health Check
```bash
curl http://localhost:3000/health/detailed
```

Response includes database and Redis connectivity:
```json
{
  "success": true,
  "data": {
    "status": "healthy",
    "timestamp": "2024-01-15T10:30:00.000Z",
    "uptime": 3600.123,
    "environment": "development",
    "services": {
      "database": {
        "status": "healthy",
        "responseTime": 12
      },
      "redis": {
        "status": "healthy",
        "responseTime": 5
      },
      "externalApis": {
        "dateNager": {
          "status": "healthy",
          "responseTime": 150
        },
        "countriesNow": {
          "status": "healthy",
          "responseTime": 200
        }
      }
    }
  }
}
```

### Readiness Check (K8s/Docker)
```bash
curl http://localhost:3000/health/ready
```

### Liveness Check (K8s/Docker)
```bash
curl http://localhost:3000/health/live
```

## 📁 Project Structure

```
country-info-api/
├── src/
│   ├── __tests__/           # Test helpers and setup
│   │   ├── helpers/         # Test utilities
│   │   ├── integration/     # Integration tests
│   │   └── setup/           # Test configuration
│   ├── config/              # Application configuration
│   │   ├── cache.ts         # Redis cache configuration
│   │   ├── database.ts      # Database configuration
│   │   ├── environment.ts   # Environment validation
│   │   ├── redis.ts         # Redis client setup
│   │   └── swagger.ts       # API documentation setup
│   ├── controllers/         # Express route controllers
│   │   ├── calendarController.ts
│   │   ├── countriesController.ts
│   │   └── usersController.ts
│   ├── database/            # Database management
│   │   ├── connection.ts    # Database connection
│   │   ├── index.ts         # Database exports
│   │   └── migrations.ts    # Migration utilities
│   ├── entities/            # TypeORM entities
│   │   ├── CalendarEvent.ts # Calendar event model
│   │   ├── User.ts          # User model
│   │   └── index.ts         # Entity exports
│   ├── middleware/          # Express middleware
│   │   ├── errorHandler.ts  # Global error handling
│   │   ├── logging.ts       # Request/response logging
│   │   └── validation.ts    # Request validation
│   ├── migrations/          # Database migrations
│   │   └── 1700000000000-InitialSchema.ts
│   ├── repositories/        # Data access layer
│   │   ├── CalendarRepository.ts
│   │   └── index.ts
│   ├── routes/              # API route definitions
│   │   ├── calendar.ts      # Calendar endpoints
│   │   ├── countries.ts     # Country endpoints
│   │   ├── health.ts        # Health check endpoints
│   │   └── users.ts         # User endpoints
│   ├── services/            # Business logic layer
│   │   ├── external/        # External API integrations
│   │   │   ├── CountriesNowApiService.ts
│   │   │   ├── DateNagerApiService.ts
│   │   │   └── index.ts
│   │   ├── CacheService.ts  # Caching service
│   │   ├── CalendarService.ts
│   │   ├── CountriesService.ts
│   │   ├── UsersService.ts
│   │   └── index.ts
│   ├── types/               # TypeScript type definitions
│   │   ├── api.ts           # API request/response types
│   │   └── index.ts
│   ├── utils/               # Utility functions
│   │   ├── cacheInvalidation.ts
│   │   ├── circuitBreaker.ts
│   │   └── logger.ts
│   ├── validation/          # Validation schemas
│   │   ├── index.ts
│   │   └── schemas.ts
│   └── index.ts             # Application entry point
├── scripts/                 # Utility scripts
│   ├── setup-database.ts    # Database setup script
│   └── test-*.ts           # Testing scripts
├── coverage/               # Test coverage reports
├── dist/                   # Compiled JavaScript output
├── docs/                   # Additional documentation
├── logs/                   # Application logs
├── .env.example            # Environment variables template
├── jest.config.js          # Jest testing configuration
├── ormconfig.ts           # TypeORM configuration
├── package.json           # Project dependencies and scripts
└── tsconfig.json          # TypeScript configuration
```

## ⚙️ Environment Variables

The application uses environment variables for configuration. Copy `.env.example` to `.env` and update the values according to your environment.

### Required Variables

| Variable | Description | Example | Required |
|----------|-------------|---------|----------|
| `NODE_ENV` | Application environment | `development`, `production`, `test` | ✅ |
| `PORT` | Server port number | `3000` | ❌ (default: 3000) |
| `DATABASE_URL` | Complete PostgreSQL connection string | `postgresql://user:pass@localhost:5432/db` | ✅* |
| `DATE_NAGER_BASE_URL` | Date Nager API base URL | `https://date.nager.at/api/v3` | ✅ |
| `COUNTRIES_NOW_BASE_URL` | Countries Now API base URL | `https://countriesnow.space/api/v0.1` | ✅ |

*Required if individual DB variables are not provided

### Database Configuration

#### Option 1: DATABASE_URL (Recommended)
```env
DATABASE_URL=postgresql://username:password@localhost:5432/country_info_db
```

#### Option 2: Individual Variables
```env
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=username
DB_PASSWORD=password
DB_DATABASE=country_info_db
```

#### Connection Pool Settings
```env
DB_POOL_MAX=10              # Maximum connections (default: 10)
DB_POOL_MIN=2               # Minimum connections (default: 2)
DB_IDLE_TIMEOUT=30000       # Idle timeout in ms (default: 30000)
DB_CONNECTION_TIMEOUT=10000 # Connection timeout in ms (default: 10000)
```

### Redis Configuration

#### Option 1: REDIS_URL (Recommended)
```env
REDIS_URL=redis://localhost:6379
```

#### Option 2: Individual Variables
```env
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=            # Leave empty if no password
```

### Performance & Caching

```env
API_RATE_LIMIT=100         # Requests per minute per IP (default: 100)
CACHE_TTL=3600            # Cache TTL in seconds (default: 3600)
```

### External API Configuration

```env
API_TIMEOUT=5000          # API timeout in ms (default: 5000)
API_RETRY_ATTEMPTS=3      # Retry attempts (default: 3)
API_RETRY_DELAY=1000      # Initial retry delay in ms (default: 1000)
```

### Circuit Breaker Settings

```env
CIRCUIT_BREAKER_FAILURE_THRESHOLD=5      # Failures before opening (default: 5)
CIRCUIT_BREAKER_RECOVERY_TIMEOUT=60000   # Recovery timeout in ms (default: 60000)
CIRCUIT_BREAKER_MONITORING_PERIOD=300000 # Monitoring period in ms (default: 300000)
```

### Security & CORS

```env
CORS_ORIGIN=http://localhost:3000  # Allowed origins (use * for development only)
API_KEY_HEADER=X-API-Key          # Custom API key header (optional)
```

### Logging & Monitoring

```env
LOG_LEVEL=info                    # Logging level: error, warn, info, debug
HEALTH_CHECK_DETAILED=true        # Enable detailed health checks
HEALTH_CHECK_TIMEOUT=5000         # Health check timeout in ms
```

### Environment-Specific Examples

#### Development
```env
NODE_ENV=development
PORT=3000
LOG_LEVEL=debug
DATABASE_URL=postgresql://dev_user:dev_pass@localhost:5432/country_info_dev
REDIS_URL=redis://localhost:6379
CORS_ORIGIN=*
HEALTH_CHECK_DETAILED=true
```

#### Production
```env
NODE_ENV=production
PORT=8080
LOG_LEVEL=warn
DATABASE_URL=postgresql://prod_user:secure_pass@db.example.com:5432/country_info_prod
REDIS_URL=redis://cache.example.com:6379
CORS_ORIGIN=https://yourdomain.com,https://api.yourdomain.com
HEALTH_CHECK_DETAILED=false
API_RATE_LIMIT=60
```

#### Testing
```env
NODE_ENV=test
PORT=3001
LOG_LEVEL=error
DATABASE_URL=postgresql://test_user:test_pass@localhost:5432/country_info_test
REDIS_URL=redis://localhost:6380
HEALTH_CHECK_DETAILED=false
```

## 📚 API Documentation

### Interactive Documentation

Once the server is running, access the interactive Swagger UI documentation:

- **Swagger UI**: http://localhost:3000/api-docs
- **OpenAPI JSON**: http://localhost:3000/api-docs.json

### API Endpoints Overview

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/health` | Basic health check |
| `GET` | `/health/detailed` | Detailed health check with service status |
| `GET` | `/health/ready` | Readiness probe for containers |
| `GET` | `/health/live` | Liveness probe for containers |
| `GET` | `/countries` | Get list of available countries |
| `GET` | `/countries/:countryCode` | Get detailed country information |
| `POST` | `/users/:userId/calendar/holidays` | Add holidays to user calendar |
| `GET` | `/users/:userId/calendar/events` | Get user calendar events |
| `DELETE` | `/users/:userId/calendar/events/:eventId` | Remove calendar event |
| `GET` | `/users` | Get all users |
| `POST` | `/users` | Create a new user |
| `GET` | `/users/:userId` | Get user by ID |
| `DELETE` | `/users/:userId` | Delete user |

### API Usage Examples

#### 1. Get Available Countries

```bash
curl -X GET "http://localhost:3000/countries" \
  -H "Accept: application/json"
```

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "countryCode": "US",
      "name": "United States"
    },
    {
      "countryCode": "CA",
      "name": "Canada"
    }
  ],
  "timestamp": "2024-01-15T10:30:00.000Z"
}
```

#### 2. Get Country Information

```bash
curl -X GET "http://localhost:3000/countries/US" \
  -H "Accept: application/json"
```

**Response:**
```json
{
  "success": true,
  "data": {
    "countryCode": "US",
    "name": "United States",
    "borderCountries": [
      {
        "commonName": "Canada",
        "officialName": "Canada",
        "countryCode": "CA",
        "region": "Americas"
      },
      {
        "commonName": "Mexico",
        "officialName": "United Mexican States",
        "countryCode": "MX",
        "region": "Americas"
      }
    ],
    "populationData": [
      {
        "year": 2020,
        "value": 331900000
      },
      {
        "year": 2021,
        "value": 332400000
      }
    ],
    "flagUrl": "https://countriesnow.space/images/flags/us.png",
    "dataAvailability": {
      "borders": true,
      "population": true,
      "flag": true
    }
  },
  "timestamp": "2024-01-15T10:30:00.000Z"
}
```

#### 3. Create a User

```bash
curl -X POST "http://localhost:3000/users" \
  -H "Content-Type: application/json" \
  -d '{
    "email": "user@example.com"
  }'
```

**Response:**
```json
{
  "success": true,
  "data": {
    "id": "123e4567-e89b-12d3-a456-426614174000",
    "email": "user@example.com",
    "createdAt": "2024-01-15T10:30:00.000Z",
    "updatedAt": "2024-01-15T10:30:00.000Z"
  },
  "timestamp": "2024-01-15T10:30:00.000Z"
}
```

#### 4. Add Holidays to Calendar

```bash
curl -X POST "http://localhost:3000/users/123e4567-e89b-12d3-a456-426614174000/calendar/holidays" \
  -H "Content-Type: application/json" \
  -d '{
    "countryCode": "US",
    "year": 2024,
    "holidays": ["Christmas Day", "New Year'\''s Day"]
  }'
```

**Response:**
```json
{
  "success": true,
  "data": {
    "addedEvents": [
      {
        "id": "456e7890-e89b-12d3-a456-426614174001",
        "userId": "123e4567-e89b-12d3-a456-426614174000",
        "title": "Christmas Day",
        "date": "2024-12-25T00:00:00.000Z",
        "countryCode": "US",
        "holidayType": "Public",
        "createdAt": "2024-01-15T10:30:00.000Z",
        "updatedAt": "2024-01-15T10:30:00.000Z"
      }
    ],
    "summary": {
      "totalRequested": 2,
      "totalAdded": 1,
      "skipped": 1
    }
  },
  "timestamp": "2024-01-15T10:30:00.000Z"
}
```

#### 5. Get User Calendar Events

```bash
curl -X GET "http://localhost:3000/users/123e4567-e89b-12d3-a456-426614174000/calendar/events" \
  -H "Accept: application/json"
```

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": "456e7890-e89b-12d3-a456-426614174001",
      "userId": "123e4567-e89b-12d3-a456-426614174000",
      "title": "Christmas Day",
      "date": "2024-12-25T00:00:00.000Z",
      "countryCode": "US",
      "holidayType": "Public",
      "createdAt": "2024-01-15T10:30:00.000Z",
      "updatedAt": "2024-01-15T10:30:00.000Z"
    }
  ],
  "timestamp": "2024-01-15T10:30:00.000Z"
}
```

### Error Responses

All endpoints return standardized error responses:

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid input data",
    "details": [
      {
        "field": "countryCode",
        "message": "Country code must be exactly 2 uppercase letters",
        "value": "usa"
      }
    ]
  },
  "timestamp": "2024-01-15T10:30:00.000Z"
}
```

### Common Error Codes

| Code | HTTP Status | Description |
|------|-------------|-------------|
| `VALIDATION_ERROR` | 400 | Invalid request data |
| `COUNTRY_NOT_FOUND` | 404 | Country code not found |
| `USER_NOT_FOUND` | 404 | User ID not found |
| `USER_ALREADY_EXISTS` | 409 | Email already registered |
| `EXTERNAL_SERVICE_UNAVAILABLE` | 503 | External API unavailable |
| `RATE_LIMIT_EXCEEDED` | 429 | Too many requests |
| `INTERNAL_ERROR` | 500 | Internal server error |

### Request Validation

#### Country Code Format
- Must be exactly 2 uppercase letters (ISO 3166-1 alpha-2)
- Examples: `US`, `CA`, `GB`, `DE`

#### User ID Format
- Must be a valid UUID v4
- Example: `123e4567-e89b-12d3-a456-426614174000`

#### Year Range
- Must be between 2000 and 2030 (inclusive)
- Example: `2024`

### Rate Limiting

The API implements rate limiting to prevent abuse:

- **Default Limit**: 100 requests per minute per IP address
- **Headers**: Rate limit information is included in response headers
  - `X-RateLimit-Limit`: Maximum requests per window
  - `X-RateLimit-Remaining`: Remaining requests in current window
  - `X-RateLimit-Reset`: Time when the rate limit resets

### Caching

External API responses are cached to improve performance:

- **Country Data**: Cached for 1 hour
- **Holiday Data**: Cached for 24 hours
- **Cache Headers**: Responses include cache information
  - `X-Cache-Status`: `HIT` or `MISS`
  - `X-Cache-TTL`: Time to live in seconds

## 🧪 Testing

### Running Tests

```bash
# Run all tests
npm test

# Run tests with coverage
npm run test:coverage

# Run tests in watch mode (for development)
npm run test:watch

# Run specific test files
npm test -- --testPathPattern=CountriesService
npm test -- --testPathPattern=integration

# Run tests with verbose output
npm test -- --verbose
```

### Test Categories

#### Unit Tests
- **Location**: `src/**/__tests__/*.test.ts`
- **Purpose**: Test individual functions and classes in isolation
- **Coverage**: Services, controllers, utilities, middleware

```bash
# Run only unit tests
npm test -- --testPathPattern="__tests__.*\.test\.ts$"
```

#### Integration Tests
- **Location**: `src/**/__tests__/*.integration.test.ts`
- **Purpose**: Test API endpoints and database operations
- **Coverage**: Full request/response cycles, database interactions

```bash
# Run only integration tests
npm test -- --testPathPattern="integration\.test\.ts$"
```

### Test Coverage

The project maintains high test coverage standards:

- **Minimum Coverage**: 80% overall
- **Critical Paths**: 95% coverage required
- **Coverage Report**: Available at `coverage/lcov-report/index.html`

```bash
# Generate and view coverage report
npm run test:coverage
open coverage/lcov-report/index.html
```

### Testing External APIs

External API calls are mocked in tests using MSW (Mock Service Worker):

```typescript
// Example test with mocked external API
describe('CountriesService', () => {
  beforeEach(() => {
    // Mock external API responses
    server.use(
      rest.get('https://date.nager.at/api/v3/AvailableCountries', (req, res, ctx) => {
        return res(ctx.json([{ countryCode: 'US', name: 'United States' }]));
      })
    );
  });
});
```

### Database Testing

Tests use an in-memory SQLite database for fast, isolated testing:

```bash
# Database tests automatically use test configuration
NODE_ENV=test npm test
```

## 🔧 Troubleshooting

### Common Issues and Solutions

#### 1. Database Connection Issues

**Problem**: `Error: connect ECONNREFUSED 127.0.0.1:5432`

**Solutions**:
```bash
# Check if PostgreSQL is running
brew services list | grep postgresql  # macOS
sudo systemctl status postgresql      # Linux

# Start PostgreSQL
brew services start postgresql        # macOS
sudo systemctl start postgresql       # Linux

# Verify connection
psql -h localhost -p 5432 -U username -d database_name
```

**Check Configuration**:
```bash
# Verify environment variables
echo $DATABASE_URL
# or
cat .env | grep DB_
```

#### 2. Redis Connection Issues

**Problem**: `Error: connect ECONNREFUSED 127.0.0.1:6379`

**Solutions**:
```bash
# Check if Redis is running
redis-cli ping  # Should return "PONG"

# Start Redis
brew services start redis             # macOS
sudo systemctl start redis-server     # Linux

# Test Redis connection
npm run test:redis
```

#### 3. External API Issues

**Problem**: `EXTERNAL_SERVICE_UNAVAILABLE` errors

**Solutions**:
```bash
# Test external API connectivity
curl https://date.nager.at/api/v3/AvailableCountries
curl https://countriesnow.space/api/v0.1/countries/population

# Check environment variables
echo $DATE_NAGER_BASE_URL
echo $COUNTRIES_NOW_BASE_URL
```

**Check Circuit Breaker Status**:
- Circuit breaker may be open due to repeated failures
- Wait for recovery timeout or restart the application

#### 4. Port Already in Use

**Problem**: `Error: listen EADDRINUSE :::3000`

**Solutions**:
```bash
# Find process using the port
lsof -i :3000
netstat -tulpn | grep :3000

# Kill the process
kill -9 <PID>

# Or use a different port
PORT=3001 npm run dev
```

#### 5. TypeScript Compilation Errors

**Problem**: TypeScript compilation fails

**Solutions**:
```bash
# Clean build artifacts
rm -rf dist/
rm -rf node_modules/.cache/

# Reinstall dependencies
npm ci

# Check TypeScript configuration
npm run typecheck

# Update TypeScript if needed
npm update typescript
```

#### 6. Test Failures

**Problem**: Tests failing unexpectedly

**Solutions**:
```bash
# Clear Jest cache
npm test -- --clearCache

# Run tests with verbose output
npm test -- --verbose

# Run specific failing test
npm test -- --testNamePattern="specific test name"

# Check test database
NODE_ENV=test npm run db:setup
```

#### 7. Migration Issues

**Problem**: Database migration failures

**Solutions**:
```bash
# Check migration status
npm run migration:show

# Revert last migration
npm run migration:revert

# Drop and recreate database (⚠️ DESTRUCTIVE)
npm run schema:drop
npm run migration:run

# Generate new migration
npm run migration:generate -- src/migrations/FixIssue
```

#### 8. Environment Variable Issues

**Problem**: Application fails to start due to missing environment variables

**Solutions**:
```bash
# Copy example file
cp .env.example .env

# Validate environment
node -e "require('dotenv').config(); console.log(process.env.NODE_ENV)"

# Check required variables
grep "REQUIRED" .env.example
```

### Performance Issues

#### Slow API Responses

1. **Check Cache Status**:
   ```bash
   # Monitor cache hit rates
   redis-cli monitor
   ```

2. **Database Performance**:
   ```bash
   # Check database connections
   npm run test:app
   ```

3. **External API Latency**:
   ```bash
   # Test external API response times
   curl -w "@curl-format.txt" https://date.nager.at/api/v3/AvailableCountries
   ```

#### Memory Issues

1. **Monitor Memory Usage**:
   ```bash
   # Check Node.js memory usage
   node --inspect src/index.ts
   ```

2. **Database Connection Pool**:
   ```env
   # Adjust pool settings in .env
   DB_POOL_MAX=5
   DB_POOL_MIN=1
   ```

### Logging and Debugging

#### Enable Debug Logging

```env
# Set in .env for detailed logs
LOG_LEVEL=debug
```

#### View Application Logs

```bash
# View real-time logs
tail -f logs/combined.log

# View error logs only
tail -f logs/error.log

# Search logs
grep "ERROR" logs/combined.log
```

#### Debug Mode

```bash
# Start with Node.js debugger
node --inspect-brk dist/index.js

# Or with ts-node for development
node --inspect-brk -r ts-node/register src/index.ts
```

### Getting Help

If you're still experiencing issues:

1. **Check the logs** in the `logs/` directory
2. **Review environment variables** against `.env.example`
3. **Run the health check** endpoints to identify failing services
4. **Check external API status** at their respective status pages
5. **Review recent changes** in git history

## 🤝 Contributing

### Development Setup

1. **Fork and Clone**:
   ```bash
   git clone <your-fork-url>
   cd country-info-api
   ```

2. **Install Dependencies**:
   ```bash
   npm install
   ```

3. **Set Up Environment**:
   ```bash
   cp .env.example .env
   # Update .env with your configuration
   ```

4. **Set Up Database**:
   ```bash
   npm run db:setup
   ```

### Development Workflow

1. **Create Feature Branch**:
   ```bash
   git checkout -b feature/your-feature-name
   ```

2. **Make Changes**:
   - Follow existing code style
   - Write tests for new features
   - Update documentation as needed

3. **Run Quality Checks**:
   ```bash
   npm run lint
   npm run typecheck
   npm test
   ```

4. **Commit Changes**:
   ```bash
   git add .
   git commit -m "feat: add your feature description"
   ```

5. **Push and Create PR**:
   ```bash
   git push origin feature/your-feature-name
   ```

### Code Style Guidelines

- **TypeScript**: Use strict type checking
- **ESLint**: Follow configured rules
- **Prettier**: Auto-format code
- **Naming**: Use camelCase for variables, PascalCase for classes
- **Comments**: Use JSDoc for public APIs

### Testing Requirements

- **Unit Tests**: Required for all new services and utilities
- **Integration Tests**: Required for new API endpoints
- **Coverage**: Maintain minimum 80% coverage
- **Mocking**: Mock external dependencies in tests

### Pull Request Guidelines

1. **Title**: Use conventional commit format
2. **Description**: Explain what and why
3. **Tests**: Include test coverage
4. **Documentation**: Update README if needed
5. **Breaking Changes**: Clearly document any breaking changes

## 📄 License

ISC License - see LICENSE file for details.

## 🙏 Acknowledgments

- [Date Nager API](https://date.nager.at/) for holiday data
- [Countries Now API](https://countriesnow.space/) for country information
- Express.js and TypeScript communities for excellent tooling