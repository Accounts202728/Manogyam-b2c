import crypto from 'crypto';

const SCRYPT_KEYLEN = 64;
const SCRYPT_OPTIONS: crypto.ScryptOptions = {
  N: 16384,
  r: 8,
  p: 1,
  maxmem: 32 * 1024 * 1024, // 32 MiB ceiling per derivation
};

const MAX_PASSWORD_LENGTH = 128;
const MAX_CONCURRENT_SCRYPT = 4;
const MAX_QUEUED_SCRYPT = 32;

// Fixed dummy salt & hash used to equalize timing when a login email does not exist
const DUMMY_SALT = '0123456789abcdef0123456789abcdef';
const DUMMY_HASH =
  '00000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000';

export class ScryptOverloadError extends Error {
  readonly status = 503;
  readonly code = 'AUTH_SERVICE_BUSY';

  constructor(
    message = 'Authentication service is temporarily busy. Please try again shortly.'
  ) {
    super(message);
  }
}

class BoundedScryptLimiter {
  private active = 0;
  private queue: Array<() => void> = [];

  constructor(
    private readonly maxConcurrent: number,
    private readonly maxQueued: number
  ) {}

  async run<T>(task: () => Promise<T>): Promise<T> {
    if (this.active >= this.maxConcurrent) {
      if (this.queue.length >= this.maxQueued) {
        throw new ScryptOverloadError();
      }
      await new Promise<void>((resolve) => {
        this.queue.push(resolve);
      });
    }

    this.active += 1;
    try {
      return await task();
    } finally {
      this.active -= 1;
      const next = this.queue.shift();
      if (next) next();
    }
  }

  getStats(): { active: number; queued: number; maxConcurrent: number; maxQueued: number } {
    return {
      active: this.active,
      queued: this.queue.length,
      maxConcurrent: this.maxConcurrent,
      maxQueued: this.maxQueued,
    };
  }
}

const defaultScryptLimiter = new BoundedScryptLimiter(
  MAX_CONCURRENT_SCRYPT,
  MAX_QUEUED_SCRYPT
);

export function getScryptLimiterStats() {
  return defaultScryptLimiter.getStats();
}

function scryptDeriveAsync(password: string, salt: string): Promise<Buffer> {
  if (password.length > MAX_PASSWORD_LENGTH) {
    return Promise.reject(new Error('Password exceeds maximum permitted length.'));
  }
  return defaultScryptLimiter.run(
    () =>
      new Promise<Buffer>((resolve, reject) => {
        crypto.scrypt(
          password,
          salt,
          SCRYPT_KEYLEN,
          SCRYPT_OPTIONS,
          (err, derivedKey) => {
            if (err) reject(err);
            else resolve(derivedKey);
          }
        );
      })
  );
}

/**
 * Asynchronous bounded scrypt password hashing (non-blocking event loop,
 * bounded concurrency and memory to prevent process resource exhaustion).
 */
export async function hashPasswordAsync(
  password: string
): Promise<{ hash: string; salt: string }> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await scryptDeriveAsync(password, salt);
  return { hash: derived.toString('hex'), salt };
}

/**
 * Asynchronous bounded scrypt password verification with constant-time compare.
 */
export async function verifyPasswordAsync(
  password: string,
  storedHash: string,
  salt: string
): Promise<boolean> {
  if (!password || !storedHash || !salt) return false;
  if (password.length > MAX_PASSWORD_LENGTH) return false;
  try {
    const derived = await scryptDeriveAsync(password, salt);
    const expected = Buffer.from(storedHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch (err) {
    if (err instanceof ScryptOverloadError) throw err;
    return false;
  }
}

/**
 * Runs one bounded dummy derivation when a login account does not exist so
 * timing cannot easily distinguish existing vs non-existing emails.
 */
export async function burnDummyPasswordCheckAsync(password: string): Promise<void> {
  const safeInput = (password || 'x').slice(0, MAX_PASSWORD_LENGTH);
  await verifyPasswordAsync(safeInput, DUMMY_HASH, DUMMY_SALT);
}

/**
 * Synchronous scrypt helper retained ONLY for deterministic offline seed initialization
 * where async constructors are unavailable; all runtime auth routes use *Async helpers.
 */
export function hashPasswordSyncForSeed(
  password: string
): { hash: string; salt: string } {
  const safeInput = password.slice(0, MAX_PASSWORD_LENGTH);
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(safeInput, salt, SCRYPT_KEYLEN, SCRYPT_OPTIONS);
  return { hash: derived.toString('hex'), salt };
}

export function computeCredentialFingerprint(email: string, secret: string): string {
  return crypto
    .createHash('sha256')
    .update(`v1:${email.trim().toLowerCase()}:${secret}`)
    .digest('hex');
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function constantTimeStringEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function sanitizeCsvCell(
  value: string | number | boolean | null | undefined
): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}
