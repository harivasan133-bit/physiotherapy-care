import { getClientIp, readJsonBody, sendJson, verifySameOriginRequest } from '../_lib/http.js';
import {
  createStaffAccountServerSide,
  getAdminAuth,
  hasServiceAccountCredentials,
} from '../_lib/firebaseAdmin.js';

const REG_WINDOW_MS = 15 * 60 * 1000;
const MAX_REG_PER_IP = 15;
const regAttemptsByIp = new Map();

function checkRegistrationLimit(ip) {
  const now = Date.now();
  if (regAttemptsByIp.size > 5000) {
    for (const [key, entry] of regAttemptsByIp.entries()) {
      if (now - entry.windowStart > REG_WINDOW_MS) {
        regAttemptsByIp.delete(key);
      }
    }
  }
  const entry = regAttemptsByIp.get(ip);
  if (!entry || now - entry.windowStart > REG_WINDOW_MS) {
    regAttemptsByIp.set(ip, { count: 1, windowStart: now });
    return true;
  }
  if (entry.count >= MAX_REG_PER_IP) {
    return false;
  }
  entry.count += 1;
  return true;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'Method not allowed.' });
  }

  if (!verifySameOriginRequest(req)) {
    return sendJson(res, 403, { error: 'Invalid request origin or security header.' });
  }

  const clientIp = getClientIp(req);
  if (!checkRegistrationLimit(clientIp)) {
    return sendJson(res, 429, { error: 'Too many registration requests. Please try again later.' });
  }

  const body = await readJsonBody(req);
  if (!body || typeof body !== 'object') {
    return sendJson(res, 400, { error: 'Invalid registration payload.' });
  }

  // Strictly block any client attempt to self-assign admin or elevated roles
  if (
    body.admin === true ||
    body.isAdmin === true ||
    (body.role !== undefined && String(body.role).trim().toLowerCase() !== 'staff')
  ) {
    return sendJson(res, 403, { error: 'Public registration is restricted to staff accounts only.' });
  }

  const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const idToken = typeof body.idToken === 'string' ? body.idToken.trim() : '';

  if (fullName.length < 2 || fullName.length > 120) {
    return sendJson(res, 400, { error: 'Full name must be between 2 and 120 characters.' });
  }
  if (!EMAIL_RE.test(email) || email.length > 254) {
    return sendJson(res, 400, { error: 'Enter a valid email address.' });
  }

  if (hasServiceAccountCredentials()) {
    if (password.length < 8 || password.length > 128) {
      return sendJson(res, 400, { error: 'Password must be between 8 and 128 characters.' });
    }
    try {
      const user = await createStaffAccountServerSide({ email, password, fullName });
      return sendJson(res, 201, {
        ok: true,
        mode: 'server_admin_sdk',
        user,
      });
    } catch (err) {
      const code = err?.code || '';
      if (code === 'auth/email-already-exists') {
        return sendJson(res, 409, { error: 'An account with this email already exists.' });
      }
      if (code === 'auth/invalid-password') {
        return sendJson(res, 400, { error: 'Password does not meet security requirements.' });
      }
      console.error('Staff registration failed:', err?.message);
      return sendJson(res, 500, { error: 'Unable to complete server-side staff registration.' });
    }
  }

  if (idToken) {
    try {
      const decoded = await getAdminAuth().verifyIdToken(idToken);
      if (decoded.admin === true || (decoded.email || '').toLowerCase() !== email) {
        return sendJson(res, 403, { error: 'Unauthorized registration token.' });
      }
      return sendJson(res, 200, {
        ok: true,
        mode: 'verified_token',
        user: {
          uid: decoded.uid,
          email,
          displayName: fullName,
          role: 'staff',
          isActive: true,
        },
      });
    } catch {
      return sendJson(res, 401, { error: 'Invalid or expired Firebase authentication token.' });
    }
  }

  return sendJson(res, 200, {
    ok: false,
    mode: 'client_fallback_required',
    code: 'ADMIN_SDK_UNCONFIGURED',
    error: 'Server Firebase Admin SDK credentials are not configured.',
  });
}
