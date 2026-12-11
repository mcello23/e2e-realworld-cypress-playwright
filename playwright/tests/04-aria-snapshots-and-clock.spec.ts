import { test, expect } from '../fixtures/auth.fixture';

test.describe('ARIA Snapshots, Deterministic Clock & Social Interactions', () => {
  test('matches semantic ARIA snapshots for navigation, feed tabs, and ledger statement', async ({
    authedPage,
  }) => {
    await authedPage.goto('/');
    await expect(authedPage.getByRole('navigation', { name: 'Primary' })).toMatchAriaSnapshot(`
      - navigation "Primary":
        - list:
          - listitem:
            - link "Home"
          - listitem:
            - link "Bank Accounts"
          - listitem:
            - link "Ledger"
          - listitem:
            - link /Notifications \\d+/
          - listitem:
            - link "My Account"
          - listitem:
            - link "New"
          - listitem:
            - button "Sign Out"
    `);

    await expect(authedPage.getByRole('tablist', { name: 'Transaction feeds' })).toMatchAriaSnapshot(`
      - tablist "Transaction feeds":
        - tab "Everyone" [selected]
        - tab "Friends"
        - tab "Mine"
    `);

    await authedPage.goto('/ledger');
    await expect(authedPage.locator('.ledger-table')).toMatchAriaSnapshot(`
      - table "Account ledger statement details":
        - rowgroup:
          - row "Account Holder Ted Parisian":
            - rowheader "Account Holder"
            - cell "Ted Parisian"
          - row "Account Tier Premier Checking":
            - rowheader "Account Tier"
            - cell "Premier Checking"
          - row "Primary Bank Waters-Kuhlman Credit Union":
            - rowheader "Primary Bank"
            - cell "Waters-Kuhlman Credit Union"
          - row "Routing Code 110000015":
            - rowheader "Routing Code"
            - cell "110000015"
          - row "Last Statement Date 2026-11-30":
            - rowheader "Last Statement Date"
            - cell "2026-11-30"
    `);
  });

  test('controls UTC clock and statement sync countdown with page.clock', async ({ authedPage }) => {
    await authedPage.clock.install({ time: new Date('2026-12-15T10:00:00Z') });
    await authedPage.clock.pauseAt(new Date('2026-12-15T10:00:00Z'));

    await authedPage.goto('/');
    await expect(authedPage.locator('#live-clock')).toHaveText('2026-12-15 10:00:00 UTC');
    await expect(authedPage.locator('#sync-status')).toHaveText('Next sync in 30s');

    await authedPage.clock.runFor('00:10');
    await expect(authedPage.locator('#live-clock')).toHaveText('2026-12-15 10:00:10 UTC');
    await expect(authedPage.locator('#sync-status')).toHaveText('Next sync in 20s');

    await authedPage.clock.runFor('00:20');
    await expect(authedPage.locator('#live-clock')).toHaveText('2026-12-15 10:00:30 UTC');
    await expect(authedPage.locator('#sync-status')).toHaveText('Statement synced');
  });

  test('navigates tabs via keyboard, likes, comments, and dismisses notifications', async ({
    authedPage,
  }) => {
    await authedPage.goto('/');
    const everyoneTab = authedPage.getByRole('tab', { name: 'Everyone' });
    await everyoneTab.focus();
    await authedPage.keyboard.press('ArrowRight');
    await expect(authedPage.getByRole('tab', { name: 'Friends' })).toHaveAttribute('aria-selected', 'true');

    await authedPage.goto('/transaction/tx-1');
    await authedPage.getByRole('button', { name: 'Like (1)' }).click();
    await expect(authedPage.getByRole('button', { name: 'Liked (2)' })).toBeVisible();

    await authedPage.getByRole('textbox', { name: 'Write a comment' }).fill('Verified by Playwright 1.66');
    await authedPage.getByRole('button', { name: 'Post Comment' }).click();
    await expect(authedPage.getByRole('list', { name: 'Transaction comments' })).toContainText(
      'Ted Parisian: Verified by Playwright 1.66',
    );

    await authedPage.getByRole('link', { name: /Notifications/ }).click();
    await expect(authedPage.locator('[data-test="notification-item"]')).toHaveCount(3);
    await authedPage.locator('[data-test="notification-item"]').first().getByRole('button', { name: /Dismiss/ }).click();
    await expect(authedPage.locator('[data-test="notification-item"]')).toHaveCount(2);
    await expect(authedPage.locator('#nav-notifications-badge')).toHaveText('2');
  });
});
