import { useEffect, useRef, useState } from 'react'
import {
  ArrowDownLeft, ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, Cloud, LayoutGrid,
  List, LogOut, Monitor, Pencil, Plus, ReceiptText, RefreshCw, ShoppingBag, Trash2, Wallet, X,
} from 'lucide-react'
import { formatDate, formatMoney, formatMonth, parseMoney, shiftMonth, summarize, today, types, validDate } from './budget.js'
import { SaveConflict } from './storage.js'

const typeIcons = { income: ArrowDownLeft, fixed: ReceiptText, variable: ShoppingBag }
const tabs = [
  { id: 'all', label: 'Visão geral', icon: LayoutGrid },
  ...Object.entries(types).map(([id, type]) => ({ id, label: type.label, icon: typeIcons[id] })),
]
const monthTotal = (entries, month) => entries.filter((entry) => entry.date.startsWith(`${month}-`))

function sameEntry(current, previous) {
  return current?.id === previous.id && current.name === previous.name && current.date === previous.date
    && current.cents === previous.cents && current.type === previous.type
}

function Summary({ totals }) {
  return (
    <section className="summary" aria-label="Resumo do mês">
      <article className="metric balance">
        <span className="metric-icon"><Wallet size={20} /></span>
        <div><h2>Saldo do mês</h2><strong>{formatMoney(totals.balance)}</strong></div>
        <p>Entradas menos saídas</p>
      </article>
      <article className="metric">
        <span className="metric-icon income"><ArrowDownLeft size={20} /></span>
        <div><h2>Entradas</h2><strong>{formatMoney(totals.income)}</strong></div>
        <p>Total de dinheiro que entrou</p>
      </article>
      <article className="metric">
        <span className="metric-icon expense"><ArrowUpRight size={20} /></span>
        <div><h2>Saídas</h2><strong>{formatMoney(totals.expenses)}</strong></div>
        <p>Gastos fixos e variáveis</p>
      </article>
    </section>
  )
}

function Breakdown({ totals, selectType }) {
  const fixedShare = totals.expenses ? totals.fixed / totals.expenses * 100 : 0
  return (
    <section className="panel breakdown" aria-labelledby="breakdown-title">
      <h2 id="breakdown-title">Composição dos gastos</h2>
      <p>Veja como as saídas do mês se dividem.</p>
      <div className="distribution" aria-hidden="true">
        {totals.expenses > 0 && <>
          <span className="fixed-segment" style={{ width: `${fixedShare}%` }} />
          <span className="variable-segment" style={{ width: `${100 - fixedShare}%` }} />
        </>}
      </div>
      {['fixed', 'variable'].map((type) => (
        <button className="breakdown-row" key={type} onClick={() => selectType(type)}>
          <span className={`dot ${type}`} />
          <span>{types[type].label}</span>
          <strong>{formatMoney(totals[type])}</strong>
          <ChevronRight size={16} />
        </button>
      ))}
    </section>
  )
}

function EntryDialog({ item, close, save, busy, error }) {
  const { entry, mode } = item
  const modal = useRef(null)
  const [draft, setDraft] = useState({
    type: entry.type,
    name: entry.name ?? '',
    value: entry.cents ? (entry.cents / 100).toFixed(2).replace('.', ',') : '',
    date: entry.date,
  })
  const [invalid, setInvalid] = useState('')
  const deleting = mode === 'delete'

  useEffect(() => {
    const dialog = modal.current
    dialog.showModal()
    return () => dialog.close()
  }, [])

  function submit(event) {
    event.preventDefault()
    if (deleting) return save(entry)
    const cents = parseMoney(draft.value)
    const name = draft.name.trim()
    if (!name || cents === null || !validDate(draft.date)) {
      setInvalid('Preencha a descrição, uma data válida e um valor acima de zero (ex.: 49,90).')
      return
    }
    setInvalid('')
    save({ id: entry.id, name, cents, date: draft.date, type: draft.type })
  }

  const field = (key) => ({
    value: draft[key],
    onChange: (event) => setDraft({ ...draft, [key]: event.target.value }),
  })

  return (
    <dialog ref={modal} aria-labelledby="dialog-title" onCancel={(event) => {
      event.preventDefault()
      if (!busy) close()
    }}>
      <form onSubmit={submit}>
        <header className="dialog-header">
          <h2 id="dialog-title">{{ new: 'Novo lançamento', edit: 'Editar lançamento', delete: 'Excluir lançamento' }[mode]}</h2>
          <button type="button" className="icon-button" aria-label="Fechar" disabled={busy} onClick={close}><X size={21} /></button>
        </header>
        {deleting
          ? <p>Excluir <strong>{entry.name}</strong> ({formatMoney(entry.cents)}) deste orçamento?</p>
          : <fieldset disabled={busy}>
            <label>Tipo
              <select {...field('type')}>
                {Object.entries(types).map(([id, type]) => <option key={id} value={id}>{type.singular}</option>)}
              </select>
            </label>
            <label>Descrição
              <input {...field('name')} placeholder={types[draft.type].example} maxLength={100} required />
            </label>
            <div className="fields">
              <label>Valor (R$)
                <input {...field('value')} inputMode="decimal" placeholder="0,00" maxLength={20} required />
              </label>
              <label>Data
                <input {...field('date')} type="date" min="1900-01-01" max="9999-12-31" required />
              </label>
            </div>
          </fieldset>}
        {(invalid || error) && <p className="message error" role="alert">{invalid || error}</p>}
        <div className="dialog-actions">
          <button type="button" className="button secondary" disabled={busy} onClick={close}>Cancelar</button>
          <button className={`button ${deleting ? 'danger' : 'primary'}`} disabled={busy}>
            {busy ? 'Salvando…' : deleting ? 'Excluir lançamento' : 'Salvar lançamento'}
          </button>
        </div>
      </form>
    </dialog>
  )
}

