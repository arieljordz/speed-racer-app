import { useState } from 'react'
import { MenuPanel } from './MenuPanel.jsx'

const MODE = { signIn: 'signIn', register: 'register' }

/** Optional online account: sign in or create one, or see your stats. */
export function AccountPanel({ account, onBack }) {
  return (
    // Remounted on sign-in and sign-out so focus moves to the new content
    // instead of being lost with the form.
    <MenuPanel
      key={account.user ? 'signed-in' : 'signed-out'}
      title="Account"
      titleId="account-title"
      onBack={onBack}
      focusBack={Boolean(account.user)}
    >
      {account.user ? <SignedIn account={account} /> : <SignedOut account={account} />}
    </MenuPanel>
  )
}

function SignedIn({ account }) {
  const player = account.profile?.player
  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <p>
        <span className="text-muted">Signed in as </span>
        <span className="font-bold text-primary">{account.user.username}</span>
      </p>
      {player ? (
        <dl className="panel-card grid grid-cols-[auto_auto] gap-x-6 gap-y-1.5 text-left tabular-nums">
          <dt className="text-sm font-bold text-muted uppercase">Best</dt>
          <dd className="text-right font-display text-primary">{player.bestScore}</dd>
          <dt className="text-sm font-bold text-muted uppercase">Global rank</dt>
          <dd className="text-right">{account.profile.rank ? `#${account.profile.rank}` : '—'}</dd>
          <dt className="text-sm font-bold text-muted uppercase">Games</dt>
          <dd className="text-right">{player.totalGames}</dd>
          <dt className="text-sm font-bold text-muted uppercase">Distance</dt>
          <dd className="text-right">{player.totalDistance} m</dd>
        </dl>
      ) : (
        <p className="text-muted">Stats will show when you are online.</p>
      )}
      <p className="text-muted">Your runs are posted to the global leaderboard.</p>
      <button type="button" onClick={account.signOut} className="menu-button-secondary">
        Sign out
      </button>
    </div>
  )
}

function SignedOut({ account }) {
  const [mode, setMode] = useState(MODE.signIn)
  const [fields, setFields] = useState({ login: '', username: '', email: '', password: '' })
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const isRegister = mode === MODE.register

  const update = (name) => (event) => setFields((f) => ({ ...f, [name]: event.target.value }))
  const switchMode = (next) => {
    setMode(next)
    setError(null)
  }

  const onSubmit = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      if (isRegister) {
        await account.register({ username: fields.username.trim(), email: fields.email.trim(), password: fields.password })
      } else {
        await account.signIn(fields.login.trim(), fields.password)
      }
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-center text-muted">
        Optional. Sign in to post your scores to the global leaderboard. You can always play as a guest.
      </p>

      <div role="group" aria-label="Account action" className="grid grid-cols-2 gap-2">
        <TabButton active={!isRegister} onClick={() => switchMode(MODE.signIn)}>
          Sign in
        </TabButton>
        <TabButton active={isRegister} onClick={() => switchMode(MODE.register)}>
          Create
        </TabButton>
      </div>

      <form onSubmit={onSubmit} className="flex flex-col gap-2">
        {isRegister ? (
          <>
            <Field
              label="Username"
              name="username"
              autoComplete="username"
              value={fields.username}
              onChange={update('username')}
              hint="3–20 letters, numbers or _. Shown on the leaderboard."
              pattern="[A-Za-z0-9_]{3,20}"
              autoFocus
            />
            <Field label="Email" name="email" type="email" autoComplete="email" value={fields.email} onChange={update('email')} />
            <Field
              label="Password"
              name="password"
              type="password"
              autoComplete="new-password"
              value={fields.password}
              onChange={update('password')}
              hint="At least 8 characters."
              minLength={8}
            />
          </>
        ) : (
          <>
            <Field
              label="Username or email"
              name="login"
              autoComplete="username"
              value={fields.login}
              onChange={update('login')}
              autoFocus
            />
            <Field
              label="Password"
              name="password"
              type="password"
              autoComplete="current-password"
              value={fields.password}
              onChange={update('password')}
            />
          </>
        )}

        {error && (
          <p role="alert" className="rounded-xl border-2 border-stop bg-stop/15 px-3 py-2 text-white">
            {error}
          </p>
        )}

        <button type="submit" disabled={busy} className="menu-button mt-1 self-center disabled:opacity-60">
          {busy ? 'Please wait…' : isRegister ? 'Create account' : 'Sign in'}
        </button>
      </form>
    </div>
  )
}

function TabButton({ active, onClick, children }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className="segment-button"
    >
      {children}
    </button>
  )
}

function Field({ label, name, hint, ...inputProps }) {
  const id = `account-${name}`
  return (
    <div className="flex flex-col gap-0.5">
      <label htmlFor={id} className="text-sm font-bold text-white/85">
        {label}
      </label>
      <input
        id={id}
        name={name}
        required
        aria-describedby={hint ? `${id}-hint` : undefined}
        className="mp-input text-base"
        {...inputProps}
      />
      {hint && (
        <span id={`${id}-hint`} className="text-muted">
          {hint}
        </span>
      )}
    </div>
  )
}
