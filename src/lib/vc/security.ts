import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';

export interface UrlValidationResult {
  ok: boolean;
  normalizedUrl?: string;
  hostname?: string;
  reason?: string;
}

export interface SignedWebhookHeaders {
  signature: string;
  timestamp: string;
  headers: Record<string, string>;
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata',
  'metadata.google.internal',
  'metadata.goog',
  'instance-data',
  'instance-data.ec2.internal',
  'host.docker.internal',
  'gateway.docker.internal',
  'kubernetes.default',
  'kubernetes.default.svc',
  '0.0.0.0',
]);

const BLOCKED_SUFFIXES = [
  '.localhost',
  '.local',
  '.internal',
  '.localdomain',
  '.home.arpa',
  '.lan',
  '.corp',
  '.intranet',
  '.svc.cluster.local',
];

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b, c] = parts;

  // 0.0.0.0/8 ("this" network)
  if (a === 0) return true;
  // 10.0.0.0/8 (RFC1918 private)
  if (a === 10) return true;
  // 100.64.0.0/10 (Carrier-grade NAT)
  if (a === 100 && b >= 64 && b <= 127) return true;
  // 127.0.0.0/8 (Loopback)
  if (a === 127) return true;
  // 169.254.0.0/16 (Link-local & Cloud Metadata 169.254.169.254)
  if (a === 169 && b === 254) return true;
  // 172.16.0.0/12 (RFC1918 private)
  if (a === 172 && b >= 16 && b <= 31) return true;
  // 192.0.0.0/24 (IETF protocol assignments) & 192.0.2.0/24 (TEST-NET-1)
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
  // 192.168.0.0/16 (RFC1918 private)
  if (a === 192 && b === 168) return true;
  // 198.18.0.0/15 (Benchmarking)
  if (a === 198 && (b === 18 || b === 19)) return true;
  // 198.51.100.0/24 (TEST-NET-2)
  if (a === 198 && b === 51 && c === 100) return true;
  // 203.0.113.0/24 (TEST-NET-3)
  if (a === 203 && b === 0 && c === 113) return true;
  // 224.0.0.0/4 (Multicast) & 240.0.0.0/4 (Reserved / Broadcast 255.255.255.255)
  if (a >= 224) return true;

  return false;
}

function isPrivateIpv6(rawIp: string): boolean {
  const ip = rawIp.toLowerCase().replace(/^\[|\]$/g, '').split('%')[0];
  if (ip === '::' || ip === '::1') return true;

  // Handle IPv4-mapped IPv6 addresses e.g. ::ffff:127.0.0.1 or ::ffff:7f00:1
  if (ip.startsWith('::ffff:')) {
    const tail = ip.slice('::ffff:'.length);
    if (net.isIPv4(tail)) {
      return isPrivateIpv4(tail);
    }
    const hexParts = tail.split(':');
    if (hexParts.length === 2) {
      const hi = parseInt(hexParts[0], 16);
      const lo = parseInt(hexParts[1], 16);
      if (!Number.isNaN(hi) && !Number.isNaN(lo)) {
        const mappedV4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
        return isPrivateIpv4(mappedV4);
      }
    }
    return true;
  }

  // Unique local addresses fc00::/7 (fc.. or fd..)
  if (ip.startsWith('fc') || ip.startsWith('fd')) return true;
  // Link-local fe80::/10 (fe8., fe9., fea., feb.)
  if (/^fe[89ab]/.test(ip)) return true;
  // Multicast ff00::/8
  if (ip.startsWith('ff')) return true;
  // Documentation 2001:db8::/32
  if (ip.startsWith('2001:db8:')) return true;
  // Zero / unspecified variants
  if (/^(0*:)+0*$/.test(ip)) return true;

  return false;
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const clean = ip.trim().replace(/^\[|\]$/g, '').split('%')[0];
  const version = net.isIP(clean);
  if (version === 4) return isPrivateIpv4(clean);
  if (version === 6) return isPrivateIpv6(clean);
  return true;
}

/**
 * Synchronous SSRF-hardened URL validator.
 * Blocks non-HTTP(S) schemes, credentials in URL, loopback/private/link-local/metadata IPs,
 * and internal/local hostnames.
 */
