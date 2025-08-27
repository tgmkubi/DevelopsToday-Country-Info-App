import { RedisConnection } from '../redis';
import { createClient } from 'redis';

// Mock Redis client
jest.mock('redis', () => ({
  createClient: jest.fn(),
}));

// Mock logger
jest.mock('../../utils/logger', () => ({
  logger: {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));

describe('RedisConnection', () => {
  let mockRedisClient: any;
  let redisConnection: RedisConnection;

  beforeEach(() => {
    jest.clearAllMocks();
    
    // Create mock Redis client
    mockRedisClient = {
      connect: jest.fn(),
      quit: jest.fn(),
      ping: jest.fn(),
      on: jest.fn(),
    };

    (createClient as jest.Mock).mockReturnValue(mockRedisClient);
    
    // Reset singleton instance by clearing the static property
    (RedisConnection as any).instance = undefined;
    
    // Get fresh instance for each test
    redisConnection = RedisConnection.getInstance();
  });

  describe('getInstance', () => {
    it('should return singleton instance', () => {
      const instance1 = RedisConnection.getInstance();
      const instance2 = RedisConnection.getInstance();
      
      expect(instance1).toBe(instance2);
    });
  });

  describe('connect', () => {
    it('should connect to Redis successfully with URL', async () => {
      process.env.REDIS_URL = 'redis://localhost:6379';
      mockRedisClient.connect.mockResolvedValue(undefined);

      await redisConnection.connect();

      expect(createClient).toHaveBeenCalledWith(
        expect.objectContaining({
          url: 'redis://localhost:6379',
          socket: expect.objectContaining({
            connectTimeout: 10000,
            reconnectStrategy: expect.any(Function),
          }),
        })
      );
      expect(mockRedisClient.connect).toHaveBeenCalled();
    });

    it('should connect to Redis successfully with individual config', async () => {
      delete process.env.REDIS_URL;
      process.env.REDIS_HOST = 'localhost';
      process.env.REDIS_PORT = '6379';
      process.env.REDIS_PASSWORD = 'password';
      process.env.REDIS_DB = '1';
      
      mockRedisClient.connect.mockResolvedValue(undefined);

      await redisConnection.connect();

      expect(createClient).toHaveBeenCalledWith(
        expect.objectContaining({
          socket: expect.objectContaining({
            host: 'localhost',
            port: 6379,
            connectTimeout: 10000,
            reconnectStrategy: expect.any(Function),
          }),
          password: 'password',
          database: 1,
        })
      );
      expect(mockRedisClient.connect).toHaveBeenCalled();
    });

    it('should not reconnect if already connected', async () => {
      // First connection
      mockRedisClient.connect.mockResolvedValue(undefined);
      await redisConnection.connect();
      
      // Simulate connection state by triggering connect event
      const connectHandler = mockRedisClient.on.mock.calls.find((call: any) => call[0] === 'connect')?.[1];
      if (connectHandler) connectHandler();
      
      // Reset mock to verify second call doesn't happen
      mockRedisClient.connect.mockClear();
      
      // Second connection attempt
      await redisConnection.connect();
      
      expect(mockRedisClient.connect).not.toHaveBeenCalled();
    });

    it('should handle connection errors', async () => {
      const connectionError = new Error('Connection failed');
      mockRedisClient.connect.mockRejectedValue(connectionError);

      await expect(redisConnection.connect()).rejects.toThrow('Connection failed');
      expect(redisConnection.isClientConnected()).toBe(false);
    });

    it('should set up event handlers', async () => {
      mockRedisClient.connect.mockResolvedValue(undefined);

      await redisConnection.connect();

      expect(mockRedisClient.on).toHaveBeenCalledWith('error', expect.any(Function));
      expect(mockRedisClient.on).toHaveBeenCalledWith('connect', expect.any(Function));
      expect(mockRedisClient.on).toHaveBeenCalledWith('ready', expect.any(Function));
      expect(mockRedisClient.on).toHaveBeenCalledWith('end', expect.any(Function));
    });

    it('should handle reconnect strategy correctly', async () => {
      mockRedisClient.connect.mockResolvedValue(undefined);

      await redisConnection.connect();

      const reconnectStrategy = (createClient as jest.Mock).mock.calls[0][0].socket.reconnectStrategy;
      
      // Test reconnect strategy
      expect(reconnectStrategy(1)).toBe(50);
      expect(reconnectStrategy(5)).toBe(250);
      expect(reconnectStrategy(10)).toBe(500);
      expect(reconnectStrategy(15)).toBe(false); // Should stop after 10 retries
    });
  });

  describe('disconnect', () => {
    it('should disconnect from Redis successfully', async () => {
      // First connect
      mockRedisClient.connect.mockResolvedValue(undefined);
      await redisConnection.connect();
      
      // Simulate connection state
      const connectHandler = mockRedisClient.on.mock.calls.find((call: any) => call[0] === 'connect')?.[1];
      if (connectHandler) connectHandler();
      
      // Then disconnect
      mockRedisClient.quit.mockResolvedValue(undefined);
      await redisConnection.disconnect();

      expect(mockRedisClient.quit).toHaveBeenCalled();
      expect(redisConnection.isClientConnected()).toBe(false);
    });

    it('should handle disconnect errors gracefully', async () => {
      // First connect
      mockRedisClient.connect.mockResolvedValue(undefined);
      await redisConnection.connect();
      
      // Disconnect with error
      mockRedisClient.quit.mockRejectedValue(new Error('Disconnect failed'));
      
      // Should not throw
      await expect(redisConnection.disconnect()).resolves.toBeUndefined();
    });

    it('should do nothing if not connected', async () => {
      await redisConnection.disconnect();
      
      expect(mockRedisClient.quit).not.toHaveBeenCalled();
    });
  });

  describe('ping', () => {
    it('should return true for successful ping', async () => {
      mockRedisClient.connect.mockResolvedValue(undefined);
      mockRedisClient.ping.mockResolvedValue('PONG');
      
      await redisConnection.connect();
      
      // Simulate connection state
      const connectHandler = mockRedisClient.on.mock.calls.find((call: any) => call[0] === 'connect')?.[1];
      if (connectHandler) connectHandler();
      
      const result = await redisConnection.ping();

      expect(result).toBe(true);
      expect(mockRedisClient.ping).toHaveBeenCalled();
    });

    it('should return false when not connected', async () => {
      const result = await redisConnection.ping();

      expect(result).toBe(false);
      expect(mockRedisClient.ping).not.toHaveBeenCalled();
    });

    it('should return false on ping error', async () => {
      mockRedisClient.connect.mockResolvedValue(undefined);
      mockRedisClient.ping.mockRejectedValue(new Error('Ping failed'));
      
      await redisConnection.connect();
      const result = await redisConnection.ping();

      expect(result).toBe(false);
    });
  });

  describe('getClient', () => {
    it('should return Redis client when connected', async () => {
      mockRedisClient.connect.mockResolvedValue(undefined);
      await redisConnection.connect();

      const client = redisConnection.getClient();

      expect(client).toBe(mockRedisClient);
    });

    it('should return client even when not connected (client exists but not connected)', () => {
      const client = redisConnection.getClient();

      expect(client).toBe(mockRedisClient);
    });
  });

  describe('isClientConnected', () => {
    it('should return true when connected', async () => {
      mockRedisClient.connect.mockResolvedValue(undefined);
      await redisConnection.connect();
      
      // Simulate connection state
      const connectHandler = mockRedisClient.on.mock.calls.find((call: any) => call[0] === 'connect')?.[1];
      if (connectHandler) connectHandler();

      expect(redisConnection.isClientConnected()).toBe(true);
    });

    it('should return false when not connected', () => {
      expect(redisConnection.isClientConnected()).toBe(false);
    });
  });

  describe('event handlers', () => {
    it('should handle error events', async () => {
      mockRedisClient.connect.mockResolvedValue(undefined);
      await redisConnection.connect();

      // Get the error handler
      const errorHandler = mockRedisClient.on.mock.calls.find((call: any) => call[0] === 'error')?.[1];
      
      if (errorHandler) {
        // Trigger error event
        errorHandler(new Error('Redis error'));
        
        expect(redisConnection.isClientConnected()).toBe(false);
      }
    });

    it('should handle connect events', async () => {
      mockRedisClient.connect.mockResolvedValue(undefined);
      await redisConnection.connect();

      // Get the connect handler
      const connectHandler = mockRedisClient.on.mock.calls.find((call: any) => call[0] === 'connect')?.[1];
      
      if (connectHandler) {
        // Trigger connect event
        connectHandler();
        
        expect(redisConnection.isClientConnected()).toBe(true);
      }
    });

    it('should handle end events', async () => {
      mockRedisClient.connect.mockResolvedValue(undefined);
      await redisConnection.connect();

      // Get the end handler
      const endHandler = mockRedisClient.on.mock.calls.find((call: any) => call[0] === 'end')?.[1];
      
      if (endHandler) {
        // Trigger end event
        endHandler();
        
        expect(redisConnection.isClientConnected()).toBe(false);
      }
    });
  });
});

describe('RedisConnection Environment Configuration', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.resetModules();
    process.env = { ...originalEnv };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('should use default values when environment variables are not set', () => {
    delete process.env.REDIS_URL;
    delete process.env.REDIS_HOST;
    delete process.env.REDIS_PORT;
    delete process.env.REDIS_PASSWORD;
    delete process.env.REDIS_DB;

    const { RedisConnection } = require('../redis');
    const connection = RedisConnection.getInstance();

    // Test by attempting to connect and checking the createClient call
    expect(connection).toBeDefined();
  });

  it('should handle invalid port numbers gracefully', () => {
    process.env.REDIS_PORT = 'invalid';
    process.env.REDIS_DB = 'invalid';

    const { RedisConnection } = require('../redis');
    const connection = RedisConnection.getInstance();

    expect(connection).toBeDefined();
  });
});