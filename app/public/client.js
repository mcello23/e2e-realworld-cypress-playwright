const appRoot = document.getElementById('app');
const createBankDialog = document.getElementById('create-bank-dialog');
const createBankForm = document.getElementById('create-bank-form');
const cancelBankDialogBtn = document.getElementById('cancel-bank-dialog');
const bankFormAlert = document.getElementById('bank-form-alert');
const SSO_URL = document.body.dataset.ssoUrl || 'http://127.0.0.1:3002';

const state = {
  user: null,
  activeTab: 'public',
  unreadCount: 0,
  flashStatus: '',
  clockIntervalId: null,
  syncSecondsLeft: 30,
  syncStatus: 'Live',
};

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatMoney(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '$0.00';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

function formatUtcClock(date) {
  const iso = date.toISOString();
  return `${iso.slice(0, 10)} ${iso.slice(11, 19)} UTC`;
}

async function apiFetch(url, options = {}) {
  const res = await fetch(url, {
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { ok: res.ok, status: res.status, data };
}

function navigate(path) {
  if (window.location.pathname !== path) {
    window.history.pushState({}, '', path);
  }
  renderRoute();
}

function stopClockTicker() {
  if (state.clockIntervalId !== null) {
    clearInterval(state.clockIntervalId);
    state.clockIntervalId = null;
  }
}

function startClockTicker() {
  stopClockTicker();
  state.syncSecondsLeft = 30;
  state.syncStatus = 'Next sync in 30s';

  const updateDom = () => {
    const clockEl = document.getElementById('live-clock');
    const syncEl = document.getElementById('sync-status');
    if (clockEl) clockEl.textContent = formatUtcClock(new Date());
    if (syncEl) syncEl.textContent = state.syncStatus;
  };

  updateDom();
  state.clockIntervalId = window.setInterval(() => {
    state.syncSecondsLeft -= 1;
    if (state.syncSecondsLeft <= 0) {
      state.syncSecondsLeft = 30;
      state.syncStatus = 'Statement synced';
    } else {
      state.syncStatus = `Next sync in ${state.syncSecondsLeft}s`;
    }
    updateDom();
  }, 1000);
}

async function loadSession() {
  const res = await apiFetch('/api/auth/me');
  if (res.ok && res.data?.user) {
    state.user = res.data.user;
    return true;
  }
  state.user = null;
  return false;
}

async function refreshNotificationsCount() {
  if (!state.user) {
    state.unreadCount = 0;
    return;
  }
  const res = await apiFetch('/api/notifications');
  if (res.ok && Array.isArray(res.data?.notifications)) {
    state.unreadCount = res.data.notifications.length;
    const badge = document.getElementById('nav-notifications-badge');
    if (badge) {
      badge.textContent = String(state.unreadCount);
      badge.hidden = state.unreadCount === 0;
    }
  }
}

function renderShell(currentPath, contentHtml, title) {
  document.title = `${title} | RealWorld Banking`;
  const user = state.user;
  const isAuthed = Boolean(user);

  const navItems = isAuthed
    ? `
      <nav aria-label="Primary">
        <ul>
          <li><a href="/" data-link ${currentPath === '/' ? 'aria-current="page"' : ''}>Home</a></li>
          <li><a href="/bankaccounts" data-link ${currentPath === '/bankaccounts' ? 'aria-current="page"' : ''}>Bank Accounts</a></li>
          <li><a href="/ledger" data-link ${currentPath === '/ledger' ? 'aria-current="page"' : ''}>Ledger</a></li>
          <li>
            <a href="/notifications" data-link ${currentPath === '/notifications' ? 'aria-current="page"' : ''}>
              Notifications
              <span id="nav-notifications-badge" class="badge-count" ${state.unreadCount === 0 ? 'hidden' : ''}>${state.unreadCount}</span>
            </a>
          </li>
          <li><a href="/user/settings" data-link ${currentPath === '/user/settings' ? 'aria-current="page"' : ''}>My Account</a></li>
          <li><a href="/transaction/new" data-link class="btn btn-primary">New</a></li>
          <li><button type="button" id="signout-btn">Sign Out</button></li>
        </ul>
      </nav>`
    : `
      <nav aria-label="Primary">
        <ul>
          <li><a href="/signin" data-link ${currentPath === '/signin' ? 'aria-current="page"' : ''}>Sign In</a></li>
          <li><a href="/signup" data-link ${currentPath === '/signup' ? 'aria-current="page"' : ''}>Sign Up</a></li>
        </ul>
      </nav>`;

  const userSummary = isAuthed
    ? `
      <div class="user-pill" data-test="user-summary">
        <span>${escapeHtml(user.firstName)} ${escapeHtml(user.lastName)}</span>
        <span>@${escapeHtml(user.username)}</span>
        <span class="balance-chip" data-test="user-balance">${formatMoney(user.balance)}</span>
      </div>
      <div class="clock-strip" aria-label="System clock">
        <span id="live-clock">${formatUtcClock(new Date())}</span>
        <span id="sync-status" role="status">${escapeHtml(state.syncStatus)}</span>
      </div>`
    : '';

  appRoot.innerHTML = `
    <div class="shell">
      <header class="topbar">
        <div class="brand-group">
          <a class="brand" href="${isAuthed ? '/' : '/signin'}" data-link>RealWorld <span>Banking</span></a>
          ${userSummary}
        </div>
        ${navItems}
      </header>
      <main id="main-content" tabindex="-1">
        ${state.flashStatus ? `<div role="status" class="status-banner">${escapeHtml(state.flashStatus)}</div>` : ''}
        ${contentHtml}
      </main>
      <footer class="site-footer">
        RealWorld Banking Reference App · Built for Cypress 16 &amp; Playwright 1.66 E2E Testing
      </footer>
    </div>
  `;

  state.flashStatus = '';

  appRoot.querySelectorAll('a[data-link]').forEach((link) => {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      navigate(link.getAttribute('href') || '/');
    });
  });

  const signOutBtn = document.getElementById('signout-btn');
  if (signOutBtn) {
    signOutBtn.addEventListener('click', async () => {
      await apiFetch('/api/auth/logout', { method: 'POST' });
      state.user = null;
      state.unreadCount = 0;
      stopClockTicker();
      navigate('/signin');
    });
  }

  if (isAuthed) {
    startClockTicker();
  } else {
    stopClockTicker();
  }
}

function renderSignIn() {
  const params = new URLSearchParams(window.location.search);
  const ssoError = params.get('ssoError')
    ? 'Partner SSO ticket could not be verified. Please sign in again.'
    : '';
  const callbackUrl = `${window.location.origin}/auth/sso/callback`;
  const ssoHref = `${SSO_URL}/authorize?redirect=${encodeURIComponent(callbackUrl)}`;

  renderShell(
    '/signin',
    `
    <section class="auth-wrap">
      <h1>Sign in</h1>
      <p class="subtitle">Access your RealWorld Banking accounts, transfers, and live ledger.</p>
      <div id="signin-alert" role="alert" class="alert" ${ssoError ? '' : 'hidden'}>${escapeHtml(ssoError)}</div>
      <form id="signin-form" method="post" novalidate>
        <div class="field">
          <label for="signin-username">Username</label>
          <input id="signin-username" name="username" type="text" autocomplete="username" autocorrect="off" autocapitalize="none" spellcheck="false" required>
        </div>
        <div class="field">
          <label for="signin-password">Password</label>
          <input id="signin-password" name="password" type="password" autocomplete="current-password" required>
        </div>
        <button type="submit" class="btn btn-primary btn-block">Sign In</button>
      </form>
      <div class="divider">or continue with federated identity</div>
      <a href="${escapeHtml(ssoHref)}" class="btn btn-secondary btn-block">Sign in with Partner SSO</a>
      <p class="subtitle" style="margin-top: 1.25rem; margin-bottom: 0;">
        Don't have an account? <a href="/signup" data-link>Create an account</a>
      </p>
    </section>
  `,
    'Sign In',
  );

  const form = document.getElementById('signin-form');
  const alertEl = document.getElementById('signin-alert');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const formData = new FormData(form);
    const username = String(formData.get('username') || '').trim();
    const password = String(formData.get('password') || '');

    if (!username || !password) {
      alertEl.textContent = 'Username and password are required.';
      alertEl.hidden = false;
      return;
    }

    const res = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    });
    if (!res.ok) {
      alertEl.textContent = res.data?.error || 'Sign in failed.';
      alertEl.hidden = false;
      return;
    }
    state.user = res.data.user;
    navigate('/');
  });
}

