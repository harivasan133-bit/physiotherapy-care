import crypto from 'node:crypto';
import { parseCookies } from './http.js';

export const ADMIN_SESSION_COOKIE = 'medi_psycho_admin_session';
export const ADMIN_SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
export const ADMIN_SESSION_TTL_SECONDS = Math.floor(ADMIN_SESSION_TTL_MS / 1000);

const MAX_FAILED_ATTEMPTS = 5;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const LOCKOUT_MS = 15 * 60 * 1000;

const failedAttemptsByIp = new Map();

// Ephemeral fallback for single-process local dev when ADMIN_SESSION_SECRET is not set.
let ephemeralSigningKey = null;

function getSigningKey() {
  const configured = process.env.ADMIN_SESSION_SECRET;
  if (typeof configured === 'string' && configured.trim().length >= 16) {
    return configured.trim();
  }
  if (!ephemeralSigningKey) {
    ephemeralSigningKey = crypto.randomBytes(32).toString('hex');
  }
  return ephemeralSigningKey;
}

export function verifyConfiguredAdminPassword(submittedPassword) {
  const expected = process.env.ADMIN_PASSWORD;
  if (typeof expected !== 'string' || !expected.length) {
    return { configured: false, valid: false };
  }
  if (typeof submittedPassword !== 'string' || !submittedPassword.length) {
    return { configured: true, valid: false };
  }
  const expectedDigest = crypto.createHash('sha256').update(expected, 'utf8').digest();
  const submittedDigest = crypto.createHash('sha256').update(submittedPassword, 'utf8').digest();
  return {
    configured: true,
    valid: crypto.timingSafeEqual(expectedDigest, submittedDigest),
  };
}

export function checkLoginRateLimit(ip) {
  const now = Date.now();
  if (failedAttemptsByIp.size > 5000) {
    for (const [key, entry] of failedAttemptsByIp.entries()) {
      if (now - entry.firstAttemptAt > ATTEMPT_WINDOW_MS && (!entry.lockedUntil || entry.lockedUntil <= now)) {
        failedAttemptsByIp.delete(key);
      }
    }
  }

  const record = failedAttemptsByIp.get(ip);
  if (!record) {
    return { blocked: false, remainingAttempts: MAX_FAILED_ATTEMPTS };
  }
  if (record.lockedUntil && record.lockedUntil > now) {
    const retryAfterSeconds = Math.ceil((record.lockedUntil - now) / 1000);
    return {
      blocked: true,
      retryAfterSeconds,
      remainingMinutes: Math.max(1, Math.ceil(retryAfterSeconds / 60)),
    };
  }
  if (now - record.firstAttemptAt > ATTEMPT_WINDOW_MS) {
    failedAttemptsByIp.delete(ip);
    return { blocked: false, remainingAttempts: MAX_FAILED_ATTEMPTS };
  }
  return {
    blocked: false,
    remainingAttempts: Math.max(0, MAX_FAILED_ATTEMPTS - record.count),
  };
}

export function recordFailedLoginAttempt(ip) {
  const now = Date.now();
  const prev = failedAttemptsByIp.get(ip);
  if (!prev || now - prev.firstAttemptAt > ATTEMPT_WINDOW_MS) {
    failedAttemptsByIp.set(ip, { count: 1, firstAttemptAt: now, lockedUntil: 0 });
    return { locked: false, remainingAttempts: MAX_FAILED_ATTEMPTS - 1 };
  }
  const nextCount = prev.count + 1;
  if (nextCount >= MAX_FAILED_ATTEMPTS) {
    const lockedUntil = now + LOCKOUT_MS;
    failedAttemptsByIp.set(ip, { count: nextCount, firstAttemptAt: prev.firstAttemptAt, lockedUntil });
    return {
      locked: true,
      retryAfterSeconds: Math.ceil(LOCKOUT_MS / 1000),
      remainingMinutes: Math.ceil(LOCKOUT_MS / 60000),
    };
  }
  failedAttemptsByIp.set(ip, { ...prev, count: nextCount });
  return { locked: false, remainingAttempts: MAX_FAILED_ATTEMPTS - nextCount };
}

export function clearFailedLoginAttempts(ip) {
  failedAttemptsByIp.delete(ip);
}

export function createAdminSessionToken() {
  const now = Date.now();
  const payload = {
    role: 'admin',
    sub: 'medi_psycho_admin',
    iat: now,
    exp: now + ADMIN_SESSION_TTL_MS,
    jti: crypto.randomBytes(12).toString('hex'),
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigB64 = crypto.createHmac('sha256', getSigningKey()).update(payloadB64).digest('base64url');
  return {
    token: `${payloadB64}.${sigB64}`,
    expiresAt: payload.exp,
  };
}

export function verifyAdminSessionToken(token) {
  if (typeof token !== 'string' || !token.includes('.')) {
    return { valid: false };
  }
  const [payloadB64, sigB64] = token.split('.');
  if (!payloadB64 || !sigB64) {
    return { valid: false };
  }
  const expectedSigB64 = crypto.createHmac('sha256', getSigningKey()).update(payloadB64).digest('base64url');
  const sigBuf = Buffer.from(sigB64, 'utf8');
  const expectedBuf = Buffer.from(expectedSigB64, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return { valid: false };
  }
  try {
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (payload.role !== 'admin' || typeof payload.exp !== 'number' || payload.exp <= Date.now()) {
      return { valid: false };
    }
    return { valid: true, payload };
  } catch {
    return { valid: false };
  }
}

export function readAdminSessionFromRequest(req) {
  const cookies = parseCookies(req.headers.cookie);
  const rawToken = cookies[ADMIN_SESSION_COOKIE];
  return verifyAdminSessionToken(rawToken);
}

function getCookieSecurityFlags(req) {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  const isHttps = Boolean(req.secure) || proto === 'https' || Boolean(process.env.VERCEL);
  const isCrossSiteIframe = req.headers['sec-fetch-site'] === 'cross-site';
  const flags = ['Path=/', 'HttpOnly'];

  if (isHttps) {
    flags.push('Secure');
    if (isCrossSiteIframe) {
      flags.push('SameSite=None', 'Partitioned');
    } else {
      flags.push('SameSite=Lax');
    }
  } else {
    flags.push('SameSite=Lax');
  }
  return flags;
}

export function setAdminSessionCookie(req, res, token) {
  const flags = getCookieSecurityFlags(req);
  flags.push(`Max-Age=${ADMIN_SESSION_TTL_SECONDS}`);
  res.setHeader('Set-Cookie', `${ADMIN_SESSION_COOKIE}=${encodeURIComponent(token)}; ${flags.join('; ')}`);
}

export function clearAdminSessionCookie(req, res) {
  const flags = getCookieSecurityFlags(req);
  flags.push('Max-Age=0', 'Expires=Thu, 01 Jan 1970 00:00:00 GMT');
  res.setHeader('Set-Cookie', `${ADMIN_SESSION_COOKIE}=; ${flags.join('; ')}`);
}
