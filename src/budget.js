export const types = {
  income: { label: 'Entradas', singular: 'Entrada', example: 'Ex.: salário' },
  fixed: { label: 'Gastos fixos', singular: 'Gasto fixo', example: 'Ex.: aluguel' },
  variable: { label: 'Gastos variáveis', singular: 'Gasto variável', example: 'Ex.: mercado ou iFood' },
}

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const monthName = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' })
const shortDate = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' })
export const formatMoney = (cents) => money.format(cents / 100)
export const formatMonth = (month) => monthName.format(new Date(`${month}-01T12:00:00`))
export const formatDate = (date) => shortDate.format(new Date(`${date}T12:00:00`))

export function today() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

export function shiftMonth(month, step) {
  const date = new Date(`${month}-01T12:00:00`)
  date.setMonth(date.getMonth() + step)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export function parseMoney(text) {
  const raw = text.trim()
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$|^\d+\.\d{1,2}$/.test(raw)) return null
  const normalized = raw.includes(',') || /\.\d{3}$/.test(raw)
    ? raw.replaceAll('.', '').replace(',', '.')
    : raw
  const [reais, centavos = ''] = normalized.split('.')
  const cents = Number(reais) * 100 + Number(centavos.padEnd(2, '0'))
  return validAmount(cents) ? cents : null
}

function validAmount(cents) {
  return Number.isSafeInteger(cents) && cents > 0 && cents <= 99_999_999_999
}

export function validDate(date) {
  if (typeof date !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(date)) return false
  const parsed = new Date(`${date}T00:00:00Z`)
  return Number.isFinite(+parsed) && parsed.toISOString().slice(0, 10) === date
}

export function readBudget(raw) {
  const data = JSON.parse(raw)
  if (data?.version !== 1 || !Array.isArray(data.entries)) throw new Error('Formato de dados inválido.')
  const ids = new Set()
  for (const entry of data.entries) {
    if (!entry || typeof entry.id !== 'string' || !entry.id || ids.has(entry.id)
      || !Object.hasOwn(types, entry.type) || !validAmount(entry.cents) || !validDate(entry.date)
      || typeof entry.name !== 'string' || !entry.name.trim() || entry.name.length > 100) {
      throw new Error('Lançamento inválido.')
    }
    ids.add(entry.id)
  }
  return data.entries
}

export function summarize(entries) {
  const totals = { income: 0, fixed: 0, variable: 0 }
  for (const entry of entries) totals[entry.type] += entry.cents
  const expenses = totals.fixed + totals.variable
  return { ...totals, expenses, balance: totals.income - expenses }
}
