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
export declare const SYSTEM_CLOCK: Clock;
export interface BudgetOptions {
    /** Requests allowed to accumulate. */
    readonly capacity: number;
    /** Requests restored per second. */
    readonly refillPerSecond: number;
}
export declare class RoleBudget {
    private readonly clock;
    private readonly options;
    private tokens;
    private lastRefill;
    constructor(clock: Clock, options: BudgetOptions);
    private refill;
    /** Take one token, waiting only if the bucket is empty. Returns the milliseconds waited. */
    take(): Promise<number>;
    /** Tokens available right now, after refill. */
    available(): number;
}
