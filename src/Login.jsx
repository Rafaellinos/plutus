import { useState } from 'react'
import { KeyRound, LockKeyhole } from 'lucide-react'

export function Login({ auth, notice, onSignedIn }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [challenge, setChallenge] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setError('')
    if (challenge && password !== confirmation) {
      setError('As senhas não coincidem.')
      return
    }
    setBusy(true)
    try {
      const result = challenge
        ? await auth.setNewPassword(challenge, password)
        : await auth.signIn(email.trim(), password)
      if (result.done) {
        onSignedIn(auth.currentUser())
        return
      }
      setChallenge(result)
      setPassword('')
      setConfirmation('')
    } catch (failure) {
      setError(auth.authErrorMessage(failure))
      if (challenge && /session/i.test(failure.message)) {
        setChallenge(null)
        setPassword('')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="gate">
      <form className="gate-card" onSubmit={submit}>
        <img src="/marca.svg" width="56" height="56" alt="" />
        <p className="eyebrow">FINANÇAS PESSOAIS</p>
        <h1>Plutus</h1>
        {challenge
          ? <p>Primeiro acesso: defina uma senha pessoal para substituir a senha temporária.</p>
          : <p>Entre com o e-mail e a senha da sua conta.</p>}
        {(error || notice) && <p className="message error" role="alert">{error || notice}</p>}
        <fieldset disabled={busy}>
          {challenge ? (
            <>
              <label>
                Nova senha
                <input type="password" autoComplete="new-password" required minLength={12} autoFocus
                  value={password} onChange={(event) => setPassword(event.target.value)} />
                <small>Ao menos 12 caracteres, com letra maiúscula, minúscula, número e símbolo.</small>
              </label>
              <label>
                Confirme a nova senha
                <input type="password" autoComplete="new-password" required
                  value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
              </label>
            </>
          ) : (
            <>
              <label>
                E-mail
                <input type="email" autoComplete="username" inputMode="email" required autoFocus
                  value={email} onChange={(event) => setEmail(event.target.value)} />
              </label>
              <label>
                Senha
                <input type="password" autoComplete="current-password" required
                  value={password} onChange={(event) => setPassword(event.target.value)} />
              </label>
            </>
          )}
          <button className="button primary" type="submit">
            {challenge ? <KeyRound size={17} /> : <LockKeyhole size={17} />}
            {busy ? 'Aguarde…' : challenge ? 'Salvar senha e entrar' : 'Entrar'}
          </button>
        </fieldset>
        <span className="gate-note">Acesso restrito. Contas são criadas pelo administrador.</span>
      </form>
    </main>
  )
}
