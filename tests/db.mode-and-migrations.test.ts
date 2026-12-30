import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApiApp } from '../server/app';
import { loadMigrationFiles } from '../server/db/migrate';
import { createStoreEngine } from '../server/db/storeEngine';
import {
  getAllowedDevHosts,
  resolveServerBindHost,
} from '../server/security/network';

describe('PostgreSQL Migrations, Fail-Fast DB Policy, Secure Binding & Optional Synthetic Seed', () => {
  it('loads deterministic versioned SQL migrations including 004_checkout_request_hash and 005_security_and_catalog_hardening', () => {
    const migrations = loadMigrationFiles();
    expect(migrations.length).toBeGreaterThanOrEqual(5);
    expect(migrations[0].version).toBe('001_initial_schema');
    expect(migrations[1].version).toBe('002_constraints_and_indexes');
    expect(migrations[2].version).toBe('003_product_guides');
    expect(migrations[3].version).toBe('004_checkout_request_hash');
    expect(migrations[4].version).toBe('005_security_and_catalog_hardening');

    const combinedSql = migrations.map((m) => m.sql).join('\n');
    expect(combinedSql).toContain("unit_type IN ('piece', 'set')");
    expect(combinedSql).toContain('selling_price <= mrp');
    expect(combinedSql).toContain('noida_stock >= 0');
    expect(combinedSql).toContain('bangalore_stock >= 0');
    expect(combinedSql).toContain('CREATE TABLE IF NOT EXISTS idempotency_keys');
    expect(combinedSql).toContain('ADD COLUMN IF NOT EXISTS request_hash TEXT');
    expect(combinedSql).toContain('ADD COLUMN IF NOT EXISTS session_version INTEGER');
    expect(combinedSql).toContain('ADD COLUMN IF NOT EXISTS stock_version INTEGER');
    expect(combinedSql).toContain('CREATE TABLE IF NOT EXISTS auth_rate_limits');
    expect(combinedSql).toContain('CREATE TABLE IF NOT EXISTS audit_logs');
    expect(combinedSql).toContain('CREATE TABLE IF NOT EXISTS customer_addresses');
  });

  it('defaults local and standalone production bind to loopback 127.0.0.1 and rejects wildcard hosts', () => {
    // Local dev defaults to secure loopback
    expect(resolveServerBindHost({ NODE_ENV: 'development' })).toBe('127.0.0.1');
    // Standalone production without explicit HOST or managed container also stays loopback
    expect(resolveServerBindHost({ NODE_ENV: 'production' })).toBe('127.0.0.1');
    // Managed Cloud Run container binds 0.0.0.0 for ingress
    expect(
      resolveServerBindHost({ NODE_ENV: 'development', K_SERVICE: 'ais-dev-pilot' })
    ).toBe('0.0.0.0');
    // Explicit verified IP is respected
    expect(resolveServerBindHost({ HOST: '127.0.0.1' })).toBe('127.0.0.1');
    expect(resolveServerBindHost({ HOST: '::1' })).toBe('::1');
    // Wildcards and malformed bind addresses are rejected
    expect(() => resolveServerBindHost({ HOST: '*' })).toThrow(/wildcards/i);
    expect(() => resolveServerBindHost({ HOST: '0.0.0.0/0' })).toThrow(/Invalid HOST/i);

    // Vite dev allowed hosts remain strictly narrow (never wildcard)
    const devHosts = getAllowedDevHosts({
      APP_URL: 'https://manogyam-preview.run.app',
    });
    expect(devHosts).toContain('localhost');
    expect(devHosts).toContain('127.0.0.1');
    expect(devHosts).toContain('manogyam-preview.run.app');
    expect(devHosts.some((h) => h.includes('*'))).toBe(false);

    // Reject wildcard ALLOWED_DEV_HOSTS
    expect(() =>
      getAllowedDevHosts({ ALLOWED_DEV_HOSTS: '*.manogyam.example' })
    ).toThrow(/Wildcards are not permitted/i);
  });

  it('refuses silent fallback in production when DATABASE_URL is unset', async () => {
    await expect(
      createStoreEngine({
        databaseUrl: '',
        nodeEnv: 'production',
        allowSyntheticDemoMode: true,
      })
    ).rejects.toThrow(/DATABASE_URL is required in production/i);
  });

  it('refuses synthetic demo mode when ALLOW_SYNTHETIC_DEMO_MODE is false', async () => {
    await expect(
      createStoreEngine({
        databaseUrl: '',
        nodeEnv: 'development',
        allowSyntheticDemoMode: false,
      })
    ).rejects.toThrow(/Silent fallback to synthetic demo mode is prohibited/i);
  });

  it('fails fast when DATABASE_URL is configured but PostgreSQL is unreachable', async () => {
    await expect(
      createStoreEngine({
        databaseUrl: 'postgres://invalid:invalid@127.0.0.1:1/nonexistent_db?connect_timeout=1',
        nodeEnv: 'development',
        allowSyntheticDemoMode: true,
      })
    ).rejects.toThrow(/refusing silent fallback/i);
  });

  it('supports clean empty-state boot when SYNTHETIC_SEED=false', async () => {
    const engine = await createStoreEngine({
      databaseUrl: '',
      nodeEnv: 'development',
      allowSyntheticDemoMode: true,
      syntheticSeed: false,
    });
    const app = createApiApp(engine);

    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body.runtime.mode).toBe('SYNTHETIC_DEMO');
    expect(health.body.runtime.syntheticSeeded).toBe(false);
    expect(health.body.runtime.mockIntegrationsOnly).toBe(true);
    expect(health.body.runtime.migrationsApplied).toContain('004_checkout_request_hash');

    const cat = await request(app).get('/api/catalog/products');
    expect(cat.status).toBe(200);
    expect(cat.body.products).toEqual([]);

    await engine.close();
  });
});
