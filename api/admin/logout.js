import { sendJson, verifySameOriginRequest } from '../_lib/http.js';
import { clearAdminSessionCookie } from '../_lib/adminSession.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'Method not allowed.' });
  }

  if (!verifySameOriginRequest(req)) {
    return sendJson(res, 403, { error: 'Invalid request origin or security header.' });
  }

  clearAdminSessionCookie(req, res);
  return sendJson(res, 200, { authenticated: false, loggedOut: true });
}
