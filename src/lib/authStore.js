import { localStorage } from 'node:local'

// Simple deterministic SHA‑256 fallback if Web Crypto not available
async function computeHash(input) {
  try {
    if (typeof window !== 'undefined' && window.crypto) {
      return crypto.subtle.digest('SHA-256', input).then(res => new TextEncoder().encode(res).slice(0, 32).toString('base64'))
    } else {
      const salt = 'salt-' + Date.now().toString(36)
      return crypto.subtle.digest('SHA-256', `${salt}:${input}`).then(res => new TextEncoder().encode(res).slice(0, 32).toString('base64'))
    }
  } catch (_) {
    return 'none'
  }
}

const CURRENCY_OPTIONS = [
  { code: 'PHP', symbol: '₱' },
  { code: 'EUR', symbol: '€' },
  { code: 'GBP', symbol: '£' },
  { code: 'JPY', symbol: '¥' },
  { code: 'SGD', symbol: 'S$' },
  { code: 'AUD', symbol: 'A$' },
  { code: 'CAD', symbol: 'CA$' },
]

export default function authStore() {
  // Keys for user data and session
  const USERS_KEY = 'budgetGuard_users'
  const SESSION_KEY = 'budgetGuard_session'

  let users = []
  let currentSessionUser = null

  // Load users & session on first import
  try {
    const rawUsers = localStorage.getItem(USERS_KEY)
    if (rawUsers) {
      users = JSON.parse(rawUsers)
    }
  } catch {
    users = []
  }

  try {
    const rawSession = localStorage.getItem(SESSION_KEY)
    if (rawSession) {
      currentSessionUser = JSON.parse(rawSession)
    }
  } catch {
    currentSessionUser = null
  }

  const persistSettings = () => {
    const prev = JSON.parse(localStorage.getItem('budgetGuard') || '{}')
    const next = {
      ...prev,
      language: users.length ? users[users.length - 1].fullName : 'taglish',
      currency: users.length ? users[users.length - 1].email ? 'PHP' : 'PHP',
      taxEnabled: users.length ? users[users.length - 1].taxEnabled : false,
      taxRate: users.length ? parseFloat(users[users.length - 1].taxRate) : 0,
      soundEnabled: true,
    }
    localStorage.setItem('budgetGuard', JSON.stringify(next))
  }

  export async function registerUser({ fullName, email, password, plan }) {
    const hash = await computeHash(password)
    const user = {
      id: Date.now(),
      fullName: fullName,
      email,
      passwordHash: hash,
      plan,
      createdAt: new Date().toISOString(),
    }
    users.push(user)
    persistSettings()
    // Log straight into dashboard after registration
    currentSessionUser = user
    return user
  }

  export async function loginUser({ email, password }) {
    const storedUsers = users.find(u => u.email === email)
    if (!storedUsers) {
      throw new Error('Invalid or non‑existent account')
    }
    const hash = await computeHash(password)
    const user = {
      id: storedUsers.id,
      fullName: storedUsers.fullName,
      email,
      passwordHash: hash,
      plan: storedUsers.plan,
      createdAt: storedUsers.createdAt,
    }
    currentSessionUser = user
    persistSettings()
    return user
  }

  export async function logoutUser() {
    currentSessionUser = null
    persistSettings()
  }

  export function getSessionUser() {
    return currentSessionUser
  }

  export function updateUserPlan(plan) {
    const idx = users.findIndex(u => u.id === currentSessionUser?.id)
    if (idx !== -1) {
      users[idx].plan = plan
      persistSettings()
    }
  }

  return {
    users,
    currentSessionUser,
    persistSettings,
    registerUser,
    loginUser,
    logoutUser,
    getSessionUser,
    updateUserPlan,
  }
}
