---
name: cypress-tap
description: Discover, control, run, and inspect an open-mode Cypress 16 session directly from the CLI using `cypress tap` (`sessions`, `status`, `specs`, `run`, `dom`, `aria`, `inspect`, `command`, `reporter`, `pin`) with `--json` output for fast, deterministic AI debugging and test authoring.
---

# Cypress 16 `cypress tap` Live Debugging Skill

Use `cypress tap` whenever a local open-mode Cypress 16 session is running (`npm run test:cypress:open`) and you want to run specs, poll run status, inspect the live application-under-test (AUT) DOM or ARIA tree, or time-travel pin command snapshots without leaving the terminal.

## Prerequisites

- Cypress 16.5+ running in open mode with a Chromium-based browser (Chrome, Chromium, Edge, or Electron).
- Strip `ELECTRON_RUN_AS_NODE` in VS Code or agent shells before invoking Cypress (`env -u ELECTRON_RUN_AS_NODE npx cypress tap ...`).
- Always pass `--json` when parsing results programmatically.

## Core Commands (Verified Against Cypress 16.5.1)

| Command | Purpose | Key Flags |
| --- | --- | --- |
| `npx cypress tap sessions --json` | List reachable open-mode Cypress sessions and PIDs | `-s, --session <pid>`, `--timeout <ms>` |
| `npx cypress tap status --json` | Lifecycle stage (`not connected`, `error`, `browser not selected`, `spec not selected`, `loading`, `running`, `passed`, `failed`) + `startedAt` | `-s, --session <pid>`, `--json` |
| `npx cypress tap specs --json` | List project-relative specs sorted by last modified | `-s, --session <pid>`, `--json` |
| `npx cypress tap run <spec> --json` | Trigger a spec run asynchronously; poll `status` until `startedAt` changes and reaches `passed`/`failed` | `-s, --session <pid>`, `--json` |
| `npx cypress tap reporter --json` | Spec summary with test IDs; add `-t, --test-id <id>` for full hooks, routes, command log, and failure output | `-t, --test-id <id>`, `-a, --attempt <n>` |
| `npx cypress tap command -t <test-id> -c <cmd-id> --json` | Inspect one command row, pinnable snapshots, and console properties | `-t`, `-c`, `-a, --attempt`, `-d, --depth <n\|all>` |
| `npx cypress tap pin -t <test-id> -c <cmd-id> --at after --json` | Time-travel pin a command's DOM snapshot into the live AUT frame | `-t`, `-c`, `--at <before\|after\|1-based>`, `--clear` |
| `npx cypress tap aria --json` | Compact ARIA accessibility tree (roles, names, states) rooted at `body` or `--selector` | `-e, --selector <css>`, `-m, --max-nodes <n>`, `--at <0-based>` |
| `npx cypress tap dom --json` | Read HTML of a single element matching `--selector` (capped browser-side) | `-e, --selector <css>`, `-m, --max-chars <n>`, `--at <0-based>` |
| `npx cypress tap inspect -e <css> --json` | Tag, attributes, curated computed styles, box model, and element ARIA node | `-e, --selector <css>`, `--at <0-based>` |

## Recommended Debug Loop

1. **Discover session:** `env -u ELECTRON_RUN_AS_NODE npx cypress tap sessions --json`
2. **Capture baseline timestamp:** `env -u ELECTRON_RUN_AS_NODE npx cypress tap status --json` (record `startedAt`).
3. **Run target spec:** `env -u ELECTRON_RUN_AS_NODE npx cypress tap run cypress/e2e/02-bank-accounts-getbyrole.cy.ts --json`
4. **Poll until settled:** Wait until `status` is `passed` or `failed` with a **new** `startedAt` value.
5. **Inspect failures:**
   - Run `npx cypress tap reporter --json` to get failing `test-id`.
   - Run `npx cypress tap reporter --test-id <test-id> --json` to read the command log and error.
   - Pin the failing command's snapshot: `npx cypress tap pin --test-id <test-id> --command-id <cmd-id> --at after --json`.
   - Inspect live ARIA roles (`npx cypress tap aria --selector main --json`) to derive native `cy.getByRole()` selectors.
   - Release the pin when done: `npx cypress tap pin --clear --json`.

## Verification Script in This Repo

- Verify CLI surface in CI (no GUI required): `npm run tap:verify`
- Inspect a live open-mode session: `npm run tap:demo`
