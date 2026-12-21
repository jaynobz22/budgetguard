// BudgetGuard no longer starts with a preset store or budget.
// Older versions saved "Gaisano Calinan" and a 3000 / 2900 budget automatically;
// this removes those automatic values once and leaves anything the shopper chose.
export const DEFAULTS_CLEARED_KEY = 'budgetguard_defaults_cleared'
const OLD_STORE = 'Gaisano Calinan'
const OLD_BUDGET = 3000
const OLD_WARNING = 2900

export function clearOldDefaults(storage) {
  if (storage.getItem(DEFAULTS_CLEARED_KEY)) return
  if (storage.getItem('budgetguard_active_store') === OLD_STORE) storage.removeItem('budgetguard_active_store')
  try {
    const saved = JSON.parse(storage.getItem('budgetGuard') || 'null')
    if (saved && saved.budget === OLD_BUDGET && saved.warningBuffer === OLD_WARNING) {
      storage.setItem('budgetGuard', JSON.stringify({ ...saved, budget: 0, warningBuffer: 0 }))
    }
  } catch { /* unreadable saved data is left alone */ }
  storage.setItem(DEFAULTS_CLEARED_KEY, '1')
}
