import request from 'supertest';
import express from 'express';

// Simple test to verify the basic setup works
describe('Basic Setup', () => {
  const app = express();
  
  app.get('/health', (req, res) => {
    res.status(200).json({
      success: true,
      message: 'Country Info API is running',
      timestamp: new Date().toISOString(),
    });
  });

  it('should respond to health check', async () => {
    const response = await request(app).get('/health');
    
    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.message).toBe('Country Info API is running');
  });
});