import { sendJson } from '../_lib/http.js';
import { clearAdminSessionCookie, readAdminSessionFromRequest } from '../_lib/adminSession.js';
import { mintAdminCustomToken } from '../_lib/firebaseAdmin.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return sendJson(res, 405, { error: 'Method not allowed.' });
  }

  const session = readAdminSessionFromRequest(req);
  if (!session.valid) {
    if (req.headers.cookie && req.headers.cookie.includes('medi_psycho_admin_session')) {
      clearAdminSessionCookie(req, res);
    }
    return sendJson(res, 200, {
      authenticated: false,
      role: null,
      expiresAt: null,
      customToken: null,
      firebaseAdminConfigured: false,
    });
  }

  const { customToken, configured: firebaseAdminConfigured } = await mintAdminCustomToken();

  return sendJson(res, 200, {
    authenticated: true,
    role: 'admin',
    expiresAt: session.payload.exp,
    customToken,
    firebaseAdminConfigured,
  });
}
