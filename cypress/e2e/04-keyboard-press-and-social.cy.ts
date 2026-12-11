describe('Real Keyboard cy.press(), Social Interactions & Notifications @social', () => {
  beforeEach(() => {
    cy.seedDatabase();
    cy.loginByApi('Heath93');
  });

  it('switches feed tabs using real Cypress 16 cy.press() keyboard events', () => {
    cy.businessGoal('Keyboard-only users navigate transaction feed tabs with Arrow and Tab keys');

    cy.visit('/');
    cy.getByRole('tab', { name: 'Everyone' }).should('have.attr', 'aria-selected', 'true');
    cy.getByRole('list', { name: 'Everyone transactions' }).should('contain.text', 'Conference hotel deposit');

    // Focus the active tab and dispatch native browser key events via cy.press()
    cy.getByRole('tab', { name: 'Everyone' }).click().should('be.focused');
    cy.press(Cypress.Keyboard.Keys.RIGHT);

    cy.getByRole('tab', { name: 'Friends' })
      .should('be.focused')
      .and('have.attr', 'aria-selected', 'true');
    cy.getByRole('list', { name: 'Friends transactions' })
      .should('contain.text', 'Monthly fiber internet split')
      .and('not.contain.text', 'Conference hotel deposit');

    cy.press(Cypress.Keyboard.Keys.RIGHT);
    cy.getByRole('tab', { name: 'Mine' })
      .should('be.focused')
      .and('have.attr', 'aria-selected', 'true');
    cy.getByRole('list', { name: 'Mine transactions' }).should('contain.text', 'Team espresso beans');

    // Verify native Tab moves focus out of the tablist into the tabpanel action link
    cy.press(Cypress.Keyboard.Keys.TAB);
    cy.focused().should('have.attr', 'href').and('match', /^\/transaction\//);
  });

  it('likes a transaction and posts a comment with instant keystrokeDelay: 0 typing', () => {
    expect(Cypress.config('keystrokeDelay')).to.eq(0);

    cy.visit('/transaction/tx-1');
    cy.getByRole('heading', { name: 'Transaction Detail' }).should('be.visible');

    cy.getByRole('button', { name: /Like \(1\)/ }).click();
    cy.getByRole('button', { name: /Liked \(2\)/ })
      .should('be.visible')
      .and('have.attr', 'aria-pressed', 'true');

    cy.getByRole('textbox', { name: 'Write a comment' }).type(
      'Confirmed settlement reference #RWA-2026-12',
    );
    cy.getByRole('button', { name: 'Post Comment' }).click();

    cy.getByRole('list', { name: 'Transaction comments' })
      .should('contain.text', 'Ted Parisian: Confirmed settlement reference #RWA-2026-12');
  });

  it('dismisses unread notifications and updates user settings', () => {
    cy.visit('/');
    cy.get('#nav-notifications-badge').should('have.text', '3');

    cy.getByRole('link', { name: /Notifications/ }).click();
    cy.getByRole('heading', { name: 'Notifications' }).should('be.visible');
    cy.get('[data-test="notification-item"]').should('have.length', 3);

    cy.get('[data-test="notification-item"]')
      .first()
      .within(() => {
        cy.getByRole('button', { name: /Dismiss/ }).click();
      });

    cy.get('[data-test="notification-item"]').should('have.length', 2);
    cy.get('#nav-notifications-badge').should('have.text', '2');

    // Update User Settings
    cy.getByRole('link', { name: 'My Account' }).click();
    cy.getByRole('heading', { name: 'User Settings' }).should('be.visible');
    cy.getByRole('textbox', { name: 'Email' }).clear().type('ted.updated@rwa-bank.example');
    cy.getByRole('button', { name: 'Save Settings' }).click();
    cy.contains('Profile settings saved.').should('be.visible');
    cy.getByRole('textbox', { name: 'Email' }).should('have.value', 'ted.updated@rwa-bank.example');
  });
});
