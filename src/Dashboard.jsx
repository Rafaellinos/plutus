import { useEffect, useState } from 'react'
import {
  ArrowDownLeft, ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, Cloud, LayoutGrid,
  List, LogOut, Monitor, Pencil, PiggyBank, Plus, ReceiptText, RefreshCw, ShoppingBag, Trash2, Wallet,
} from 'lucide-react'
import {
  formatDate, formatMoney, formatMonth, methods, projectMonth, sameEntry, shiftMonth, summarize, today, totalsByMethod, types,
} from './budget.js'
import { AnnualChart, Breakdown, PaymentMethods } from './BudgetCharts.jsx'
import { EntryDialog } from './EntryDialog.jsx'
import { emptyBudget, SaveConflict } from './storage.js'

const typeIcons = { income: ArrowDownLeft, fixed: ReceiptText, variable: ShoppingBag }
const tabs = [
  { id: 'all', label: 'Visão geral', icon: LayoutGrid },
  ...Object.entries(types).map(([id, type]) => ({ id, label: type.label, icon: typeIcons[id] })),
]

function Summary({ totals, period }) {
  return (
    <section className="summary" aria-label={`Resumo ${period}`}>
      <article className="metric balance">
        <span className="metric-icon"><Wallet size={20} /></span>
        <div><h2>Saldo {period}</h2><strong>{formatMoney(totals.balance)}</strong></div>
        <p>Entradas menos saídas</p>
      </article>
      <article className="metric">
        <span className="metric-icon income"><ArrowDownLeft size={20} /></span>
        <div><h2>Entradas</h2><strong>{formatMoney(totals.income)}</strong></div>
        <p>Total de entradas no período</p>
      </article>
      <article className="metric">
        <span className="metric-icon expense"><ArrowUpRight size={20} /></span>
        <div><h2>Saídas</h2><strong>{formatMoney(totals.expenses)}</strong></div>
        <p>Gastos fixos e variáveis</p>
      </article>
    </section>
  )
}

function SavingsCard({ amount, edit, ready }) {
  return (
    <section className="panel savings" aria-labelledby="savings-title">
      <span className="metric-icon"><PiggyBank size={20} /></span>
      <div>
        <h2 id="savings-title">Cofrinho</h2>
        <p>Valor guardado atualmente</p>
      </div>
      <strong>{formatMoney(amount)}</strong>
      <button className="button secondary" disabled={!ready} onClick={edit}><Pencil size={16} /> Atualizar cofrinho</button>
    </section>
  )
}

function Entries({ visible, tab, totals, period, ready, open }) {
  return (
    <section className="panel entries" aria-labelledby="entries-title">
      <header className="section-header">
        <div><h2 id="entries-title">Lançamentos {period}</h2>
          <p>{tab === 'all' ? 'Entradas e saídas do período.' : `Total nesta seção: ${formatMoney(totals[tab])}`}</p></div>
        <span className="count">{visible.length} {visible.length === 1 ? 'registro' : 'registros'}</span>
      </header>
      {visible.length ? (
        <ul className="entry-list">
          {visible.map(({ entry, date, cents, label }) => {
            const Icon = typeIcons[entry.type]
            return <li className="entry" key={`${entry.id}/${date}`}>
              <span className={`entry-icon ${entry.type}`}><Icon size={18} /></span>
              <div className="entry-meta">
                <strong>{entry.name}</strong>
                <span>
                  {types[entry.type].singular} · {formatDate(date)}{label && ` · ${label}`}
                  {entry.method && ` · ${methods[entry.method]}`}
                </span>
              </div>
              <strong className={`entry-amount ${entry.type}`}>{entry.type === 'income' ? '+' : '−'}{formatMoney(cents)}</strong>
              <div className="entry-actions">
                <button className="icon-button" disabled={!ready} aria-label={`Editar ${entry.name}`} onClick={() => open('edit', entry)}><Pencil size={16} /></button>
                <button className="icon-button delete-button" disabled={!ready} aria-label={`Excluir ${entry.name}`} onClick={() => open('delete', entry)}><Trash2 size={16} /></button>
              </div>
            </li>
          })}
        </ul>
      ) : (
        <div className="empty">
          <span className="empty-icon"><List size={23} /></span>
          <strong>Nenhum lançamento neste período</strong>
          <p>Adicione um lançamento para começar.</p>
          <button className="button secondary" disabled={!ready} onClick={() => open('new')}><Plus size={17} /> Adicionar lançamento</button>
        </div>
      )}
    </section>
  )
}

