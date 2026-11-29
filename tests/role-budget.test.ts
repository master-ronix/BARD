import { describe, expect, test } from 'vitest';
import { RoleBudget, type Clock } from '../src/services/role-budget.js';

class FakeClock implements Clock {
  private t = 0;
  public waited: number[] = [];
  now(): number { return this.t; }
  async sleep(ms: number): Promise<void> { this.waited.push(ms); this.t += ms; }
  advance(ms: number): void { this.t += ms; }
}

describe('RoleBudget', () => {
  test('spends its capacity without waiting', async () => {
    const clock = new FakeClock();
    const budget = new RoleBudget(clock, { capacity: 3, refillPerSecond: 1 });
    expect(await budget.take()).toBe(0);
    expect(await budget.take()).toBe(0);
    expect(await budget.take()).toBe(0);
    expect(clock.waited).toEqual([]);
  });

  test('waits only when the bucket is empty, and only as long as it must', async () => {
    const clock = new FakeClock();
    const budget = new RoleBudget(clock, { capacity: 1, refillPerSecond: 1 });
    await budget.take();
    const waited = await budget.take();
    expect(waited).toBeGreaterThan(0);
    expect(waited).toBeLessThanOrEqual(1000);
  });

  test('refills over time and never exceeds capacity', () => {
    const clock = new FakeClock();
    const budget = new RoleBudget(clock, { capacity: 2, refillPerSecond: 1 });
    expect(budget.available()).toBe(2);
    clock.advance(10_000);
    expect(budget.available()).toBe(2);
  });
});
