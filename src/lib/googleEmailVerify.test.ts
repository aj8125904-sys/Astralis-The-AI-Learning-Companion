import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { inspectEmailAddressPolicy } from './authPolicy.ts';
import {
  verifyEmailDomainWithDns,
  verifyFirebaseGoogleIdToken,
} from './googleEmailVerify.ts';

function signRs256Jwt(
  header: Record<string, unknown>,
  payload: Record<string, unknown>,
  privateKey: crypto.KeyObject
): string {
  const h = Buffer.from(JSON.stringify(header)).toString('base64url');
  const p = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.sign('RSA-SHA256', Buffer.from(`${h}.${p}`, 'utf8'), privateKey);
  return `${h}.${p}.${sig.toString('base64url')}`;
}

test('inspectEmailAddressPolicy blocks disposable/placeholder domains and suggests typo fixes', () => {
  const valid = inspectEmailAddressPolicy('hemantjha295@gmail.com');
  assert.equal(valid.valid, true);
  assert.equal(valid.domain, 'gmail.com');

  const typo = inspectEmailAddressPolicy('hemant@gamil.com');
  assert.equal(typo.valid, false);
  assert.equal(typo.suggestedEmail, 'hemant@gmail.com');

  const disposable = inspectEmailAddressPolicy('temp@mailinator.com');
  assert.equal(disposable.valid, false);
  assert.ok(disposable.reason?.toLowerCase().includes('disposable'));

  const placeholder = inspectEmailAddressPolicy('scholar@astralis.edu');
  assert.equal(placeholder.valid, false);
});

test('verifyEmailDomainWithDns enforces live MX records and detects Google-hosted domains', async () => {
  const noMx = await verifyEmailDomainWithDns('fakeuser@nonexistent-xyz-999.com', {
    resolveMx: async () => [],
  });
  assert.equal(noMx.ok, false);
  assert.equal(noMx.deliverable, false);
  assert.ok(noMx.error?.includes('no active mail servers'));

  const googleWorkspace = await verifyEmailDomainWithDns('student@college.edu', {
    resolveMx: async () => ['aspmx.l.google.com', 'alt1.aspmx.l.google.com'],
  });
  assert.equal(googleWorkspace.ok, true);
  assert.equal(googleWorkspace.deliverable, true);
  assert.equal(googleWorkspace.isGoogleHosted, true);
  assert.equal(googleWorkspace.mxHost, 'aspmx.l.google.com');

  const standardMail = await verifyEmailDomainWithDns('dev@outlook.com', {
    resolveMx: async () => ['outlook-com.olc.protection.outlook.com'],
  });
  assert.equal(standardMail.ok, true);
  assert.equal(standardMail.deliverable, true);
  assert.equal(standardMail.isGoogleHosted, false);
});

test('verifyFirebaseGoogleIdToken cryptographically verifies RS256 Google tokens and blocks forgery', async () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
  });
  const jwk = publicKey.export({ format: 'jwk' }) as Record<string, unknown>;
  const kid = 'test-google-kid-2026';
  const fetchJwks = async () => [{ ...jwk, kid, alg: 'RS256', use: 'sig' }];
  const projectId = 'sacred-catfish-d8spf';
  const nowSec = 1_800_000_000;

  const validToken = signRs256Jwt(
    { alg: 'RS256', typ: 'JWT', kid },
    {
      aud: projectId,
      iss: `https://securetoken.google.com/${projectId}`,
      sub: 'google-uid-12345',
      iat: nowSec - 60,
      exp: nowSec + 3600,
      email: 'hemantjha295@gmail.com',
      email_verified: true,
      name: 'Hemant Jha',
      firebase: { sign_in_provider: 'google.com' },
    },
    privateKey
  );

  const okRes = await verifyFirebaseGoogleIdToken(validToken, projectId, { fetchJwks, nowSec });
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal(okRes.email, 'hemantjha295@gmail.com');
    assert.equal(okRes.uid, 'google-uid-12345');
    assert.equal(okRes.emailVerified, true);
  }

  // Tampering with payload email must fail cryptographic RS256 signature verification
  const [hSeg, , sSeg] = validToken.split('.');
  const forgedPayload = Buffer.from(
    JSON.stringify({
      aud: projectId,
      iss: `https://securetoken.google.com/${projectId}`,
      sub: 'google-uid-12345',
      iat: nowSec - 60,
      exp: nowSec + 3600,
      email: 'spoofed@gmail.com',
      email_verified: true,
      firebase: { sign_in_provider: 'google.com' },
    })
  ).toString('base64url');
  const tamperedRes = await verifyFirebaseGoogleIdToken(`${hSeg}.${forgedPayload}.${sSeg}`, projectId, {
    fetchJwks,
    nowSec,
  });
  assert.equal(tamperedRes.ok, false);

  // Expired token must be rejected
  const expiredToken = signRs256Jwt(
    { alg: 'RS256', typ: 'JWT', kid },
    {
      aud: projectId,
      iss: `https://securetoken.google.com/${projectId}`,
      sub: 'google-uid-12345',
      iat: nowSec - 7200,
      exp: nowSec - 10,
      email: 'hemantjha295@gmail.com',
      email_verified: true,
      firebase: { sign_in_provider: 'google.com' },
    },
    privateKey
  );
  const expiredRes = await verifyFirebaseGoogleIdToken(expiredToken, projectId, {
    fetchJwks,
    nowSec,
  });
  assert.equal(expiredRes.ok, false);

  // Non-Google sign_in_provider must be rejected
  const nonGoogleToken = signRs256Jwt(
    { alg: 'RS256', typ: 'JWT', kid },
    {
      aud: projectId,
      iss: `https://securetoken.google.com/${projectId}`,
      sub: 'uid-password-only',
      iat: nowSec - 60,
      exp: nowSec + 3600,
      email: 'hemantjha295@gmail.com',
      email_verified: true,
      firebase: { sign_in_provider: 'password' },
    },
    privateKey
  );
  const nonGoogleRes = await verifyFirebaseGoogleIdToken(nonGoogleToken, projectId, {
    fetchJwks,
    nowSec,
  });
  assert.equal(nonGoogleRes.ok, false);
});