function renderSignUp() {
  renderShell(
    '/signup',
    `
    <section class="auth-wrap">
      <h1>Sign up</h1>
      <p class="subtitle">Create a RealWorld Banking profile with $500.00 starter balance.</p>
      <div id="signup-alert" role="alert" class="alert" hidden></div>
      <form id="signup-form" method="post" novalidate>
        <div class="field">
          <label for="signup-first-name">First Name</label>
          <input id="signup-first-name" name="firstName" type="text" autocomplete="given-name" required>
        </div>
        <div class="field">
          <label for="signup-last-name">Last Name</label>
          <input id="signup-last-name" name="lastName" type="text" autocomplete="family-name" required>
        </div>
        <div class="field">
          <label for="signup-username">Username</label>
          <input id="signup-username" name="username" type="text" autocomplete="username" autocorrect="off" autocapitalize="none" spellcheck="false" required>
        </div>
        <div class="field">
          <label for="signup-password">Password</label>
          <input id="signup-password" name="password" type="password" autocomplete="new-password" required>
        </div>
        <button type="submit" class="btn btn-primary btn-block">Create Account</button>
      </form>
      <p class="subtitle" style="margin-top: 1.25rem; margin-bottom: 0;">
        Already registered? <a href="/signin" data-link>Sign in</a>
      </p>
    </section>
  `,
    'Sign Up',
  );

  const form = document.getElementById('signup-form');
  const alertEl = document.getElementById('signup-alert');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const formData = new FormData(form);
    const payload = {
      firstName: String(formData.get('firstName') || '').trim(),
      lastName: String(formData.get('lastName') || '').trim(),
      username: String(formData.get('username') || '').trim(),
      password: String(formData.get('password') || ''),
    };
    const res = await apiFetch('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      alertEl.textContent = res.data?.error || 'Could not create account.';
      alertEl.hidden = false;
      return;
    }
    state.user = res.data.user;
    state.flashStatus = `Welcome, ${state.user.firstName}! Your account is ready.`;
    navigate('/');
  });
}

