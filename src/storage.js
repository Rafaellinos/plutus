import { readBudget } from './budget.js'

// Keep the original key so existing local budgets survive the rename.
const localKey = 'saldo-claro/budget-v1'
export const emptyBudget = { entries: [], savingsCents: 0 }
export const serialize = (budget) => JSON.stringify({ version: 2, ...budget })

export class SaveConflict extends Error {}

function loadLocal() {
  const raw = localStorage.getItem(localKey)
  return raw === null ? emptyBudget : readBudget(raw)
}

export const localStore = {
  async load() {
    return loadLocal()
  },
  async change(update) {
    function write() {
      const budget = update(loadLocal())
      localStorage.setItem(localKey, serialize(budget))
      return budget
    }
    // Serialize read-modify-write across tabs when the browser supports Web Locks.
    return navigator.locks ? navigator.locks.request(localKey, write) : write()
  },
  subscribe(refresh) {
    const onChange = (event) => {
      if (event.key === localKey || event.key === null) refresh()
    }
    window.addEventListener('storage', onChange)
    return () => window.removeEventListener('storage', onChange)
  },
}
