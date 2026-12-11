import fs from 'node:fs';
import path from 'node:path';
import { test, expect, DEMO_PASSWORD } from '../fixtures/auth.fixture';

test.describe('Authentication, Custom Fixtures & storageState', () => {
  test('persists HttpOnly auth via storageState and restores session in a fresh context', async ({
    browser,
    baseURL,
    rwaApi,
  }) => {
    await rwaApi.seed();
    const authDir = path.resolve('playwright/.auth');
    fs.mkdirSync(authDir, { recursive: true });
    const storagePath = path.join(authDir, 'heath93.json');

    // Authenticate through the UI in an isolated context and capture storageState
    const loginContext = await browser.newContext({ baseURL });
    const loginPage = await loginContext.newPage();
    await loginPage.goto('/signin');
    await loginPage.getByRole('textbox', { name: 'Username' }).fill('Heath93');
    await loginPage.getByLabel('Password').fill(DEMO_PASSWORD);
    await loginPage.getByRole('button', { name: 'Sign In' }).click();
    await expect(loginPage.getByRole('heading', { name: 'Transactions' })).toBeVisible();
    await loginContext.storageState({ path: storagePath });
    await loginContext.close();

    // Open a brand new context initialized from storageState — zero login UI needed
    const restoredContext = await browser.newContext({ baseURL, storageState: storagePath });
    const restoredPage = await restoredContext.newPage();
    await restoredPage.goto('/');
    await expect(restoredPage.getByRole('heading', { name: 'Transactions' })).toBeVisible();
    await expect(restoredPage.locator('[data-test="user-summary"]')).toContainText('Ted Parisian');
    await expect(restoredPage.locator('[data-test="user-balance"]')).toHaveText('$1,850.25');

    const meRes = await restoredContext.request.get('/api/auth/me');
    expect(meRes.status()).toBe(200);
    const meJson = (await meRes.json()) as { user: { username: string } };
    expect(meJson.user.username).toBe('Heath93');

    await restoredContext.close();
  });

  test('shows an accessible alert on invalid credentials', async ({ page, rwaApi }) => {
    await rwaApi.seed();
    await page.goto('/signin');
    await page.getByRole('textbox', { name: 'Username' }).fill('Heath93');
    await page.getByLabel('Password').fill('not-valid');
    await page.getByRole('button', { name: 'Sign In' }).click();

    await expect(page.getByRole('alert')).toContainText('Username or password is invalid.');
    await expect(page).toHaveURL(/\/signin$/);
  });

  test('registers a new customer, verifies $500.00 starter balance, and signs out', async ({
    page,
    rwaApi,
  }) => {
    await rwaApi.seed();
    await page.goto('/signup');
    await page.getByRole('textbox', { name: 'First Name' }).fill('Lucas');
    await page.getByRole('textbox', { name: 'Last Name' }).fill('Silveira');
    await page.getByRole('textbox', { name: 'Username' }).fill('lucas_silveira');
    await page.getByLabel('Password').fill(DEMO_PASSWORD);
    await page.getByRole('button', { name: 'Create Account' }).click();

    await expect(page.getByRole('heading', { name: 'Transactions' })).toBeVisible();
    await expect(page.locator('[data-test="user-summary"]')).toContainText('Lucas Silveira');
    await expect(page.locator('[data-test="user-balance"]')).toHaveText('$500.00');

    await page.getByRole('button', { name: 'Sign Out' }).click();
    await expect(page).toHaveURL(/\/signin$/);
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  });
});
