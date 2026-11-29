import { useState } from 'react'
import type { FormEvent } from 'react'
import { login } from '../api'
import type { Session } from '../api'

interface LoginFormProps {
    notice: string
    onLogin: (session: Session) => void
}

export default function LoginForm({ notice, onLogin }: LoginFormProps) {
    const [username, setUsername] = useState('')
    const [password, setPassword] = useState('')
    const [error, setError] = useState('')
    const [pending, setPending] = useState(false)

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setPending(true)
        setError('')
        try {
            onLogin(await login(username.trim(), password))
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Could not sign in.')
        } finally {
            setPassword('')
            setPending(false)
        }
    }

    return (
        <main className="login-screen">
            <section className="login-card">
                <h1>PlayPort</h1>
                <form onSubmit={submit}>
                    <div className="form-field">
                    <label htmlFor="username">Username</label>
                    <input id="username" autoComplete="username" required
                        value={username} disabled={pending}
                        onChange={event => setUsername(event.target.value)} />
                    </div>
                    <div className="form-field">
                    <label htmlFor="password">Password</label>
                    <input id="password" type="password" autoComplete="current-password" required
                        value={password} disabled={pending}
                        onChange={event => setPassword(event.target.value)} />
                    </div>
                    <button className="button-primary" type="submit" disabled={pending}>
                        {pending ? 'Signing in…' : 'Login'}
                    </button>
                    {(error || notice) && <p className="message-error" role="alert">{error || notice}</p>}
                </form>
            </section>
        </main>
    )
}