export function Dashboard({ store, signOut }) {
  const [month, setMonth] = useState(() => today().slice(0, 7))
  const [annual, setAnnual] = useState(false)
  const [tab, setTab] = useState('all')
  const [budget, setBudget] = useState(null)
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState(null)
  const [item, setItem] = useState(null)
  const [busy, setBusy] = useState(false)
  const [saveError, setSaveError] = useState('')

  async function refresh() {
    setLoading(true)
    setNotice(null)
    try {
      setBudget(await store.load())
    } catch {
      setNotice({ text: 'Não foi possível carregar seu orçamento. Tente atualizar.', error: true })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    refresh()
    return store.subscribe?.(refresh)
  }, [store])

  const { entries, savingsCents } = budget ?? emptyBudget
  const year = month.slice(0, 4)
  const period = annual ? 'do ano' : 'do mês'
  const monthKeys = annual ? Array.from({ length: 12 }, (_, index) => shiftMonth(`${year}-01`, index)) : [month]
  const months = monthKeys.map((key) => {
    const rows = projectMonth(entries, key)
    return { month: key, rows, totals: summarize(rows) }
  })
  const projected = months.flatMap(({ rows }) => rows)
  const totals = annual ? summarize(projected) : months[0].totals
  const visible = projected.filter(({ entry }) => tab === 'all' || entry.type === tab)
    .sort((a, b) => b.date.localeCompare(a.date))
  const ready = budget !== null && !loading

  function open(mode, entry) {
    setSaveError('')
    if (mode === 'savings') {
      setItem({ mode, savingsCents })
    } else {
      setItem({
        mode,
        entry: entry ?? {
          id: crypto.randomUUID(), type: tab === 'all' ? 'variable' : tab, schedule: 'once',
          date: today().startsWith(month) ? today() : `${month}-01`,
        },
      })
    }
  }

  function stillCurrent(current) {
    if (item.mode === 'savings') return current.savingsCents === item.savingsCents
    if (item.mode === 'new') return true
    return sameEntry(current.entries.find((row) => row.id === item.entry.id), item.entry)
  }

  async function save(value) {
    const { mode, entry } = item
    setBusy(true)
    setSaveError('')
    try {
      const next = await store.change((current) => {
        if (!stillCurrent(current)) throw new SaveConflict()
        if (mode === 'savings') return { ...current, savingsCents: value }
        if (mode === 'delete') return { ...current, entries: current.entries.filter((row) => row.id !== entry.id) }
        const exists = current.entries.some((row) => row.id === value.id)
        const updated = exists ? current.entries.map((row) => row.id === value.id ? value : row) : [value, ...current.entries]
        return { ...current, entries: updated }
      })
      setBudget(next)
      setItem(null)
      if (mode === 'new') setMonth(value.date.slice(0, 7))
      if ((mode === 'new' || mode === 'edit') && tab !== 'all') setTab(value.type)
      setNotice({ text: ({
        new: 'Lançamento salvo.', edit: 'Lançamento salvo.', delete: 'Lançamento excluído.', savings: 'Cofrinho atualizado.',
      })[mode] })
    } catch (error) {
      if (error instanceof SaveConflict) {
        try {
          const latest = await store.load()
          setBudget(latest)
          if (!stillCurrent(latest)) {
            setItem(null)
            setNotice({ text: 'Este registro mudou em outra janela ou dispositivo. Abra a versão atual para alterá-lo.', error: true })
          } else {
            setSaveError('O orçamento mudou em outro dispositivo. Os dados foram atualizados. Tente salvar novamente.')
          }
        } catch {
          setSaveError('Não foi possível atualizar o orçamento. Tente salvar novamente.')
        }
      } else {
        setSaveError('Não foi possível salvar. Verifique a conexão ou o armazenamento e tente novamente.')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <img src="/marca.svg" width="42" height="42" alt="" />
          <div><strong>Plutus</strong><span>Finanças pessoais</span></div>
        </div>
        <nav aria-label="Seções do orçamento">
          <span className="eyebrow nav-label">ORÇAMENTO</span>
          {tabs.map(({ id, label, icon: Icon }) => (
            <button key={id} className="nav-button" aria-pressed={tab === id} onClick={() => setTab(id)}>
              <Icon size={18} /><span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-foot">
          {signOut ? <Cloud size={17} /> : <Monitor size={17} />}
          <span>{signOut ? 'Conta na nuvem' : 'Dados neste navegador'}</span>
          {signOut && <button className="icon-button" aria-label="Sair" onClick={signOut}><LogOut size={17} /></button>}
        </div>
      </aside>
      <main className="main">
        <header className="page-header">
          <div>
            <p className="eyebrow">MEU ORÇAMENTO</p>
            <h1>{tab === 'all' ? 'Visão geral' : types[tab].label}</h1>
            <p>Acompanhe o que entra, o que sai e quanto sobra em cada período.</p>
          </div>
          <button className="button primary" disabled={!ready} onClick={() => open('new')}>
            <Plus size={19} /> Novo lançamento
          </button>
        </header>
        <div className="period-bar">
          <div className="view-switch" role="group" aria-label="Tipo de visualização">
            <button aria-pressed={!annual} onClick={() => setAnnual(false)}>Mensal</button>
            <button aria-pressed={annual} onClick={() => setAnnual(true)}>Anual</button>
          </div>
          <div className="period">
            <button className="icon-button" aria-label={annual ? 'Ano anterior' : 'Mês anterior'} disabled={annual ? year === '1900' : month === '1900-01'} onClick={() => setMonth(shiftMonth(month, annual ? -12 : -1))}><ChevronLeft size={20} /></button>
            <span className="period-label" aria-live="polite"><CalendarDays size={17} /> {annual ? year : formatMonth(month)}</span>
            <button className="icon-button" aria-label={annual ? 'Próximo ano' : 'Próximo mês'} disabled={annual ? year === '9999' : month === '9999-12'} onClick={() => setMonth(shiftMonth(month, annual ? 12 : 1))}><ChevronRight size={20} /></button>
          </div>
          {signOut && <button className="icon-button refresh" aria-label="Atualizar lançamentos" disabled={loading || busy} onClick={refresh}><RefreshCw size={17} /></button>}
        </div>
        {notice && <p className={`message ${notice.error ? 'error' : 'success'}`} role={notice.error ? 'alert' : 'status'}>{notice.text}</p>}
        {loading && <p role="status">Carregando lançamentos…</p>}
        {!budget && !loading && <button className="button secondary" onClick={refresh}>Tentar novamente</button>}
        {budget && <>
          <Summary totals={totals} period={period} />
          {tab === 'all' && <SavingsCard amount={savingsCents} ready={ready} edit={() => open('savings')} />}
          {annual && tab === 'all' && <AnnualChart months={months} selectMonth={(target) => {
            setMonth(target)
            setAnnual(false)
          }} />}
          <div className={`detail-grid ${tab !== 'all' ? 'filtered' : ''}`}>
            {tab === 'all' && <div className="side">
              <Breakdown totals={totals} selectType={setTab} />
              <PaymentMethods totals={totalsByMethod(projected)} />
            </div>}
            <Entries visible={visible} tab={tab} totals={totals} period={period} ready={ready} open={open} />
          </div>
        </>}
      </main>
      {item && <EntryDialog item={item} close={() => setItem(null)} save={save} busy={busy} error={saveError} />}
    </div>
  )
}
