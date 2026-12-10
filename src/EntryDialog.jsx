import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import {
  formatMoney, formatMoneyInput, maxInstallments, moneyInputCents, types, validDate, validInstallments, validMonth,
} from './budget.js'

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
  const [draft, setDraft] = useState({
    type: entry?.type,
    name: entry?.name ?? '',
    cents: entry?.cents ?? item.savingsCents ?? '',
    date: entry?.date,
    schedule: entry?.schedule ?? 'once',
    count: entry?.count ?? 2,
    until: entry?.until ?? '',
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
    const { cents, date, type, schedule, until } = draft
    if (savings) {
      if (cents !== '') return save(cents)
      return
    }
    const name = draft.name.trim()
    const count = Number(draft.count)
    if (!name || !cents || !validDate(date)) {
      setInvalid('Preencha a descrição, uma data válida e um valor acima de zero.')
      return
    }
    if (installments && !validInstallments(count, cents)) {
      setInvalid(`Informe entre 2 e ${maxInstallments} parcelas, com pelo menos um centavo em cada.`)
      return
    }
    if (schedule === 'monthly' && until && (!validMonth(until) || until < date.slice(0, 7))) {
      setInvalid('O último mês deve ser igual ou posterior ao mês inicial.')
      return
    }
    setInvalid('')
    const updated = { id: entry.id, name, cents, date, type, schedule }
    if (installments) updated.count = count
    if (schedule === 'monthly' && until) updated.until = until
    save(updated)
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
              <label>Frequência
                <select {...field('schedule')}>
                  <option value="once">Uma vez</option>
                  <option value="monthly">{draft.type === 'income' ? 'Ganho fixo mensal' : 'Mensal por prazo indeterminado'}</option>
                  {draft.type !== 'income' && <option value="installments">Parcelado</option>}
                </select>
              </label>
            </>}
            <MoneyInput
              label={savings ? 'Quanto você tem guardado (R$)' : installments ? 'Valor total da compra (R$)' : 'Valor (R$)'}
              cents={draft.cents}
              onChange={(cents) => setDraft({ ...draft, cents })}
            />
            {!savings && <>
              <label>{installments ? 'Data da primeira parcela' : draft.schedule === 'monthly' ? 'Data inicial' : 'Data'}
                <input {...field('date')} type="date" min="1900-01-01" max="9999-12-31" required />
              </label>
              {installments && <label>Número de parcelas
                <input {...field('count')} type="number" min="2" max={maxInstallments} step="1" required />
                {validInstallments(Number(draft.count), draft.cents) &&
                  <small>{draft.count} parcelas a partir de {formatMoney(Math.floor(draft.cents / Number(draft.count)))}.</small>}
              </label>}
              {draft.schedule === 'monthly' && mode === 'edit' && <label>Último mês (opcional)
                <input {...field('until')} type="month" min={draft.date.slice(0, 7)} max="9999-12" />
                <small>Inclui o mês escolhido. Deixe vazio para continuar sem prazo.</small>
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
