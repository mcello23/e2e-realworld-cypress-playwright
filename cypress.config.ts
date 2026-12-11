import { defineConfig } from 'cypress';
import { neoReporter } from 'cypress-neo-reporter/plugin';
import { setupE2eMutants } from 'e2e-mutants';

const baseUrl = process.env.BASE_URL || 'http://127.0.0.1:3001';
const ssoUrl = process.env.SSO_URL || 'http://127.0.0.1:3002';

export default defineConfig({
  video: false,
  screenshotOnRunFailure: true,
  viewportWidth: 1280,
  viewportHeight: 800,
  keystrokeDelay: 0,
  expose: {
    apiUrl: `${baseUrl.replace(/\/$/, '')}/api`,
    ssoUrl,
  },
  env: {
    demoPassword: process.env.RWA_DEMO_PASSWORD || 's3cret',
  },
  e2e: {
    baseUrl,
    specPattern: 'cypress/e2e/**/*.cy.ts',
    supportFile: 'cypress/support/e2e.ts',
    setupNodeEvents(on, config) {
      const nextConfig = process.env.E2E_MUTANTS_SESSION
        ? config
        : neoReporter(on, config, {
            projectName: 'RealWorld Banking E2E',
            reportName: 'Cypress 16 Suite',
            fileName: 'realworld-cypress',
            teamName: 'Quality Engineering',
            outputDir: 'reports/cypress',
            outputs: ['html', 'json', 'junit', 'markdown'],
            history: { provider: 'file', path: 'reports/cypress/neo-history.jsonl' },
            timeZone: 'UTC',
          });
      return setupE2eMutants(on, nextConfig);
    },
  },
});
