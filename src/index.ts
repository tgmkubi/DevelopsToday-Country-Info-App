import 'reflect-metadata';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { logger, loggers } from './utils/logger';
import { errorHandler } from './middleware/errorHandler';
import { redisConnection } from './config/redis';
import { addCorrelationId, conditionalRequestLogger, errorLogger } from './middleware/logging';
import { setupSwagger } from './config/swagger';
import { env, logEnvironmentInfo, EnvironmentValidationError } from './config/environment';
import { DatabaseConnection } from './config/database';
import healthRouter from './routes/health';
import countriesRouter from './routes/countries';
import usersRouter from './routes/users';

// Validate environment configuration on startup
try {
    logEnvironmentInfo();
} catch (error) {
    if (error instanceof EnvironmentValidationError) {
        console.error('❌ Environment validation failed:');
        console.error(error.message);
        process.exit(1);
    }
    throw error;
}

const app = express();

// Security middleware
app.use(helmet());
app.use(cors({
    origin: env.CORS_ORIGIN.split(',').map(origin => origin.trim()),
    credentials: true,
}));

// Logging middleware (before other middleware)
app.use(addCorrelationId);
app.use(conditionalRequestLogger);

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Health check routes (before other routes for faster response)
app.use('/health', healthRouter);

// Setup Swagger documentation
setupSwagger(app);

// API routes
app.use('/countries', countriesRouter);
app.use('/users', usersRouter);

// Error logging middleware (before error handler)
app.use(errorLogger);

// Global error handler
app.use(errorHandler);

// 404 handler - Express 5 uyumlu syntax
app.use('/{*any}', (req, res) => {
    res.status(404).json({
        success: false,
        error: {
            code: 'NOT_FOUND',
            message: 'Endpoint not found',
        },
        timestamp: new Date().toISOString(),
    });
});

async function startServer() {
    try {
        logger.info('🚀 Starting Country Info API server...');

        // Initialize database connection
        try {
            const dbConnection = DatabaseConnection.getInstance();
            await dbConnection.initialize();
            logger.info('✅ Database connection established');
        } catch (error) {
            logger.error('❌ Database connection failed:', error);
            throw error; // Database is critical, fail startup
        }

        // Initialize Redis connection (non-critical)
        try {
            await redisConnection.connect();
            logger.info('✅ Redis connection established');
        } catch (error) {
            logger.warn('⚠️  Redis connection failed, caching will be disabled:', error);
        }

        // Start HTTP server
        const server = app.listen(env.PORT, () => {
            loggers.app.startup(env.PORT);
            logger.info(`✅ Server started successfully`);
            logger.info(`📊 Health checks available:`);
            logger.info(`   - Basic: http://localhost:${env.PORT}/health`);
            logger.info(`   - Detailed: http://localhost:${env.PORT}/health/detailed`);
            logger.info(`   - Ready: http://localhost:${env.PORT}/health/ready`);
            logger.info(`   - Live: http://localhost:${env.PORT}/health/live`);
            logger.info(`📚 API Documentation: http://localhost:${env.PORT}/api-docs`);
        });

        // Configure server timeouts
        server.timeout = 30000; // 30 seconds
        server.keepAliveTimeout = 65000; // 65 seconds
        server.headersTimeout = 66000; // 66 seconds

        return server;
    } catch (error) {
        logger.error('❌ Failed to start server:', error);
        process.exit(1);
    }
}

// Graceful shutdown handling
async function gracefulShutdown(signal: string) {
    logger.info(`🛑 Received ${signal}, starting graceful shutdown...`);

    try {
        // Close database connection
        const dbConnection = DatabaseConnection.getInstance();
        await dbConnection.close();
        logger.info('✅ Database connection closed');
    } catch (error) {
        logger.error('❌ Error closing database connection:', error);
    }

    try {
        // Close Redis connection
        await redisConnection.disconnect();
        logger.info('✅ Redis connection closed');
    } catch (error) {
        logger.error('❌ Error closing Redis connection:', error);
    }

    logger.info('✅ Graceful shutdown completed');
    process.exit(0);
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
    logger.error('❌ Uncaught Exception:', error);
    gracefulShutdown('UNCAUGHT_EXCEPTION');
});

process.on('unhandledRejection', (reason, promise) => {
    logger.error('❌ Unhandled Rejection at:', promise, 'reason:', reason);
    gracefulShutdown('UNHANDLED_REJECTION');
});

// Start the server
startServer();