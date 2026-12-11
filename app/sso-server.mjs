import http from 'node:http';
import crypto from 'node:crypto';
import { URL } from 'node:url';
import { DEMO_PASSWORD, SSO_SHARED_SECRET } from './data.mjs';

const HOST = process.env.SSO_HOST || '127.0.0.1';
const PORT = Number(process.env.SSO_PORT || 3002);
const ALLOWED_USERS = new Set([
  'Heath93',
  'Tavares_Barrows',
  'Allie2',
  'Katharina_Bernier',
]);

function signTicket(username) {
  const payload = Buffer.from(
    JSON.stringify({
      username,
      issuedAt: Date.now(),
      nonce: crypto.randomBytes(8).toString('hex'),
    }),
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SSO_SHARED_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function isSafeRedirect(raw) {
  try {
    const parsed = new URL(raw);
    return (
      (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost') &&
      (parsed.protocol === 'http:' || parsed.protocol === 'https:')
    );
  } catch {
    return false;
  }
}

function renderAuthorizePage({ redirect, error = '', username = '' }) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Partner SSO Identity Provider</title>
  <style>
    :root {
      color-scheme: dark;
      --bg: #0f1021;
      --panel: #191c36;
      --border: #3a3f72;
      --text: #f3f4ff;
      --muted: #b8bde0;
      --accent: #818cf8;
      --accent-ink: #0c0d1f;
      --danger-bg: #3b1224;
      --danger-border: #fb7185;
      --danger-text: #ffe4e6;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      background: radial-gradient(circle at top, #1f2247, var(--bg) 65%);
      color: var(--text);
      display: grid;
      place-items: center;
      padding: 1.5rem;
    }
    main {
      width: 100%;
      max-width: 440px;
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 2rem;
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.45);
    }
    .badge {
      display: inline-block;
      font-size: 0.75rem;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: #c7d2fe;
      background: #272b54;
      border: 1px solid #4f5699;
      padding: 0.25rem 0.6rem;
      border-radius: 999px;
      margin-bottom: 0.75rem;
    }
    h1 {
      margin: 0 0 0.5rem;
      font-size: 1.5rem;
      line-height: 1.25;
    }
    p {
      margin: 0 0 1.25rem;
      color: var(--muted);
      line-height: 1.5;
    }
    .alert {
      background: var(--danger-bg);
      border: 1px solid var(--danger-border);
      color: var(--danger-text);
      padding: 0.75rem 0.9rem;
      border-radius: 8px;
      margin-bottom: 1rem;
      font-size: 0.95rem;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 0.35rem;
      margin-bottom: 1rem;
    }
    label {
      font-weight: 600;
      font-size: 0.95rem;
    }
    input {
      font: inherit;
      font-size: 1rem;
      padding: 0.7rem 0.8rem;
      min-height: 44px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: #101228;
      color: var(--text);
    }
    input:focus-visible, button:focus-visible {
      outline: 3px solid #a5b4fc;
      outline-offset: 2px;
    }
    button[type="submit"] {
      width: 100%;
      font: inherit;
      font-weight: 700;
      font-size: 1rem;
      min-height: 48px;
      border: none;
      border-radius: 8px;
      background: var(--accent);
      color: var(--accent-ink);
      cursor: pointer;
      margin-top: 0.5rem;
    }
    button[type="submit"]:hover {
      background: #a5b4fc;
    }
    footer {
      margin-top: 1.25rem;
      font-size: 0.85rem;
      color: var(--muted);
    }
  </style>
</head>
<body>
  <main>
    <span class="badge">Cross-Origin IdP · 127.0.0.1:${PORT}</span>
    <h1>Partner SSO Identity Provider</h1>
    <p>Sign in once on the federated identity origin to issue a signed ticket for RealWorld Banking.</p>
    ${error ? `<div role="alert" class="alert">${escapeHtml(error)}</div>` : ''}
    <form method="POST" action="/authorize">
      <input type="hidden" name="redirect" value="${escapeHtml(redirect)}">
      <div class="field">
        <label for="sso-username">Corporate Username</label>
        <input id="sso-username" name="username" type="text" autocomplete="username" autocorrect="off" autocapitalize="none" spellcheck="false" required value="${escapeHtml(username)}">
      </div>
      <div class="field">
        <label for="sso-password">SSO Password</label>
        <input id="sso-password" name="password" type="password" autocomplete="current-password" required>
      </div>
      <button type="submit">Authorize &amp; Continue</button>
    </form>
    <footer>Demo account: <code>Heath93</code> · Signed HMAC-SHA256 handoff</footer>
  </main>
</body>
</html>`;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 16_384) {
        req.destroy();
        reject(new Error('Body too large'));
      }
    });
    req.on('end', () => resolve(raw));
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${HOST}:${PORT}`);

  if (req.method === 'GET' && url.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, service: 'partner-sso', origin: `http://${HOST}:${PORT}` }));
    return;
  }

  if (req.method === 'GET' && (url.pathname === '/authorize' || url.pathname === '/')) {
    const redirect = url.searchParams.get('redirect') || 'http://127.0.0.1:3001/auth/sso/callback';
    if (!isSafeRedirect(redirect)) {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Invalid redirect target');
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(renderAuthorizePage({ redirect }));
    return;
  }

  if (req.method === 'POST' && url.pathname === '/authorize') {
    try {
      const body = await readBody(req);
      const params = new URLSearchParams(body);
      const username = (params.get('username') || '').trim();
      const password = params.get('password') || '';
      const redirect = params.get('redirect') || 'http://127.0.0.1:3001/auth/sso/callback';

      if (!isSafeRedirect(redirect)) {
        res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Invalid redirect target');
        return;
      }

      if (!ALLOWED_USERS.has(username) || password !== DEMO_PASSWORD) {
        res.writeHead(401, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(
          renderAuthorizePage({
            redirect,
            username,
            error: 'Invalid SSO credentials. Use a valid demo username and password.',
          }),
        );
        return;
      }

      const ticket = signTicket(username);
      const target = new URL(redirect);
      target.searchParams.set('ticket', ticket);
      res.writeHead(302, { Location: target.toString() });
      res.end();
      return;
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Bad request');
      return;
    }
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not found');
});

server.listen(PORT, HOST, () => {
  console.log(`Partner SSO IdP listening on http://${HOST}:${PORT}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
  });
}
