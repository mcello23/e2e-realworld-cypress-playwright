describe('Transactions, Intercepts & Deterministic Clock @payments', () => {
  beforeEach(() => {
    cy.seedDatabase();
    cy.loginBySession('Heath93');
  });

  it('creates a P2P payment, spies on POST /api/transactions, and deducts account balance', () => {
    cy.businessGoal('Sending a peer-to-peer payment debits sender balance immediately and records a completed transaction');
    cy.intercept('POST', '/api/transactions').as('createTx');

    cy.visit('/transaction/new');
    cy.getByRole('combobox', { name: 'Recipient' }).select('Arely Kertzmann (@Tavares_Barrows)');
    cy.getByRole('textbox', { name: 'Amount (USD)' }).type('100.00');
    cy.getByRole('textbox', { name: 'Add a note' }).type('Airport shuttle split');
    cy.getByRole('button', { name: 'Submit Payment' }).click();

    cy.wait('@createTx').then((interception) => {
      expect(interception.request.body).to.deep.include({
        type: 'payment',
        amount: 100,
        description: 'Airport shuttle split',
      });
      expect(interception.response?.statusCode).to.eq(201);
      expect(interception.response?.body.balance).to.eq(1750.25);
    });

    cy.getByRole('heading', { name: 'Transaction Detail' }).should('be.visible');
    cy.contains('Airport shuttle split').should('be.visible');
    cy.get('[data-test="tx-status"]').should('have.text', 'complete');
    cy.get('[data-test="user-balance"]').should('have.text', '$1,750.25');
  });

  it('submits a P2P payment request without deducting balance until accepted', () => {
    cy.visit('/transaction/new');
    cy.getByRole('combobox', { name: 'Recipient' }).select('Edgar Johns (@Allie2)');
    cy.getByRole('radio', { name: 'Request' }).check();
    cy.getByRole('textbox', { name: 'Amount (USD)' }).type('45.50');
    cy.getByRole('textbox', { name: 'Add a note' }).type('Concert ticket reimbursement');
    cy.getByRole('button', { name: 'Submit Request' }).click();

    cy.getByRole('heading', { name: 'Transaction Detail' }).should('be.visible');
    cy.get('[data-test="tx-status"]').should('have.text', 'pending');
    cy.contains('$45.50').should('be.visible');
    cy.get('[data-test="user-balance"]').should('have.text', '$1,850.25');
  });

  it('recovers gracefully when GET /api/transactions/public returns HTTP 500', () => {
    let failOnce = true;
    cy.intercept('GET', '/api/transactions/public', (req) => {
      if (failOnce) {
        failOnce = false;
        req.reply({ statusCode: 500, body: { error: 'Upstream ledger timeout' } });
      }
    }).as('publicFeed');

    cy.visit('/');
    cy.wait('@publicFeed').its('response.statusCode').should('eq', 500);

    cy.getByRole('alert').should('contain.text', 'Unable to load transactions (HTTP 500).');
    cy.getByRole('button', { name: 'Retry' }).click();

    cy.wait('@publicFeed').its('response.statusCode').should('eq', 200);
    cy.getByRole('list', { name: 'Everyone transactions' }).should('contain.text', 'Monthly fiber internet split');
  });

  it('controls live statement clock and sync countdown with cy.clock() and cy.tick()', () => {
    const fixedTime = Date.UTC(2026, 11, 15, 10, 0, 0);
    cy.clock(fixedTime, ['Date', 'setInterval', 'clearInterval']);

    cy.visit('/');
    cy.get('#live-clock').should('have.text', '2026-12-15 10:00:00 UTC');
    cy.get('#sync-status').should('have.text', 'Next sync in 30s');

    cy.tick(10_000);
    cy.get('#live-clock').should('have.text', '2026-12-15 10:00:10 UTC');
    cy.get('#sync-status').should('have.text', 'Next sync in 20s');

    cy.tick(20_000);
    cy.get('#live-clock').should('have.text', '2026-12-15 10:00:30 UTC');
    cy.get('#sync-status').should('have.text', 'Statement synced');
  });
});