export function Dashboard({ store, signOut }) {
  const [month, setMonth] = useState(() => today().slice(0, 7))
  const [tab, setTab] = useState('all')
  const [entries, setEntries] = useState(null)
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState(null)
  const [item, setItem] = useState(null)
  const [busy, setBusy] = useState(false)
  const [saveError, setSaveError] = useState('')

  async function refresh() {
    setLoading(true)
    setNotice(null)
    try {
      setEntries(await store.load())
    } catch {
      setNotice({ text: 'Não foi possível carregar seus lançamentos. Tente atualizar.', error: true })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    refresh()
    return store.subscribe?.(refresh)
  }, [store])

  const monthly = monthTotal(entries ?? [], month)
  const totals = summarize(monthly)
  const visible = monthly.filter((entry) => tab === 'all' || entry.type === tab)
    .sort((a, b) => b.date.localeCompare(a.date))
  const ready = entries !== null && !loading

  function open(mode, entry = {
    id: crypto.randomUUID(), type: tab === 'all' ? 'variable' : tab,
    date: today().startsWith(month) ? today() : `${month}-01`,
  }) {
    setSaveError('')
    setItem({ mode, entry })
  }

  async function save(entry) {
    const { mode } = item
    setBusy(true)
    setSaveError('')
    try {
      const next = await store.change((current) => {
        const index = current.findIndex((row) => row.id === entry.id)
        if (mode !== 'new' && !sameEntry(current[index], item.entry)) throw new SaveConflict()
        if (mode === 'delete') return current.filter((row) => row.id !== entry.id)
        return index < 0 ? [entry, ...current] : current.map((row) => row.id === entry.id ? entry : row)
      })
      setEntries(next)
      setItem(null)
      if (mode !== 'delete') {
        setMonth(entry.date.slice(0, 7))
        if (tab !== 'all') setTab(entry.type)
      }
      setNotice({ text: mode === 'delete' ? 'Lançamento excluído.' : 'Lançamento salvo.' })
    } catch (error) {
      if (error instanceof SaveConflict) {
        try {
          const latest = await store.load()
          setEntries(latest)
          const changed = latest.find((row) => row.id === entry.id)
          if (mode !== 'new' && !sameEntry(changed, item.entry)) {
            setItem(null)
            setNotice({ text: 'Esse lançamento mudou em outra janela ou dispositivo. Abra a versão atual para alterá-lo.', error: true })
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
          <div><strong>Saldo Claro</strong><span>Finanças pessoais</span></div>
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
            <p>Acompanhe o que entra, o que sai e quanto sobra no mês.</p>
          </div>
          <button className="button primary" disabled={!ready} onClick={() => open('new')}>
            <Plus size={19} /> Novo lançamento
          </button>
        </header>
        <div className="period-bar">
          <div className="period">
            <button className="icon-button" aria-label="Mês anterior" disabled={month <= '1900-01'} onClick={() => setMonth(shiftMonth(month, -1))}><ChevronLeft size={20} /></button>
            <span className="period-label" aria-live="polite"><CalendarDays size={17} /> {formatMonth(month)}</span>
            <button className="icon-button" aria-label="Próximo mês" disabled={month >= '9999-12'} onClick={() => setMonth(shiftMonth(month, 1))}><ChevronRight size={20} /></button>
          </div>
          {signOut && <button className="icon-button refresh" aria-label="Atualizar lançamentos" disabled={loading || busy} onClick={refresh}><RefreshCw size={17} /></button>}
        </div>
        {notice && <p className={`message ${notice.error ? 'error' : 'success'}`} role={notice.error ? 'alert' : 'status'}>{notice.text}</p>}
        {loading && <p role="status">Carregando lançamentos…</p>}
        {!entries && !loading && <button className="button secondary" onClick={refresh}>Tentar novamente</button>}
        {entries && <>
          <Summary totals={totals} />
          <div className={`detail-grid ${tab !== 'all' ? 'filtered' : ''}`}>
            <section className="panel entries" aria-labelledby="entries-title">
              <header className="section-header">
                <div><h2 id="entries-title">Lançamentos do mês</h2>
                  <p>{tab === 'all' ? 'Entradas e saídas do período.' : `Total nesta seção: ${formatMoney(totals[tab])}`}</p></div>
                <span className="count">{visible.length} {visible.length === 1 ? 'registro' : 'registros'}</span>
              </header>
              {visible.length ? (
                <ul className="entry-list">
                  {visible.map((entry) => {
                    const Icon = typeIcons[entry.type]
                    return <li className="entry" key={entry.id}>
                      <span className={`entry-icon ${entry.type}`}><Icon size={18} /></span>
                      <div className="entry-meta"><strong>{entry.name}</strong><span>{types[entry.type].singular} · {formatDate(entry.date)}</span></div>
                      <strong className={`entry-amount ${entry.type}`}>{entry.type === 'income' ? '+' : '−'}{formatMoney(entry.cents)}</strong>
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
            {tab === 'all' && <Breakdown totals={totals} selectType={setTab} />}
          </div>
        </>}
      </main>
      {item && <EntryDialog item={item} close={() => setItem(null)} save={save} busy={busy} error={saveError} />}
    </div>
  )
}
