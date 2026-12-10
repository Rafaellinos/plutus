import { readBudget } from './budget.js'

const localKey = 'saldo-claro/budget-v1'
export const serialize = (entries) => JSON.stringify({ version: 1, entries })

export class SaveConflict extends Error {}

function loadLocal() {
  return readBudget(localStorage.getItem(localKey) ?? serialize([]))
}

export const localStore = {
  async load() {
    return loadLocal()
  },
  async change(update) {
    function write() {
      const entries = update(loadLocal())
      localStorage.setItem(localKey, serialize(entries))
      return entries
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
