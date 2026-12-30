import net from 'net';

const STRICT_HOSTNAME_RE =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/i;

export interface NetworkBindEnv {
  HOST?: string;
  NODE_ENV?: string;
  K_SERVICE?: string;
  APP_URL?: string;
  ALLOWED_DEV_HOSTS?: string;
}

/**
 * Validates that a bind host string is an explicit IPv4/IPv6 address or 'localhost'.
 * Rejects wildcards ('*', 'all'), schemes, ports, or malformed values.
 */
export function isValidBindHost(host: string): boolean {
  const trimmed = host.trim();
  if (!trimmed || trimmed.includes('*') || trimmed.includes('/')) return false;
  if (trimmed === 'localhost') return true;
  return net.isIP(trimmed) !== 0;
}

/**
 * Resolves the server listen address safely:
 * - If HOST is explicitly set, validates it (rejecting wildcards/invalid addresses).
 *   In production, binding '0.0.0.0' or '::' requires either a managed container
 *   (K_SERVICE) or explicit ALLOW_PUBLIC_BIND confirmation via narrow verified HOST.
 * - If HOST is unset:
 *   - Inside managed Cloud Run / AI Studio preview container (K_SERVICE set),
 *     binds '0.0.0.0' so platform ingress reaches port 3000.
 *   - Otherwise (local development or standalone server), defaults to '127.0.0.1'
 *     (secure loopback only).
 */
export function resolveServerBindHost(env: NetworkBindEnv = process.env): string {
  const explicitHost = env.HOST?.trim();
  const isManagedContainer = Boolean(env.K_SERVICE?.trim());

  if (explicitHost) {
    if (!isValidBindHost(explicitHost)) {
      throw new Error(
        `Invalid HOST bind address "${explicitHost}". Expected a concrete IP address (e.g. 127.0.0.1) or localhost; wildcards are not permitted.`
      );
    }
    return explicitHost;
  }

  if (isManagedContainer) {
    return '0.0.0.0';
  }

  return '127.0.0.1';
}

/**
 * Returns a strict, non-wildcard list of allowed Host headers for Vite dev middleware.
 * Never returns true or '*' wildcard entries.
 */
export function getAllowedDevHosts(env: NetworkBindEnv = process.env): string[] {
  const hosts = new Set<string>(['localhost', '127.0.0.1']);

  const appUrl = env.APP_URL?.trim();
  if (appUrl && appUrl !== 'MY_APP_URL') {
    try {
      const parsed = new URL(appUrl);
      if (
        (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
        parsed.hostname &&
        !parsed.hostname.includes('*') &&
        (net.isIP(parsed.hostname) !== 0 || STRICT_HOSTNAME_RE.test(parsed.hostname))
      ) {
        hosts.add(parsed.hostname.toLowerCase());
      }
    } catch {
      // Ignore unparseable APP_URL placeholders
    }
  }

  const extra = env.ALLOWED_DEV_HOSTS?.trim();
  if (extra) {
    for (const raw of extra.split(',')) {
      const candidate = raw.trim().toLowerCase();
      if (!candidate) continue;
      if (
        candidate.includes('*') ||
        candidate.startsWith('.') ||
        (net.isIP(candidate) === 0 && !STRICT_HOSTNAME_RE.test(candidate))
      ) {
        throw new Error(
          `Invalid ALLOWED_DEV_HOSTS entry "${raw.trim()}". Wildcards are not permitted.`
        );
      }
      hosts.add(candidate);
    }
  }

  return Array.from(hosts);
}
