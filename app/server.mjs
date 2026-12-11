import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { createSeedState, SSO_SHARED_SECRET } from './data.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');

const HOST = process.env.HOST || '127.0.0.1';
const PORT = Number(process.env.PORT || 3001);
const SSO_URL = process.env.SSO_URL || 'http://127.0.0.1:3002';
const COOKIE_NAME = 'rwa_sid';

let state = createSeedState();

function nextId(prefix) {
  state.nextId += 1;
  return `${prefix}-${state.nextId}`;
}

function roundMoney(value) {
  return Math.round(Number(value) * 100) / 100;
}

function signSession(userId) {
  const payload = Buffer.from(JSON.stringify({ userId })).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SSO_SHARED_SECRET)
    .update(`session:${payload}`)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifySession(token) {
  if (!token || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  const expected = crypto
    .createHmac('sha256', SSO_SHARED_SECRET)
    .update(`session:${payload}`)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return parsed?.userId || null;
  } catch {
    return null;
  }
}

function verifySsoTicket(ticket) {
  if (!ticket || !ticket.includes('.')) return null;
  const [payload, sig] = ticket.split('.');
  const expected = crypto
    .createHmac('sha256', SSO_SHARED_SECRET)
    .update(payload)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!parsed?.username || typeof parsed.issuedAt !== 'number') return null;
    if (Date.now() - parsed.issuedAt > 5 * 60 * 1000) return null;
    return parsed.username;
  } catch {
    return null;
  }
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

function getCurrentUser(req) {
  const cookies = parseCookies(req);
  const userId = verifySession(cookies[COOKIE_NAME]);
  if (!userId) return null;
  return state.users.find((u) => u.id === userId) || null;
}

function serializeUser(user) {
  return {
    id: user.id,
    username: user.username,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    phoneNumber: user.phoneNumber,
    balance: roundMoney(user.balance),
    tier: user.tier,
  };
}

function enrichTransaction(tx) {
  const sender = state.users.find((u) => u.id === tx.senderId);
  const receiver = state.users.find((u) => u.id === tx.receiverId);
  return {
    id: tx.id,
    type: tx.type,
    status: tx.status,
    amount: roundMoney(tx.amount),
    description: tx.description,
    createdAt: tx.createdAt,
    senderId: tx.senderId,
    receiverId: tx.receiverId,
    senderName: sender ? `${sender.firstName} ${sender.lastName}` : 'Unknown',
    receiverName: receiver ? `${receiver.firstName} ${receiver.lastName}` : 'Unknown',
    senderUsername: sender?.username || '',
    receiverUsername: receiver?.username || '',
    likes: [...tx.likes],
    likeCount: tx.likes.length,
    comments: tx.comments.map((c) => {
      const author = state.users.find((u) => u.id === c.userId);
      return {
        id: c.id,
        userId: c.userId,
        authorName: author ? `${author.firstName} ${author.lastName}` : 'Unknown',
        content: c.content,
        createdAt: c.createdAt,
      };
    }),
  };
}

function sendJson(res, statusCode, data, extraHeaders = {}) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(JSON.stringify(data));
}

function setSessionCookie(userId) {
  const token = signSession(userId);
  return `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/`;
}

