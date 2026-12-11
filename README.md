# RealWorld Banking E2E Showcase — Cypress 16.5 vs Playwright 1.66

[![CI & Live Quality Reports](https://github.com/mcello23/e2e-realworld-cypress-playwright/actions/workflows/ci.yml/badge.svg)](https://github.com/mcello23/e2e-realworld-cypress-playwright/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-emerald.svg)](LICENSE)

A self-contained, zero-flake reference repository comparing **Cypress 16.5.1** and **Playwright 1.66.0** side-by-side against a full-stack **Real World Banking App** (modeled on the Cypress Real World App domain) with a live secondary Partner SSO origin, mutation-tested E2E assertions, and published HTML reports on GitHub Pages.

## Live CI Reports (GitHub Pages)

- **Quality Portal:** https://mcello23.github.io/e2e-realworld-cypress-playwright/
- **Cypress 16 + Neo Reporter:** https://mcello23.github.io/e2e-realworld-cypress-playwright/cypress/
- **Playwright 1.66 HTML Report:** https://mcello23.github.io/e2e-realworld-cypress-playwright/playwright/
- **e2e-mutants Mutation Gate:** https://mcello23.github.io/e2e-realworld-cypress-playwright/mutants/

---

## Architecture

```mermaid
flowchart LR
  subgraph Runners["Test Runners (Node 24)"]
    CY["Cypress 16.5.1\nChrome + cypress-neo-reporter\n+ e2e-mutants"]
    PW["Playwright 1.66.0\nChromium + Test Agents\n+ @axe-core/playwright"]
  end

  subgraph Servers["Zero-Dep Local Servers"]
    APP["RealWorld Banking App\nhttp://127.0.0.1:3001\nSPA + JSON API + HttpOnly Auth\nPOST /testData/seed"]
    SSO["Partner SSO IdP\nhttp://127.0.0.1:3002\nHMAC-SHA256 Ticket Handoff"]
  end

  subgraph Reports["Published GitHub Pages (site/)"]
    R1["site/cypress/\nNeo Reporter HTML"]
    R2["site/playwright/\nPlaywright HTML"]
    R3["site/mutants/\ne2e-mutants HTML"]
  end

  CY --> APP
  CY -->|"cy.origin()"| SSO
  PW --> APP
  PW -->|"Multi-origin SSO"| SSO
  SSO -->|"302 /auth/sso/callback?ticket=..."| APP
  CY --> R1
  CY --> R3
  PW --> R2
```

---

## Feature Comparison Matrix (Cypress 16.5 vs Playwright 1.66)

| Capability | Cypress 16.5.1 (`cypress/`) | Playwright 1.66.0 (`playwright/`) |
| --- | --- | --- |
| **Role-based locators** | Native `cy.getByRole()` (zero `@testing-library/cypress`) | Native `page.getByRole()` |
| **Session & Auth reuse** | `cy.session()` with `/api/auth/me` JSON validation | Custom `test.extend()` fixtures + `storageState` |
| **Public vs secret config** | `Cypress.expose()` + async `cy.env(['demoPassword'], { log: false })` | Typed fixture env helpers (`playwright/fixtures/auth.fixture.ts`) |
| **Real keyboard events** | `cy.press(Cypress.Keyboard.Keys.RIGHT / TAB)` + `keystrokeDelay: 0` | `page.keyboard.press('ArrowRight')` |
| **Network interception & resilience** | `cy.intercept()` spying + HTTP 500 injection & Retry recovery | `page.route()` HTTP 500 error injection + synthetic stubbing |
| **Deterministic clock** | `cy.clock()` + `cy.tick()` controlling UTC clock & sync countdown | `page.clock.install()` + `page.clock.pauseAt()` + `page.clock.runFor()` |
| **Cross-origin SSO** | `cy.origin('http://127.0.0.1:3002', ...)` real HMAC ticket handoff | Native multi-origin navigation across `127.0.0.1:3001` & `:3002` |
| **Accessibility & ARIA** | Native ARIA landmarks, `<dialog>`, `role="tablist"` checks | `toMatchAriaSnapshot()` + `@axe-core/playwright` WCAG 2.2 AA |
| **Assertion quality gate** | [`e2e-mutants`](https://github.com/mcello23/e2e-mutants) API payload mutation testing (`--min-score 0.5`) | Structural ARIA snapshots + response verification |
| **AI agent workflows** | `cypress tap` live open-mode CLI + `cy.prompt()` docs | Official `npx playwright init-agents --loop=claude` (Planner, Generator, Healer) |
| **HTML Reporting** | [`cypress-neo-reporter`](https://github.com/mcello23/cypress-neo-reporter) (`cy.step`, `cy.businessGoal`, AI triage) | Built-in Playwright HTML + JSON reporter |

---

## Quick Start

Requires **Node.js 24+** and Google Chrome / Chromium.

```bash
npm ci
npx cypress install
npx playwright install chromium

# Run everything locally (starts both 127.0.0.1:3001 and 127.0.0.1:3002 automatically)
npm run test:all
```

Individual commands:

```bash
npm run typecheck         # TypeScript 7 strict typecheck across both suites
npm run test:cypress      # Run 6 Cypress 16 specs in Chrome -> reports/cypress/
npm run test:playwright   # Run 6 Playwright 1.66 specs in Chromium -> reports/playwright/
npm run test:mutations    # Run e2e-mutants mutation gate -> reports/e2e-mutants/
npm run tap:verify        # Verify cypress tap CLI surface in CI/headless shells
npm run tap:demo          # Query a live open-mode Cypress session via cypress tap
npm run build:pages       # Assemble unified GitHub Pages portal in site/
```

### Pointing at an Upstream `cypress-io/cypress-realworld-app` Instance

`scripts/with-servers.mjs`, `cypress.config.ts`, and `playwright.config.ts` respect `BASE_URL`. When `BASE_URL` points to an external server (for example `http://localhost:3000` running `cypress-io/cypress-realworld-app`), `scripts/with-servers.mjs` skips starting the built-in app server:

```bash
BASE_URL=http://localhost:3000 RWA_DEMO_PASSWORD=s3cret npm run test:cypress
BASE_URL=http://localhost:3000 RWA_DEMO_PASSWORD=s3cret npm run test:playwright
```

---

## Agent Workflows: `cypress tap` & Playwright Test Agents

### Cypress 16 `cypress tap` + `cy.prompt()`
- Skill definition: [`.claude/skills/cypress-tap/SKILL.md`](.claude/skills/cypress-tap/SKILL.md)
- Detailed guide: [`docs/cypress-tap-and-prompt.md`](docs/cypress-tap-and-prompt.md)
- Runnable verification/demo CLI: [`scripts/cypress-tap-demo.mjs`](scripts/cypress-tap-demo.mjs)

### Playwright 1.66 Test Agents
Generated directly with `npx playwright init-agents --loop=claude`:
- Planner / Generator / Healer definitions: `.claude/agents/playwright-test-*.md`
- MCP server config: `.mcp.json`
- Authenticated seed test: [`playwright/tests/seed.spec.ts`](playwright/tests/seed.spec.ts)
- Planner-format test plan: [`playwright/specs/rwa-banking.plan.md`](playwright/specs/rwa-banking.plan.md)

---

## License

[MIT](LICENSE) © 2026 Marcelo Costa ([@mcello23](https://github.com/mcello23))
