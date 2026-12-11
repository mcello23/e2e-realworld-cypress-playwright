# RealWorld Banking E2E Test Plan (Playwright Planner Format)

## Application Overview

RealWorld Banking is a full-stack peer-to-peer banking application modeled on the Cypress Real World App (RWA) domain, backed by a deterministic Node HTTP/JSON API (`http://127.0.0.1:3001`) and an independent Partner SSO Identity Provider (`http://127.0.0.1:3002`).

- **Seed Endpoint:** `POST /testData/seed` resets users (`Heath93`, `Tavares_Barrows`, `Allie2`, `Katharina_Bernier`), bank accounts, transactions, likes, comments, and notifications.
- **Seed Test:** `playwright/tests/seed.spec.ts` establishes an authenticated session for `Heath93` (`Ted Parisian`).

## Test Scenarios

### 1. Authentication, Session Persistence & Sign Up

#### 1.1 Valid Sign In & `storageState` Session Reuse
- **Steps:**
  1. Seed database via `POST /testData/seed`.
  2. Navigate to `/signin`, fill `Username` (`Heath93`) and `Password`, click `Sign In`.
  3. Save browser context `storageState` and create a fresh browser context initialized with that state.
  4. Visit `/` directly in the new context.
- **Expected:**
  - User lands on `Transactions` heading without seeing `/signin`.
  - Header displays `Ted Parisian` and `$1,850.25`.
  - `GET /api/auth/me` returns HTTP 200 with `user.username === "Heath93"`.

#### 1.2 Invalid Credentials Error Handling
- **Steps:**
  1. Open `/signin` and submit `Heath93` with an invalid password.
- **Expected:**
  - Role `alert` announces `Username or password is invalid.` and URL remains `/signin`.

#### 1.3 New Customer Registration & Sign Out
- **Steps:**
  1. Open `/signup`, submit `First Name`, `Last Name`, `Username`, and `Password`.
  2. Verify welcome state and `$500.00` starter balance.
  3. Click `Sign Out`.
- **Expected:**
  - Session cookie clears and browser redirects to `/signin`.

### 2. Bank Accounts Management

#### 2.1 Create External Bank Account via Native Modal Dialog
- **Steps:**
  1. Open `/bankaccounts` from authenticated seed state.
  2. Click `Create Bank Account` to open native `<dialog>`.
  3. Enter valid `Bank Name` (5+ chars), `Routing Number` (9 digits), and `Account Number` (9-12 digits), then click `Save Bank Account`.
- **Expected:**
  - Dialog closes and new bank account appears inside the `Linked bank accounts` list.

#### 2.2 Bank Account Validation Rules
- **Steps:**
  1. Open `Create Bank Account` dialog and submit short values (`AB`, `99`, `12`).
- **Expected:**
  - Inline error alerts render for all three fields and `aria-invalid="true"` is set.

#### 2.3 Delete Linked Bank Account
- **Steps:**
  1. Seed a bank account via `POST /api/bankaccounts` and load `/bankaccounts`.
  2. Click the account-specific `Delete <Bank Name>` button.
- **Expected:**
  - Account disappears from `Linked bank accounts`.

### 3. Peer-to-Peer Transactions & Network Resilience

#### 3.1 Create Payment & Verify Ledger Balance Update
- **Steps:**
  1. Open `/transaction/new`, select recipient `Arely Kertzmann`, enter amount `125.00` and note, click `Submit Payment`.
- **Expected:**
  - `POST /api/transactions` returns HTTP 201, detail view shows status `complete`, and balance updates to `$1,725.25`.

#### 3.2 HTTP 500 Feed Outage Recovery
- **Steps:**
  1. Intercept the first `GET /api/transactions/public` response with HTTP 500.
  2. Load `/`, confirm error alert, then click `Retry`.
- **Expected:**
  - Second request succeeds (HTTP 200) and renders seeded transactions.

### 4. Accessibility, ARIA Structure, Clock & Social Interactions

#### 4.1 Semantic ARIA Snapshots & Deterministic Clock
- **Steps:**
  1. Snapshot `navigation "Primary"`, `tablist "Transaction feeds"`, and `.ledger-table` via `toMatchAriaSnapshot()`.
  2. Install fixed UTC clock (`2026-12-15T10:00:00Z`) and fast-forward 30 seconds.
- **Expected:**
  - ARIA tree matches expected structure; `#sync-status` transitions to `Statement synced`.

#### 4.2 Keyboard Tabs, Likes, Comments & Notifications Dismiss
- **Steps:**
  1. Switch `Everyone` -> `Friends` with `ArrowRight`.
  2. Open `/transaction/tx-1`, click `Like (1)`, post a comment.
  3. Open `/notifications` and dismiss one notification.
- **Expected:**
  - Like counter increments to `Liked (2)`, comment persists, and unread notification badge decrements from `3` to `2`.

### 5. WCAG 2.2 AA Audit & Cross-Origin Partner SSO

#### 5.1 Automated WCAG 2.2 AA Audit
- **Steps:**
  1. Run `@axe-core/playwright` (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`) on `/signin`, `/`, `/bankaccounts`, `/ledger`, and the Partner SSO page.
- **Expected:**
  - Zero accessibility violations on every audited view.

#### 5.2 Multi-Origin Federated SSO Login (`127.0.0.1:3002` -> `127.0.0.1:3001`)
- **Steps:**
  1. From `/signin`, click `Sign in with Partner SSO`.
  2. Authenticate on `http://127.0.0.1:3002/authorize` as `Heath93`.
- **Expected:**
  - Signed ticket callback redirects back to `http://127.0.0.1:3001/` with active `HttpOnly` session and SSO welcome banner.
