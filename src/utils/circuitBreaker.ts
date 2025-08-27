import { logger } from './logger';

export enum CircuitBreakerState {
  CLOSED = 'CLOSED',
  OPEN = 'OPEN',
  HALF_OPEN = 'HALF_OPEN',
}

export interface CircuitBreakerOptions {
  failureThreshold: number;
  recoveryTimeout: number;
  monitoringPeriod: number;
  expectedErrors?: (error: any) => boolean;
}

export interface CircuitBreakerStats {
  state: CircuitBreakerState;
  failureCount: number;
  successCount: number;
  totalRequests: number;
  lastFailureTime?: Date;
  nextAttemptTime?: Date;
}

export class CircuitBreakerError extends Error {
  constructor(
    message: string,
    public state: CircuitBreakerState
  ) {
    super(message);
    this.name = 'CircuitBreakerError';
  }
}

export class CircuitBreaker {
  private state: CircuitBreakerState = CircuitBreakerState.CLOSED;
  private failureCount: number = 0;
  private successCount: number = 0;
  private totalRequests: number = 0;
  private lastFailureTime?: Date;
  private nextAttemptTime?: Date;
  private readonly options: CircuitBreakerOptions;
  private readonly name: string;

  constructor(name: string, options: Partial<CircuitBreakerOptions> = {}) {
    this.name = name;
    this.options = {
      failureThreshold: options.failureThreshold || 5,
      recoveryTimeout: options.recoveryTimeout || 60000, // 1 minute
      monitoringPeriod: options.monitoringPeriod || 300000, // 5 minutes
      expectedErrors: options.expectedErrors || (() => true),
    };

    logger.info(`Circuit breaker '${this.name}' initialized`, {
      failureThreshold: this.options.failureThreshold,
      recoveryTimeout: this.options.recoveryTimeout,
      monitoringPeriod: this.options.monitoringPeriod,
    });
  }

  /**
   * Execute a function with circuit breaker protection
   * @param fn Function to execute
   * @returns Promise with the result of the function
   */
  async execute<T>(fn: () => Promise<T>): Promise<T> {
    this.totalRequests++;

    // Check if circuit breaker should allow the request
    if (!this.canExecute()) {
      const error = new CircuitBreakerError(
        `Circuit breaker '${this.name}' is ${this.state}. Request rejected.`,
        this.state
      );
      logger.warn(`Circuit breaker '${this.name}' rejected request`, {
        state: this.state,
        failureCount: this.failureCount,
        nextAttemptTime: this.nextAttemptTime,
      });
      throw error;
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure(error);
      throw error;
    }
  }

  /**
   * Check if the circuit breaker allows execution
   */
  private canExecute(): boolean {
    const now = new Date();

    switch (this.state) {
      case CircuitBreakerState.CLOSED:
        return true;

      case CircuitBreakerState.OPEN:
        if (this.nextAttemptTime && now >= this.nextAttemptTime) {
          this.state = CircuitBreakerState.HALF_OPEN;
          logger.info(
            `Circuit breaker '${this.name}' transitioned to HALF_OPEN`
          );
          return true;
        }
        return false;

      case CircuitBreakerState.HALF_OPEN:
        return true;

      default:
        return false;
    }
  }

  /**
   * Handle successful execution
   */
  private onSuccess(): void {
    this.successCount++;

    if (this.state === CircuitBreakerState.HALF_OPEN) {
      this.reset();
      logger.info(
        `Circuit breaker '${this.name}' recovered and transitioned to CLOSED`
      );
    }

    // Reset failure count if we're in a monitoring period and have enough successes
    if (this.state === CircuitBreakerState.CLOSED && this.failureCount > 0) {
      const timeSinceLastFailure = this.lastFailureTime
        ? Date.now() - this.lastFailureTime.getTime()
        : Infinity;

      if (timeSinceLastFailure > this.options.monitoringPeriod) {
        this.failureCount = 0;
        logger.debug(
          `Circuit breaker '${this.name}' reset failure count after monitoring period`
        );
      }
    }
  }

  /**
   * Handle failed execution
   */
  private onFailure(error: any): void {
    // Only count expected errors towards circuit breaker failure threshold
    if (!this.options.expectedErrors!(error)) {
      return;
    }

    this.failureCount++;
    this.lastFailureTime = new Date();

    logger.warn(`Circuit breaker '${this.name}' recorded failure`, {
      failureCount: this.failureCount,
      threshold: this.options.failureThreshold,
      error: error.message,
    });

    if (this.state === CircuitBreakerState.HALF_OPEN) {
      this.trip();
      logger.warn(
        `Circuit breaker '${this.name}' failed in HALF_OPEN state, returning to OPEN`
      );
    } else if (this.failureCount >= this.options.failureThreshold) {
      this.trip();
      logger.error(
        `Circuit breaker '${this.name}' tripped due to failure threshold exceeded`
      );
    }
  }

  /**
   * Trip the circuit breaker (transition to OPEN state)
   */
  private trip(): void {
    this.state = CircuitBreakerState.OPEN;
    this.nextAttemptTime = new Date(Date.now() + this.options.recoveryTimeout);

    logger.error(`Circuit breaker '${this.name}' is now OPEN`, {
      failureCount: this.failureCount,
      nextAttemptTime: this.nextAttemptTime,
    });
  }

  /**
   * Reset the circuit breaker to CLOSED state
   */
  private reset(): void {
    this.state = CircuitBreakerState.CLOSED;
    this.failureCount = 0;
    this.nextAttemptTime = undefined;
  }

  /**
   * Manually reset the circuit breaker
   */
  public manualReset(): void {
    logger.info(`Circuit breaker '${this.name}' manually reset`);
    this.reset();
  }

  /**
   * Get current circuit breaker statistics
   */
  public getStats(): CircuitBreakerStats {
    return {
      state: this.state,
      failureCount: this.failureCount,
      successCount: this.successCount,
      totalRequests: this.totalRequests,
      lastFailureTime: this.lastFailureTime,
      nextAttemptTime: this.nextAttemptTime,
    };
  }

  /**
   * Get current state
   */
  public getState(): CircuitBreakerState {
    return this.state;
  }

  /**
   * Check if circuit breaker is healthy (CLOSED state)
   */
  public isHealthy(): boolean {
    return this.state === CircuitBreakerState.CLOSED;
  }
}
