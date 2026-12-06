// The authorization server's state on Cloudflare: one Durable Object holds
// every key (registered clients, single-use codes, refresh tokens, agent
// registrations, rate-limit counters).
//
// A Durable Object runs its methods one at a time and its storage operations
// are transactional, so the atomic operations the Store contract needs
// (take, setIfAbsent, incr) are plain read-modify-write code here, with no
// race between two concurrent requests. Traffic is a few requests a minute
// at most, so a single instance is ample; it sleeps when idle.
//
// Expiry is lazy (an expired entry reads as absent and is deleted when seen),
// plus an alarm that sweeps expired rows so storage never grows unbounded.

import { DurableObject } from 'cloudflare:workers';

interface Entry {
  value: string; // JSON
  expires: number; // epoch ms
}

const SWEEP_INTERVAL_MS = 6 * 60 * 60 * 1000;

export class AuthStore extends DurableObject {
  private sql() {
    return this.ctx.storage.sql;
  }

  constructor(ctx: DurableObjectState, env: unknown) {
    super(ctx, env as never);
    ctx.blockConcurrencyWhile(async () => {
      this.sql().exec('CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL, expires INTEGER NOT NULL)');
      this.sql().exec('CREATE INDEX IF NOT EXISTS kv_expires ON kv (expires)');
      if ((await ctx.storage.getAlarm()) === null) await ctx.storage.setAlarm(Date.now() + SWEEP_INTERVAL_MS);
    });
  }

  private live(key: string): Entry | null {
    const row = this.sql().exec<{ value: string; expires: number }>('SELECT value, expires FROM kv WHERE key = ?', key).toArray()[0];
    if (!row) return null;
    if (row.expires <= Date.now()) {
      this.sql().exec('DELETE FROM kv WHERE key = ?', key);
      return null;
    }
    return row;
  }

  private write(key: string, value: string, expires: number) {
    this.sql().exec('INSERT OR REPLACE INTO kv (key, value, expires) VALUES (?, ?, ?)', key, value, expires);
  }

  async get(key: string): Promise<string | null> {
    return this.live(key)?.value ?? null;
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    this.write(key, value, Date.now() + ttlSeconds * 1000);
  }

  async take(key: string): Promise<string | null> {
    const entry = this.live(key);
    if (entry) this.sql().exec('DELETE FROM kv WHERE key = ?', key);
    return entry?.value ?? null;
  }

  async del(key: string): Promise<void> {
    this.sql().exec('DELETE FROM kv WHERE key = ?', key);
  }

  async setIfAbsent(key: string, value: string, ttlSeconds: number): Promise<boolean> {
    if (this.live(key)) return false;
    this.write(key, value, Date.now() + ttlSeconds * 1000);
    return true;
  }

  // Fixed window: the TTL starts on the first increment and is not extended.
  async incr(key: string, windowSeconds: number): Promise<number> {
    const entry = this.live(key);
    const count = (entry ? Number(JSON.parse(entry.value)) : 0) + 1;
    this.write(key, JSON.stringify(count), entry?.expires ?? Date.now() + windowSeconds * 1000);
    return count;
  }

  async decr(key: string): Promise<void> {
    const entry = this.live(key);
    if (entry) this.write(key, JSON.stringify(Number(JSON.parse(entry.value)) - 1), entry.expires);
  }

  async alarm(): Promise<void> {
    this.sql().exec('DELETE FROM kv WHERE expires <= ?', Date.now());
    await this.ctx.storage.setAlarm(Date.now() + SWEEP_INTERVAL_MS);
  }
}
