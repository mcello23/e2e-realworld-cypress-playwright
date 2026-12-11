import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const VERIFY_MODE = process.argv.includes('--verify');

const SUBCOMMANDS = [
  'sessions',
  'status',
  'specs',
  'run',
  'dom',
  'aria',
  'inspect',
  'command',
  'reporter',
  'pin',
];

function buildCleanEnv() {
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  env.PATH = `${path.join(ROOT, 'node_modules', '.bin')}${path.delimiter}${env.PATH || ''}`;
  return env;
}

function runTap(args) {
  const result = spawnSync('cypress', ['tap', ...args], {
    cwd: ROOT,
    env: buildCleanEnv(),
    encoding: 'utf8',
    timeout: 30_000,
  });
  return {
    status: result.status ?? 1,
    stdout: (result.stdout || '').trim(),
    stderr: (result.stderr || '').trim(),
    error: result.error,
  };
}

function printWorkflowReference() {
  console.log('\nLive cypress tap workflow (start `npm run test:cypress:open` in another terminal):');
  const examples = [
    'npx cypress tap sessions --json',
    'npx cypress tap status --json',
    'npx cypress tap specs --json',
    'npx cypress tap run cypress/e2e/02-bank-accounts-getbyrole.cy.ts --json',
    'npx cypress tap reporter --json',
    'npx cypress tap reporter --test-id <test-id> --json',
    'npx cypress tap command --test-id <test-id> --command-id <cmd-id> --json',
    'npx cypress tap pin --test-id <test-id> --command-id <cmd-id> --at after --json',
    'npx cypress tap aria --selector main --json',
    'npx cypress tap dom --selector "#panel-feed" --max-chars 8000 --json',
    'npx cypress tap inspect --selector "button[type=submit]" --json',
    'npx cypress tap pin --clear --json',
  ];
  for (const cmd of examples) {
    console.log(`  $ ${cmd}`);
  }
}

function verifyCli() {
  console.log('Verifying Cypress 16 `cypress tap` CLI surface...');
  const help = runTap(['--help']);
  if (help.status !== 0) {
    console.error('Failed to invoke `cypress tap --help`:', help.stderr || help.error);
    process.exit(1);
  }

  const missing = SUBCOMMANDS.filter((sub) => !help.stdout.includes(sub));
  if (missing.length > 0) {
    console.error('Missing expected `cypress tap` subcommands:', missing.join(', '));
    process.exit(1);
  }
  console.log(`✓ Verified all ${SUBCOMMANDS.length} cypress tap subcommands: ${SUBCOMMANDS.join(', ')}`);

  const sessions = runTap(['sessions', '--json']);
  if (sessions.status !== 0) {
    console.error('`cypress tap sessions --json` failed:', sessions.stderr || sessions.stdout);
    process.exit(1);
  }
  console.log('✓ `cypress tap sessions --json` ->', sessions.stdout);

  const status = runTap(['status', '--json']);
  if (status.status !== 0) {
    console.error('`cypress tap status --json` failed:', status.stderr || status.stdout);
    process.exit(1);
  }
  console.log('✓ `cypress tap status --json`   ->', status.stdout);

  printWorkflowReference();
  console.log('\n✓ cypress tap verification passed.');
}

function runLiveDemo() {
  const sessionsRes = runTap(['sessions', '--json']);
  if (sessionsRes.status !== 0) {
    console.error('Unable to query cypress tap sessions:', sessionsRes.stderr);
    process.exit(1);
  }

  let parsedSessions = null;
  try {
    parsedSessions = JSON.parse(sessionsRes.stdout);
  } catch {
    parsedSessions = null;
  }

  const list = Array.isArray(parsedSessions)
    ? parsedSessions
    : Array.isArray(parsedSessions?.sessions)
      ? parsedSessions.sessions
      : [];

  if (list.length === 0) {
    console.log('No active open-mode Cypress session detected.');
    console.log('Raw status:', runTap(['status', '--json']).stdout);
    printWorkflowReference();
    return;
  }

  console.log(`Found ${list.length} active Cypress session(s):`);
  console.log(JSON.stringify(parsedSessions, null, 2));

  console.log('\n--- Session Status ---');
  console.log(runTap(['status', '--json']).stdout);

  console.log('\n--- Available Specs ---');
  console.log(runTap(['specs', '--json']).stdout);

  console.log('\n--- Reporter Overview ---');
  console.log(runTap(['reporter', '--json']).stdout);

  console.log('\n--- Live AUT ARIA Tree (main) ---');
  console.log(runTap(['aria', '--selector', 'main', '--max-nodes', '80', '--json']).stdout);
}

if (VERIFY_MODE) {
  verifyCli();
} else {
  runLiveDemo();
}
