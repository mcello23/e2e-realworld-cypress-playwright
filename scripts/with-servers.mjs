import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const sepIdx = process.argv.indexOf('--');
const cmdArgs = sepIdx === -1 ? process.argv.slice(2) : process.argv.slice(sepIdx + 1);

if (cmdArgs.length === 0) {
  console.error('Usage: node scripts/with-servers.mjs -- <command> [args...]');
  process.exit(2);
}

const APP_URL = process.env.BASE_URL || 'http://127.0.0.1:3001';
const SSO_URL = process.env.SSO_URL || 'http://127.0.0.1:3002';
const isLocalApp = APP_URL.startsWith('http://127.0.0.1:3001') || APP_URL.startsWith('http://localhost:3001');
const isLocalSso = SSO_URL.startsWith('http://127.0.0.1:3002') || SSO_URL.startsWith('http://localhost:3002');

function buildCleanEnv() {
  const env = { ...process.env };
  // Prevent Electron/Cypress exit code 132 when launched from VS Code or agent shells
  delete env.ELECTRON_RUN_AS_NODE;
  env.PATH = `${path.join(ROOT, 'node_modules', '.bin')}${path.delimiter}${env.PATH || ''}`;
  return env;
}

async function waitForHealth(url, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${url.replace(/\/$/, '')}/health`);
      if (res.ok) return;
    } catch {
      // retry until ready
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for server health check at ${url}/health`);
}

const children = [];

function startNodeServer(scriptRelPath) {
  const child = spawn(process.execPath, [path.join(ROOT, scriptRelPath)], {
    cwd: ROOT,
    env: buildCleanEnv(),
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.on('data', (chunk) => {
    process.stderr.write(`[server:${path.basename(scriptRelPath)}] ${chunk}`);
  });
  child.stderr.on('data', (chunk) => {
    process.stderr.write(`[server:${path.basename(scriptRelPath)}] ${chunk}`);
  });
  children.push(child);
  return child;
}

function stopServers() {
  for (const child of children) {
    if (!child.killed) {
      child.kill('SIGTERM');
    }
  }
}

process.on('SIGINT', () => {
  stopServers();
  process.exit(130);
});

process.on('SIGTERM', () => {
  stopServers();
  process.exit(143);
});

try {
  if (isLocalApp) startNodeServer('app/server.mjs');
  if (isLocalSso) startNodeServer('app/sso-server.mjs');

  if (isLocalApp) await waitForHealth(APP_URL);
  if (isLocalSso) await waitForHealth(SSO_URL);

  const [bin, ...args] = cmdArgs;
  const runner = spawn(bin, args, {
    cwd: ROOT,
    env: buildCleanEnv(),
    stdio: 'inherit',
  });

  const code = await new Promise((resolve, reject) => {
    runner.on('error', reject);
    runner.on('exit', (exitCode, signal) => {
      if (signal) resolve(128);
      else resolve(exitCode ?? 1);
    });
  });

  stopServers();
  process.exit(code);
} catch (err) {
  console.error(err instanceof Error ? err.message : String(err));
  stopServers();
  process.exit(1);
}
