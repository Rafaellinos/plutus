import { readBudget } from './budget.js'

export const emptyBudget = { entries: [], savingsCents: 0 }

export class SaveConflict extends Error {}

/*
 * Each person's finances are one self-contained JSON record:
 *
 *   { schema, version, ownerId, revision, updatedAt, savingsCents, entries: [...] }
 *
 * It uses only strings, integers (cents) and ISO dates, so it can be stored unchanged as an
 * S3 object, a DynamoDB item (partition key ownerId) or a JSON column. `revision` grows by one
 * on every save, so a backend without ETags can use it for a conditional write.
 */
export const recordSchema = 'plutus/budget'

export function toRecord(ownerId, budget, previous) {
  return {
    schema: recordSchema,
    version: 3,
    ownerId,
    revision: (previous?.revision ?? 0) + 1,
    updatedAt: new Date().toISOString(),
    savingsCents: budget.savingsCents,
    entries: budget.entries,
  }
}

/*
 * Turns a storage adapter into the store the dashboard uses. An adapter has:
 *   read(ownerId)                -> { record, token } or null when the person has no record yet
 *   write(ownerId, record, token) -> saves only if the stored record still matches `token`
 *                                   (null: create only); throws SaveConflict otherwise
 *   subscribe(refresh)            -> optional, calls refresh when another tab changes the data
 */
export function recordStore(adapter, ownerId) {
  async function read() {
    const found = await adapter.read(ownerId)
    if (!found) return { record: null, token: null, budget: emptyBudget }
    const { record, token } = found
    if (record.version === 3 && (record.schema !== recordSchema || record.ownerId !== ownerId)) {
      throw new Error('O registro não pertence a esta conta.')
    }
    return { record, token, budget: readBudget(record) }
  }

  return {
    async load() {
      return (await read()).budget
    },
    async change(update) {
      // Apply the change to the latest saved version; a concurrent save makes the write fail.
      const { record, token, budget } = await read()
      const next = update(budget)
      await adapter.write(ownerId, toRecord(ownerId, next, record), token)
      return next
    },
    subscribe: adapter.subscribe,
  }
}

// Keep the original key so existing local budgets survive the rename.
const localKey = 'saldo-claro/budget-v1'

function readLocal() {
  const raw = localStorage.getItem(localKey)
  if (raw === null) return null
  const record = JSON.parse(raw)
  return { record, token: record.revision ?? 0 }
}

const localAdapter = {
  async read() {
    return readLocal()
  },
  async write(ownerId, record, token) {
    function put() {
      if ((readLocal()?.token ?? null) !== token) throw new SaveConflict()
      localStorage.setItem(localKey, JSON.stringify(record))
    }
    // Serialize check-and-write across tabs when the browser supports Web Locks.
    await (navigator.locks ? navigator.locks.request(localKey, put) : put())
  },
  subscribe(refresh) {
    const onChange = (event) => {
      if (event.key === localKey || event.key === null) refresh()
    }
    window.addEventListener('storage', onChange)
    return () => window.removeEventListener('storage', onChange)
  },
}

export const localStore = recordStore(localAdapter, 'local')
