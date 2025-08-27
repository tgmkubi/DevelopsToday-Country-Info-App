import { CircuitBreaker, CircuitBreakerState, CircuitBreakerError } from '../circuitBreaker';
import { logger } from '../logger';

// Mock logger
jest.mock('../logger', () => ({
  logger: {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  },
}));

describe('CircuitBreaker', () => {
  let circuitBreaker: CircuitBreaker;
  let mockFunction: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockFunction = jest.fn();
    circuitBreaker = new CircuitBreaker('test-service', {
      failureThreshold: 3,
      recoveryTimeout: 1000, // 1 second for testing
      monitoringPeriod: 5000, // 5 seconds for testing
    });
  });

  describe('Initialization', () => {
    it('should initialize in CLOSED state', () => {
      expect(circuitBreaker.getState()).toBe(CircuitBreakerState.CLOSED);
      expect(circuitBreaker.isHealthy()).toBe(true);
    });

    it('should log initialization', () => {
      expect(logger.info).toHaveBeenCalledWith(
        "Circuit breaker 'test-service' initialized",
        expect.objectContaining({
          failureThreshold: 3,
          recoveryTimeout: 1000,
          monitoringPeriod: 5000,
        })
      );
    });
  });

  describe('CLOSED State Behavior', () => {
    it('should allow execution when CLOSED', async () => {
      mockFunction.mockResolvedValue('success');

      const result = await circuitBreaker.execute(mockFunction);

      expect(result).toBe('success');
      expect(mockFunction).toHaveBeenCalledTimes(1);
      expect(circuitBreaker.getState()).toBe(CircuitBreakerState.CLOSED);
    });

    it('should count failures but remain CLOSED below threshold', async () => {
      mockFunction.mockRejectedValue(new Error('API Error'));

      // Fail twice (below threshold of 3)
      await expect(circuitBreaker.execute(mockFunction)).rejects.toThrow('API Error');
      await expect(circuitBreaker.execute(mockFunction)).rejects.toThrow('API Error');

      expect(circuitBreaker.getState()).toBe(CircuitBreakerState.CLOSED);
      expect(circuitBreaker.getStats().failureCount).toBe(2);
    });

    it('should trip to OPEN when failure threshold is reached', async () => {
      mockFunction.mockRejectedValue(new Error('API Error'));

      // Fail 3 times (meets threshold)
      await expect(circuitBreaker.execute(mockFunction)).rejects.toThrow('API Error');
      await expect(circuitBreaker.execute(mockFunction)).rejects.toThrow('API Error');
      await expect(circuitBreaker.execute(mockFunction)).rejects.toThrow('API Error');

      expect(circuitBreaker.getState()).toBe(CircuitBreakerState.OPEN);
      expect(logger.error).toHaveBeenCalledWith(
        "Circuit breaker 'test-service' tripped due to failure threshold exceeded"
      );
    });
  });

  describe('OPEN State Behavior', () => {
    beforeEach(async () => {
      // Trip the circuit breaker
      mockFunction.mockRejectedValue(new Error('API Error'));
      for (let i = 0; i < 3; i++) {
        await expect(circuitBreaker.execute(mockFunction)).rejects.toThrow('API Error');
      }
      expect(circuitBreaker.getState()).toBe(CircuitBreakerState.OPEN);
      jest.clearAllMocks();
    });

    it('should reject requests immediately when OPEN', async () => {
      mockFunction.mockResolvedValue('success');

      await expect(circuitBreaker.execute(mockFunction)).rejects.toThrow(CircuitBreakerError);
      await expect(circuitBreaker.execute(mockFunction)).rejects.toThrow(
        "Circuit breaker 'test-service' is OPEN. Request rejected."
      );

      expect(mockFunction).not.toHaveBeenCalled();
      expect(logger.warn).toHaveBeenCalledWith(
        "Circuit breaker 'test-service' rejected request",
        expect.objectContaining({
          state: CircuitBreakerState.OPEN,
        })
      );
    });

    it('should transition to HALF_OPEN after recovery timeout', async () => {
      mockFunction.mockResolvedValue('success');

      // Wait for recovery timeout
      await new Promise(resolve => setTimeout(resolve, 1100));

      const result = await circuitBreaker.execute(mockFunction);

      expect(result).toBe('success');
      expect(circuitBreaker.getState()).toBe(CircuitBreakerState.CLOSED);
      expect(logger.info).toHaveBeenCalledWith(
        "Circuit breaker 'test-service' transitioned to HALF_OPEN"
      );
    });
  });

  describe('HALF_OPEN State Behavior', () => {
    beforeEach(async () => {
      // Trip the circuit breaker and wait for recovery
      mockFunction.mockRejectedValue(new Error('API Error'));
      for (let i = 0; i < 3; i++) {
        await expect(circuitBreaker.execute(mockFunction)).rejects.toThrow('API Error');
      }
      
      // Wait for recovery timeout to transition to HALF_OPEN
      await new Promise(resolve => setTimeout(resolve, 1100));
      jest.clearAllMocks();
    });

    it('should transition to CLOSED on successful execution', async () => {
      mockFunction.mockResolvedValue('success');

      const result = await circuitBreaker.execute(mockFunction);

      expect(result).toBe('success');
      expect(circuitBreaker.getState()).toBe(CircuitBreakerState.CLOSED);
      expect(logger.info).toHaveBeenCalledWith(
        "Circuit breaker 'test-service' recovered and transitioned to CLOSED"
      );
    });

    it('should return to OPEN on failure', async () => {
      mockFunction.mockRejectedValue(new Error('API Error'));

      await expect(circuitBreaker.execute(mockFunction)).rejects.toThrow('API Error');

      expect(circuitBreaker.getState()).toBe(CircuitBreakerState.OPEN);
      expect(logger.warn).toHaveBeenCalledWith(
        "Circuit breaker 'test-service' failed in HALF_OPEN state, returning to OPEN"
      );
    });
  });

  describe('Expected Errors Filter', () => {
    it('should only count expected errors towards failure threshold', async () => {
      const mockFilteredFunction = jest.fn();
      // Use a unique name to avoid any potential conflicts
      const uniqueName = `filtered-service-${Date.now()}`;
      const circuitBreakerWithFilter = new CircuitBreaker(uniqueName, {
        failureThreshold: 3,
        expectedErrors: (error) => error.message.includes('EXPECTED'),
      });

      // Verify initial state
      expect(circuitBreakerWithFilter.getState()).toBe(CircuitBreakerState.CLOSED);
      expect(circuitBreakerWithFilter.getStats().failureCount).toBe(0);

      // These errors should not count towards threshold
      mockFilteredFunction.mockRejectedValue(new Error('IGNORE Error'));
      
      // Execute unexpected errors - should not trip circuit breaker
      await expect(circuitBreakerWithFilter.execute(mockFilteredFunction)).rejects.toThrow('IGNORE Error');
      expect(circuitBreakerWithFilter.getState()).toBe(CircuitBreakerState.CLOSED);
      expect(circuitBreakerWithFilter.getStats().failureCount).toBe(0);

      await expect(circuitBreakerWithFilter.execute(mockFilteredFunction)).rejects.toThrow('IGNORE Error');
      expect(circuitBreakerWithFilter.getState()).toBe(CircuitBreakerState.CLOSED);
      expect(circuitBreakerWithFilter.getStats().failureCount).toBe(0);

      // These errors should count towards threshold
      mockFilteredFunction.mockRejectedValue(new Error('EXPECTED Error'));
      
      // First expected error
      await expect(circuitBreakerWithFilter.execute(mockFilteredFunction)).rejects.toThrow('EXPECTED Error');
      expect(circuitBreakerWithFilter.getState()).toBe(CircuitBreakerState.CLOSED);
      expect(circuitBreakerWithFilter.getStats().failureCount).toBe(1);
      
      // Second expected error
      await expect(circuitBreakerWithFilter.execute(mockFilteredFunction)).rejects.toThrow('EXPECTED Error');
      expect(circuitBreakerWithFilter.getState()).toBe(CircuitBreakerState.CLOSED);
      expect(circuitBreakerWithFilter.getStats().failureCount).toBe(2);
      
      // Third expected error - should trip circuit breaker
      await expect(circuitBreakerWithFilter.execute(mockFilteredFunction)).rejects.toThrow('EXPECTED Error');
      expect(circuitBreakerWithFilter.getState()).toBe(CircuitBreakerState.OPEN);
    });
  });

  describe('Manual Reset', () => {
    it('should allow manual reset from any state', async () => {
      // Trip the circuit breaker
      mockFunction.mockRejectedValue(new Error('API Error'));
      for (let i = 0; i < 3; i++) {
        await expect(circuitBreaker.execute(mockFunction)).rejects.toThrow('API Error');
      }
      expect(circuitBreaker.getState()).toBe(CircuitBreakerState.OPEN);

      // Manual reset
      circuitBreaker.manualReset();

      expect(circuitBreaker.getState()).toBe(CircuitBreakerState.CLOSED);
      expect(circuitBreaker.getStats().failureCount).toBe(0);
      expect(logger.info).toHaveBeenCalledWith(
        "Circuit breaker 'test-service' manually reset"
      );
    });
  });

  describe('Statistics', () => {
    it('should track statistics correctly', async () => {
      mockFunction.mockResolvedValueOnce('success1');
      mockFunction.mockRejectedValueOnce(new Error('error1'));
      mockFunction.mockResolvedValueOnce('success2');

      await circuitBreaker.execute(mockFunction);
      await expect(circuitBreaker.execute(mockFunction)).rejects.toThrow('error1');
      await circuitBreaker.execute(mockFunction);

      const stats = circuitBreaker.getStats();
      expect(stats.totalRequests).toBe(3);
      expect(stats.successCount).toBe(2);
      expect(stats.failureCount).toBe(1);
      expect(stats.state).toBe(CircuitBreakerState.CLOSED);
      expect(stats.lastFailureTime).toBeInstanceOf(Date);
    });
  });

  describe('Monitoring Period Reset', () => {
    it('should reset failure count after monitoring period', async () => {
      const shortMonitoringCircuitBreaker = new CircuitBreaker('short-monitoring', {
        failureThreshold: 3,
        monitoringPeriod: 100, // 100ms for testing
      });

      // Cause some failures
      mockFunction.mockRejectedValue(new Error('API Error'));
      await expect(shortMonitoringCircuitBreaker.execute(mockFunction)).rejects.toThrow('API Error');
      await expect(shortMonitoringCircuitBreaker.execute(mockFunction)).rejects.toThrow('API Error');

      expect(shortMonitoringCircuitBreaker.getStats().failureCount).toBe(2);

      // Wait for monitoring period to pass
      await new Promise(resolve => setTimeout(resolve, 150));

      // Success should reset failure count
      mockFunction.mockResolvedValue('success');
      await shortMonitoringCircuitBreaker.execute(mockFunction);

      expect(shortMonitoringCircuitBreaker.getStats().failureCount).toBe(0);
    });
  });
});