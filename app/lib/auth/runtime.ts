// Secrets and state for the authorization server, resolved once per process.
//
// A deployment must have every dependency configured; a missing one fails
// closed (AuthNotConfiguredError, answered as 503) instead of silently
// weakening auth. Only an explicit opt-in (see requiresProductionConfig)
// generates the signing keys per process and keeps state in memory, so local
// runs and the e2e suite exercise the flows end to end without credentials.

import { calculateJwkThumbprint, exportJWK, generateKeyPair, importJWK, importPKCS8, type CryptoKey, type JWK } from 'jose';
import { cloudflareEnv } from '../cloudflare';
import { DurableObjectStore } from './durable-store';

export class AuthNotConfiguredError extends Error {}

// True unless this process opted into ephemeral auth: `AUTH_EPHEMERAL=1`
// (local `next start`, the e2e suite, `.dev.vars` for `wrangler dev`) or
// `next dev`. Fail closed is the default, so a deployment that loses a
// variable answers 503 rather than minting keys nobody can verify later.
export function requiresProductionConfig(): boolean {
  return process.env.AUTH_EPHEMERAL !== '1' && process.env.NODE_ENV !== 'development';
}

export interface SigningKey {
  privateKey: CryptoKey;
  publicKey: CryptoKey;
  publicJwk: JWK; // kty, crv, x plus kid, alg, use; never `d`
  kid: string; // RFC 7638 SHA-256 JWK thumbprint
}

const PEM_BLOCK = /-----BEGIN PRIVATE KEY-----([\s\S]*?)-----END PRIVATE KEY-----/;

// A PKCS#8 PEM rebuilt from however the value was pasted into an env var UI:
// surrounding quotes or whitespace, `\n` escapes, flattened or CRLF line
// breaks, a stray shell prompt line, or the base64 body alone. The first
// PEM block wins. Returns null when there is no key material at all.
export function normalizePkcs8(raw: string): string | null {
  const text = raw.replace(/\\n/g, '\n');
  const block = PEM_BLOCK.exec(text);
  const body = (block ? block[1] : text).replace(/[^A-Za-z0-9+/=]/g, '');
  if (!body) return null;
  return `-----BEGIN PRIVATE KEY-----\n${body.match(/.{1,64}/g)!.join('\n')}\n-----END PRIVATE KEY-----\n`;
}

// Ed25519 private key as PKCS#8 PEM in `envName`. An unusable value is a
// configuration error (503 with the reason logged), never a bare 500.
async function loadEd25519(envName: string): Promise<SigningKey> {
  const raw = process.env[envName];
  let privateKey: CryptoKey;
  if (raw) {
    const pem = normalizePkcs8(raw);
    try {
      if (!pem) throw new Error('no key material');
      privateKey = await importPKCS8(pem, 'EdDSA', { extractable: true });
    } catch (error) {
      throw new AuthNotConfiguredError(`${envName} is not a valid Ed25519 private key in PKCS#8 PEM form (${error instanceof Error ? error.message : String(error)})`);
    }
  } else if (requiresProductionConfig()) throw new AuthNotConfiguredError(`${envName} is not set`);
  else ({ privateKey } = await generateKeyPair('EdDSA', { crv: 'Ed25519', extractable: true }));

  // Copy only the public members, so the private scalar `d` can never be
  // published by mistake.
  const full = await exportJWK(privateKey);
  if (full.kty !== 'OKP' || full.crv !== 'Ed25519' || !full.x) throw new AuthNotConfiguredError(`${envName} is not an Ed25519 key`);
  const base: JWK = { kty: full.kty, crv: full.crv, x: full.x };
  const kid = await calculateJwkThumbprint(base, 'sha256');
  const publicKey = (await importJWK({ ...base, alg: 'EdDSA' }, 'EdDSA')) as CryptoKey;
  return { privateKey, publicKey, kid, publicJwk: { ...base, kid, alg: 'EdDSA', use: 'sig' } };
}

