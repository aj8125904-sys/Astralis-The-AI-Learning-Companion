import crypto from 'crypto';
import dns from 'dns/promises';
import { inspectEmailAddressPolicy, isValidEmailAddress } from './authPolicy.ts';

const FIREBASE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const GOOGLE_DOH_URL = 'https://dns.google/resolve';

export interface EmailDomainVerificationResult {
  ok: boolean;
  deliverable: boolean;
  isGoogleHosted: boolean;
  normalizedEmail: string;
  domain: string;
  mxHost?: string;
  suggestedEmail?: string;
  error?: string;
}

interface JwkKey {
  kid?: string;
  kty?: string;
  alg?: string;
  n?: string;
  e?: string;
  use?: string;
}

interface JwksCacheEntry {
  keys: JwkKey[];
  expiresAtMs: number;
}

let jwksCache: JwksCacheEntry | null = null;

function isGoogleMxHost(host: string): boolean {
  const clean = host.toLowerCase().replace(/\.$/, '');
  return (
    clean === 'aspmx.l.google.com' ||
    clean.endsWith('.google.com') ||
    clean.endsWith('.googlemail.com') ||
    clean === 'smtp.google.com'
  );
}

async function resolveMxViaGoogleDoh(domain: string): Promise<string[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(
      `${GOOGLE_DOH_URL}?name=${encodeURIComponent(domain)}&type=MX`,
      {
        headers: { Accept: 'application/dns-json' },
        signal: controller.signal,
      }
    );
    if (!res.ok) return [];
    const data = (await res.json()) as {
      Status?: number;
      Answer?: { type?: number; data?: string }[];
    };
    if (data.Status !== 0 || !Array.isArray(data.Answer)) return [];
    const hosts: string[] = [];
    for (const ans of data.Answer) {
      if (ans.type === 15 && typeof ans.data === 'string') {
        // MX record format: "10 gmail-smtp-in.l.google.com."
        const parts = ans.data.trim().split(/\s+/);
        const exchange = (parts[parts.length - 1] || '').replace(/\.$/, '').toLowerCase();
        if (exchange && exchange !== '.') {
          hosts.push(exchange);
        }
      }
    }
    return hosts;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function resolveMxRecordsForDomain(domain: string): Promise<string[]> {
  try {
    const records = await Promise.race([
      dns.resolveMx(domain),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('DNS MX timeout')), 3000)
      ),
    ]);
    const valid = records
      .filter((r) => r && typeof r.exchange === 'string' && r.exchange.trim() && r.exchange.trim() !== '.')
      .sort((a, b) => a.priority - b.priority)
      .map((r) => r.exchange.trim().replace(/\.$/, '').toLowerCase());
    if (valid.length > 0) return valid;
  } catch {
    // Fall back to Google Public DNS-over-HTTPS below
  }
  return resolveMxViaGoogleDoh(domain);
}

/**
 * Verifies that an email address passes syntax/typo/disposable checks AND that
 * its domain has live DNS MX mail servers (using DNS + Google Public DNS DoH).
 */
export async function verifyEmailDomainWithDns(
  rawEmail: string,
  options?: {
    resolveMx?: (domain: string) => Promise<string[]>;
  }
): Promise<EmailDomainVerificationResult> {
  const inspection = inspectEmailAddressPolicy(rawEmail);
  if (!inspection.valid) {
    return {
      ok: false,
      deliverable: false,
      isGoogleHosted: false,
      normalizedEmail: inspection.normalizedEmail,
      domain: inspection.domain,
      suggestedEmail: inspection.suggestedEmail,
      error: inspection.reason,
    };
  }

  const resolver = options?.resolveMx || resolveMxRecordsForDomain;
  const mxHosts = await resolver(inspection.domain);

  if (!mxHosts || mxHosts.length === 0) {
    return {
      ok: false,
      deliverable: false,
      isGoogleHosted: false,
      normalizedEmail: inspection.normalizedEmail,
      domain: inspection.domain,
      error: `The email domain "${inspection.domain}" has no active mail servers (DNS MX record not found). Please enter a real email address.`,
    };
  }

  const isGoogleHosted =
    inspection.domain === 'gmail.com' ||
    inspection.domain === 'googlemail.com' ||
    mxHosts.some(isGoogleMxHost);

  return {
    ok: true,
    deliverable: true,
    isGoogleHosted,
    normalizedEmail: inspection.normalizedEmail,
    domain: inspection.domain,
    mxHost: mxHosts[0],
  };
}

