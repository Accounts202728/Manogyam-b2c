import crypto from 'crypto';
import net from 'net';
import type { Request } from 'express';
import type { Pool } from 'pg';

export interface RateLimitPolicy {
  windowMs: number;
  maxAttempts: number;
  blockDurationMs: number;
}

export interface RateLimitCheckResult {
  allowed: boolean;
  retryAfterSeconds: number;
  remaining: number;
}

export interface RateLimitStore {
  consume(
    bucketKey: string,
    policy: RateLimitPolicy,
    nowMs?: number
  ): Promise<RateLimitCheckResult>;
  reset(bucketKey: string): Promise<void>;
  size(): Promise<number>;
}

export interface TrustedProxyEnv {
  TRUSTED_PROXY_HOPS?: string;
  K_SERVICE?: string;
}

function normalizeIp(raw: string | undefined | null): string | null {
  if (!raw) return null;
  let cleaned = raw.trim();
  // Strip IPv4-mapped IPv6 prefix
  if (cleaned.startsWith('::ffff:')) {
    cleaned = cleaned.slice(7);
  }
  // Strip zone index if present
  const pct = cleaned.indexOf('%');
  if (pct !== -1) cleaned = cleaned.slice(0, pct);
  if (net.isIP(cleaned) !== 0) return cleaned;
  return null;
}

/**
 * Resolves the trusted proxy hop count.
 * Defaults to 0 (do NOT trust client-supplied X-Forwarded-For headers!) unless
 * TRUSTED_PROXY_HOPS is explicitly set (0..5), or running inside a managed
 * Cloud Run container (K_SERVICE) where 1 trusted ingress hop exists.
 */
export function resolveTrustedProxyHops(env: TrustedProxyEnv = process.env): number {
  const raw = env.TRUSTED_PROXY_HOPS?.trim();
  if (raw !== undefined && raw !== '') {
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 5) {
      throw new Error(
        `Invalid TRUSTED_PROXY_HOPS "${raw}". Must be an integer between 0 and 5.`
      );
    }
    return parsed;
  }
  if (env.K_SERVICE?.trim()) {
    return 1;
  }
  return 0;
}

/**
 * Extracts the client source IP safely without allowing untrusted X-Forwarded-For spoofing.
 * - When trustedProxyHops === 0: strictly uses socket.remoteAddress (ignores X-Forwarded-For).
 * - When trustedProxyHops > 0: reads from the RIGHTMOST trusted hop of X-Forwarded-For
 *   (appended by the trusted reverse proxy), never the spoofable leftmost client value.
 */
export function resolveTrustedClientIp(
  req: Pick<Request, 'headers' | 'socket'>,
  trustedProxyHops = resolveTrustedProxyHops()
): string {
  const socketIp = normalizeIp(req.socket?.remoteAddress) ?? 'unknown';
  if (trustedProxyHops <= 0) {
    return socketIp;
  }

  const rawHeader = req.headers['x-forwarded-for'];
  const headerStr = Array.isArray(rawHeader) ? rawHeader.join(',') : rawHeader;
  if (!headerStr || typeof headerStr !== 'string') {
    return socketIp;
  }

  const parts = headerStr
    .split(',')
    .map((p) => normalizeIp(p))
    .filter((ip): ip is string => Boolean(ip));

  if (parts.length === 0) {
    return socketIp;
  }

  // Take the IP immediately preceding the trusted proxy hops from the right
  const targetIdx = Math.max(0, parts.length - trustedProxyHops);
  return parts[targetIdx] ?? socketIp;
}

export function hashRateLimitKey(scope: string, rawKey: string): string {
  const digest = crypto
    .createHash('sha256')
    .update(`${scope}:${rawKey.trim().toLowerCase()}`)
    .digest('hex')
    .slice(0, 40);
  return `${scope}:${digest}`;
}

interface MemoryBucket {
  count: number;
  windowStartedAt: number;
  blockedUntil: number;
  updatedAt: number;
}

/**
 * Bounded in-memory rate-limit store with deterministic LRU/oldest eviction
 * so random IP/email floods cannot exhaust process memory.
 */
