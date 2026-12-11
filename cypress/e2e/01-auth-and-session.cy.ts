describe('Authentication & Session Caching @smoke @auth', () => {
  beforeEach(() => {
    cy.seedDatabase();
  });

  it('caches and validates authenticated session with Cypress.expose() and cy.env()', () => {
    cy.businessGoal(
      'Returning users restore an HttpOnly cookie session validated against /api/auth/me',
      'Banking Customer',
    );
    const apiUrl = Cypress.expose('apiUrl') as string;
    expect(apiUrl).to.match(/\/api$/);

    cy.step('Restore or create authenticated session', 'STEP');
    cy.loginBySession('Heath93');

    cy.step('Open home feed and verify identity + balance', 'VISIT');
    cy.visit('/');
    cy.getByRole('heading', { name: 'Transactions' }).should('be.visible');
    cy.get('[data-test="user-summary"]').should('contain.text', 'Ted Parisian');
    cy.get('[data-test="user-balance"]').should('have.text', '$1,850.25');

    cy.step('Verify HttpOnly session via JSON /api/auth/me endpoint', 'CHECK');
    cy.request(`${apiUrl}/auth/me`).then((res) => {
      expect(res.status).to.eq(200);
      expect(res.body.user).to.include({
        username: 'Heath93',
        firstName: 'Ted',
        lastName: 'Parisian',
      });
    });

    // Confirm HttpOnly cookie is unreadable from document.cookie
    cy.document().its('cookie').should('not.include', 'rwa_sid');
  });

  it('shows accessible error alert when credentials are invalid', () => {
    cy.step('Visit Sign In page', 'VISIT');
    cy.visit('/signin');

    cy.step('Submit invalid password', 'STEP');
    cy.getByRole('textbox', { name: 'Username' }).type('Heath93');
    cy.get('#signin-password').type('wrong-password', { log: false });
    cy.getByRole('button', { name: 'Sign In' }).click();

    cy.step('Confirm error alert is announced', 'CHECK');
    cy.getByRole('alert').should('contain.text', 'Username or password is invalid.');
    cy.location('pathname').should('eq', '/signin');
  });

  it('signs up a new account, verifies starter balance, and signs out cleanly', () => {
    cy.step('Navigate to Sign Up', 'VISIT');
    cy.visit('/signup');

    cy.step('Register new user account', 'STEP');
    cy.getByRole('textbox', { name: 'First Name' }).type('Clara');
    cy.getByRole('textbox', { name: 'Last Name' }).type('Mendes');
    cy.getByRole('textbox', { name: 'Username' }).type('clara_mendes');
    cy.env<{ demoPassword: string }>(['demoPassword'], { log: false }).then(({ demoPassword }) => {
      cy.get('#signup-password').type(demoPassword, { log: false });
    });
    cy.getByRole('button', { name: 'Create Account' }).click();

    cy.step('Verify welcome banner and $500.00 starter balance', 'CHECK');
    cy.getByRole('heading', { name: 'Transactions' }).should('be.visible');
    cy.get('[data-test="user-summary"]').should('contain.text', 'Clara Mendes');
    cy.get('[data-test="user-balance"]').should('have.text', '$500.00');

    cy.step('Sign out and confirm redirect to /signin', 'STEP');
    cy.getByRole('button', { name: 'Sign Out' }).click();
    cy.location('pathname').should('eq', '/signin');
    cy.getByRole('heading', { name: 'Sign in' }).should('be.visible');
  });
});
