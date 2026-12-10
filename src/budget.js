export const types = {
  income: { label: 'Entradas', singular: 'Entrada', example: 'Ex.: salário' },
  fixed: { label: 'Gastos fixos', singular: 'Gasto fixo', example: 'Ex.: aluguel' },
  variable: { label: 'Gastos variáveis', singular: 'Gasto variável', example: 'Ex.: mercado ou iFood' },
}

// Optional for expenses; older entries have no payment method.
export const methods = { credit: 'Cartão de crédito', debit: 'Débito', pix: 'Pix' }

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const decimal = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const monthName = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' })
const shortMonth = new Intl.DateTimeFormat('pt-BR', { month: 'short' })
const shortDate = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' })
export const formatMoney = (cents) => money.format(cents / 100)
export const formatMoneyInput = (cents) => decimal.format(cents / 100)
export const formatMonth = (month) => monthName.format(new Date(`${month}-01T12:00:00`))
export const formatShortMonth = (month) => shortMonth.format(new Date(`${month}-01T12:00:00`)).replace('.', '')
export const formatDate = (date) => shortDate.format(new Date(`${date}T12:00:00`))
export const maxInstallments = 120

// Dates are stored as ISO (YYYY-MM-DD) and shown as DD/MM/YYYY.
export function formatDateBR(date) {
  return date ? `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}` : ''
}

export function formatMonthBR(month) {
  return month ? `${month.slice(5, 7)}/${month.slice(0, 4)}` : ''
}

/** Moves a date by whole months, keeping the day or the month's last day when it is shorter. */
export function shiftDate(date, step) {
  const month = shiftMonth(date.slice(0, 7), step)
  const lastDay = new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate()
  return `${month}-${String(Math.min(Number(date.slice(8)), lastDay)).padStart(2, '0')}`
}
const maxCents = 99_999_999_999

export function today() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

export function shiftMonth(month, step) {
  const date = new Date(`${month}-01T12:00:00`)
  date.setMonth(date.getMonth() + step)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export function moneyInputCents(text) {
  const digits = text.replace(/\D/g, '')
  return digits ? Math.min(Number(digits), maxCents) : ''
}

function validAmount(cents, minimum = 1) {
  return Number.isSafeInteger(cents) && cents >= minimum && cents <= maxCents
}

export const validMonth = (month) => typeof month === 'string'
  && /^(?:19\d{2}|[2-9]\d{3})-(?:0[1-9]|1[0-2])$/.test(month)

export function validDate(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !validMonth(date.slice(0, 7))) return false
  const parsed = new Date(`${date}T00:00:00Z`)
  return Number.isFinite(+parsed) && parsed.toISOString().slice(0, 10) === date
}

// Accepts the current record (version 3) and the older local formats (versions 1 and 2).
export function readBudget(data) {
  if (![1, 2, 3].includes(data?.version) || !Array.isArray(data.entries)) throw new Error('Formato de dados inválido.')
  const savingsCents = data.version === 1 ? 0 : data.savingsCents
  if (!validAmount(savingsCents, 0)) throw new Error('Valor do cofrinho inválido.')
  const ids = new Set()
  const entries = []
  for (const entry of data.entries) {
    if (!entry || typeof entry.id !== 'string' || !entry.id || ids.has(entry.id)
      || !Object.hasOwn(types, entry.type) || !validAmount(entry.cents) || !validDate(entry.date)
      || typeof entry.name !== 'string' || !entry.name.trim() || entry.name.length > 100) {
      throw new Error('Lançamento inválido.')
    }
    ids.add(entry.id)
    const { id, type, name, cents, date } = entry
    const schedule = data.version === 1 ? 'once' : entry.schedule
    const normalized = { id, type, name, cents, date, schedule }
    if (entry.method !== undefined) {
      if (type === 'income' || !Object.hasOwn(methods, entry.method)) throw new Error('Forma de pagamento inválida.')
      normalized.method = entry.method
    }
    if (schedule === 'installments') {
      if (type === 'income' || !validInstallments(entry.count, cents)) throw new Error('Parcelamento inválido.')
      normalized.count = entry.count
    } else if (schedule === 'monthly') {
      if (entry.until !== undefined) {
        if (!validMonth(entry.until) || entry.until < date.slice(0, 7)) throw new Error('Mês final inválido.')
        normalized.until = entry.until
      }
    } else if (schedule !== 'once') {
      throw new Error('Frequência inválida.')
    }
    entries.push(normalized)
  }
  return { entries, savingsCents }
}

export function validInstallments(count, cents) {
  return Number.isInteger(count) && count >= 2 && count <= maxInstallments && count <= cents
}

export function sameEntry(current, previous) {
  return current?.id === previous.id && current.name === previous.name && current.date === previous.date
    && current.cents === previous.cents && current.type === previous.type
    && current.schedule === previous.schedule && current.count === previous.count && current.until === previous.until
    && current.method === previous.method
}

export function monthIndex(month) {
  return Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7))
}

export function projectMonth(entries, month) {
  const projected = []
  for (const entry of entries) {
    const offset = monthIndex(month) - monthIndex(entry.date)
    if (offset < 0 || (entry.schedule === 'once' && offset > 0)
      || (entry.schedule === 'installments' && offset >= entry.count)
      || (entry.until && month > entry.until)) continue

    const lastDay = new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate()
    const day = Math.min(Number(entry.date.slice(8)), lastDay)
    const date = `${month}-${String(day).padStart(2, '0')}`
    let cents = entry.cents
    let label
    if (entry.schedule === 'installments') {
      cents = Math.floor(entry.cents / entry.count) + Number(offset < entry.cents % entry.count)
      label = `Parcela ${offset + 1}/${entry.count}`
    } else if (entry.schedule === 'monthly') {
      label = entry.type === 'income' ? 'Ganho fixo mensal' : 'Gasto mensal'
    }
    projected.push({ entry, date, cents, label })
  }
  return projected
}

/** Expense totals by payment method; `none` collects expenses without one. */
export function totalsByMethod(rows) {
  const totals = { credit: 0, debit: 0, pix: 0, none: 0 }
  for (const { entry, cents } of rows) {
    if (entry.type !== 'income') totals[entry.method ?? 'none'] += cents
  }
  return totals
}

export function summarize(entries) {
  const totals = { income: 0, fixed: 0, variable: 0 }
  for (const { entry, cents } of entries) totals[entry.type] += cents
  const expenses = totals.fixed + totals.variable
  return { ...totals, expenses, balance: totals.income - expenses }
}