// Process-wide state. Next.js bundles pages and route handlers into separate
// module graphs, so a plain module-level singleton would exist once per graph:
// the consent page and the token endpoint would see different ephemeral keys
// and different in-memory stores. Keeping them on globalThis makes them one.
const shared = globalThis as typeof globalThis & {
  __agentAuthKeys?: Map<string, Promise<SigningKey>>;
  __agentAuthMemoryStore?: Store;
};
const keyCache = (shared.__agentAuthKeys ??= new Map<string, Promise<SigningKey>>());

function cachedKey(envName: string): Promise<SigningKey> {
  let key = keyCache.get(envName);
  if (!key) {
    key = loadEd25519(envName);
    // A failed load must not be cached forever; retry on the next request.
    key.catch(() => keyCache.delete(envName));
    keyCache.set(envName, key);
  }
  return key;
}

// Signs access tokens, identity assertions, and consent requests.
export const authSigningKey = () => cachedKey('AUTH_SIGNING_KEY');
// Signs this site's outbound bot requests (Web Bot Auth).
export const botSigningKey = () => cachedKey('WEB_BOT_AUTH_KEY');

// ---------------------------------------------------------------------------
// State: registered clients, single-use codes, refresh tokens, agent
// registrations, and rate-limit counters. Values are JSON; every key has a TTL.

export interface Store {
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown, ttlSeconds: number): Promise<void>;
  // Atomic read-and-delete, for single-use secrets (authorization codes,
  // refresh tokens): two concurrent redemptions cannot both succeed.
  take<T>(key: string): Promise<T | null>;
  del(key: string): Promise<void>;
  // Set only if the key does not exist; true when this call set it. Used to
  // make one-time artifacts (consent requests) single use.
  setIfAbsent(key: string, value: unknown, ttlSeconds: number): Promise<boolean>;
  // Increment a fixed-window counter, starting its TTL on first use.
  incr(key: string, windowSeconds: number): Promise<number>;
  // Undo one increment (a refund when the counted action did not happen).
  decr(key: string): Promise<void>;
}

class MemoryStore implements Store {
  private readonly data = new Map<string, { value: string; expires: number }>();
  private live(key: string) {
    const entry = this.data.get(key);
    if (entry && entry.expires <= Date.now()) this.data.delete(key);
    return this.data.get(key);
  }
  async get<T>(key: string) {
    const entry = this.live(key);
    return entry ? (JSON.parse(entry.value) as T) : null;
  }
  async set(key: string, value: unknown, ttlSeconds: number) {
    this.data.set(key, { value: JSON.stringify(value), expires: Date.now() + ttlSeconds * 1000 });
  }
  async take<T>(key: string) {
    const entry = this.live(key);
    const value = entry ? (JSON.parse(entry.value) as T) : null;
    this.data.delete(key);
    return value;
  }
  async del(key: string) {
    this.data.delete(key);
  }
  async setIfAbsent(key: string, value: unknown, ttlSeconds: number) {
    if (this.live(key)) return false;
    this.data.set(key, { value: JSON.stringify(value), expires: Date.now() + ttlSeconds * 1000 });
    return true;
  }
  async incr(key: string, windowSeconds: number) {
    const entry = this.live(key);
    const count = (entry ? Number(JSON.parse(entry.value)) : 0) + 1;
    this.data.set(key, { value: JSON.stringify(count), expires: entry?.expires ?? Date.now() + windowSeconds * 1000 });
    return count;
  }
  async decr(key: string) {
    const entry = this.live(key);
    if (entry) this.data.set(key, { ...entry, value: JSON.stringify(Number(JSON.parse(entry.value)) - 1) });
  }
}

// The AuthStore Durable Object on Cloudflare Workers. A stub is cheap and is
// made per call rather than cached, because Workers I/O objects must not be
// shared across requests. Off Workers, with ephemeral auth opted into, an
// in-memory store shared by the whole process.
const AUTH_STORE_INSTANCE = 'auth';

export function authStore(): Store {
  const namespace = cloudflareEnv()?.AUTH_STORE;
  if (namespace) return new DurableObjectStore(namespace.get(namespace.idFromName(AUTH_STORE_INSTANCE)));
  if (requiresProductionConfig()) throw new AuthNotConfiguredError('State is not configured: the AUTH_STORE Durable Object binding is missing');
  return (shared.__agentAuthMemoryStore ??= new MemoryStore());
}
