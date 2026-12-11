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
        <span className="text-white/70">Signed in as </span>
        <span className="font-bold text-yellow-300">{account.user.username}</span>
      </p>
      {player ? (
        <dl className="grid grid-cols-[auto_auto] gap-x-4 gap-y-1 text-left uppercase tabular-nums">
          <dt className="text-white/70">Best</dt>
          <dd className="text-right font-bold text-yellow-300">{player.bestScore}</dd>
          <dt className="text-white/70">Global rank</dt>
          <dd className="text-right">{account.profile.rank ? `#${account.profile.rank}` : '—'}</dd>
          <dt className="text-white/70">Games</dt>
          <dd className="text-right">{player.totalGames}</dd>
          <dt className="text-white/70">Distance</dt>
          <dd className="text-right">{player.totalDistance} m</dd>
        </dl>
      ) : (
        <p className="text-white/60">Stats will show when you are online.</p>
      )}
      <p className="text-white/60">Your runs are posted to the global leaderboard.</p>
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
      <p className="text-center text-white/70">
        Optional. Sign in to post your scores to the global leaderboard. You can always play as a guest.
      </p>

      <div role="group" aria-label="Account action" className="grid grid-cols-2 gap-1">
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
          <p role="alert" className="rounded border border-red-400 bg-red-950/70 px-2 py-1 text-red-200">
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
      className={`min-h-11 rounded border-2 px-2 font-bold tracking-widest uppercase focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-300 ${
        active ? 'border-yellow-300 bg-yellow-300 text-black' : 'border-white/30 bg-black/40 text-white hover:border-white'
      }`}
    >
      {children}
    </button>
  )
}

function Field({ label, name, hint, ...inputProps }) {
  const id = `account-${name}`
  return (
    <div className="flex flex-col gap-0.5">
      <label htmlFor={id} className="text-white/80 uppercase">
        {label}
      </label>
      <input
        id={id}
        name={name}
        required
        aria-describedby={hint ? `${id}-hint` : undefined}
        className="min-h-11 rounded border-2 border-white/30 bg-black/60 px-2 text-base text-white focus:border-yellow-300 focus:outline-none"
        {...inputProps}
      />
      {hint && (
        <span id={`${id}-hint`} className="text-white/55">
          {hint}
        </span>
      )}
    </div>
  )
}