async function renderHome() {
  const params = new URLSearchParams(window.location.search);
  if (params.get('sso') === 'ok') {
    state.flashStatus = `Signed in via Partner SSO as ${state.user.firstName} ${state.user.lastName}.`;
    window.history.replaceState({}, '', '/');
  }

  await refreshNotificationsCount();

  const tabs = [
    { key: 'public', label: 'Everyone', endpoint: '/api/transactions/public' },
    { key: 'contacts', label: 'Friends', endpoint: '/api/transactions/contacts' },
    { key: 'personal', label: 'Mine', endpoint: '/api/transactions/personal' },
  ];

  renderShell(
    '/',
    `
    <div class="page-header">
      <div>
        <h1>Transactions</h1>
        <p class="subtitle" style="margin-bottom: 0;">Track peer-to-peer payments, requests, and activity across your network.</p>
      </div>
      <a href="/transaction/new" data-link class="btn btn-primary">New Transaction</a>
    </div>

    <div class="tablist" role="tablist" aria-label="Transaction feeds">
      ${tabs
        .map((tab) => {
          const selected = state.activeTab === tab.key;
          return `<button type="button" role="tab" id="tab-${tab.key}" data-tab="${tab.key}" aria-selected="${selected}" aria-controls="panel-feed" tabindex="${selected ? '0' : '-1'}">${tab.label}</button>`;
        })
        .join('')}
    </div>

    <section id="panel-feed" role="tabpanel" aria-labelledby="tab-${state.activeTab}">
      <div id="feed-error" role="alert" class="alert" hidden></div>
      <div id="feed-content"><p class="subtitle">Loading transactions...</p></div>
    </section>
  `,
    'Transactions',
  );

  const loadFeed = async (tabKey) => {
    state.activeTab = tabKey;
    const tabMeta = tabs.find((t) => t.key === tabKey) || tabs[0];
    const panel = document.getElementById('panel-feed');
    const errorEl = document.getElementById('feed-error');
    const contentEl = document.getElementById('feed-content');

    document.querySelectorAll('[role="tab"]').forEach((btn) => {
      const isSelected = btn.dataset.tab === tabKey;
      btn.setAttribute('aria-selected', String(isSelected));
      btn.setAttribute('tabindex', isSelected ? '0' : '-1');
    });
    if (panel) panel.setAttribute('aria-labelledby', `tab-${tabKey}`);

    const res = await apiFetch(tabMeta.endpoint);
    if (!res.ok) {
      errorEl.innerHTML = `
        <span>Unable to load transactions (HTTP ${res.status}).</span>
        <button type="button" id="retry-feed-btn" class="btn btn-secondary" style="margin-left: 0.75rem;">Retry</button>
      `;
      errorEl.hidden = false;
      contentEl.innerHTML = '';
      document.getElementById('retry-feed-btn')?.addEventListener('click', () => loadFeed(tabKey));
      return;
    }

    errorEl.hidden = true;
    const items = res.data?.transactions || [];
    if (items.length === 0) {
      contentEl.innerHTML = `<div class="card"><p class="subtitle" style="margin: 0;">No transactions found in ${escapeHtml(tabMeta.label)}.</p></div>`;
      return;
    }

    contentEl.innerHTML = `
      <ul class="item-list" aria-label="${escapeHtml(tabMeta.label)} transactions">
        ${items
          .map((tx) => {
            const verb = tx.type === 'payment' ? 'paid' : 'requested from';
            const prefix = tx.type === 'payment' ? '-' : '+';
            return `
              <li class="list-row" data-test="transaction-item" data-tx-id="${escapeHtml(tx.id)}">
                <div class="tx-meta">
                  <span class="tx-title">${escapeHtml(tx.senderName)} ${verb} ${escapeHtml(tx.receiverName)}</span>
                  <span class="tx-desc">${escapeHtml(tx.description)}</span>
                  <div class="row-actions" style="margin-top: 0.25rem;">
                    <span class="pill">${escapeHtml(tx.status)}</span>
                    <span class="tx-desc">${tx.likeCount} ${tx.likeCount === 1 ? 'like' : 'likes'} · ${tx.comments.length} ${tx.comments.length === 1 ? 'comment' : 'comments'}</span>
                  </div>
                </div>
                <div class="row-actions">
                  <span class="tx-amount ${escapeHtml(tx.type)}">${prefix}${formatMoney(tx.amount)}</span>
                  <a href="/transaction/${escapeHtml(tx.id)}" data-link class="btn btn-secondary">View details</a>
                </div>
              </li>
            `;
          })
          .join('')}
      </ul>
    `;

    contentEl.querySelectorAll('a[data-link]').forEach((link) => {
      link.addEventListener('click', (event) => {
        event.preventDefault();
        navigate(link.getAttribute('href') || '/');
      });
    });
  };

  const tabButtons = Array.from(document.querySelectorAll('[role="tab"]'));
  tabButtons.forEach((btn, idx) => {
    btn.addEventListener('click', () => loadFeed(btn.dataset.tab));
    btn.addEventListener('keydown', (event) => {
      const activateTab = (target) => {
        tabButtons.forEach((b) => {
          const isTarget = b === target;
          b.setAttribute('aria-selected', String(isTarget));
          b.setAttribute('tabindex', isTarget ? '0' : '-1');
        });
        target.focus();
        loadFeed(target.dataset.tab);
      };
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        activateTab(tabButtons[(idx + 1) % tabButtons.length]);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        activateTab(tabButtons[(idx - 1 + tabButtons.length) % tabButtons.length]);
      } else if (event.key === 'Home') {
        event.preventDefault();
        activateTab(tabButtons[0]);
      } else if (event.key === 'End') {
        event.preventDefault();
        activateTab(tabButtons[tabButtons.length - 1]);
      }
    });
  });

  await loadFeed(state.activeTab);
}

