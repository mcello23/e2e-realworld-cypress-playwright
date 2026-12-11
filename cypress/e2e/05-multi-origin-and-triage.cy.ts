describe('Cross-Origin Partner SSO & Neo Reporter Triage @smoke @sso', () => {
  beforeEach(() => {
    cy.seedDatabase();
  });

  it('completes federated sign-in across http://127.0.0.1:3002 via cy.origin()', () => {
    const ssoUrl = Cypress.expose('ssoUrl') as string;
    cy.businessGoal(
      'Customers authenticate on the independent Partner SSO origin and return with a verified banking session',
      'Enterprise Banking User',
    );
    cy.addTestContext({
      title: 'Federated Identity Provider',
      value: { origin: ssoUrl, flow: 'HMAC-SHA256 signed ticket redirect' },
    });

    cy.step('Open Sign In and click Partner SSO link', 'VISIT');
    cy.visit('/signin');
    cy.getByRole('link', { name: 'Sign in with Partner SSO' }).click();

    cy.step('Authenticate on secondary Partner SSO origin', 'STEP');
    cy.env<{ demoPassword: string }>(['demoPassword'], { log: false }).then(({ demoPassword }) => {
      cy.origin(
        ssoUrl,
        { args: { username: 'Heath93', password: demoPassword } },
        ({ username, password }) => {
          cy.contains('h1', 'Partner SSO Identity Provider').should('be.visible');
          cy.get('#sso-username').type(username);
          cy.get('#sso-password').type(password, { log: false });
          cy.contains('button', 'Authorize & Continue').click();
        },
      );
    });

    cy.step('Verify redirected banking session and SSO status banner', 'CHECK');
    cy.location('origin').should('eq', 'http://127.0.0.1:3001');
    cy.location('pathname').should('eq', '/');
    cy.getByRole('heading', { name: 'Transactions' }).should('be.visible');
    cy.contains('Signed in via Partner SSO as Ted Parisian.').should('be.visible');
    cy.get('[data-test="user-balance"]').should('have.text', '$1,850.25');
  });

  it('accepts a pending P2P request and verifies phased reporting context', () => {
    cy.businessGoal('Accepting an incoming payment request settles funds and updates status to complete');
    cy.addTestContext({
      title: 'Target Request',
      value: { transactionId: 'tx-2', requester: 'Edgar Johns', amount: '$64.00' },
    });

    cy.step('Authenticate as Ted Parisian', 'STEP');
    cy.loginByApi('Heath93');

    cy.step('Open pending request detail tx-2', 'VISIT');
    cy.visit('/transaction/tx-2');
    cy.get('[data-test="tx-status"]').should('have.text', 'pending');

    cy.step('Accept incoming request', 'STEP');
    cy.getByRole('button', { name: 'Accept Request' }).click();

    cy.step('Confirm settled status and updated balance ($1,786.25)', 'CHECK');
    cy.get('[data-test="tx-status"]').should('have.text', 'complete');
    cy.get('[data-test="user-balance"]').should('have.text', '$1,786.25');
  });
});
