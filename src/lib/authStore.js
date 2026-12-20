export default {
  registerUser,
  loginUser,
  logoutUser,
  getSessionUser,
  updateUserPlan,
  persistSettings
};

export async function registerUser({ fullName, email, password, plan }) {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fullName, email, password, plan })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Registration failed.');
  }
  const data = await res.json();
  const token = data.token;
  const user = data.user;
  if (token) localStorage.setItem('budgetGuard_token', token);
  if (user) {
    localStorage.setItem('budgetGuard_session', JSON.stringify(user));
    currentSessionUser = user;
  }
  persistSettings();
  return user;
}

export async function loginUser({ email, password }) {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Login failed.');
  }
  const data = await res.json();
  const token = data.token;
  const user = data.user;
  if (token) localStorage.setItem('budgetGuard_token', token);
  if (user) {
    localStorage.setItem('budgetGuard_session', JSON.stringify(user));
    currentSessionUser = user;
  }
  persistSettings();
  return user;
}

export async function logoutUser() {
  const token = localStorage.getItem('budgetGuard_token');
  if (token) {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          authorization: `Bearer ${token}`
        }
      });
    } catch (_) {}
  }
  localStorage.removeItem('budgetGuard_token');
  localStorage.removeItem('budgetGuard_session');
  currentSessionUser = null;
  persistSettings();
}

export async function updateUserPlan(plan) {
  const token = localStorage.getItem('budgetGuard_token');
  if (!token) throw new Error('No active session');
  const res = await fetch('/api/auth/plan', {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      authorization: `Bearer ${token}`
    },
    body: JSON.stringify({ plan })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Plan update failed.');
  }
  const data = await res.json();
  const user = data.user;
  if (user) {
    localStorage.setItem('budgetGuard_session', JSON.stringify(user));
    currentSessionUser = user;
  }
  persistSettings();
}

export function getSessionUser() {
  if (currentSessionUser) return currentSessionUser;
  try {
    const cached = localStorage.getItem('budgetGuard_session');
    if (cached) {
      currentSessionUser = JSON.parse(cached);
      return currentSessionUser;
    }
  } catch (_) {}
  return null;
}

let currentSessionUser = getSessionUser();

function persistSettings() {
  const prev = JSON.parse(localStorage.getItem('budgetGuard') || '{}');
  const next = {
    ...prev,
    language: currentSessionUser ? currentSessionUser.fullName : 'taglish',
    currency: 'PHP',
    taxEnabled: currentSessionUser ? currentSessionUser.taxEnabled : false,
    taxRate: currentSessionUser ? parseFloat(currentSessionUser.taxRate) : 0,
    soundEnabled: true
  };
  localStorage.setItem('budgetGuard', JSON.stringify(next));
}

const CURRENCY_OPTIONS = [
  { code: 'PHP', symbol: '₱' },
  { code: 'EUR', symbol: '€' },
  { code: 'GBP', symbol: '£' },
  { code: 'JPY', symbol: '¥' },
  { code: 'SGD', symbol: 'S$' },
  { code: 'AUD', symbol: 'A$' },
  { code: 'CAD', symbol: 'CA$' }
];