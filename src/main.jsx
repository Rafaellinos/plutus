import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Dashboard } from './Dashboard.jsx'
import { Login } from './Login.jsx'
import { localStore } from './storage.js'
import { applyTheme } from './theme.js'
import './styles.css'

applyTheme()

function Gate() {
  const [modules, setModules] = useState(null)
  const [store, setStore] = useState(null)
  const [email, setEmail] = useState(null)
  const [notice, setNotice] = useState('')
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let unsubscribe
    Promise.all([import('./auth.js'), import('./cloud.js')]).then(([auth, cloud]) => {
      setModules({ auth, cloud })
      const user = auth.currentUser()
      if (user) {
        setStore(cloud.cloudStore(user))
        setEmail(user.email)
      }
      unsubscribe = auth.onSessionEnd(() => {
        setStore(null)
        setNotice('Sua sessão expirou. Entre novamente para continuar.')
      })
    }, () => setFailed(true))
    return () => unsubscribe?.()
  }, [])

  if (failed) {
    return (
      <main className="gate">
        <section className="gate-card">
          <p className="message error" role="alert">Não foi possível carregar o app.</p>
          <button className="button secondary" onClick={() => window.location.reload()}>Tentar novamente</button>
        </section>
      </main>
    )
  }
  if (!modules) return <main className="gate"><p role="status">Carregando…</p></main>

  function signOut() {
    modules.auth.signOut()
    setNotice('')
  }

  if (store) return <Dashboard store={store} signOut={signOut} email={email} />
  return (
    <Login
      auth={modules.auth}
      notice={notice}
      onSignedIn={(user) => {
        setNotice('')
        setStore(modules.cloud.cloudStore(user))
        setEmail(user.email)
      }}
    />
  )
}

createRoot(document.getElementById('root')).render(
  import.meta.env.VITE_DATA_BUCKET ? <Gate /> : <Dashboard store={localStore} />,
)