async function renderBankAccounts() {
  await refreshNotificationsCount();
  renderShell(
    '/bankaccounts',
    `
    <div class="page-header">
      <div>
        <h1>Bank Accounts</h1>
        <p class="subtitle" style="margin-bottom: 0;">Manage linked external accounts for transfers and settlements.</p>
      </div>
      <button type="button" id="open-create-bank" class="btn btn-primary">Create Bank Account</button>
    </div>
    <div id="bank-status" role="status" class="status-banner" hidden></div>
    <section id="bank-list-section"><p class="subtitle">Loading bank accounts...</p></section>
  `,
    'Bank Accounts',
  );

  const loadList = async () => {
    const res = await apiFetch('/api/bankaccounts');
    const section = document.getElementById('bank-list-section');
    if (!res.ok) {
      section.innerHTML = `<div role="alert" class="alert">Failed to load bank accounts.</div>`;
      return;
    }
    const accounts = res.data?.bankAccounts || [];
    if (accounts.length === 0) {
      section.innerHTML = `<div class="card"><p class="subtitle" style="margin: 0;">No bank accounts linked yet.</p></div>`;
      return;
    }
    section.innerHTML = `
      <ul class="item-list" aria-label="Linked bank accounts">
        ${accounts
          .map(
            (acct) => `
          <li class="list-row" data-test="bankaccount-item">
            <div class="tx-meta">
              <span class="tx-title">${escapeHtml(acct.bankName)}</span>
              <span class="tx-desc">Routing ${escapeHtml(acct.routingNumber)} · Account ${escapeHtml(acct.accountNumber)}</span>
            </div>
            <button type="button" class="btn btn-danger" data-delete-bank="${escapeHtml(acct.id)}" aria-label="Delete ${escapeHtml(acct.bankName)}">Delete</button>
          </li>
        `,
          )
          .join('')}
      </ul>
    `;

    section.querySelectorAll('[data-delete-bank]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-delete-bank');
        const delRes = await apiFetch(`/api/bankaccounts/${id}`, { method: 'DELETE' });
        if (delRes.ok) {
          const status = document.getElementById('bank-status');
          if (status) {
            status.textContent = 'Bank account removed.';
            status.hidden = false;
          }
          await loadList();
        }
      });
    });
  };

  const openBtn = document.getElementById('open-create-bank');
  openBtn.addEventListener('click', () => {
    resetBankDialogForm();
    createBankDialog.showModal();
  });

  createBankDialog.dataset.onCreated = 'refresh';
  window.__refreshBankAccounts = async (bankName) => {
    const status = document.getElementById('bank-status');
    if (status) {
      status.textContent = `Added ${bankName}.`;
      status.hidden = false;
    }
    await loadList();
  };

  await loadList();
}

