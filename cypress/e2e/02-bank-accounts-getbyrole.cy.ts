describe('Bank Accounts CRUD with Native Cypress 16 cy.getByRole() @banking', () => {
  beforeEach(() => {
    cy.seedDatabase();
    cy.loginBySession('Heath93');
  });

  it('lists seeded bank accounts and creates a new bank account via native modal dialog', () => {
    cy.businessGoal('Users can link a new external bank account with valid routing and account numbers');

    cy.step('Visit Bank Accounts page', 'VISIT');
    cy.visit('/bankaccounts');
    cy.getByRole('heading', { name: 'Bank Accounts' }).should('be.visible');

    cy.step('Verify seeded bank accounts appear in list', 'CHECK');
    cy.getByRole('list', { name: 'Linked bank accounts' })
      .should('contain.text', 'Waters-Kuhlman Credit Union')
      .and('contain.text', 'Harborview Savings Bank');

    cy.step('Open Create Bank Account native dialog', 'STEP');
    cy.getByRole('button', { name: 'Create Bank Account' }).click();
    cy.getByRole('dialog', { name: 'Create Bank Account' }).should('be.visible');

    cy.step('Fill valid bank account details and submit', 'STEP');
    cy.getByRole('dialog', { name: 'Create Bank Account' }).within(() => {
      cy.getByRole('textbox', { name: /Bank Name/i }).type('Meridian National Bank');
      cy.getByRole('textbox', { name: /Routing Number/i }).type('071000013');
      cy.getByRole('textbox', { name: /Account Number/i }).type('9910452381');
      cy.getByRole('button', { name: 'Save Bank Account' }).click();
    });

    cy.step('Verify newly added bank account is rendered', 'CHECK');
    cy.getByRole('dialog', { name: 'Create Bank Account' }).should('not.exist');
    cy.getByRole('list', { name: 'Linked bank accounts' })
      .should('contain.text', 'Meridian National Bank')
      .and('contain.text', 'Routing 071000013')
      .and('contain.text', 'Account 9910452381');
  });

  it('displays field validation errors when bank inputs are invalid', () => {
    cy.visit('/bankaccounts');
    cy.getByRole('button', { name: 'Create Bank Account' }).click();

    cy.getByRole('dialog', { name: 'Create Bank Account' }).within(() => {
      cy.getByRole('textbox', { name: /Bank Name/i }).type('ABC');
      cy.getByRole('textbox', { name: /Routing Number/i }).type('123');
      cy.getByRole('textbox', { name: /Account Number/i }).type('456');
      cy.getByRole('button', { name: 'Save Bank Account' }).click();

      cy.contains('Bank name must be at least 5 characters.').should('be.visible');
      cy.contains('Routing number must be exactly 9 digits.').should('be.visible');
      cy.contains('Account number must be 9 to 12 digits.').should('be.visible');
      cy.getByRole('textbox', { name: /Bank Name/i }).should('have.attr', 'aria-invalid', 'true');
      cy.getByRole('button', { name: 'Cancel' }).click();
    });
  });

  it('seeds a bank account via cy.request() API and deletes it through the UI', () => {
    const apiUrl = Cypress.expose('apiUrl') as string;
    cy.request('POST', `${apiUrl}/bankaccounts`, {
      bankName: 'Cascade Regional Trust',
      routingNumber: '125000105',
      accountNumber: '5519203847',
    })
      .its('status')
      .should('eq', 201);

    cy.visit('/bankaccounts');
    cy.getByRole('list', { name: 'Linked bank accounts' }).should('contain.text', 'Cascade Regional Trust');

    cy.getByRole('button', { name: 'Delete Cascade Regional Trust' }).click();
    cy.getByRole('list', { name: 'Linked bank accounts' }).should('not.contain.text', 'Cascade Regional Trust');
  });
});
