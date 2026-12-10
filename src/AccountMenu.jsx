import { useEffect, useRef, useState } from 'react'
import { ChevronsUpDown, LogOut, Monitor, Moon, Sun } from 'lucide-react'
import { savedTheme, saveTheme } from './theme.js'

const themes = [
  { id: 'system', label: 'Sistema', icon: Monitor },
  { id: 'light', label: 'Claro', icon: Sun },
  { id: 'dark', label: 'Escuro', icon: Moon },
]

/** Account and appearance. Without `email` the app is running with data in this browser only. */
export function AccountMenu({ email, signOut }) {
  const [open, setOpen] = useState(false)
  const [theme, setTheme] = useState(savedTheme)
  const root = useRef(null)
  const button = useRef(null)
  const name = email ?? 'Este navegador'
  const detail = email ? 'Conta na nuvem' : 'Sem conta conectada'

  useEffect(() => {
    if (!open) return
    const outside = (event) => {
      if (!root.current.contains(event.target)) setOpen(false)
    }
    const escape = (event) => {
      if (event.key === 'Escape') {
        setOpen(false)
        button.current.focus()
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  function choose(id) {
    setTheme(id)
    saveTheme(id)
  }

  return (
    <div className="account" ref={root}>
      {open && (
        <div className="account-panel" id="account-panel">
          <div className="account-panel-head">
            <span>{name}</span>
            <small>{email ? 'Conta na nuvem' : 'Os lançamentos ficam só neste navegador.'}</small>
          </div>
          <div className="field-group">
            <span className="field-label" id="theme-label">Aparência</span>
            <div className="view-switch theme-switch" role="group" aria-labelledby="theme-label">
              {themes.map(({ id, label, icon: Icon }) => (
                <button key={id} type="button" aria-pressed={theme === id} onClick={() => choose(id)}>
                  <Icon size={15} /> {label}
                </button>
              ))}
            </div>
          </div>
          {signOut && (
            <button type="button" className="button secondary sign-out" onClick={signOut}>
              <LogOut size={16} /> Sair da conta
            </button>
          )}
        </div>
      )}
      <button ref={button} type="button" className="account-button" aria-expanded={open} aria-controls="account-panel"
        aria-label={`Conta e aparência: ${name}`} onClick={() => setOpen(!open)}>
        <span className="avatar" aria-hidden="true">{email ? email[0].toUpperCase() : 'P'}</span>
        <span className="account-name"><span>{name}</span><small>{detail}</small></span>
        <ChevronsUpDown size={16} aria-hidden="true" />
      </button>
    </div>
  )
}
