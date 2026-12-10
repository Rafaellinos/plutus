import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import {
  formatDateBR, formatMoney, formatMoneyInput, maxInstallments, methods, monthIndex, moneyInputCents, shiftDate, today,
  types, validDate, validInstallments, validMonth,
} from './budget.js'
import { DateInput } from './DateInput.jsx'

// For an installment purchase being edited, start from the installment due this month.
function currentInstallment(entry) {
  if (entry?.schedule !== 'installments') return 1
  const offset = monthIndex(today().slice(0, 7)) - monthIndex(entry.date.slice(0, 7))
  return Math.min(Math.max(offset + 1, 1), entry.count)
}

function MoneyInput({ label, cents, onChange }) {
  return (
    <label><span id="money-label">{label}</span>
      <input
        type="text"
        inputMode="numeric"
        value={cents === '' ? '' : formatMoneyInput(cents)}
        onChange={(event) => onChange(moneyInputCents(event.target.value))}
        placeholder="0,00"
        aria-labelledby="money-label"
        aria-describedby="money-hint"
        required
      />
      <small id="money-hint">Digite só números. Ex.: 15990 vira 159,90.</small>
    </label>
  )
}

export function EntryDialog({ item, close, save, busy, error }) {
  const { entry, mode } = item
  const modal = useRef(null)
  const [draft, setDraft] = useState(() => {
    const current = currentInstallment(entry)
    const date = entry?.date ? shiftDate(entry.date, current - 1) : ''
    return {
      shown: { date, current }, // what the form opened with, to keep the stored date when unchanged
      type: entry?.type,
      name: entry?.name ?? '',
      cents: entry?.cents ?? item.savingsCents ?? '',
      // For installments this is the date of the installment the user is looking at (`current`).
      date,
      schedule: entry?.schedule ?? 'once',
      count: entry?.count ?? 2,
      current,
      amount: 'total', // installments: 'total' purchase value or value of one 'installment'
      method: entry?.method ?? '',
      until: entry?.until ?? '',
    }
  })
  const [invalid, setInvalid] = useState('')
  const savings = mode === 'savings'
  const deleting = mode === 'delete'
  const installments = draft.schedule === 'installments'
  const series = entry && entry.schedule !== 'once'

  useEffect(() => {
    const dialog = modal.current
    dialog.showModal()
    return () => dialog.close()
  }, [])

  function submit(event) {
    event.preventDefault()
    if (deleting) return save()
    const { type, schedule, until } = draft
    if (savings) {
      if (draft.cents !== '') return save(draft.cents)
      return
    }
    const name = draft.name.trim()
    const count = Number(draft.count)
    const current = Number(draft.current)
    if (!name || !draft.cents || !validDate(draft.date)) {
      setInvalid('Preencha a descrição, uma data válida (DD/MM/AAAA) e um valor acima de zero.')
      return
    }
    let { cents, date } = draft
    if (installments) {
      if (!Number.isInteger(count) || count < 2 || count > maxInstallments) {
        setInvalid(`Informe entre 2 e ${maxInstallments} parcelas.`)
        return
      }
      if (!Number.isInteger(current) || current < 1 || current > count) {
        setInvalid(`A parcela atual deve estar entre 1 e ${count}.`)
        return
      }
      // Stored as the total and the first installment's date; earlier installments are derived.
      if (draft.amount === 'installment') cents *= count
      const unchanged = draft.shown.date === date && draft.shown.current === current
      date = unchanged ? entry.date : shiftDate(date, 1 - current)
      if (!validInstallments(count, cents) || !validDate(date)) {
        setInvalid('Confira o valor e as datas das parcelas.')
        return
      }
    }
    if (schedule === 'monthly' && until && (!validMonth(until) || until < date.slice(0, 7))) {
      setInvalid('Informe o último mês como MM/AAAA, igual ou posterior ao mês inicial.')
      return
    }
    setInvalid('')
    const updated = { id: entry.id, name, cents, date, type, schedule }
    if (type !== 'income' && draft.method) updated.method = draft.method
    if (installments) updated.count = count
    if (schedule === 'monthly' && until) updated.until = until
    save(updated)
  }

  const field = (key) => ({
    value: draft[key],
    onChange: (event) => setDraft({ ...draft, [key]: event.target.value }),
  })
  const set = (key) => (value) => setDraft((previous) => ({ ...previous, [key]: value }))

  // Preview of the stored series for installment purchases.
  const count = Number(draft.count)
  const current = Number(draft.current)
  const total = draft.amount === 'installment' ? draft.cents * count : draft.cents
  const preview = installments && validDate(draft.date) && current >= 1 && current <= count
    && validInstallments(count, total)
    ? `${count} × ${formatMoney(Math.floor(total / count))} · total ${formatMoney(total)} · 1ª parcela em ${formatDateBR(shiftDate(draft.date, 1 - current))}`
    : ''
  const year = validDate(draft.date) ? draft.date.slice(0, 4) : ''

  return (
    <dialog ref={modal} aria-labelledby="dialog-title" onCancel={(event) => {
      event.preventDefault()
      if (!busy) close()
    }}>
      <form onSubmit={submit}>
        <header className="dialog-header">
          <h2 id="dialog-title">{{
            new: 'Novo lançamento', edit: 'Editar lançamento', delete: 'Excluir lançamento', savings: 'Atualizar cofrinho',
          }[mode]}</h2>
          <button type="button" className="icon-button" aria-label="Fechar" disabled={busy} onClick={close}><X size={21} /></button>
        </header>
        {deleting ? (
          <p>{series ? 'Excluir toda a série de' : 'Excluir'} <strong>{entry.name}</strong> do orçamento?</p>
        ) : (
          <fieldset disabled={busy}>
            {!savings && <>
              {mode === 'edit' && series && <p className="field-note">As mudanças valem para toda a série. Para manter o histórico de uma série mensal, informe o último mês.</p>}
              <label>Tipo
                <select value={draft.type} onChange={(event) => {
                  const type = event.target.value
                  setDraft({ ...draft, type, schedule: type === 'income' && installments ? 'once' : draft.schedule })
                }}>
                  {Object.entries(types).map(([id, type]) => <option key={id} value={id}>{type.singular}</option>)}
                </select>
              </label>
              <label>Descrição
                <input {...field('name')} placeholder={types[draft.type].example} maxLength={100} required />
              </label>
              {draft.type !== 'income' && <label>Forma de pagamento
                <select {...field('method')}>
                  <option value="">Não informada</option>
                  {Object.entries(methods).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select>
              </label>}
              <label>Frequência
                <select {...field('schedule')}>
                  <option value="once">Uma vez</option>
                  <option value="monthly">{draft.type === 'income' ? 'Ganho fixo mensal' : 'Mensal por prazo indeterminado'}</option>
                  {draft.type !== 'income' && <option value="installments">Parcelado</option>}
                </select>
              </label>
            </>}
            {installments && <div className="field-group">
              <span className="field-label" id="amount-kind">Valor informado</span>
              <div className="view-switch" role="group" aria-labelledby="amount-kind">
                <button type="button" aria-pressed={draft.amount === 'total'} onClick={() => set('amount')('total')}>Valor total</button>
                <button type="button" aria-pressed={draft.amount === 'installment'} onClick={() => set('amount')('installment')}>Valor da parcela</button>
              </div>
            </div>}
            <MoneyInput
              label={savings ? 'Quanto você tem guardado (R$)'
                : installments ? (draft.amount === 'total' ? 'Valor total da compra (R$)' : 'Valor de cada parcela (R$)')
                  : 'Valor (R$)'}
              cents={draft.cents}
              onChange={set('cents')}
            />
            {installments && <div className="field-pair">
              <label>Parcela atual
                <input {...field('current')} type="number" inputMode="numeric" min="1" max={draft.count} step="1" required />
              </label>
              <label>Total de parcelas
                <input {...field('count')} type="number" inputMode="numeric" min="2" max={maxInstallments} step="1" required />
              </label>
            </div>}
            {!savings && <>
              <label>{installments
                ? (current > 1 && current <= count ? `Data da parcela ${current}/${count}` : 'Data da primeira parcela')
                : draft.schedule === 'monthly' ? 'Data inicial' : 'Data'}
                <DateInput value={draft.date} onChange={set('date')} min="1900-01-01" max="9999-12-31" required describedBy="date-hint" />
                {installments && <small id="date-hint">{preview || 'As parcelas anteriores são calculadas a partir desta data.'}</small>}
                {draft.schedule === 'monthly' && <small id="date-hint">O valor entra todo mês a partir desta data, inclusive em meses passados.</small>}
              </label>
              {draft.schedule === 'monthly' && year && draft.date.slice(5, 7) !== '01' &&
                <button type="button" className="link-button" onClick={() => set('date')(`${year}-01-${draft.date.slice(8)}`)}>
                  Começar em janeiro de {year}
                </button>}
              {draft.schedule === 'monthly' && mode === 'edit' && <label>Último mês (opcional)
                <DateInput kind="month" value={draft.until} onChange={set('until')} min={draft.date.slice(0, 7)} max="9999-12" describedBy="until-hint" />
                <small id="until-hint">Inclui o mês escolhido. Deixe vazio para continuar sem prazo.</small>
              </label>}
            </>}
          </fieldset>
        )}
        {(invalid || error) && <p className="message error" role="alert">{invalid || error}</p>}
        <div className="dialog-actions">
          <button type="button" className="button secondary" disabled={busy} onClick={close}>Cancelar</button>
          <button className={`button ${deleting ? 'danger' : 'primary'}`} disabled={busy}>
            {busy ? 'Salvando…' : deleting ? (series ? 'Excluir série' : 'Excluir lançamento') : savings ? 'Salvar cofrinho' : 'Salvar lançamento'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
