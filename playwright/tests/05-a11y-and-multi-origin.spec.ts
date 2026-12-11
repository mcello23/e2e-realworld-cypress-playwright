import AxeBuilder from '@axe-core/playwright';
import { test, expect, DEMO_PASSWORD, SSO_URL } from '../fixtures/auth.fixture';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

test.describe('WCAG 2.2 AA Accessibility & Multi-Origin Partner SSO', () => {
  test('passes axe-core WCAG 2.2 AA audit across key banking screens', async ({
    page,
    authedPage,
    rwaApi,
  }) => {
    await rwaApi.seed();

    // Unauthenticated Sign In screen
    await page.goto('/signin');
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    const signInAudit = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    expect(signInAudit.violations).toEqual([]);

    // Authenticated screens: Home Feed, Bank Accounts, Account Ledger
    for (const route of ['/', '/bankaccounts', '/ledger']) {
      await authedPage.goto(route);
      await expect(authedPage.getByRole('main')).toBeVisible();
      const audit = await new AxeBuilder({ page: authedPage }).withTags(WCAG_TAGS).analyze();
      expect(audit.violations, `WCAG violations on ${route}`).toEqual([]);
    }
  });

  test('completes real cross-origin Partner SSO sign-in on 127.0.0.1:3002', async ({
    page,
    rwaApi,
  }) => {
    await rwaApi.seed();
    await page.goto('/signin');

    await page.getByRole('link', { name: 'Sign in with Partner SSO' }).click();
    await expect(page).toHaveURL(new RegExp(`^${SSO_URL.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/authorize`));
    await expect(page.getByRole('heading', { name: 'Partner SSO Identity Provider' })).toBeVisible();

    // Verify accessibility on the secondary identity provider origin as well
    const ssoAudit = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    expect(ssoAudit.violations).toEqual([]);

    await page.getByRole('textbox', { name: 'Corporate Username' }).fill('Heath93');
    await page.getByLabel('SSO Password').fill(DEMO_PASSWORD);
    await page.getByRole('button', { name: 'Authorize & Continue' }).click();

    await expect(page).toHaveURL('http://127.0.0.1:3001/');
    await expect(page.getByRole('heading', { name: 'Transactions' })).toBeVisible();
    await expect(page.getByText('Signed in via Partner SSO as Ted Parisian.')).toBeVisible();
    await expect(page.locator('[data-test="user-balance"]')).toHaveText('$1,850.25');
  });
});
