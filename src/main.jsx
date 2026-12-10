import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowUpRight, LockKeyhole } from 'lucide-react'
import { Dashboard } from './Dashboard.jsx'
import { localStore } from './storage.js'
import './styles.css'

function Gate() {
  const [cloud, setCloud] = useState(null)
  const [store, setStore] = useState(null)
  const [error, setError] = useState('')
  const [redirecting, setRedirecting] = useState(false)

  useEffect(() => {
    let unsubscribe
    async function start() {
      try {
        const session = await import('./cloud.js')
        const user = await session.currentUser()
        setCloud(session)
        if (user) setStore(session.cloudStore())
        unsubscribe = session.auth.events.addAccessTokenExpired(() => {
          setStore(null)
          setError('Sua sessão expirou. Entre novamente para continuar.')
        })
      } catch {
        setError('Não foi possível abrir a sessão. Tente entrar novamente.')
        setCloud(await import('./cloud.js').catch(() => null))
      }
    }
    start()
    return () => unsubscribe?.()
  }, [])

  async function signIn() {
    setRedirecting(true)
    try {
      await cloud.auth.signinRedirect()
    } catch {
      setError('Não foi possível abrir a página de login.')
      setRedirecting(false)
    }
  }

  if (store) return <Dashboard store={store} signOut={cloud.signOut} />
  return (
    <main className="gate">
      <section className="gate-card">
        <img src="/marca.svg" width="56" height="56" alt="" />
        <p className="eyebrow">FINANÇAS PESSOAIS</p>
        <h1>Saldo Claro</h1>
        <p>Entre na sua conta para acompanhar seu orçamento no celular e no computador.</p>
        {error && <p className="message error" role="alert">{error}</p>}
        {cloud
          ? <button className="button primary" disabled={redirecting} onClick={signIn}>
            <LockKeyhole size={17} /> Entrar na minha conta
          </button>
          : error
            ? <button className="button secondary" onClick={() => window.location.reload()}>Tentar novamente</button>
            : <p role="status">Carregando…</p>}
        <span className="gate-note"><ArrowUpRight size={15} /> Acesso pessoal</span>
      </section>
    </main>
  )
}

createRoot(document.getElementById('root')).render(
  import.meta.env.VITE_DATA_BUCKET ? <Gate /> : <Dashboard store={localStore} />,
)
