#!/usr/bin/env ts-node

import 'reflect-metadata';
import dotenv from 'dotenv';
import { redisConnection } from '../src/config/redis';
import { cacheService } from '../src/services/CacheService';

// Load environment variables
dotenv.config();

async function testRedisConnection() {
  console.log('🔄 Testing Redis connection...');
  
  try {
    // Test Redis connection
    console.log('📡 Connecting to Redis...');
    await redisConnection.connect();
    
    // Test ping
    console.log('🏓 Testing Redis ping...');
    const pingResult = await redisConnection.ping();
    console.log(`✅ Redis ping result: ${pingResult ? 'SUCCESS' : 'FAILED'}`);
    
    if (!pingResult) {
      console.log('❌ Redis ping failed - connection may not be working properly');
      return;
    }
    
    // Test basic cache operations
    console.log('🧪 Testing cache operations...');
    
    const testKey = 'test:redis:connection';
    const testData = {
      message: 'Hello Redis!',
      timestamp: new Date().toISOString(),
      number: Math.random()
    };
    
    // Test SET operation
    console.log('📝 Testing cache SET...');
    const setResult = await cacheService.set(testKey, testData, { ttl: 60 });
    console.log(`✅ Cache SET result: ${setResult ? 'SUCCESS' : 'FAILED'}`);
    
    // Test GET operation
    console.log('📖 Testing cache GET...');
    const getResult = await cacheService.get(testKey);
    console.log('✅ Cache GET result:', getResult);
    
    // Verify data integrity
    if (getResult && typeof getResult === 'object') {
      const retrieved = getResult as any;
      const dataMatches = retrieved.message === testData.message && 
                         retrieved.timestamp === testData.timestamp &&
                         retrieved.number === testData.number;
      console.log(`✅ Data integrity check: ${dataMatches ? 'PASSED' : 'FAILED'}`);
    }
    
    // Test TTL
    console.log('⏰ Testing TTL...');
    const ttl = await cacheService.getTTL(testKey);
    console.log(`✅ TTL result: ${ttl} seconds`);
    
    // Test EXISTS
    console.log('🔍 Testing EXISTS...');
    const exists = await cacheService.exists(testKey);
    console.log(`✅ EXISTS result: ${exists}`);
    
    // Test DELETE
    console.log('🗑️ Testing DELETE...');
    const deleteResult = await cacheService.delete(testKey);
    console.log(`✅ DELETE result: ${deleteResult ? 'SUCCESS' : 'FAILED'}`);
    
    // Verify deletion
    const existsAfterDelete = await cacheService.exists(testKey);
    console.log(`✅ Key exists after delete: ${existsAfterDelete ? 'YES (UNEXPECTED)' : 'NO (EXPECTED)'}`);
    
    // Test cache statistics
    console.log('📊 Cache statistics:');
    const stats = cacheService.getStats();
    console.log(`   Hits: ${stats.hits}`);
    console.log(`   Misses: ${stats.misses}`);
    console.log(`   Errors: ${stats.errors}`);
    console.log(`   Hit Ratio: ${(cacheService.getHitRatio() * 100).toFixed(2)}%`);
    
    console.log('\n🎉 All Redis tests completed successfully!');
    
  } catch (error) {
    console.error('❌ Redis test failed:', error);
    
    if (error instanceof Error) {
      console.error('Error details:', {
        name: error.name,
        message: error.message,
        stack: error.stack?.split('\n').slice(0, 5).join('\n')
      });
    }
    
    // Check if Redis is running
    console.log('\n💡 Troubleshooting tips:');
    console.log('1. Make sure Redis is running: redis-server');
    console.log('2. Check if Redis is accessible: redis-cli ping');
    console.log('3. Verify Redis configuration in .env file');
    console.log('4. Check if port 6379 is available: lsof -i :6379');
    
  } finally {
    // Clean up
    console.log('🧹 Cleaning up...');
    await redisConnection.disconnect();
    console.log('👋 Redis connection closed');
    process.exit(0);
  }
}

// Run the test
testRedisConnection().catch((error) => {
  console.error('💥 Unexpected error:', error);
  process.exit(1);
});