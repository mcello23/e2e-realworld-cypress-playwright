# Cypress 16 Live Debugging (`cypress tap`) & AI Steps (`cy.prompt()`)

Cypress 16 introduces two complementary agent-friendly capabilities alongside native `cy.getByRole()` and `cy.press()`:

1. **`cypress tap`** — a local CLI bridge into an active `cypress open` session so developers and coding agents can run specs, read the reporter command log, time-travel pin snapshots, and query the live AUT DOM and ARIA accessibility tree as JSON.
2. **`cy.prompt()`** — an experimental natural-language command that generates and executes Cypress steps directly from plain English instructions.

---

## 1. Live Session Inspection with `cypress tap`

Start the application servers and open-mode Cypress in one terminal:

```bash
npm run test:cypress:open
```

In a second terminal (or from an AI coding agent such as Claude Code using [`.claude/skills/cypress-tap/SKILL.md`](../.claude/skills/cypress-tap/SKILL.md)), query the live session:

```bash
# 1. Discover active open-mode Cypress sessions
npx cypress tap sessions --json

# 2. Check lifecycle stage and previous startedAt timestamp
npx cypress tap status --json

# 3. List runnable specs (most recently modified first)
npx cypress tap specs --json

# 4. Trigger a spec run (returns immediately; poll `status` until `startedAt` changes)
npx cypress tap run cypress/e2e/02-bank-accounts-getbyrole.cy.ts --json

# 5. Inspect spec summary and individual test command log
npx cypress tap reporter --json
npx cypress tap reporter --test-id <test-id> --json

# 6. Inspect a single command's console properties and snapshots
npx cypress tap command --test-id <test-id> --command-id <command-id> --depth all --json

# 7. Time-travel pin a command's DOM snapshot into the live AUT frame
npx cypress tap pin --test-id <test-id> --command-id <command-id> --at after --json

# 8. Query the pinned (or live) ARIA tree, HTML subtree, or single element box/styles
npx cypress tap aria --selector main --max-nodes 200 --json
npx cypress tap dom --selector "#panel-feed" --max-chars 8000 --json
npx cypress tap inspect --selector "button[type=submit]" --json

# 9. Release the pinned snapshot
npx cypress tap pin --clear --json
```

> **Tip (VS Code / Agent Terminals):** If `ELECTRON_RUN_AS_NODE=1` is exported in your shell, unset it first (`env -u ELECTRON_RUN_AS_NODE npx cypress tap ...`). Both `scripts/with-servers.mjs` and `scripts/cypress-tap-demo.mjs` strip it automatically.

### Runnable Demo & CI Verification

- **CI / Headless verification:** `npm run tap:verify` (`node scripts/cypress-tap-demo.mjs --verify`) confirms all 10 `cypress tap` subcommands exist and verifies `sessions --json` and `status --json` exit cleanly.
- **Interactive live inspection:** `npm run tap:demo` attaches to a running `cypress open` session and prints `sessions`, `status`, `specs`, `reporter`, and the live `main` ARIA tree.

---

## 2. Natural-Language Authoring with `cy.prompt()`

Cypress 16 exposes the typed `cy.prompt(steps, options?)` command (`cypress.d.ts`):

```ts
// Requires `experimentalPromptCommand: true` in cypress.config.ts
// and an authenticated Cypress Cloud project to generate/cache steps.
describe('Natural-language banking flow (experimental cy.prompt)', () => {
  it('links a bank account using natural-language steps', () => {
    cy.seedDatabase();
    cy.loginByApi('Heath93');
    cy.visit('/bankaccounts');

    cy.prompt(
      [
        'Click the "Create Bank Account" button',
        'Type {{bankName}} into the Bank Name field',
        'Type {{routing}} into the Routing Number field',
        'Type {{account}} into the Account Number field',
        'Click "Save Bank Account" and verify {{bankName}} appears in Linked bank accounts',
      ],
      {
        placeholders: {
          bankName: 'Meridian National Bank',
          routing: '071000013',
          account: '9910452381',
        },
      },
    );
  });
});
```

### How `cy.prompt()` Compares to Playwright 1.66 Test Agents

| Dimension | Cypress 16 (`cypress tap` + `cy.prompt()`) | Playwright 1.66 Test Agents (`init-agents`) |
| --- | --- | --- |
| **Execution model** | `cypress tap` drives live open-mode browser via CLI JSON; `cy.prompt()` resolves natural-language steps through Cypress Cloud | Planner, Generator, and Healer agent prompts in `.claude/agents/` drive Playwright MCP (`.mcp.json`) against `seed.spec.ts` |
| **Determinism in CI** | Deterministic compiled specs (`cy.getByRole`, `cy.press`) run offline; `cypress tap` accelerates interactive local authoring | Planner outputs Markdown test plans (`playwright/specs/rwa-banking.plan.md`), Generator writes standard `.spec.ts` files that run offline in CI |
| **Assertion quality check** | Verified quantitatively with [`e2e-mutants`](https://github.com/mcello23/e2e-mutants) response mutation testing | Verified structurally with `toMatchAriaSnapshot()` and `@axe-core/playwright` WCAG 2.2 AA audits |
