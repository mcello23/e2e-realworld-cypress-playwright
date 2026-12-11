import { test, expect } from '../fixtures/auth.fixture';

test.describe('Transactions & Network Route Interception', () => {
  test('submits a P2P payment and verifies deducted balance', async ({ authedPage }) => {
    await authedPage.goto('/transaction/new');
    await authedPage.getByRole('combobox', { name: 'Recipient' }).selectOption({
      label: 'Arely Kertzmann (@Tavares_Barrows)',
    });
    await authedPage.getByRole('textbox', { name: 'Amount (USD)' }).fill('125.00');
    await authedPage.getByRole('textbox', { name: 'Add a note' }).fill('Studio equipment rental');

    const responsePromise = authedPage.waitForResponse(
      (res) => res.url().endsWith('/api/transactions') && res.request().method() === 'POST',
    );
    await authedPage.getByRole('button', { name: 'Submit Payment' }).click();
    const res = await responsePromise;
    expect(res.status()).toBe(201);

    await expect(authedPage.getByRole('heading', { name: 'Transaction Detail' })).toBeVisible();
    await expect(authedPage.getByText('Studio equipment rental')).toBeVisible();
    await expect(authedPage.locator('[data-test="tx-status"]')).toHaveText('complete');
    await expect(authedPage.locator('[data-test="user-balance"]')).toHaveText('$1,725.25');
  });

  test('injects an HTTP 500 failure via page.route() and verifies Retry recovery', async ({
    authedPage,
  }) => {
    let attempts = 0;
    await authedPage.route('**/api/transactions/public', async (route) => {
      attempts += 1;
      if (attempts === 1) {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Injected gateway outage' }),
        });
        return;
      }
      await route.continue();
    });

    await authedPage.goto('/');
    await expect(authedPage.getByRole('alert')).toContainText('Unable to load transactions (HTTP 500).');
    await authedPage.getByRole('button', { name: 'Retry' }).click();

    await expect(authedPage.getByRole('list', { name: 'Everyone transactions' })).toContainText(
      'Monthly fiber internet split',
    );
    expect(attempts).toBe(2);
  });

  test('stubs /api/transactions/personal with synthetic fixture data via page.route()', async ({
    authedPage,
  }) => {
    await authedPage.route('**/api/transactions/personal', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          transactions: [
            {
              id: 'tx-stub-999',
              type: 'payment',
              status: 'complete',
              amount: 250,
              description: 'Mocked wire settlement',
              createdAt: '2026-12-10T10:00:00.000Z',
              senderId: 'u-heath93',
              receiverId: 'u-tavares',
              senderName: 'Ted Parisian',
              receiverName: 'Arely Kertzmann',
              likes: [],
              likeCount: 0,
              comments: [],
            },
          ],
        }),
      });
    });

    await authedPage.goto('/');
    await authedPage.getByRole('tab', { name: 'Mine' }).click();
    await expect(authedPage.getByRole('list', { name: 'Mine transactions' })).toContainText(
      'Mocked wire settlement',
    );
    await expect(authedPage.getByRole('list', { name: 'Mine transactions' })).toContainText('$250.00');
  });
});
