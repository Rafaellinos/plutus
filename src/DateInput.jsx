import { useLayoutEffect, useRef, useState } from 'react'
import { CalendarDays } from 'lucide-react'
import { formatDateBR, formatMonthBR, validDate, validMonth } from './budget.js'

// Typed as DD/MM/AAAA (or MM/AAAA), whatever the browser's language; the calendar button
// opens the browser's own picker. `value` and `onChange` use ISO dates (YYYY-MM-DD or YYYY-MM):
// '' when the field is empty, `incomplete` when it holds a partial or impossible date.
export const incomplete = 'incomplete'
const kinds = {
  date: { digits: 8, placeholder: 'DD/MM/AAAA', format: formatDateBR, valid: validDate,
    toIso: (d) => `${d.slice(4, 8)}-${d.slice(2, 4)}-${d.slice(0, 2)}` },
  month: { digits: 6, placeholder: 'MM/AAAA', format: formatMonthBR, valid: validMonth,
    toIso: (d) => `${d.slice(2, 6)}-${d.slice(0, 2)}` },
}

export function DateInput({ kind = 'date', value, onChange, min, max, required, id, describedBy }) {
  const config = kinds[kind]
  const [text, setText] = useState(config.format(value))
  const picker = useRef(null)

  // Follow changes made outside the text field (calendar, shortcuts), keeping half-typed text.
  useLayoutEffect(() => {
    const digits = text.replace(/\D/g, '')
    const typed = digits.length === config.digits ? config.toIso(digits) : ''
    if (config.valid(value) && value !== typed) setText(config.format(value))
  }, [value])

  function type(event) {
    const digits = event.target.value.replace(/\D/g, '').slice(0, config.digits)
    const parts = kind === 'date'
      ? [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)]
      : [digits.slice(0, 2), digits.slice(2)]
    setText(parts.filter(Boolean).join('/'))
    const iso = digits.length === config.digits ? config.toIso(digits) : ''
    onChange(config.valid(iso) ? iso : digits ? incomplete : '')
  }

  function openPicker() {
    try {
      picker.current.showPicker()
    } catch {
      picker.current.focus()
    }
  }

  return (
    <span className="date-input">
      <input id={id} type="text" inputMode="numeric" autoComplete="off" value={text} onChange={type}
        placeholder={config.placeholder} maxLength={config.placeholder.length} required={required}
        aria-describedby={describedBy} />
      <button type="button" className="icon-button" aria-label="Abrir calendário" onClick={openPicker}>
        <CalendarDays size={18} />
      </button>
      <input ref={picker} className="native-picker" type={kind} tabIndex={-1} aria-hidden="true"
        value={config.valid(value) ? value : ''} min={min} max={max} onChange={(event) => event.target.value && onChange(event.target.value)} />
    </span>
  )
}
