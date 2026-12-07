import { useState, type FormEvent } from 'react'
import { ArrowRight, Check, Store, X } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Props = { onClose: () => void; onSignedIn: () => void; onLegal: (page: 'privacy' | 'terms') => void }

export default function AuthModal({ onClose, onSignedIn, onLegal }: Props) {
  const [mode, setMode] = useState<'signup' | 'login'>('signup')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      if (mode === 'signup') {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { display_name: name.trim() } },
        })
        if (signUpError) throw signUpError
        if (data.user && data.session) {
          await supabase.from('profiles').upsert({ id: data.user.id, display_name: name.trim() })
          onSignedIn()
        } else {
          setMessage('Check your email to confirm your account, then come back to sign in.')
          setMode('login')
        }
      } else {
        const { error: loginError } = await supabase.auth.signInWithPassword({ email, password })
        if (loginError) throw loginError
        onSignedIn()
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not complete sign in. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title" onMouseDown={(e) => e.stopPropagation()}>
        <button className="icon-button modal-close" aria-label="Close" onClick={onClose}><X size={19} /></button>
        <div className="auth-mark"><Store size={23} /></div>
        <p className="eyebrow">A better way to be found</p>
        <h2 id="auth-title">{mode === 'signup' ? 'Bring your shop to OjaKart' : 'Welcome back'}</h2>
        <p className="auth-subtitle">{mode === 'signup' ? 'Create your free merchant account. Your first listing is just around the corner.' : 'Sign in to manage your shop and local listings.'}</p>
        <div className="auth-switch">
          <button className={mode === 'signup' ? 'selected' : ''} onClick={() => setMode('signup')}>Create account</button>
          <button className={mode === 'login' ? 'selected' : ''} onClick={() => setMode('login')}>Sign in</button>
        </div>
        <form className="auth-form" onSubmit={submit}>
          {mode === 'signup' && <label>Your name<input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Tola Adebayo" autoComplete="name" required /></label>}
          <label>Email address<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@yourshop.com" autoComplete="email" required /></label>
          <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters" minLength={8} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} required /></label>
          {error && <p className="form-error">{error}</p>}
          {message && <p className="form-success"><Check size={16} />{message}</p>}
          <button className="button button-dark auth-submit" disabled={busy}>{busy ? 'Please wait…' : mode === 'signup' ? 'Create merchant account' : 'Sign in'}<ArrowRight size={17} /></button>
        </form>
        <p className="auth-legal">By continuing, you agree to our <button type="button" onClick={() => onLegal('terms')}>Terms</button> and <button type="button" onClick={() => onLegal('privacy')}>Privacy Policy</button>.</p>
      </section>
    </div>
  )
}