function resetBankDialogForm() {
  createBankForm.reset();
  bankFormAlert.hidden = true;
  bankFormAlert.textContent = '';
  ['bank-name', 'routing-number', 'account-number'].forEach((id) => {
    const input = document.getElementById(id);
    const err = document.getElementById(`${id}-error`);
    if (input) input.removeAttribute('aria-invalid');
    if (err) err.textContent = '';
  });
}

cancelBankDialogBtn.addEventListener('click', () => {
  createBankDialog.close('cancel');
});

createBankDialog.addEventListener('close', () => {
  createBankDialog.returnValue = '';
});

createBankForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  bankFormAlert.hidden = true;

  const bankNameInput = document.getElementById('bank-name');
  const routingInput = document.getElementById('routing-number');
  const accountInput = document.getElementById('account-number');

  const bankName = bankNameInput.value.trim();
  const routingNumber = routingInput.value.trim();
  const accountNumber = accountInput.value.trim();

  const errors = {};
  if (bankName.length < 5) errors.bankName = 'Bank name must be at least 5 characters.';
  if (!/^\d{9}$/.test(routingNumber)) errors.routingNumber = 'Routing number must be exactly 9 digits.';
  if (!/^\d{9,12}$/.test(accountNumber)) errors.accountNumber = 'Account number must be 9 to 12 digits.';

  const fieldMap = [
    ['bankName', bankNameInput, document.getElementById('bank-name-error')],
    ['routingNumber', routingInput, document.getElementById('routing-number-error')],
    ['accountNumber', accountInput, document.getElementById('account-number-error')],
  ];

  let firstInvalid = null;
  for (const [key, input, errEl] of fieldMap) {
    if (errors[key]) {
      input.setAttribute('aria-invalid', 'true');
      errEl.textContent = errors[key];
      if (!firstInvalid) firstInvalid = input;
    } else {
      input.removeAttribute('aria-invalid');
      errEl.textContent = '';
    }
  }

  if (firstInvalid) {
    firstInvalid.focus();
    return;
  }

  const res = await apiFetch('/api/bankaccounts', {
    method: 'POST',
    body: JSON.stringify({ bankName, routingNumber, accountNumber }),
  });

  if (!res.ok) {
    bankFormAlert.textContent = res.data?.error || 'Could not create bank account.';
    bankFormAlert.hidden = false;
    return;
  }

  createBankDialog.close('saved');
  if (typeof window.__refreshBankAccounts === 'function') {
    await window.__refreshBankAccounts(bankName);
  }
});