export class BoundedMemoryRateLimitStore implements RateLimitStore {
  private readonly buckets = new Map<string, MemoryBucket>();
  private readonly maxBuckets: number;

  constructor(maxBuckets = 5000) {
    this.maxBuckets = Math.max(50, maxBuckets);
  }

  private pruneIfNeeded(nowMs: number, maxWindowMs: number): void {
    if (this.buckets.size < this.maxBuckets) return;

    // First evict expired entries
    for (const [key, b] of this.buckets.entries()) {
      const expiredWindow = nowMs - b.windowStartedAt > maxWindowMs;
      const expiredBlock = b.blockedUntil <= nowMs;
      if (expiredWindow && expiredBlock) {
        this.buckets.delete(key);
      }
    }

    // If still at capacity, evict oldest entries (Map preserves insertion/refresh order)
    while (this.buckets.size >= this.maxBuckets) {
      const oldestKey = this.buckets.keys().next().value;
      if (oldestKey === undefined) break;
      this.buckets.delete(oldestKey);
    }
  }

  async consume(
    bucketKey: string,
    policy: RateLimitPolicy,
    nowMs = Date.now()
  ): Promise<RateLimitCheckResult> {
    const existing = this.buckets.get(bucketKey);

    if (existing && existing.blockedUntil > nowMs) {
      existing.updatedAt = nowMs;
      return {
        allowed: false,
        retryAfterSeconds: Math.max(
          1,
          Math.ceil((existing.blockedUntil - nowMs) / 1000)
        ),
        remaining: 0,
      };
    }

    let count = 1;
    let windowStartedAt = nowMs;
    if (existing && nowMs - existing.windowStartedAt < policy.windowMs) {
      count = existing.count + 1;
      windowStartedAt = existing.windowStartedAt;
    } else if (!existing) {
      this.pruneIfNeeded(nowMs, policy.windowMs);
    }

    // Refresh insertion order for bounded LRU eviction
    this.buckets.delete(bucketKey);

    if (count > policy.maxAttempts) {
      const blockedUntil = nowMs + policy.blockDurationMs;
      this.buckets.set(bucketKey, {
        count,
        windowStartedAt,
        blockedUntil,
        updatedAt: nowMs,
      });
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil(policy.blockDurationMs / 1000)),
        remaining: 0,
      };
    }

    this.buckets.set(bucketKey, {
      count,
      windowStartedAt,
      blockedUntil: 0,
      updatedAt: nowMs,
    });
    return {
      allowed: true,
      retryAfterSeconds: 0,
      remaining: Math.max(0, policy.maxAttempts - count),
    };
  }

  async reset(bucketKey: string): Promise<void> {
    this.buckets.delete(bucketKey);
  }

  async size(): Promise<number> {
    return this.buckets.size;
  }
}

/**
 * Durable PostgreSQL-backed bounded rate-limit store using auth_rate_limits table.
 * Survives server restarts and trims stale rows automatically to stay bounded.
 */
export class PostgresRateLimitStore implements RateLimitStore {
  private opsSinceSweep = 0;

  constructor(
    private readonly pool: Pool,
    private readonly maxBuckets = 25000
  ) {}

  async consume(
    bucketKey: string,
    policy: RateLimitPolicy,
    nowMs = Date.now()
  ): Promise<RateLimitCheckResult> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const nowIso = new Date(nowMs).toISOString();
      const res = await client.query(
        'SELECT attempt_count, window_started_at, blocked_until FROM auth_rate_limits WHERE bucket_key = $1 FOR UPDATE',
        [bucketKey]
      );
      const row = res.rows[0];
      const blockedUntilMs = row?.blocked_until
        ? new Date(row.blocked_until).getTime()
        : 0;

      if (row && blockedUntilMs > nowMs) {
        await client.query(
          'UPDATE auth_rate_limits SET updated_at = $2 WHERE bucket_key = $1',
          [bucketKey, nowIso]
        );
        await client.query('COMMIT');
        return {
          allowed: false,
          retryAfterSeconds: Math.max(1, Math.ceil((blockedUntilMs - nowMs) / 1000)),
          remaining: 0,
        };
      }

