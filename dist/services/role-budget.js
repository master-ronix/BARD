/**
 * Reads the timer off `globalThis` rather than naming `setTimeout` directly: this package compiles without
 * `@types/node` (a module bundle must not depend on the host's type packages), and a bare `setTimeout` is
 * then an unresolved name. The cast is the narrowest one that expresses "the platform provides a timer".
 */
export const SYSTEM_CLOCK = {
    now: () => Date.now(),
    sleep: (ms) => new Promise((resolve) => {
        const timer = globalThis.setTimeout;
        timer(resolve, ms);
    }),
};
export class RoleBudget {
    clock;
    options;
    tokens;
    lastRefill;
    constructor(clock, options) {
        this.clock = clock;
        this.options = options;
        this.tokens = options.capacity;
        this.lastRefill = clock.now();
    }
    refill() {
        const now = this.clock.now();
        const elapsedSeconds = Math.max(0, now - this.lastRefill) / 1000;
        this.tokens = Math.min(this.options.capacity, this.tokens + elapsedSeconds * this.options.refillPerSecond);
        this.lastRefill = now;
    }
    /** Take one token, waiting only if the bucket is empty. Returns the milliseconds waited. */
    async take() {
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
    available() {
        this.refill();
        return this.tokens;
    }
}
//# sourceMappingURL=role-budget.js.map