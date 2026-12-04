export function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

export async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') {
    return req.body;
  }
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body);
    } catch {
      return null;
    }
  }
  const chunks = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    totalBytes += chunk.length;
    if (totalBytes > 64 * 1024) {
      throw new Error('Request payload too large');
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function verifySameOriginRequest(req) {
  const customHeader = req.headers['x-requested-with'];
  if (customHeader !== 'XMLHttpRequest') {
    return false;
  }

  const originHeader = req.headers.origin;
  if (!originHeader) {
    return true;
  }

  let originHost = '';
  try {
    originHost = new URL(originHeader).host.toLowerCase();
  } catch {
    return false;
  }

  const allowedHosts = new Set();
  const addHostCandidates = (val) => {
    if (typeof val !== 'string' || !val.trim()) return;
    val.split(',').forEach((entry) => {
      const cleaned = entry.trim().toLowerCase();
      if (cleaned) allowedHosts.add(cleaned);
    });
  };

  addHostCandidates(req.headers['x-forwarded-host']);
  addHostCandidates(req.headers.host);
  addHostCandidates(process.env.VERCEL_URL);
  addHostCandidates(process.env.VERCEL_BRANCH_URL);
  addHostCandidates(process.env.VERCEL_PROJECT_PRODUCTION_URL);

  if (process.env.APP_URL) {
    try {
      const appHost = new URL(process.env.APP_URL).host.toLowerCase();
      allowedHosts.add(appHost);
      if (appHost.startsWith('ais-dev-')) {
        allowedHosts.add(appHost.replace(/^ais-dev-/, 'ais-pre-'));
      } else if (appHost.startsWith('ais-pre-')) {
        allowedHosts.add(appHost.replace(/^ais-pre-/, 'ais-dev-'));
      }
    } catch {
      // Ignore malformed APP_URL
    }
  }

  if (allowedHosts.has(originHost)) {
    return true;
  }

  const secFetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();
  if (secFetchSite === 'same-origin') {
    return true;
  }

  return false;
}

export function parseCookies(cookieHeader) {
  const cookies = {};
  if (typeof cookieHeader !== 'string' || !cookieHeader) return cookies;
  cookieHeader.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx === -1) return;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(val);
      } catch {
        cookies[key] = val;
      }
    }
  });
  return cookies;
}

export function sendJson(res, statusCode, data) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.end(JSON.stringify(data));
}