function decodeBase64UrlJson<T>(segment: string): T | null {
  try {
    const raw = Buffer.from(segment, 'base64url').toString('utf8');
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

async function fetchGoogleFirebaseJwks(): Promise<JwkKey[]> {
  const now = Date.now();
  if (jwksCache && jwksCache.expiresAtMs > now) {
    return jwksCache.keys;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(FIREBASE_JWKS_URL, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`Google JWKS HTTP ${res.status}`);
    }
    const cacheHeader = res.headers.get('cache-control') || '';
    const maxAgeMatch = cacheHeader.match(/max-age=(\d+)/i);
    const maxAgeSec = maxAgeMatch ? Math.min(21600, Math.max(300, Number(maxAgeMatch[1]))) : 3600;
    const body = (await res.json()) as { keys?: JwkKey[] };
    const keys = Array.isArray(body.keys) ? body.keys : [];
    if (keys.length === 0) {
      throw new Error('Google JWKS returned empty key set');
    }
    jwksCache = {
      keys,
      expiresAtMs: now + maxAgeSec * 1000,
    };
    return keys;
  } finally {
    clearTimeout(timer);
  }
}

export type VerifiedGoogleTokenResult =
  | {
      ok: true;
      uid: string;
      email: string;
      emailVerified: true;
      displayName?: string;
      photoURL?: string;
    }
  | {
      ok: false;
      error: string;
    };

/**
 * Cryptographically verifies a Firebase Auth Google ID Token (RS256 JWT)
 * against Google's official SecureToken public JWKS keys, strictly enforcing:
 * - Valid RS256 signature
 * - Exact project audience (aud) & issuer (iss)
 * - Unexpired token (exp > now)
 * - Google sign-in provider ('google.com')
 * - Google-confirmed email_verified === true
 */
export async function verifyFirebaseGoogleIdToken(
  idToken: string,
  expectedProjectId: string,
  options?: {
    fetchJwks?: () => Promise<JwkKey[]>;
    nowSec?: number;
  }
): Promise<VerifiedGoogleTokenResult> {
  if (!idToken || typeof idToken !== 'string') {
    return {
      ok: false,
      error: 'Google email verification token is required before creating an account.',
    };
  }

  const parts = idToken.trim().split('.');
  if (parts.length !== 3) {
    return { ok: false, error: 'Malformed Google verification token.' };
  }

  const [headerSeg, payloadSeg, sigSeg] = parts;
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerSeg);
  const payload = decodeBase64UrlJson<{
    aud?: string;
    iss?: string;
    sub?: string;
    iat?: number;
    exp?: number;
    email?: string;
    email_verified?: boolean;
    name?: string;
    picture?: string;
    firebase?: { sign_in_provider?: string };
  }>(payloadSeg);

  if (!header || !payload) {
    return { ok: false, error: 'Invalid Google verification token encoding.' };
  }
  if (header.alg !== 'RS256' || !header.kid) {
    return { ok: false, error: 'Unsupported Google token signature algorithm.' };
  }

  const nowSec = options?.nowSec ?? Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${expectedProjectId}`;

  if (payload.aud !== expectedProjectId) {
    return { ok: false, error: 'Google token audience does not match this project.' };
  }
  if (payload.iss !== expectedIssuer) {
    return { ok: false, error: 'Google token issuer does not match Firebase SecureToken.' };
  }
  if (typeof payload.sub !== 'string' || payload.sub.length === 0 || payload.sub.length > 128) {
    return { ok: false, error: 'Google token subject (UID) is missing or invalid.' };
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    return { ok: false, error: 'Google verification expired. Please verify your email with Google again.' };
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    return { ok: false, error: 'Google token issued-at timestamp is invalid.' };
  }
  if (payload.email_verified !== true) {
    return { ok: false, error: 'Google has not verified this email address.' };
  }
  if (payload.firebase?.sign_in_provider !== 'google.com') {
    return { ok: false, error: 'Email verification must be completed through Google Sign-In.' };
  }
  if (typeof payload.email !== 'string' || !isValidEmailAddress(payload.email)) {
    return { ok: false, error: 'Google token did not include a valid email address.' };
  }

  let keys: JwkKey[];
  try {
    keys = await (options?.fetchJwks || fetchGoogleFirebaseJwks)();
  } catch {
    return {
      ok: false,
      error: 'Unable to fetch Google public verification keys right now. Please try again.',
    };
  }

  const matchingJwk = keys.find((k) => k.kid === header.kid);
  if (!matchingJwk) {
    return {
      ok: false,
      error: 'Google signing key not recognized. Please re-verify your email with Google.',
    };
  }

  try {
    const publicKey = crypto.createPublicKey({
      key: matchingJwk as crypto.JsonWebKey,
      format: 'jwk',
    });
    const signingInput = Buffer.from(`${headerSeg}.${payloadSeg}`, 'utf8');
    const signature = Buffer.from(sigSeg, 'base64url');
    const verified = crypto.verify('RSA-SHA256', signingInput, publicKey, signature);
    if (!verified) {
      return { ok: false, error: 'Google verification signature check failed.' };
    }
  } catch {
    return { ok: false, error: 'Failed to verify Google cryptographic signature.' };
  }

  return {
    ok: true,
    uid: payload.sub,
    email: payload.email.trim().toLowerCase(),
    emailVerified: true,
    displayName: typeof payload.name === 'string' ? payload.name.trim() : undefined,
    photoURL: typeof payload.picture === 'string' ? payload.picture.trim() : undefined,
  };
}