async function renderNewTransaction() {
  await refreshNotificationsCount();
  const usersRes = await apiFetch('/api/users');
  const users = usersRes.ok ? usersRes.data?.users || [] : [];

  renderShell(
    '/transaction/new',
    `
    <div class="page-header">
      <div>
        <h1>New Transaction</h1>
        <p class="subtitle" style="margin-bottom: 0;">Send an instant payment or request funds from another user.</p>
      </div>
    </div>
    <div class="card">
      <div id="tx-form-alert" role="alert" class="alert" hidden></div>
      <form id="new-transaction-form" method="post" novalidate>
        <div class="field">
          <label for="tx-recipient">Recipient</label>
          <select id="tx-recipient" name="receiverId" required>
            <option value="">Select a contact...</option>
            ${users
              .map(
                (u) =>
                  `<option value="${escapeHtml(u.id)}">${escapeHtml(u.firstName)} ${escapeHtml(u.lastName)} (@${escapeHtml(u.username)})</option>`,
              )
              .join('')}
          </select>
        </div>

        <fieldset>
          <legend>Transaction Type</legend>
          <div class="radio-group">
            <label class="radio-option">
              <input type="radio" name="type" value="payment" checked>
              <span>Pay</span>
            </label>
            <label class="radio-option">
              <input type="radio" name="type" value="request">
              <span>Request</span>
            </label>
          </div>
        </fieldset>

        <div class="field">
          <label for="tx-amount">Amount (USD)</label>
          <input id="tx-amount" name="amount" type="text" inputmode="decimal" required placeholder="75.00">
        </div>

        <div class="field">
          <label for="tx-note">Add a note</label>
          <input id="tx-note" name="description" type="text" required placeholder="Dinner split">
        </div>

        <div class="row-actions">
          <button type="submit" id="tx-submit-btn" class="btn btn-primary">Submit Payment</button>
          <a href="/" data-link class="btn btn-secondary">Cancel</a>
        </div>
      </form>
    </div>
  `,
    'New Transaction',
  );

  const form = document.getElementById('new-transaction-form');
  const alertEl = document.getElementById('tx-form-alert');
  const submitBtn = document.getElementById('tx-submit-btn');

  form.querySelectorAll('input[name="type"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      submitBtn.textContent = radio.value === 'request' ? 'Submit Request' : 'Submit Payment';
    });
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    alertEl.hidden = true;
    const fd = new FormData(form);
    const payload = {
      receiverId: String(fd.get('receiverId') || ''),
      type: String(fd.get('type') || 'payment'),
      amount: Number(fd.get('amount')),
      description: String(fd.get('description') || '').trim(),
    };
    const res = await apiFetch('/api/transactions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      alertEl.textContent = res.data?.error || 'Could not submit transaction.';
      alertEl.hidden = false;
      return;
    }
    if (typeof res.data?.balance === 'number') {
      state.user.balance = res.data.balance;
    }
    const label = payload.type === 'payment' ? 'Payment sent' : 'Request submitted';
    state.flashStatus = `${label} (${formatMoney(payload.amount)}).`;
    navigate(`/transaction/${res.data.transaction.id}`);
  });
}

async function renderTransactionDetail(txId) {
  await refreshNotificationsCount();
  const res = await apiFetch(`/api/transactions/${txId}`);
  if (!res.ok || !res.data?.transaction) {
    renderShell(
      `/transaction/${txId}`,
      `<h1>Transaction Not Found</h1><div role="alert" class="alert">This transaction could not be located.</div>`,
      'Transaction Not Found',
    );
    return;
  }

  const tx = res.data.transaction;
  const alreadyLiked = tx.likes.includes(state.user.id);
  const canRespondRequest = tx.type === 'request' && tx.status === 'pending' && tx.receiverId === state.user.id;

  renderShell(
    `/transaction/${txId}`,
    `
    <div class="page-header">
      <div>
        <h1>Transaction Detail</h1>
        <p class="subtitle" style="margin-bottom: 0;">${escapeHtml(tx.senderName)} ${tx.type === 'payment' ? 'paid' : 'requested from'} ${escapeHtml(tx.receiverName)}</p>
      </div>
      <a href="/" data-link class="btn btn-secondary">Back to Feed</a>
    </div>

    <div class="card">
      <div class="row-actions" style="justify-content: space-between; margin-bottom: 0.75rem;">
        <span class="tx-amount ${escapeHtml(tx.type)}">${formatMoney(tx.amount)}</span>
        <span class="pill" data-test="tx-status">${escapeHtml(tx.status)}</span>
      </div>
      <p style="margin: 0 0 1rem;">${escapeHtml(tx.description)}</p>

      <div class="row-actions">
        <button type="button" id="like-tx-btn" class="btn btn-secondary" aria-pressed="${alreadyLiked}">
          ${alreadyLiked ? 'Liked' : 'Like'} (${tx.likeCount})
        </button>
        ${
          canRespondRequest
            ? `
          <button type="button" id="accept-req-btn" class="btn btn-primary">Accept Request</button>
          <button type="button" id="reject-req-btn" class="btn btn-danger">Reject Request</button>`
            : ''
        }
      </div>
    </div>

    <section class="card">
      <h2>Comments</h2>
      <div id="comment-alert" role="alert" class="alert" hidden></div>
      <form id="comment-form" method="post" novalidate>
        <div class="field">
          <label for="comment-input">Write a comment</label>
          <input id="comment-input" name="content" type="text" required placeholder="Add a note on this transaction">
        </div>
        <button type="submit" class="btn btn-primary">Post Comment</button>
      </form>
      <ul id="comment-list" class="comment-list" aria-label="Transaction comments">
        ${tx.comments
          .map(
            (c) => `
          <li class="comment-item">
            <strong>${escapeHtml(c.authorName)}</strong>: ${escapeHtml(c.content)}
          </li>
        `,
          )
          .join('')}
      </ul>
    </section>
  `,
    'Transaction Detail',
  );

  document.getElementById('like-tx-btn')?.addEventListener('click', async () => {
    const likeRes = await apiFetch(`/api/likes/${txId}`, { method: 'POST' });
    if (likeRes.ok) {
      await renderTransactionDetail(txId);
    }
  });

  document.getElementById('accept-req-btn')?.addEventListener('click', async () => {
    const patchRes = await apiFetch(`/api/transactions/${txId}`, {
      method: 'PATCH',
      body: JSON.stringify({ action: 'accept' }),
    });
    if (patchRes.ok) {
      state.user.balance = patchRes.data.balance;
      state.flashStatus = 'Request accepted and paid.';
      await renderTransactionDetail(txId);
    }
  });

  document.getElementById('reject-req-btn')?.addEventListener('click', async () => {
    const patchRes = await apiFetch(`/api/transactions/${txId}`, {
      method: 'PATCH',
      body: JSON.stringify({ action: 'reject' }),
    });
    if (patchRes.ok) {
      state.flashStatus = 'Request rejected.';
      await renderTransactionDetail(txId);
    }
  });

  const commentForm = document.getElementById('comment-form');
  const commentAlert = document.getElementById('comment-alert');
  commentForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const input = document.getElementById('comment-input');
    const content = input.value.trim();
    if (!content) {
      commentAlert.textContent = 'Comment cannot be empty.';
      commentAlert.hidden = false;
      return;
    }
    const postRes = await apiFetch(`/api/comments/${txId}`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    });
    if (postRes.ok) {
      await renderTransactionDetail(txId);
    }
  });
}

