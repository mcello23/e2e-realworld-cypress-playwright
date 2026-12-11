import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const REPORTS = path.join(ROOT, 'reports');
const SITE = path.join(ROOT, 'site');

function cleanDir(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
}

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function readJsonSafe(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function readCypressStats() {
  const dir = path.join(REPORTS, 'cypress');
  if (!fs.existsSync(dir)) return { passed: 0, total: 0, htmlFile: null };
  const files = fs.readdirSync(dir);
  const htmlFile = files.find((f) => f.endsWith('.html')) || null;
  const jsonFile = files.find((f) => f.endsWith('.json') && !f.endsWith('.summary.json')) || null;
  let passed = 0;
  let total = 0;
  if (jsonFile) {
    const data = readJsonSafe(path.join(dir, jsonFile));
    if (typeof data?.totalTests === 'number') {
      passed = Number(data.totalPassed || 0);
      total = Number(data.totalTests || passed);
    } else if (data?.totals) {
      passed = Number(data.totals.passed || 0);
      total = Number(data.totals.tests || data.totals.total || passed);
    } else if (data?.stats) {
      passed = Number(data.stats.passed || 0);
      total = Number(data.stats.tests || data.stats.total || passed);
    } else if (Array.isArray(data?.specs)) {
      for (const spec of data.specs) {
        for (const test of spec.tests || []) {
          total += 1;
          if (test.state === 'passed' || test.status === 'passed') passed += 1;
        }
      }
    }
  }
  return { passed, total, htmlFile };
}

function readPlaywrightStats() {
  const jsonPath = path.join(REPORTS, 'playwright', 'results.json');
  const data = readJsonSafe(jsonPath);
  if (!data?.stats) return { passed: 0, total: 0 };
  const passed = Number(data.stats.expected || 0);
  const failed = Number(data.stats.unexpected || 0);
  const flaky = Number(data.stats.flaky || 0);
  const skipped = Number(data.stats.skipped || 0);
  return { passed, total: passed + failed + flaky + skipped };
}

function readMutationStats() {
  const jsonPath = path.join(REPORTS, 'e2e-mutants', 'e2e-mutants.json');
  const data = readJsonSafe(jsonPath);
  if (!data) return { scorePct: 'N/A', killed: 0, scored: 0 };
  const summary = data.summary || data.totals || data;
  const killed = Number(summary.killed ?? 0);
  const survived = Number(summary.survived ?? 0);
  const scored = Number(summary.scored ?? killed + survived);
  const score =
    typeof summary.score === 'number'
      ? summary.score
      : scored > 0
        ? killed / scored
        : 0;
  return {
    scorePct: `${(score * 100).toFixed(1)}%`,
    killed,
    scored,
  };
}

cleanDir(SITE);

// 1. Copy Cypress Neo Reporter HTML
const cyStats = readCypressStats();
const cyDir = path.join(REPORTS, 'cypress');
if (fs.existsSync(cyDir)) {
  copyDir(cyDir, path.join(SITE, 'cypress'));
  if (cyStats.htmlFile && cyStats.htmlFile !== 'index.html') {
    fs.copyFileSync(
      path.join(cyDir, cyStats.htmlFile),
      path.join(SITE, 'cypress', 'index.html'),
    );
  }
}

// 2. Copy Playwright HTML report
const pwDir = path.join(REPORTS, 'playwright');
if (fs.existsSync(pwDir)) {
  copyDir(pwDir, path.join(SITE, 'playwright'));
}
const pwStats = readPlaywrightStats();

// 3. Copy e2e-mutants HTML report
const mutDir = path.join(REPORTS, 'e2e-mutants');
if (fs.existsSync(mutDir)) {
  copyDir(mutDir, path.join(SITE, 'mutants'));
  const mutHtml = path.join(mutDir, 'e2e-mutants.html');
  if (fs.existsSync(mutHtml)) {
    fs.copyFileSync(mutHtml, path.join(SITE, 'mutants', 'index.html'));
  }
}
const mutStats = readMutationStats();

const pkg = readJsonSafe(path.join(ROOT, 'package.json')) || {};
const deps = pkg.devDependencies || {};
const generatedAt = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';

const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>RealWorld E2E Quality Reports · Cypress 16 vs Playwright 1.66</title>
  <style>
    :root {
      color-scheme: dark;
      --bg: #070c18;
      --surface: #0f172a;
      --card: #162136;
      --border: #334155;
      --text: #f8fafc;
      --muted: #cbd5e1;
      --emerald: #34d399;
      --sky: #38bdf8;
      --violet: #a78bfa;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      background: radial-gradient(circle at 20% 0%, #13223e, var(--bg) 55%);
      color: var(--text);
      line-height: 1.55;
    }
    header, main, footer {
      max-width: 1040px;
      margin: 0 auto;
      padding: 1.5rem;
    }
    header {
      padding-top: 3rem;
      padding-bottom: 1rem;
    }
    .eyebrow {
      display: inline-block;
      font-size: 0.78rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--emerald);
      background: #062c22;
      border: 1px solid #065f46;
      border-radius: 999px;
      padding: 0.25rem 0.75rem;
      margin-bottom: 0.85rem;
    }
    h1 {
      margin: 0 0 0.6rem;
      font-size: clamp(1.85rem, 3vw, 2.6rem);
      line-height: 1.15;
    }
    .lead {
      margin: 0;
      max-width: 72ch;
      color: var(--muted);
      font-size: 1.05rem;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(290px, 1fr));
      gap: 1.25rem;
      margin-top: 1.75rem;
    }
    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 1.5rem;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 1rem;
    }
    .card h2 {
      margin: 0 0 0.35rem;
      font-size: 1.25rem;
    }
    .card p {
      margin: 0;
      color: var(--muted);
      font-size: 0.95rem;
    }
    .metric {
      font-size: 1.9rem;
      font-weight: 800;
      margin: 0.65rem 0;
      font-variant-numeric: tabular-nums;
    }
    .metric.cy { color: var(--emerald); }
    .metric.pw { color: var(--sky); }
    .metric.mut { color: var(--violet); }
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-height: 44px;
      padding: 0.6rem 1.1rem;
      border-radius: 8px;
      font-weight: 700;
      text-decoration: none;
      border: 1px solid var(--border);
      background: var(--card);
      color: var(--text);
    }
    .btn:hover {
      border-color: var(--emerald);
      background: #1e2d48;
    }
    .btn:focus-visible {
      outline: 3px solid var(--sky);
      outline-offset: 2px;
    }
    .meta-bar {
      margin-top: 2rem;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 1rem 1.25rem;
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem 1.5rem;
      color: var(--muted);
      font-size: 0.9rem;
    }
    .meta-bar a {
      color: #7dd3fc;
    }
    footer {
      color: var(--muted);
      font-size: 0.85rem;
      border-top: 1px solid var(--border);
      margin-top: 2rem;
    }
  </style>
