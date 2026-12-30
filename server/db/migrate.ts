import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Pool } from 'pg';
import 'dotenv/config';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const MIGRATIONS_DIR = path.resolve(__dirname, 'migrations');

export interface MigrationFile {
  version: string;
  filename: string;
  sql: string;
}

export function loadMigrationFiles(): MigrationFile[] {
  if (!fs.existsSync(MIGRATIONS_DIR)) {
    throw new Error(`Migrations directory missing: ${MIGRATIONS_DIR}`);
  }
  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => /^\d+_[a-z0-9_]+\.sql$/i.test(f))
    .sort();

  return files.map((filename) => {
    const version = filename.replace(/\.sql$/i, '');
    const fullPath = path.join(MIGRATIONS_DIR, filename);
    const sql = fs.readFileSync(fullPath, 'utf8');
    return { version, filename, sql };
  });
}

export async function runPostgresMigrations(pool: Pool): Promise<string[]> {
  const migrations = loadMigrationFiles();
  const appliedNow: string[] = [];

  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version VARCHAR(64) PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    const existingRes = await client.query<{ version: string }>(
      'SELECT version FROM schema_migrations'
    );
    const existing = new Set(existingRes.rows.map((r) => r.version));

    for (const migration of migrations) {
      if (existing.has(migration.version)) continue;
      await client.query('BEGIN');
      try {
        await client.query(migration.sql);
        await client.query(
          'INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT (version) DO NOTHING',
          [migration.version]
        );
        await client.query('COMMIT');
        appliedNow.push(migration.version);
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    }
  } finally {
    client.release();
  }

  return appliedNow;
}

// CLI execution: npm run db:migrate
const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    console.error(
      'DATABASE_URL is not set. Configure PostgreSQL DATABASE_URL before running db:migrate.'
    );
    process.exit(1);
  }
  const pool = new Pool({ connectionString: dbUrl });
  runPostgresMigrations(pool)
    .then((applied) => {
      console.log(
        applied.length > 0
          ? `Applied migrations: ${applied.join(', ')}`
          : 'All migrations are already up to date.'
      );
      return pool.end();
    })
    .catch((err) => {
      console.error('Migration failed:', err);
      pool.end().finally(() => process.exit(1));
    });
}
