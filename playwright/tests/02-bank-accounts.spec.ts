import { test, expect } from '../fixtures/auth.fixture';

test.describe('Bank Accounts CRUD with Semantic getByRole()', () => {
  test('creates a bank account inside the native modal dialog', async ({ authedPage }) => {
    await authedPage.goto('/bankaccounts');
    await expect(authedPage.getByRole('heading', { name: 'Bank Accounts' })).toBeVisible();

    const list = authedPage.getByRole('list', { name: 'Linked bank accounts' });
    await expect(list).toContainText('Waters-Kuhlman Credit Union');
    await expect(list).toContainText('Harborview Savings Bank');

    await authedPage.getByRole('button', { name: 'Create Bank Account' }).click();
    const dialog = authedPage.getByRole('dialog', { name: 'Create Bank Account' });
    await expect(dialog).toBeVisible();

    await dialog.getByRole('textbox', { name: /Bank Name/i }).fill('Summit Federal Credit Union');
    await dialog.getByRole('textbox', { name: /Routing Number/i }).fill('061000104');
    await dialog.getByRole('textbox', { name: /Account Number/i }).fill('3309481122');
    await dialog.getByRole('button', { name: 'Save Bank Account' }).click();

    await expect(dialog).toBeHidden();
    await expect(list).toContainText('Summit Federal Credit Union');
    await expect(list).toContainText('Routing 061000104');
  });

  test('validates malformed routing and account numbers accessibly', async ({ authedPage }) => {
    await authedPage.goto('/bankaccounts');
    await authedPage.getByRole('button', { name: 'Create Bank Account' }).click();
    const dialog = authedPage.getByRole('dialog', { name: 'Create Bank Account' });

    await dialog.getByRole('textbox', { name: /Bank Name/i }).fill('AB');
    await dialog.getByRole('textbox', { name: /Routing Number/i }).fill('99');
    await dialog.getByRole('textbox', { name: /Account Number/i }).fill('12');
    await dialog.getByRole('button', { name: 'Save Bank Account' }).click();

    await expect(dialog.getByText('Bank name must be at least 5 characters.')).toBeVisible();
    await expect(dialog.getByText('Routing number must be exactly 9 digits.')).toBeVisible();
    await expect(dialog.getByText('Account number must be 9 to 12 digits.')).toBeVisible();
    await expect(dialog.getByRole('textbox', { name: /Bank Name/i })).toHaveAttribute('aria-invalid', 'true');

    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
  });

  test('seeds a bank account through the APIRequestContext fixture and deletes it in the UI', async ({
    authedPage,
  }) => {
    const createRes = await authedPage.request.post('/api/bankaccounts', {
      data: {
        bankName: 'Pacific Horizon Bank',
        routingNumber: '121000358',
        accountNumber: '7741239801',
      },
    });
    expect(createRes.status()).toBe(201);

    await authedPage.goto('/bankaccounts');
    const list = authedPage.getByRole('list', { name: 'Linked bank accounts' });
    await expect(list).toContainText('Pacific Horizon Bank');

    await authedPage.getByRole('button', { name: 'Delete Pacific Horizon Bank' }).click();
    await expect(list).not.toContainText('Pacific Horizon Bank');
  });
});
