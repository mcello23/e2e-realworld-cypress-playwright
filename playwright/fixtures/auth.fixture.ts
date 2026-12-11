import { test as base, expect, type APIRequestContext, type Page } from '@playwright/test';

export const DEMO_PASSWORD = process.env.RWA_DEMO_PASSWORD || 's3cret';
export const SSO_URL = process.env.SSO_URL || 'http://127.0.0.1:3002';

export interface RwaApiHelper {
  seed(): Promise<void>;
  login(username?: string): Promise<void>;
  createBankAccount(payload: {
    bankName: string;
    routingNumber: string;
    accountNumber: string;
  }): Promise<{ id: string }>;
}

type RwaFixtures = {
  rwaApi: RwaApiHelper;
  authedPage: Page;
};

function createApiHelper(request: APIRequestContext): RwaApiHelper {
  return {
    async seed() {
      const res = await request.post('/testData/seed');
      expect(res.ok()).toBeTruthy();
    },
    async login(username = 'Heath93') {
      const res = await request.post('/api/auth/login', {
        data: { username, password: DEMO_PASSWORD },
      });
      expect(res.ok()).toBeTruthy();
    },
    async createBankAccount(payload) {
      const res = await request.post('/api/bankaccounts', { data: payload });
      expect(res.status()).toBe(201);
      const body = (await res.json()) as { bankAccount: { id: string } };
      return body.bankAccount;
    },
  };
}

export const test = base.extend<RwaFixtures>({
  rwaApi: async ({ request }, use) => {
    const api = createApiHelper(request);
    await api.seed();
    await use(api);
  },

  authedPage: async ({ browser, baseURL }, use) => {
    const context = await browser.newContext({ baseURL });
    const seedRes = await context.request.post('/testData/seed');
    expect(seedRes.ok()).toBeTruthy();

    const loginRes = await context.request.post('/api/auth/login', {
      data: { username: 'Heath93', password: DEMO_PASSWORD },
    });
    expect(loginRes.ok()).toBeTruthy();

    const page = await context.newPage();
    await use(page);
    await context.close();
  },
});

export { expect };
