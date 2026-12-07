import { useMemo, useState } from 'react'
import { login, register } from './authApi'
import { registrationError } from './authValidation'
import './AuthPage.css'

function passwordScore(password) {
  return [
    password.length >= 8,
    /[A-Za-z]/.test(password),
    /\d/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ].filter(Boolean).length
}

function AuthPage({ mode, onSwitch, onAuthenticated, notice = '' }) {
  const isRegister = mode === 'register'
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [rememberMe, setRememberMe] = useState(true)
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const strength = useMemo(() => passwordScore(password), [password])

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    setMessage('')

    if (isRegister) {
      if (password !== confirmPassword) {
        setError('Your passwords do not match.')
        return
      }
      const validationMessage = registrationError(name, email, password)
      if (validationMessage) {
        setError(validationMessage)
        return
      }
      if (!acceptedTerms) {
        setError('Please accept the terms before creating your account.')
        return
      }
    }

    setSubmitting(true)
    try {
      const response = isRegister
        ? await register({ name: name.trim(), email: email.trim(), password })
        : await login({ email: email.trim(), password, remember_me: rememberMe })

      if (!response?.success || !response.user) {
        throw new Error('The authentication service did not return a valid user profile.')
      }
      onAuthenticated(response.user)
    } catch (requestError) {
      setError(requestError.message || 'Authentication failed. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="auth-shell">
      <div className="auth-glow auth-glow-one" />
      <div className="auth-glow auth-glow-two" />

      <div className="auth-layout">
        <section className="auth-story" aria-label="PRIRAT Resume Builder">
          <div className="auth-brand">
            <img className="auth-brand-mark" src="/prirat-logo.png" alt="" />
            <span className="auth-brand-copy">
              <strong>PRIRAT</strong>
              <small>RESUME BUILDER</small>
            </span>
          </div>

          <div className="auth-story-copy">
            <span className="auth-eyebrow">
              <span className="auth-eyebrow-dot" />
              YOUR NEXT CHAPTER STARTS HERE
            </span>
            <h1>
              Make your next move
              <span> your best one.</span>
            </h1>
            <p>
              Build a stronger resume, uncover the right opportunities, and
              walk into every interview with confidence.
            </p>

            <div className="auth-feature-list">
              <div className="auth-feature">
                <span className="auth-feature-icon">✦</span>
                <div>
                  <strong>Stand out with AI</strong>
                  <small>Make every application count</small>
                </div>
              </div>
              <div className="auth-feature">
                <span className="auth-feature-icon auth-feature-icon-blue">↗</span>
                <div>
                  <strong>Find your next opportunity</strong>
                  <small>Match your skills to your next role</small>
                </div>
              </div>
            </div>
          </div>

          <div className="auth-story-footer">
            <span>Thoughtful tools for your career journey.</span>
            <span className="auth-footer-orbit" aria-hidden="true">✧</span>
          </div>
        </section>

        <section className="auth-panel" aria-labelledby="auth-title">
          <div className="auth-card">
            <div className="auth-card-heading">
              <span className="auth-card-kicker">
                {isRegister ? 'GET STARTED FOR FREE' : 'WELCOME TO RESUMEAI'}
              </span>
              <h2 id="auth-title">
                {isRegister ? 'Create your account' : 'Welcome back'}
              </h2>
              <p>
                {isRegister
                  ? 'Create an account to start building your career.'
                  : 'Sign in to pick up where your career journey left off.'}
              </p>
            </div>

            {notice && <div className="auth-notice" role="status">{notice}</div>}
            {message && <div className="auth-success" role="status">{message}</div>}
            {error && <div className="auth-error" role="alert">{error}</div>}

            <form className="auth-form" onSubmit={submit}>
              {isRegister && (
                <label className="auth-field">
                  <span>Full name</span>
                  <input
                    autoComplete="name"
                    maxLength={80}
                    minLength={2}
                    name="name"
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Your full name"
                    required
                    value={name}
                  />
                </label>
              )}

              <label className="auth-field">
                <span>Email address</span>
                <input
                  autoComplete="email"
                  maxLength={254}
                  name="email"
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  required
                  type="email"
                  value={email}
                />
              </label>

              <label className="auth-field">
                <span>Password</span>
                <span className="auth-password-wrap">
                  <input
                    autoComplete={isRegister ? 'new-password' : 'current-password'}
                    maxLength={128}
                    minLength={isRegister ? 8 : undefined}
                    name="password"
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder={isRegister ? 'At least 8 characters' : 'Enter your password'}
                    required
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                  />
                  <button
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="auth-reveal"
                    onClick={() => setShowPassword((visible) => !visible)}
                    type="button"
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </span>
              </label>

              {isRegister && (
                <>
                  <div className="auth-strength" aria-live="polite">
                    <div className="auth-strength-bars" aria-hidden="true">
                      {[1, 2, 3, 4].map((level) => (
                        <span
                          className={strength >= level ? `is-level-${strength}` : ''}
                          key={level}
                        />
                      ))}
                    </div>
                    <span>
                      {password.length === 0
                        ? 'Password strength'
                        : ['Weak', 'Fair', 'Good', 'Strong'][Math.max(0, strength - 1)]}
                    </span>
                  </div>

                  <label className="auth-field">
                    <span>Confirm password</span>
                    <span className="auth-password-wrap">
                      <input
                        autoComplete="new-password"
                        maxLength={128}
                        name="confirm-password"
                        onChange={(event) => setConfirmPassword(event.target.value)}
                        placeholder="Re-enter your password"
                        required
                        type={showConfirmPassword ? 'text' : 'password'}
                        value={confirmPassword}
                      />
                      <button
                        aria-label={showConfirmPassword ? 'Hide confirmation password' : 'Show confirmation password'}
                        className="auth-reveal"
                        onClick={() => setShowConfirmPassword((visible) => !visible)}
                        type="button"
                      >
                        {showConfirmPassword ? 'Hide' : 'Show'}
                      </button>
                    </span>
                  </label>

                  <label className="auth-check auth-terms">
                    <input
                      checked={acceptedTerms}
                      onChange={(event) => setAcceptedTerms(event.target.checked)}
                      type="checkbox"
                    />
                    <span>I agree to the terms of service and privacy policy.</span>
                  </label>
                </>
              )}

              {!isRegister && (
                <div className="auth-form-options">
                  <label className="auth-check">
                    <input
                      checked={rememberMe}
                      onChange={(event) => setRememberMe(event.target.checked)}
                      type="checkbox"
                    />
                    <span>Remember me</span>
                  </label>
                  <button
                    className="auth-text-button"
                    onClick={() => setMessage('Password recovery is not available yet. Please contact your administrator.')}
                    type="button"
                  >
                    Forgot password?
                  </button>
                </div>
              )}

              <button className="auth-submit" disabled={submitting} type="submit">
                {submitting
                  ? (isRegister ? 'Creating account…' : 'Signing in…')
                  : (isRegister ? 'Create account' : 'Sign in')}
                {!submitting && <span aria-hidden="true">→</span>}
              </button>
            </form>

            <p className="auth-switch">
              {isRegister ? 'Already have an account?' : 'New to PRIRAT?'}
              <button onClick={() => onSwitch(isRegister ? 'login' : 'register')} type="button">
                {isRegister ? 'Sign in' : 'Create an account'}
              </button>
            </p>

            <div className="auth-secure-note">
              <span aria-hidden="true">⌑</span>
              Your account is protected with secure, HttpOnly sessions.
            </div>
          </div>

          <p className="auth-legal">
            By continuing, you agree to use PRIRAT Resume Builder responsibly and honestly.
          </p>
        </section>
      </div>
    </main>
  )
}

export default AuthPage
