import { savedReferral, clearReferral } from './referral.mjs'
export default {
  registerUser,
  loginUser,
  logoutUser,
  getSessionUser,
  updateUserPlan,
  persistSettings,
  refreshSession
};

export async function registerUser({ fullName, email, password, plan, voiceTicket }) {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fullName, email, password, plan, referralCode: savedReferral(), ...(voiceTicket ? { voiceTicket } : {}) })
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
  clearReferral();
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

// Starts as null: getSessionUser() reads the cached session from localStorage on demand.
let currentSessionUser = null;

// Settings belong to the settings bar. This only normalises what is already
// stored so a sign-in, sign-out or plan change never overwrites them.
function persistSettings() {
  let prev = {};
  try {
    const parsed = JSON.parse(localStorage.getItem('budgetGuard') || '{}');
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) prev = parsed;
  } catch (_) {
    prev = {};
  }

  const taxRate = Number.parseFloat(prev.taxRate);
  const next = {
    ...prev,
    language: typeof prev.language === 'string' ? prev.language : 'taglish',
    currency: typeof prev.currency === 'string' ? prev.currency : 'PHP',
    taxEnabled: prev.taxEnabled === true || prev.taxEnabled === 'true',
    taxRate: Number.isFinite(taxRate) ? taxRate : 0,
    soundEnabled: prev.soundEnabled !== false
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

export async function refreshSession() {
  const token = localStorage.getItem('budgetGuard_token');
  if (!token) return null;
  const res = await fetch('/api/auth/me', {headers: {authorization: `Bearer ${token}`}, cache: 'no-store'});
  if (res.status === 401) {
    localStorage.removeItem('budgetGuard_token'); localStorage.removeItem('budgetGuard_session'); currentSessionUser = null; return null;
  }
  if (!res.ok) throw new Error('Cannot verify your subscription right now.');
  const {user} = await res.json();
  currentSessionUser = user; localStorage.setItem('budgetGuard_session', JSON.stringify(user)); return user;
}
