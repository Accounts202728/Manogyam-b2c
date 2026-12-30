import 'dotenv/config';
import { Pool } from 'pg';
import { hashPasswordAsync } from '../security/crypto';
import { runPostgresMigrations } from './migrate';

export interface ProvisionAdminInput {
  email: string;
  password: string;
  fullName?: string;
  phone?: string;
}

export interface ProvisionAdminResult {
  id: string;
  email: string;
  role: 'admin';
  sessionVersion: number;
  revokedSessions: number;
  created: boolean;
}

/**
 * Explicitly provisions or rotates a dedicated PostgreSQL administrator account inside
 * a single atomic transaction:
 * - NEVER promotes an existing customer account by email (fails closed on conflict).
 * - Rejects any mismatched role/identity on the target admin ID.
 * - Increments session_version and revokes ALL old sessions whenever credentials rotate.
 * - Uses async bounded scrypt hashing.
 */
export async function provisionPostgresAdminAccount(
  pool: Pool,
  input: ProvisionAdminInput
): Promise<ProvisionAdminResult> {
  const email = input.email.trim().toLowerCase();
  const password = input.password;
  const fullName = (input.fullName ?? 'Manogyam Operations Admin').trim();
  const phone = (input.phone ?? '+91 120 400 0000').trim();

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('A valid administrator email address is required.');
  }
  if (!password || password.length < 10 || password.length > 128) {
    throw new Error('Administrator password must be between 10 and 128 characters.');
  }

  const { hash, salt } = await hashPasswordAsync(password);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Lock any existing user matching this email OR the primary admin ID in deterministic order
    const existingRes = await client.query(
      `SELECT id, email, role, session_version
       FROM users
       WHERE LOWER(email) = $1 OR id = 'admin-primary'
       ORDER BY id ASC
       FOR UPDATE`,
      [email]
    );

    const byEmail = existingRes.rows.find(
      (r) => String(r.email).trim().toLowerCase() === email
    );
    const byAdminId = existingRes.rows.find((r) => r.id === 'admin-primary');

    // CRITICAL: Never promote an existing customer account to admin via email collision
    if (byEmail && byEmail.role !== 'admin') {
      throw new Error(
        `ADMIN_EMAIL_CONFLICT: Refusing to promote existing ${byEmail.role} account (${email}) to admin. Use a dedicated administrator email.`
      );
    }

    // CRITICAL: Reject mismatched role/identity on primary admin ID
    if (byAdminId && byAdminId.role !== 'admin') {
      throw new Error(
        `ADMIN_IDENTITY_MISMATCH: Target admin identity has unexpected role "${byAdminId.role}".`
      );
    }

    let targetId: string;
    let nextSessionVersion: number;
    let created = false;

    if (byEmail && byEmail.role === 'admin') {
      // Rotate credentials on the verified existing admin account
      targetId = String(byEmail.id);
      const upd = await client.query(
        `UPDATE users
         SET password_hash = $2,
             password_salt = $3,
             full_name = $4,
             phone = $5,
             session_version = session_version + 1
         WHERE id = $1 AND role = 'admin'
         RETURNING session_version`,
        [targetId, hash, salt, fullName, phone]
      );
      nextSessionVersion = Number(upd.rows[0].session_version);
    } else if (byAdminId && byAdminId.role === 'admin') {
      // Rotate email + password on verified primary admin account (email is guaranteed unclaimed)
      targetId = String(byAdminId.id);
      const upd = await client.query(
        `UPDATE users
         SET email = $2,
             password_hash = $3,
             password_salt = $4,
             full_name = $5,
             phone = $6,
             session_version = session_version + 1
         WHERE id = $1 AND role = 'admin'
         RETURNING session_version`,
        [targetId, email, hash, salt, fullName, phone]
      );
      nextSessionVersion = Number(upd.rows[0].session_version);
    } else {
      targetId = 'admin-primary';
      const ins = await client.query(
        `INSERT INTO users (id, email, password_hash, password_salt, full_name, phone, role, session_version)
         VALUES ($1, $2, $3, $4, $5, $6, 'admin', 1)
         RETURNING session_version`,
        [targetId, email, hash, salt, fullName, phone]
      );
      nextSessionVersion = Number(ins.rows[0].session_version);
      created = true;
    }

    // Transactionally revoke ALL prior sessions for this admin identity
    const delSessions = await client.query(
      'DELETE FROM sessions WHERE user_id = $1',
      [targetId]
    );

    await client.query('COMMIT');
    return {
      id: targetId,
      email,
      role: 'admin',
      sessionVersion: nextSessionVersion,
      revokedSessions: delSessions.rowCount ?? 0,
      created,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function main() {
  const dbUrl = process.env.DATABASE_URL;
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;

  if (!dbUrl) {
    console.error('DATABASE_URL is required to provision a PostgreSQL admin user.');
    process.exit(1);
  }
  if (!email || !password || password.length < 10) {
    console.error(
      'Set ADMIN_EMAIL and ADMIN_PASSWORD (minimum 10 characters) in environment secrets before running admin:provision.'
    );
    process.exit(1);
  }

  const pool = new Pool({ connectionString: dbUrl });
  try {
    await runPostgresMigrations(pool);
    const result = await provisionPostgresAdminAccount(pool, { email, password });
    console.log(
      `Admin account ${result.created ? 'provisioned' : 'rotated'} securely for ${result.email} (session_version=${result.sessionVersion}, revoked_sessions=${result.revokedSessions}).`
    );
  } finally {
    await pool.end();
  }
}

const isDirectCli =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1]?.includes('provisionAdmin');

if (isDirectCli) {
  main().catch((err) => {
    console.error('Admin provisioning failed:', err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