async function renderNotifications() {
  const res = await apiFetch('/api/notifications');
  const list = res.ok ? res.data?.notifications || [] : [];
  state.unreadCount = list.length;

  renderShell(
    '/notifications',
    `
    <div class="page-header">
      <div>
        <h1>Notifications</h1>
        <p class="subtitle" style="margin-bottom: 0;">Review and dismiss unread payment alerts and social activity.</p>
      </div>
    </div>
    <div id="notif-status" role="status" class="status-banner" hidden></div>
    ${
      list.length === 0
        ? `<div class="card"><p class="subtitle" style="margin: 0;">You are all caught up — no unread notifications.</p></div>`
        : `<ul class="item-list" aria-label="Unread notifications">
            ${list
              .map(
                (n) => `
              <li class="list-row" data-test="notification-item">
                <span>${escapeHtml(n.message)}</span>
                <button type="button" class="btn btn-secondary" data-dismiss-notif="${escapeHtml(n.id)}" aria-label="Dismiss notification: ${escapeHtml(n.message)}">Dismiss</button>
              </li>
            `,
              )
              .join('')}
          </ul>`
    }
  `,
    'Notifications',
  );

  document.querySelectorAll('[data-dismiss-notif]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-dismiss-notif');
      const patchRes = await apiFetch(`/api/notifications/${id}`, { method: 'PATCH' });
      if (patchRes.ok) {
        state.flashStatus = 'Notification dismissed.';
        await renderNotifications();
      }
    });
  });
}

