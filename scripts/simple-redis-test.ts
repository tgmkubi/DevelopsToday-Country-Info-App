#!/usr/bin/env ts-node

import 'reflect-metadata';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

// Security middleware
app.use(helmet());
app.use(cors());
app.use(express.json());

// Health check endpoint
app.get('/health', async (req, res) => {
    res.status(200).json({
        success: true,
        message: 'Simple Redis test server is running',
        timestamp: new Date().toISOString(),
        redis: {
            url: process.env.REDIS_URL,
            host: process.env.REDIS_HOST,
            port: process.env.REDIS_PORT
        }
    });
});

// Test Redis connection manually
app.get('/test-redis-manual', async (req, res) => {
    try {
        // Import Redis here to avoid early initialization issues
        const { createClient } = await import('redis');
        
        const client = createClient({
            url: process.env.REDIS_URL
        });
        
        await client.connect();
        
        // Test basic operations
        await client.set('test:manual', JSON.stringify({ 
            message: 'Manual Redis test', 
            timestamp: new Date().toISOString() 
        }), { EX: 60 });
        
        const result = await client.get('test:manual');
        const parsed = result ? JSON.parse(result) : null;
        
        await client.del('test:manual');
        await client.quit();
        
        res.json({
            success: true,
            message: 'Redis connection test successful',
            data: parsed
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            error: error instanceof Error ? error.message : 'Unknown error'
        });
    }
});

app.listen(PORT, () => {
    console.log(`🚀 Simple Redis test server running on port ${PORT}`);
    console.log(`📊 Health check: http://localhost:${PORT}/health`);
    console.log(`🧪 Redis test: http://localhost:${PORT}/test-redis-manual`);
});

// Graceful shutdown
process.on('SIGINT', () => {
    console.log('👋 Shutting down...');
    process.exit(0);
});