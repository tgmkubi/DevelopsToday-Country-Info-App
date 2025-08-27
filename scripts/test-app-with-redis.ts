#!/usr/bin/env ts-node

import 'reflect-metadata';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import { redisConnection } from '../src/config/redis';
import { cacheService } from '../src/services/CacheService';
// import { CountriesService } from '../src/services/CountriesService';
import { logger } from '../src/utils/logger';

// Load environment variables
dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// Security middleware
app.use(helmet());
app.use(cors());

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Health check endpoint with Redis status
app.get('/health', async (req, res) => {
    try {
        const redisConnected = redisConnection.isClientConnected();
        const redisPing = await redisConnection.ping();
        const cacheStats = cacheService.getStats();
        
        res.status(200).json({
            success: true,
            message: 'Country Info API is running with Redis caching',
            timestamp: new Date().toISOString(),
            redis: {
                connected: redisConnected,
                ping: redisPing,
                stats: cacheStats,
                hitRatio: `${(cacheService.getHitRatio() * 100).toFixed(2)}%`
            }
        });
    } catch (error) {
        res.status(200).json({
            success: true,
            message: 'Country Info API is running (Redis unavailable)',
            timestamp: new Date().toISOString(),
            redis: {
                connected: false,
                error: error instanceof Error ? error.message : 'Unknown error'
            }
        });
    }
});

// Test cache endpoint
app.get('/test-cache', async (req, res) => {
    try {
        const testKey = 'test:api:cache';
        const testData = {
            message: 'Cache test from API',
            timestamp: new Date().toISOString(),
            random: Math.random()
        };
        
        // Set cache
        await cacheService.set(testKey, testData, { ttl: 60 });
        
        // Get cache
        const cachedData = await cacheService.get(testKey);
        
        res.json({
            success: true,
            original: testData,
            cached: cachedData,
            match: JSON.stringify(testData) === JSON.stringify(cachedData)
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            error: error instanceof Error ? error.message : 'Unknown error'
        });
    }
});

// Test countries service with caching
app.get('/test-countries', async (req, res) => {
    try {
        // const countriesService = new CountriesService();
        
        // Test basic cache functionality instead
        const testKey = 'countries:test';
        const mockCountries = [
            { countryCode: 'US', name: 'United States' },
            { countryCode: 'TR', name: 'Turkey' },
            { countryCode: 'DE', name: 'Germany' }
        ];
        
        const startTime = Date.now();
        await cacheService.set(testKey, mockCountries, { ttl: 300 });
        const cachedCountries = await cacheService.get(testKey);
        const endTime = Date.now();
        
        const stats = cacheService.getStats();
        
        res.json({
            success: true,
            countriesCount: mockCountries.length,
            responseTime: `${endTime - startTime}ms`,
            cacheStats: stats,
            hitRatio: `${(cacheService.getHitRatio() * 100).toFixed(2)}%`,
            sampleCountries: cachedCountries,
            cacheWorking: JSON.stringify(mockCountries) === JSON.stringify(cachedCountries)
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            error: error instanceof Error ? error.message : 'Unknown error'
        });
    }
});

// Cache management endpoints
app.post('/cache/clear', async (req, res) => {
    try {
        const cleared = await cacheService.clear();
        res.json({
            success: true,
            message: `Cleared ${cleared} cache entries`
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            error: error instanceof Error ? error.message : 'Unknown error'
        });
    }
});

app.get('/cache/stats', async (req, res) => {
    try {
        const stats = cacheService.getStats();
        const hitRatio = cacheService.getHitRatio();
        
        res.json({
            success: true,
            stats,
            hitRatio: `${(hitRatio * 100).toFixed(2)}%`,
            redisConnected: redisConnection.isClientConnected()
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            error: error instanceof Error ? error.message : 'Unknown error'
        });
    }
});

// 404 handler
app.use('*', (req, res) => {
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
        // Initialize Redis connection
        try {
            await redisConnection.connect();
            logger.info('✅ Redis connection established');
        } catch (error) {
            logger.warn('⚠️ Redis connection failed, caching will be disabled:', error);
        }

        app.listen(PORT, () => {
            logger.info(`🚀 Test server is running on port ${PORT}`);
            logger.info(`📊 Health check: http://localhost:${PORT}/health`);
            logger.info(`🧪 Cache test: http://localhost:${PORT}/test-cache`);
            logger.info(`🌍 Countries test: http://localhost:${PORT}/test-countries`);
            logger.info(`📈 Cache stats: http://localhost:${PORT}/cache/stats`);
        });
    } catch (error) {
        logger.error('❌ Failed to start server:', error);
        process.exit(1);
    }
}

// Graceful shutdown
process.on('SIGTERM', async () => {
    logger.info('SIGTERM received, shutting down gracefully');
    await redisConnection.disconnect();
    process.exit(0);
});

process.on('SIGINT', async () => {
    logger.info('SIGINT received, shutting down gracefully');
    await redisConnection.disconnect();
    process.exit(0);
});

startServer();