async function renderUserSettings() {
  await refreshNotificationsCount();
  const u = state.user;
  renderShell(
    '/user/settings',
    `
    <div class="page-header">
      <div>
        <h1>User Settings</h1>
        <p class="subtitle" style="margin-bottom: 0;">Update your profile contact details.</p>
      </div>
    </div>
    <div class="card">
      <div id="settings-status" role="status" class="status-banner" hidden></div>
      <form id="user-settings-form" method="post" novalidate>
        <div class="field">
          <label for="settings-first-name">First Name</label>
          <input id="settings-first-name" name="firstName" type="text" autocomplete="given-name" required value="${escapeHtml(u.firstName)}">
        </div>
        <div class="field">
          <label for="settings-last-name">Last Name</label>
          <input id="settings-last-name" name="lastName" type="text" autocomplete="family-name" required value="${escapeHtml(u.lastName)}">
        </div>
        <div class="field">
          <label for="settings-email">Email</label>
          <input id="settings-email" name="email" type="email" autocomplete="email" required value="${escapeHtml(u.email)}">
        </div>
        <div class="field">
          <label for="settings-phone">Phone Number</label>
          <input id="settings-phone" name="phoneNumber" type="tel" autocomplete="tel" required value="${escapeHtml(u.phoneNumber)}">
        </div>
        <button type="submit" class="btn btn-primary">Save Settings</button>
      </form>
    </div>
  `,
    'User Settings',
  );

  const form = document.getElementById('user-settings-form');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const fd = new FormData(form);
    const payload = {
      firstName: String(fd.get('firstName') || '').trim(),
      lastName: String(fd.get('lastName') || '').trim(),
      email: String(fd.get('email') || '').trim(),
      phoneNumber: String(fd.get('phoneNumber') || '').trim(),
    };
    const res = await apiFetch('/api/users/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    if (res.ok && res.data?.user) {
      state.user = res.data.user;
      state.flashStatus = 'Profile settings saved.';
      await renderUserSettings();
    }
  });
}

async function renderLedger() {
  const res = await apiFetch('/api/ledger/summary');
  if (!res.ok || !res.data) {
    renderShell(
      '/ledger',
      `<h1>Account Ledger</h1><div role="alert" class="alert">Unable to load ledger summary.</div>`,
      'Ledger Summary',
    );
    return;
  }
  const summary = res.data;
  renderShell(
    '/ledger',
    `
    <div class="page-header">
      <div>
        <h1>Account Ledger</h1>
        <p class="subtitle" style="margin-bottom: 0;">Verified financial summary for automated data-integrity checks.</p>
      </div>
    </div>

    <div class="grid-cards">
      <div class="kpi-card">
        <p class="kpi-label">Current Balance</p>
        <p class="kpi-value" data-test="ledger-balance">${formatMoney(summary.currentBalance)}</p>
      </div>
      <div class="kpi-card">
        <p class="kpi-label">Available Credit</p>
        <p class="kpi-value" data-test="ledger-credit">${formatMoney(summary.availableCredit)}</p>
      </div>
      <div class="kpi-card">
        <p class="kpi-label">Monthly Spend</p>
        <p class="kpi-value" data-test="ledger-spend">${formatMoney(summary.monthlySpend)}</p>
      </div>
    </div>

    <div class="card">
      <h2>Statement Details</h2>
      <table class="ledger-table">
        <caption class="visually-hidden">Account ledger statement details</caption>
        <tbody>
          <tr>
            <th scope="row">Account Holder</th>
            <td data-test="ledger-holder">${escapeHtml(summary.accountHolder)}</td>
          </tr>
          <tr>
            <th scope="row">Account Tier</th>
            <td data-test="ledger-tier">${escapeHtml(summary.accountTier)}</td>
          </tr>
          <tr>
            <th scope="row">Primary Bank</th>
            <td data-test="ledger-bank">${escapeHtml(summary.primaryBank)}</td>
          </tr>
          <tr>
            <th scope="row">Routing Code</th>
            <td data-test="ledger-routing">${escapeHtml(summary.routingCode)}</td>
          </tr>
          <tr>
            <th scope="row">Last Statement Date</th>
            <td data-test="ledger-date">${escapeHtml(summary.lastStatementDate)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  `,
    'Ledger Summary',
  );
}

async function renderRoute() {
  const path = window.location.pathname;
  const isAuthed = await loadSession();

  if (!isAuthed) {
    if (path === '/signup') {
      renderSignUp();
    } else {
      if (path !== '/signin') {
        window.history.replaceState({}, '', '/signin');
      }
      renderSignIn();
    }
    return;
  }

  if (path === '/signin' || path === '/signup') {
    window.history.replaceState({}, '', '/');
    await renderHome();
    return;
  }

  if (path === '/bankaccounts') {
    await renderBankAccounts();
    return;
  }
  if (path === '/ledger') {
    await renderLedger();
    return;
  }
  if (path === '/transaction/new') {
    await renderNewTransaction();
    return;
  }
  const txMatch = path.match(/^\/transaction\/([^/]+)$/);
  if (txMatch) {
    await renderTransactionDetail(txMatch[1]);
    return;
  }
  if (path === '/notifications') {
    await renderNotifications();
    return;
  }
  if (path === '/user/settings') {
    await renderUserSettings();
    return;
  }

  await renderHome();
}

window.addEventListener('popstate', () => {
  renderRoute();
});

renderRoute();