export function validateExternalUrl(rawUrl: string): UrlValidationResult {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return { ok: false, reason: 'URL is required.' };
  }

  const trimmed = rawUrl.trim();
  if (trimmed.length > 2048) {
    return { ok: false, reason: 'URL exceeds maximum permitted length (2048 chars).' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: 'Malformed URL syntax.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      ok: false,
      reason: `Blocked disallowed protocol "${parsed.protocol}" — only http: and https: are permitted.`,
    };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'URLs containing embedded credentials are blocked.' };
  }

  const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
  const unbracketed = host.replace(/^\[|\]$/g, '');

  if (!unbracketed) {
    return { ok: false, reason: 'URL hostname is missing.' };
  }

  if (BLOCKED_HOSTNAMES.has(unbracketed)) {
    return { ok: false, reason: `Blocked internal/metadata hostname "${unbracketed}".` };
  }

  if (BLOCKED_SUFFIXES.some((suffix) => unbracketed.endsWith(suffix))) {
    return { ok: false, reason: `Blocked private domain suffix for "${unbracketed}".` };
  }

  // Block integer / octal / hex obfuscated IP literals if parser left them intact
  if (/^\d+$/.test(unbracketed) || /^0x[0-9a-f]+$/i.test(unbracketed)) {
    return { ok: false, reason: `Blocked obfuscated numeric host "${unbracketed}".` };
  }

  const ipVersion = net.isIP(unbracketed);
  if (ipVersion !== 0) {
    if (isPrivateOrReservedIp(unbracketed)) {
      return {
        ok: false,
        reason: `Blocked private, loopback, link-local, or metadata IP "${unbracketed}".`,
      };
    }
    return { ok: true, normalizedUrl: parsed.toString(), hostname: unbracketed };
  }

  // Must look like a public domain with a valid TLD
  const labels = unbracketed.split('.');
  if (labels.length < 2 || labels.some((l) => !l || l.length > 63)) {
    return { ok: false, reason: `Hostname "${unbracketed}" is not a valid public domain.` };
  }
  const tld = labels[labels.length - 1];
  if (!/^[a-z]{2,24}$|^xn--[a-z0-9-]{2,59}$/.test(tld)) {
    return { ok: false, reason: `Invalid public top-level domain ".${tld}".` };
  }

  return { ok: true, normalizedUrl: parsed.toString(), hostname: unbracketed };
}

/**
 * Resolves DNS for a hostname and confirms none of the returned A/AAAA records
 * point to loopback, RFC1918 private, link-local, or cloud metadata ranges.
 */
export async function verifyDnsNotPrivate(
  hostname: string,
  timeoutMs = 2500
): Promise<{ ok: boolean; addresses?: string[]; reason?: string }> {
  const clean = hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(clean) !== 0) {
    return isPrivateOrReservedIp(clean)
      ? { ok: false, reason: `Blocked private/reserved IP "${clean}".` }
      : { ok: true, addresses: [clean] };
  }

  try {
    const records = await Promise.race([
      dns.lookup(clean, { all: true, verbatim: true }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('DNS lookup timeout')), timeoutMs)
      ),
    ]);

    if (!Array.isArray(records) || records.length === 0) {
      return { ok: false, reason: `DNS returned no records for "${clean}".` };
    }

    const addresses = records.map((r) => r.address);
    for (const addr of addresses) {
      if (isPrivateOrReservedIp(addr)) {
        return {
          ok: false,
          reason: `DNS rebinding / SSRF blocked: "${clean}" resolved to private/reserved IP "${addr}".`,
        };
      }
    }

    return { ok: true, addresses };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'DNS resolution failed';
    return { ok: false, reason: `DNS resolution check failed for "${clean}": ${msg}` };
  }
}

/**
 * Full async SSRF validator: syntax + scheme + hostname + IP check + live DNS resolution check.
 */
export async function resolveAndValidateExternalUrl(
  rawUrl: string,
  timeoutMs = 2500
): Promise<UrlValidationResult> {
  const base = validateExternalUrl(rawUrl);
  if (!base.ok || !base.hostname) return base;

  const dnsCheck = await verifyDnsNotPrivate(base.hostname, timeoutMs);
  if (!dnsCheck.ok) {
    return { ok: false, hostname: base.hostname, reason: dnsCheck.reason };
  }

  return base;
}

/**
 * Computes an HMAC-SHA256 webhook signature header bundle for Slack / Affinity / Notion relays.
 */
export function signWebhookPayload(
  payload: string | Record<string, unknown>,
  secret?: string,
  timestamp?: string
): SignedWebhookHeaders {
  const serialized = typeof payload === 'string' ? payload : JSON.stringify(payload);
  const ts = timestamp ?? String(Math.floor(Date.now() / 1000));
  const signingSecret =
    secret || process.env.MERIDIAN_WEBHOOK_SECRET || 'meridian-vc-signing-secret-v1';

  const digest = crypto
    .createHmac('sha256', signingSecret)
    .update(`${ts}.${serialized}`)
    .digest('hex');
  const signature = `sha256=${digest}`;

  return {
    signature,
    timestamp: ts,
    headers: {
      'Content-Type': 'application/json',
      'X-Meridian-Timestamp': ts,
      'X-Meridian-Signature': signature,
      'X-Meridian-Event': 'meridian.vc.dispatch',
    },
  };
}

/**
 * Constant-time HMAC-SHA256 signature verification helper.
 */
export function verifyWebhookSignature(
  payload: string,
  signature: string,
  timestamp: string,
  secret?: string
): boolean {
  const expected = signWebhookPayload(payload, secret, timestamp).signature;
  const a = Buffer.from(signature, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