      const prevWindowMs = row?.window_started_at
        ? new Date(row.window_started_at).getTime()
        : 0;
      const withinWindow = Boolean(row) && nowMs - prevWindowMs < policy.windowMs;
      const nextCount = withinWindow ? Number(row.attempt_count) + 1 : 1;
      const nextWindowStartIso = withinWindow
        ? new Date(prevWindowMs).toISOString()
        : nowIso;
      const isExceeded = nextCount > policy.maxAttempts;
      const nextBlockedUntilIso = isExceeded
        ? new Date(nowMs + policy.blockDurationMs).toISOString()
        : null;

      await client.query(
        `INSERT INTO auth_rate_limits (bucket_key, attempt_count, window_started_at, blocked_until, updated_at)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (bucket_key) DO UPDATE
           SET attempt_count = EXCLUDED.attempt_count,
               window_started_at = EXCLUDED.window_started_at,
               blocked_until = EXCLUDED.blocked_until,
               updated_at = EXCLUDED.updated_at`,
        [bucketKey, nextCount, nextWindowStartIso, nextBlockedUntilIso, nowIso]
      );

      this.opsSinceSweep += 1;
      if (this.opsSinceSweep >= 100) {
        this.opsSinceSweep = 0;
        const staleCutoff = new Date(
          nowMs - Math.max(policy.windowMs, policy.blockDurationMs) * 2
        ).toISOString();
        await client.query(
          'DELETE FROM auth_rate_limits WHERE updated_at < $1 AND (blocked_until IS NULL OR blocked_until < $2)',
          [staleCutoff, nowIso]
        );
        await client.query(
          `DELETE FROM auth_rate_limits WHERE bucket_key IN (
             SELECT bucket_key FROM auth_rate_limits ORDER BY updated_at DESC OFFSET $1
           )`,
          [this.maxBuckets]
        );
      }

      await client.query('COMMIT');

      if (isExceeded) {
        return {
          allowed: false,
          retryAfterSeconds: Math.max(1, Math.ceil(policy.blockDurationMs / 1000)),
          remaining: 0,
        };
      }
      return {
        allowed: true,
        retryAfterSeconds: 0,
        remaining: Math.max(0, policy.maxAttempts - nextCount),
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async reset(bucketKey: string): Promise<void> {
    await this.pool.query('DELETE FROM auth_rate_limits WHERE bucket_key = $1', [
      bucketKey,
    ]);
  }

  async size(): Promise<number> {
    const res = await this.pool.query('SELECT COUNT(*)::int AS cnt FROM auth_rate_limits');
    return Number(res.rows[0]?.cnt ?? 0);
  }
}

export interface AuthRateLimitConfig {
  loginAccount: RateLimitPolicy;
  loginIp: RateLimitPolicy;
  adminLoginAccount: RateLimitPolicy;
  adminLoginIp: RateLimitPolicy;
  registerAccount: RateLimitPolicy;
  registerIp: RateLimitPolicy;
  trustedProxyHops?: number;
}

export const DEFAULT_AUTH_RATE_LIMITS: AuthRateLimitConfig = {
  loginAccount: {
    windowMs: 15 * 60 * 1000,
    maxAttempts: 10,
    blockDurationMs: 15 * 60 * 1000,
  },
  loginIp: {
    windowMs: 15 * 60 * 1000,
    maxAttempts: 40,
    blockDurationMs: 15 * 60 * 1000,
  },
  adminLoginAccount: {
    windowMs: 15 * 60 * 1000,
    maxAttempts: 6,
    blockDurationMs: 15 * 60 * 1000,
  },
  adminLoginIp: {
    windowMs: 15 * 60 * 1000,
    maxAttempts: 20,
    blockDurationMs: 15 * 60 * 1000,
  },
  registerAccount: {
    windowMs: 15 * 60 * 1000,
    maxAttempts: 6,
    blockDurationMs: 15 * 60 * 1000,
  },
  registerIp: {
    windowMs: 15 * 60 * 1000,
    maxAttempts: 25,
    blockDurationMs: 15 * 60 * 1000,
  },
};
