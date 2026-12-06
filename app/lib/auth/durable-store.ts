// Store adapter for the AuthStore Durable Object (worker/auth-store.ts), used
// when the app runs on Cloudflare Workers. Only the class's type is imported:
// the class itself lives outside the Next.js module graph, because
// `cloudflare:workers` does not resolve under `next build` or `next start`.

import type { AuthStore } from '@/worker/auth-store';
import type { Store } from './runtime';

// The Store the rest of the app uses, backed by the AuthStore instance over
// Workers RPC. Values cross the RPC boundary as JSON text, so they read back
// exactly as the in-memory store returns them.
export class DurableObjectStore implements Store {
  constructor(private readonly stub: DurableObjectStub<AuthStore>) {}

  private static parse<T>(raw: string | null): T | null {
    return raw === null ? null : (JSON.parse(raw) as T);
  }

  async get<T>(key: string) {
    return DurableObjectStore.parse<T>(await this.stub.get(key));
  }
  async set(key: string, value: unknown, ttlSeconds: number) {
    await this.stub.set(key, JSON.stringify(value), ttlSeconds);
  }
  async take<T>(key: string) {
    return DurableObjectStore.parse<T>(await this.stub.take(key));
  }
  async del(key: string) {
    await this.stub.del(key);
  }
  setIfAbsent(key: string, value: unknown, ttlSeconds: number) {
    return this.stub.setIfAbsent(key, JSON.stringify(value), ttlSeconds);
  }
  incr(key: string, windowSeconds: number) {
    return this.stub.incr(key, windowSeconds);
  }
  async decr(key: string) {
    await this.stub.decr(key);
  }
}