function clearSessionCookie() {
  return `${COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 100_000) {
        req.destroy();
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      if (!raw.trim()) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
};

function serveStatic(res, filePath) {
  const ext = path.extname(filePath);
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  let content = fs.readFileSync(filePath, 'utf8');
  if (filePath.endsWith('index.html')) {
    content = content.replaceAll('__SSO_URL__', SSO_URL);
  }
  res.writeHead(200, { 'Content-Type': contentType, 'Cache-Control': 'no-cache' });
  res.end(content);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${HOST}:${PORT}`);
  const { pathname } = url;
  const method = req.method || 'GET';

  try {
    if (method === 'GET' && pathname === '/health') {
      sendJson(res, 200, { ok: true, service: 'rwa-banking', ssoUrl: SSO_URL });
      return;
    }

    if (method === 'POST' && pathname === '/testData/seed') {
      state = createSeedState();
      sendJson(res, 200, { ok: true, seededAt: new Date().toISOString(), users: state.users.length });
      return;
    }

    if (method === 'GET' && pathname === '/auth/sso/callback') {
      const ticket = url.searchParams.get('ticket') || '';
      const username = verifySsoTicket(ticket);
      const user = username ? state.users.find((u) => u.username === username) : null;
      if (!user) {
        res.writeHead(302, { Location: '/signin?ssoError=invalid_ticket' });
        res.end();
        return;
      }
      res.writeHead(302, {
        Location: '/?sso=ok',
        'Set-Cookie': setSessionCookie(user.id),
      });
      res.end();
      return;
    }

    if (method === 'POST' && pathname === '/api/auth/login') {
      const body = await readJsonBody(req);
      const username = String(body.username || '').trim();
      const password = String(body.password || '');
      const user = state.users.find((u) => u.username === username && u.password === password);
      if (!user) {
        sendJson(res, 401, { error: 'Username or password is invalid.' });
        return;
      }
      sendJson(res, 200, { user: serializeUser(user) }, { 'Set-Cookie': setSessionCookie(user.id) });
      return;
    }

    if (method === 'POST' && pathname === '/api/auth/signup') {
      const body = await readJsonBody(req);
      const firstName = String(body.firstName || '').trim();
      const lastName = String(body.lastName || '').trim();
      const username = String(body.username || '').trim();
      const password = String(body.password || '');

      if (!firstName || !lastName || username.length < 3 || password.length < 4) {
        sendJson(res, 400, {
          error: 'First name, last name, username (3+ chars), and password (4+ chars) are required.',
        });
        return;
      }
      if (state.users.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
        sendJson(res, 409, { error: 'Username is already taken.' });
        return;
      }
      const user = {
        id: nextId('u'),
        username,
        password,
        firstName,
        lastName,
        email: `${username.toLowerCase()}@rwa-bank.example`,
        phoneNumber: '555-010-0000',
        balance: 500.0,
        availableCredit: 1500.0,
        monthlySpend: 0.0,
        tier: 'Standard Checking',
        lastStatementDate: '2026-11-30',
        contacts: ['u-heath93'],
      };
      state.users.push(user);
      sendJson(res, 201, { user: serializeUser(user) }, { 'Set-Cookie': setSessionCookie(user.id) });
      return;
    }

    if (method === 'POST' && pathname === '/api/auth/logout') {
      sendJson(res, 200, { ok: true }, { 'Set-Cookie': clearSessionCookie() });
      return;
    }

    if (method === 'GET' && pathname === '/api/auth/me') {
      const user = getCurrentUser(req);
      if (!user) {
        sendJson(res, 401, { error: 'Not authenticated' });
        return;
      }
      sendJson(res, 200, { user: serializeUser(user) });
      return;
    }

    if (pathname.startsWith('/api/')) {
      const user = getCurrentUser(req);
      if (!user) {
        sendJson(res, 401, { error: 'Authentication required' });
        return;
      }

      if (method === 'PATCH' && pathname === '/api/users/me') {
        const body = await readJsonBody(req);
        if (typeof body.firstName === 'string' && body.firstName.trim()) user.firstName = body.firstName.trim();
        if (typeof body.lastName === 'string' && body.lastName.trim()) user.lastName = body.lastName.trim();
        if (typeof body.email === 'string' && body.email.trim()) user.email = body.email.trim();
        if (typeof body.phoneNumber === 'string' && body.phoneNumber.trim()) {
          user.phoneNumber = body.phoneNumber.trim();
        }
        sendJson(res, 200, { user: serializeUser(user) });
        return;
      }

      if (method === 'GET' && pathname === '/api/users') {
        const q = (url.searchParams.get('q') || '').trim().toLowerCase();
        const results = state.users
          .filter((u) => u.id !== user.id)
          .filter((u) => {
            if (!q) return true;
            return (
              u.firstName.toLowerCase().includes(q) ||
              u.lastName.toLowerCase().includes(q) ||
              u.username.toLowerCase().includes(q)
            );
          })
          .map((u) => ({
            id: u.id,
            username: u.username,
            firstName: u.firstName,
            lastName: u.lastName,
          }));
        sendJson(res, 200, { users: results });
        return;
      }

      if (method === 'GET' && pathname === '/api/ledger/summary') {
        const primary = state.bankAccounts.find((b) => b.userId === user.id && !b.isDeleted);
        sendJson(res, 200, {
          accountHolder: `${user.firstName} ${user.lastName}`,
          accountTier: user.tier,
          currentBalance: roundMoney(user.balance),
          availableCredit: roundMoney(user.availableCredit),
          monthlySpend: roundMoney(user.monthlySpend),
          primaryBank: primary ? primary.bankName : 'No linked bank',
          routingCode: primary ? primary.routingNumber : '000000000',
          lastStatementDate: user.lastStatementDate,
        });
        return;
      }

      if (method === 'GET' && pathname === '/api/bankaccounts') {
        const accounts = state.bankAccounts
          .filter((b) => b.userId === user.id && !b.isDeleted)
          .map((b) => ({
            id: b.id,
            bankName: b.bankName,
            routingNumber: b.routingNumber,
            accountNumber: b.accountNumber,
            isDeleted: b.isDeleted,
          }));
        sendJson(res, 200, { bankAccounts: accounts });
        return;
      }

      if (method === 'POST' && pathname === '/api/bankaccounts') {
        const body = await readJsonBody(req);
        const bankName = String(body.bankName || '').trim();
        const routingNumber = String(body.routingNumber || '').trim();
        const accountNumber = String(body.accountNumber || '').trim();
        const errors = {};
        if (bankName.length < 5) errors.bankName = 'Bank name must be at least 5 characters.';
        if (!/^\d{9}$/.test(routingNumber)) errors.routingNumber = 'Routing number must be exactly 9 digits.';
        if (!/^\d{9,12}$/.test(accountNumber)) {
          errors.accountNumber = 'Account number must be 9 to 12 digits.';
        }
        if (Object.keys(errors).length > 0) {
          sendJson(res, 400, { error: 'Validation failed', errors });
          return;
        }
        const created = {
          id: nextId('ba'),
          userId: user.id,
          bankName,
          routingNumber,
          accountNumber,
          isDeleted: false,
        };
        state.bankAccounts.push(created);
        sendJson(res, 201, { bankAccount: created });
        return;
      }

      const deleteBankMatch = pathname.match(/^\/api\/bankaccounts\/([^/]+)$/);
      if (method === 'DELETE' && deleteBankMatch) {
        const id = deleteBankMatch[1];
        const target = state.bankAccounts.find((b) => b.id === id && b.userId === user.id);
        if (!target) {
          sendJson(res, 404, { error: 'Bank account not found' });
          return;
        }
        target.isDeleted = true;
        sendJson(res, 200, { ok: true, id });
        return;
      }

      if (method === 'GET' && pathname === '/api/transactions/public') {
        const list = [...state.transactions]
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .map(enrichTransaction);
        sendJson(res, 200, { transactions: list });
        return;
      }

      if (method === 'GET' && pathname === '/api/transactions/contacts') {
        const allowed = new Set([user.id, ...user.contacts]);
        const list = state.transactions
          .filter((tx) => allowed.has(tx.senderId) && allowed.has(tx.receiverId))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .map(enrichTransaction);
        sendJson(res, 200, { transactions: list });
        return;
      }

      if (method === 'GET' && pathname === '/api/transactions/personal') {
        const list = state.transactions
          .filter((tx) => tx.senderId === user.id || tx.receiverId === user.id)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .map(enrichTransaction);
        sendJson(res, 200, { transactions: list });
        return;
      }

      if (method === 'POST' && pathname === '/api/transactions') {
        const body = await readJsonBody(req);
        const receiverId = String(body.receiverId || '');
        const type = body.type === 'request' ? 'request' : 'payment';
        const amount = roundMoney(body.amount);
        const description = String(body.description || '').trim();
        const receiver = state.users.find((u) => u.id === receiverId);

        if (!receiver || receiver.id === user.id) {
          sendJson(res, 400, { error: 'Please select a valid recipient.' });
          return;
        }
        if (!Number.isFinite(amount) || amount <= 0) {
          sendJson(res, 400, { error: 'Amount must be greater than $0.00.' });
          return;
        }
        if (description.length < 3) {
          sendJson(res, 400, { error: 'Please add a note of at least 3 characters.' });
          return;
        }
        if (type === 'payment' && user.balance < amount) {
          sendJson(res, 400, { error: 'Insufficient balance for this payment.' });
          return;
        }

        const tx = {
          id: nextId('tx'),
          type,
          status: type === 'payment' ? 'complete' : 'pending',
          senderId: user.id,
          receiverId: receiver.id,
          amount,
          description,
          createdAt: new Date().toISOString(),
          likes: [],
          comments: [],
        };
        state.transactions.unshift(tx);

        if (type === 'payment') {
          user.balance = roundMoney(user.balance - amount);
          user.monthlySpend = roundMoney(user.monthlySpend + amount);
          receiver.balance = roundMoney(receiver.balance + amount);
        }

        state.notifications.unshift({
          id: nextId('n'),
          userId: receiver.id,
          transactionId: tx.id,
          message:
            type === 'payment'
              ? `${user.firstName} ${user.lastName} paid you $${amount.toFixed(2)} for ${description}`
              : `${user.firstName} ${user.lastName} requested $${amount.toFixed(2)} for ${description}`,
          isRead: false,
          createdAt: tx.createdAt,
        });

        sendJson(res, 201, {
          transaction: enrichTransaction(tx),
          balance: roundMoney(user.balance),
        });
        return;
      }

      const txDetailMatch = pathname.match(/^\/api\/transactions\/([^/]+)$/);
      if (txDetailMatch) {
        const tx = state.transactions.find((t) => t.id === txDetailMatch[1]);
        if (!tx) {
          sendJson(res, 404, { error: 'Transaction not found' });
          return;
        }
        if (method === 'GET') {
          sendJson(res, 200, { transaction: enrichTransaction(tx) });
          return;
        }
        if (method === 'PATCH') {
          const body = await readJsonBody(req);
          if (tx.type === 'request' && tx.status === 'pending' && tx.receiverId === user.id) {
            if (body.action === 'accept') {
              const requester = state.users.find((u) => u.id === tx.senderId);
              if (user.balance < tx.amount) {
                sendJson(res, 400, { error: 'Insufficient balance to accept request.' });
                return;
              }
              user.balance = roundMoney(user.balance - tx.amount);
              if (requester) requester.balance = roundMoney(requester.balance + tx.amount);
              tx.status = 'complete';
            } else if (body.action === 'reject') {
              tx.status = 'rejected';
            }
          }
          sendJson(res, 200, { transaction: enrichTransaction(tx), balance: roundMoney(user.balance) });
          return;
        }
      }

      const likeMatch = pathname.match(/^\/api\/likes\/([^/]+)$/);
      if (method === 'POST' && likeMatch) {
        const tx = state.transactions.find((t) => t.id === likeMatch[1]);
        if (!tx) {
          sendJson(res, 404, { error: 'Transaction not found' });
          return;
        }
        if (!tx.likes.includes(user.id)) {
          tx.likes.push(user.id);
        }
        sendJson(res, 200, { transaction: enrichTransaction(tx) });
        return;
      }

      const commentMatch = pathname.match(/^\/api\/comments\/([^/]+)$/);
      if (method === 'POST' && commentMatch) {
        const tx = state.transactions.find((t) => t.id === commentMatch[1]);
        if (!tx) {
          sendJson(res, 404, { error: 'Transaction not found' });
          return;
        }
        const body = await readJsonBody(req);
        const content = String(body.content || '').trim();
        if (!content) {
          sendJson(res, 400, { error: 'Comment cannot be empty.' });
          return;
        }
        tx.comments.push({
          id: nextId('c'),
          userId: user.id,
          content,
          createdAt: new Date().toISOString(),
        });
        sendJson(res, 201, { transaction: enrichTransaction(tx) });
        return;
      }

      if (method === 'GET' && pathname === '/api/notifications') {
        const unread = state.notifications.filter((n) => n.userId === user.id && !n.isRead);
        sendJson(res, 200, { notifications: unread });
        return;
      }

      const notifMatch = pathname.match(/^\/api\/notifications\/([^/]+)$/);
      if (method === 'PATCH' && notifMatch) {
        const notif = state.notifications.find((n) => n.id === notifMatch[1] && n.userId === user.id);
        if (!notif) {
          sendJson(res, 404, { error: 'Notification not found' });
          return;
        }
        notif.isRead = true;
        sendJson(res, 200, { notification: notif });
        return;
      }

      sendJson(res, 404, { error: 'API route not found' });
      return;
    }

    if (method === 'GET') {
      const requested = pathname === '/' ? '/index.html' : pathname;
      const resolved = path.join(PUBLIC_DIR, requested);
      if (resolved.startsWith(PUBLIC_DIR) && fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
        serveStatic(res, resolved);
        return;
      }
      serveStatic(res, path.join(PUBLIC_DIR, 'index.html'));
      return;
    }

    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
  } catch (err) {
    sendJson(res, 400, { error: err instanceof Error ? err.message : 'Request error' });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`RealWorld Banking App listening on http://${HOST}:${PORT}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
  });
}
