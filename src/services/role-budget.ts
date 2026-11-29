/**
 * A rate budget, instead of a sleep.
 *
 * The original paced itself with fixed `await asyncio.sleep(0.5)` per removal and `0.3` per member — no
 * idea of what Discord allows, and a startup that took ~23 minutes for a 500-member guild. Discord's
 * per-guild role-update bucket is roughly 1/second sustained, so the budget here is a token bucket that
 * spends from that allowance and waits only when it is actually empty.
 *
 * Time is injected so the behaviour is testable without a real clock.
 */
export interface Clock {
  now(): number;
  sleep(ms: number): Promise<void>;
}

/**
 * Reads the timer off `globalThis` rather than naming `setTimeout` directly: this package compiles without
 * `@types/node` (a module bundle must not depend on the host's type packages), and a bare `setTimeout` is
 * then an unresolved name. The cast is the narrowest one that expresses "the platform provides a timer".
 */
export const SYSTEM_CLOCK: Clock = {
  now: () => Date.now(),
  sleep: (ms) =>
    new Promise<void>((resolve) => {
      const timer = (
        globalThis as unknown as { setTimeout: (fn: () => void, delay: number) => unknown }
      ).setTimeout;
      timer(resolve, ms);
    }),
};

export interface BudgetOptions {
  /** Requests allowed to accumulate. */
  readonly capacity: number;
  /** Requests restored per second. */
  readonly refillPerSecond: number;
}

export class RoleBudget {
  private tokens: number;
  private lastRefill: number;

  constructor(
    private readonly clock: Clock,
    private readonly options: BudgetOptions,
  ) {
    this.tokens = options.capacity;
    this.lastRefill = clock.now();
  }

  private refill(): void {
    const now = this.clock.now();
    const elapsedSeconds = Math.max(0, now - this.lastRefill) / 1000;
    this.tokens = Math.min(
      this.options.capacity,
      this.tokens + elapsedSeconds * this.options.refillPerSecond,
    );
    this.lastRefill = now;
  }

  /** Take one token, waiting only if the bucket is empty. Returns the milliseconds waited. */
  async take(): Promise<number> {
    this.refill();
    if (this.tokens >= 1) {
      this.tokens -= 1;
      return 0;
    }
    const deficit = 1 - this.tokens;
    const waitMs = Math.ceil((deficit / this.options.refillPerSecond) * 1000);
    await this.clock.sleep(waitMs);
    this.refill();
    this.tokens = Math.max(0, this.tokens - 1);
    return waitMs;
  }

  /** Tokens available right now, after refill. */
  available(): number {
    this.refill();
    return this.tokens;
  }
}
