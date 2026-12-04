import { getClientIp, readJsonBody, sendJson, verifySameOriginRequest } from '../_lib/http.js';
import {
  checkLoginRateLimit,
  clearFailedLoginAttempts,
  createAdminSessionToken,
  recordFailedLoginAttempt,
  setAdminSessionCookie,
  verifyConfiguredAdminPassword,
} from '../_lib/adminSession.js';
import { mintAdminCustomToken } from '../_lib/firebaseAdmin.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'Method not allowed.' });
  }

  if (!verifySameOriginRequest(req)) {
    return sendJson(res, 403, { error: 'Invalid request origin or security header.' });
  }

  const clientIp = getClientIp(req);
  const rateCheck = checkLoginRateLimit(clientIp);
  if (rateCheck.blocked) {
    res.setHeader('Retry-After', String(rateCheck.retryAfterSeconds));
    return sendJson(res, 429, {
      error: `Too many failed login attempts. Try again in ${rateCheck.remainingMinutes} minute(s).`,
    });
  }

  const body = await readJsonBody(req);
  if (!body || typeof body.password !== 'string' || !body.password.trim() || body.password.length > 256) {
    return sendJson(res, 400, { error: 'Administrator password is required.' });
  }

  const check = verifyConfiguredAdminPassword(body.password);
  if (!check.configured) {
    return sendJson(res, 500, {
      error: 'Admin login is not configured on the server. Set ADMIN_PASSWORD in environment variables.',
    });
  }

  if (!check.valid) {
    const failure = recordFailedLoginAttempt(clientIp);
    if (failure.locked) {
      res.setHeader('Retry-After', String(failure.retryAfterSeconds));
      return sendJson(res, 429, {
        error: `Too many failed login attempts. Try again in ${failure.remainingMinutes} minute(s).`,
      });
    }
    return sendJson(res, 401, {
      error: `Invalid administrator password. ${failure.remainingAttempts} attempt(s) remaining.`,
    });
  }

  clearFailedLoginAttempts(clientIp);

  const { token, expiresAt } = createAdminSessionToken();
  setAdminSessionCookie(req, res, token);

  const { customToken, configured: firebaseAdminConfigured } = await mintAdminCustomToken();

  return sendJson(res, 200, {
    authenticated: true,
    role: 'admin',
    expiresAt,
    customToken,
    firebaseAdminConfigured,
  });
}
