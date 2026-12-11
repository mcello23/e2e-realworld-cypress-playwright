describe('Mutation-Verified Account Ledger @mutation', () => {
  beforeEach(() => {
    cy.seedDatabase();
    cy.loginByApi('Heath93');
  });

  it('asserts every rendered financial ledger field from /api/ledger/summary and /api/auth/me', () => {
    cy.visit('/ledger');

    // Header identity & balance from /api/auth/me
    cy.get('[data-test="user-summary"]')
      .should('contain.text', 'Ted Parisian')
      .and('contain.text', '@Heath93');
    cy.get('[data-test="user-balance"]').should('have.text', '$1,850.25');

    // KPI cards from /api/ledger/summary
    cy.get('[data-test="ledger-balance"]').should('have.text', '$1,850.25');
    cy.get('[data-test="ledger-credit"]').should('have.text', '$4,500.00');
    cy.get('[data-test="ledger-spend"]').should('have.text', '$642.80');

    // Statement details table from /api/ledger/summary
    cy.get('[data-test="ledger-holder"]').should('have.text', 'Ted Parisian');
    cy.get('[data-test="ledger-tier"]').should('have.text', 'Premier Checking');
    cy.get('[data-test="ledger-bank"]').should('have.text', 'Waters-Kuhlman Credit Union');
    cy.get('[data-test="ledger-routing"]').should('have.text', '110000015');
    cy.get('[data-test="ledger-date"]').should('have.text', '2026-11-30');
  });
});
