import { test, expect } from '../fixtures/auth.fixture';

test.describe('RealWorld Banking Seed', () => {
  test('seed authenticated workspace for Playwright Test Agents', async ({ authedPage }) => {
    await authedPage.goto('/');
    await expect(authedPage.getByRole('heading', { name: 'Transactions' })).toBeVisible();
    await expect(authedPage.getByRole('tablist', { name: 'Transaction feeds' })).toBeVisible();
  });
});
