declare global {
  namespace Cypress {
    interface Chainable {
      seedDatabase(): Chainable<void>;
      loginByApi(username?: string): Chainable<void>;
      loginBySession(username?: string): Chainable<void>;
    }
  }
}

Cypress.Commands.add('seedDatabase', () => {
  cy.request('POST', '/testData/seed').its('status').should('eq', 200);
});

Cypress.Commands.add('loginByApi', (username = 'Heath93') => {
  cy.env<{ demoPassword: string }>(['demoPassword'], { log: false }).then(({ demoPassword }) => {
    cy.request('POST', '/api/auth/login', {
      username,
      password: demoPassword,
    })
      .its('status')
      .should('eq', 200);
  });
});

Cypress.Commands.add('loginBySession', (username = 'Heath93') => {
  cy.session(
    ['rwa-auth', username],
    () => {
      cy.env<{ demoPassword: string }>(['demoPassword'], { log: false }).then(({ demoPassword }) => {
        cy.visit('/signin');
        cy.getByRole('textbox', { name: 'Username' }).type(username);
        cy.get('#signin-password').type(demoPassword, { log: false });
        cy.getByRole('button', { name: 'Sign In' }).click();
        cy.getByRole('heading', { name: 'Transactions' }).should('be.visible');
      });
    },
    {
      validate() {
        const apiUrl = Cypress.expose('apiUrl') as string;
        cy.request(`${apiUrl}/auth/me`).then((res) => {
          expect(res.status).to.eq(200);
          expect(res.body.user.username).to.eq(username);
        });
      },
    },
  );
});

export {};