</head>
<body>
  <header>
    <span class="eyebrow">Live CI Quality Portal · GitHub Pages</span>
    <h1>RealWorld Banking E2E Showcase</h1>
    <p class="lead">
      Side-by-side full-stack end-to-end test architecture comparing Cypress 16.5 and Playwright 1.66 against a deterministic Real World Banking application, gated by response mutation testing.
    </p>
  </header>
  <main>
    <div class="grid">
      <article class="card">
        <div>
          <h2>Cypress 16 + Neo Reporter</h2>
          <p class="metric cy">${cyStats.passed} / ${cyStats.total} passed</p>
          <p>Native <code>cy.getByRole()</code>, <code>cy.press()</code>, <code>cy.session()</code>, <code>Cypress.expose()</code>, <code>cy.env()</code>, <code>cy.origin()</code> SSO, and phased AI-triage step reporting.</p>
        </div>
        <a class="btn" href="./cypress/">Open Cypress Neo Report →</a>
      </article>

      <article class="card">
        <div>
          <h2>Playwright 1.66 HTML Report</h2>
          <p class="metric pw">${pwStats.passed} / ${pwStats.total} passed</p>
          <p>Official Playwright Test Agents (Planner, Generator, Healer), custom fixtures, <code>storageState</code>, ARIA snapshots, <code>page.clock</code>, <code>@axe-core/playwright</code> WCAG 2.2 AA, and multi-origin SSO.</p>
        </div>
        <a class="btn" href="./playwright/">Open Playwright HTML Report →</a>
      </article>

      <article class="card">
        <div>
          <h2>e2e-mutants Mutation Gate</h2>
          <p class="metric mut">${mutStats.scorePct}</p>
          <p>${mutStats.killed} of ${mutStats.scored} scored API payload mutants killed across financial ledger assertions, verifying tests assert real rendered values instead of mere visibility.</p>
        </div>
        <a class="btn" href="./mutants/">Open Mutation Report →</a>
      </article>
    </div>

    <section class="meta-bar" aria-label="Build details">
      <span><strong>Cypress:</strong> ${deps.cypress || '16.5.1'}</span>
      <span><strong>Playwright:</strong> ${deps['@playwright/test'] || '1.66.0'}</span>
      <span><strong>Neo Reporter:</strong> ${deps['cypress-neo-reporter'] || '2.1.1'}</span>
      <span><strong>e2e-mutants:</strong> ${deps['e2e-mutants'] || '0.1.0'}</span>
      <span><strong>Generated:</strong> ${generatedAt}</span>
      <a href="https://github.com/mcello23/e2e-realworld-cypress-playwright">View Source on GitHub</a>
    </section>
  </main>
  <footer>
    MIT License · Maintained by Marcelo Costa (<a href="https://github.com/mcello23" style="color: #7dd3fc;">@mcello23</a>)
  </footer>
</body>
</html>
`;

fs.writeFileSync(path.join(SITE, 'index.html'), html, 'utf8');
console.log(
  `Built GitHub Pages portal in site/ (Cypress ${cyStats.passed}/${cyStats.total}, Playwright ${pwStats.passed}/${pwStats.total}, Mutations ${mutStats.scorePct})`,
);
