import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  Activity,
  ArrowRight,
  Check,
  CircleHelp,
  CirclePlay,
  ClipboardCheck,
  Clock3,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Layers3,
  Lock,
  Mail,
  ScanLine,
  Shield,
  ShieldCheck,
  X,
} from 'lucide-react'
import Logo from '../components/Logo'
import { Field } from '../components/ui'
import { useApp } from '../context/AppContext'
import { contactDetails } from '../data/landingData'

const WALKTHROUGH = [
  {
    icon: Layers3,
    title: 'Prepare the question bank',
    copy: 'Faculty organise questions by track, topic and difficulty, then assemble a fixed or pooled test.',
  },
  {
    icon: ClipboardCheck,
    title: 'Assign and invigilate',
    copy: 'Tests go to selected students or a full level with server-timed windows, live monitoring and audited exceptions.',
  },
  {
    icon: Activity,
    title: 'Review and release',
    copy: 'Integrity signals stay attached to each attempt, and results are released only when a reviewer is ready.',
  },
]

export default function Login() {
  const {
    signIn,
    verifyMfa,
    verifyMfaSetup,
    requestPasswordReset,
    resetPassword,
    session,
    toast,
  } = useApp()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const resetToken = searchParams.get('resetToken')
  const [role, setRole] = useState('admin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [mfaStage, setMfaStage] = useState(null)
  const [mfaData, setMfaData] = useState(null)
  const [mfaCode, setMfaCode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [walkthroughOpen, setWalkthroughOpen] = useState(false)
  const authRef = useRef(null)

  useEffect(() => {
    setError('')
    setMfaStage(null)
    setMfaData(null)
    setMfaCode('')
  }, [role])

  useEffect(() => {
    if (!walkthroughOpen) return undefined
    const onKey = (event) => event.key === 'Escape' && setWalkthroughOpen(false)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previous
      document.removeEventListener('keydown', onKey)
    }
  }, [walkthroughOpen])

  const focusAuth = () => {
    authRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    window.setTimeout(() => authRef.current?.querySelector('input')?.focus(), 420)
  }

  const handleRole = (nextRole) => {
    setRole(nextRole)
    setError('')
  }

  const finishSignIn = (user, meta = {}) => {
    setLoading(false)
    setMfaStage(null)
    setMfaData(null)
    setMfaCode('')
    navigate(user.role === 'admin' ? '/admin' : '/student')
    // Local demo sessions fall back silently. The "API unavailable" toast read
    // like an error on every sign-in, so only a real server session confirms.
    if (!meta.offline) {
      const firstName = (user.name || '').split(' ')[0]
      const description = meta.mfaBypassed
        ? 'Development demo — admin MFA bypass is enabled on the API.'
        : 'Secure server session started.'
      toast(`Welcome back, ${firstName || 'there'}`, 'success', description)
    }
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!email.trim() || !password.trim()) {
      setError('Enter your account email and password to continue.')
      return
    }

    setError('')
    setLoading(true)
    try {
      const result = await signIn(email, password, role)
      if (result.mfaSetupRequired) {
        setMfaStage('setup')
        setMfaData(result)
        setLoading(false)
        return
      }
      if (result.mfaRequired) {
        setMfaStage('verify')
        setMfaData(result)
        setLoading(false)
        return
      }
      finishSignIn(result.user, result)
    } catch (signInError) {
      setError(signInError.message || 'Sign in failed. Check your details and try again.')
      setLoading(false)
    }
  }

  const handleMfaSubmit = async (event) => {
    event.preventDefault()
    if (!/^\d{6}$/.test(mfaCode.trim())) {
      setError('Enter the 6-digit authenticator code.')
      return
    }

    setError('')
    setLoading(true)
    try {
      const result = mfaStage === 'setup' ? await verifyMfaSetup(mfaCode.trim()) : await verifyMfa(mfaCode.trim())
      finishSignIn(result.user)
    } catch (mfaError) {
      setError(mfaError.message || 'That code is not valid. Try again.')
      setLoading(false)
    }
  }

  const backToCredentials = () => {
    setMfaStage(null)
    setMfaData(null)
    setMfaCode('')
    setError('')
  }

  const handleForgotPassword = async () => {
    if (!email.trim()) {
      setError('Enter your account email first.')
      return
    }

    try {
      const data = await requestPasswordReset(email)
      if (data?.devResetUrl) {
        const token = data.devResetToken || new URL(data.devResetUrl).searchParams.get('resetToken')
        const resetUrl = `${window.location.origin}${window.location.pathname}#/login?resetToken=${encodeURIComponent(token)}`
        try {
          await navigator.clipboard.writeText(resetUrl)
        } catch {
          /* Clipboard access is optional. */
        }
        toast('Recovery link ready', 'info', 'Development mode: the single-use reset link has been copied to your clipboard.')
      } else {
        toast('Recovery request received', 'info', data?.message || 'If the account exists, a single-use link has been sent.')
      }
    } catch {
      toast('Recovery request received', 'info', 'If the account exists, a single-use link will be sent.')
    }
  }

  const handleResetSubmit = async (event) => {
    event.preventDefault()
    if (newPassword.length < 10) {
      setError('Use at least 10 characters for the new password.')
      return
    }
    if (newPassword !== confirmPassword) {
      setError('The two passwords do not match.')
      return
    }

    setError('')
    setLoading(true)
    try {
      await resetPassword(resetToken, newPassword)
      toast('Password updated', 'success', 'Sign in with your new password.')
      setNewPassword('')
      setConfirmPassword('')
      setSearchParams({}, { replace: true })
      setPassword('')
    } catch (resetError) {
      setError(resetError.message || 'This reset link is invalid or has expired.')
    } finally {
      setLoading(false)
    }
  }

  const cancelReset = () => {
    setNewPassword('')
    setConfirmPassword('')
    setError('')
    setSearchParams({}, { replace: true })
  }

  const resetMode = Boolean(resetToken)

  const openWalkthrough = () => setWalkthroughOpen(true)

  return (
    <div className="lg-page">
      <header className="lg-header">
        <div className="lg-header__inner">
          <Link to="/login" className="lg-brand" aria-label="Sunrise IT Education assessment portal">
            <Logo full />
          </Link>

          <div className="lg-header__actions">
            <a className="lg-help" href={contactDetails.emailHref}>
              <CircleHelp size={20} strokeWidth={1.7} />
              <span>Need help?</span>
            </a>
            <span className="lg-header__divider" aria-hidden="true" />
            <button type="button" className="lg-header__signin" onClick={focusAuth}>
              <Lock size={16} strokeWidth={1.9} />
              Sign in
            </button>
          </div>
        </div>
      </header>

      <main className="lg-hero">
        <div className="lg-art" aria-hidden="true">
          <div className="lg-art__glow lg-art__glow--top" />
          <div className="lg-art__glow lg-art__glow--bottom" />
          <svg className="lg-art__svg" viewBox="0 0 1536 900" preserveAspectRatio="xMidYMax slice" focusable="false">
            <defs>
              <radialGradient id="lg-globe-fade" cx="50%" cy="42%" r="52%">
                <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
                <stop offset="62%" stopColor="#ffffff" stopOpacity="0.72" />
                <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
              </radialGradient>
              <pattern id="lg-dot-grid" width="12" height="12" patternUnits="userSpaceOnUse">
                <circle cx="2.5" cy="2.5" r="2.35" fill="#c6d8d2" />
                <circle cx="2.2" cy="2.2" r="1.75" fill="#ffffff" />
              </pattern>
              <mask id="lg-globe-mask">
                <circle cx="436" cy="884" r="346" fill="url(#lg-globe-fade)" />
              </mask>
              <filter id="lg-art-soft" x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="7" />
              </filter>
            </defs>

            <g className="lg-art__circuits" fill="none" stroke="#0b4a51" strokeWidth="1">
              <path d="M0 128h42l22 22h74l18 18h56" />
              <path d="M0 218h24l20 20v54l18 18h48" />
              <path d="M0 324h50l26-26h54" />
              <path d="M0 438h34l22 22h62" />
              <path d="M1536 150h-54l-24 24h-72l-18 18h-42" />
              <path d="M1536 262h-38l-22-22v-56l-20-20h-60" />
              <path d="M1536 402h-48l-26-26h-64" />
              <path d="M1536 542h-30l-24 24h-74" />
              <path d="M1536 664h-56l-20-20h-62" />
              <path d="M0 686h44l24-24h58" />
            </g>
            <g className="lg-art__nodes" fill="#0b4a51">
              {[
                [42, 128], [138, 168], [24, 218], [62, 292], [50, 324],
                [34, 438], [1470, 150], [1350, 174], [1536, 262], [1476, 186],
                [1466, 376], [1466, 542], [1430, 644], [44, 686], [126, 662],
              ].map(([cx, cy]) => (
                <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="2.1" opacity="0.18" />
              ))}
            </g>

            <g className="lg-art__globe">
              <circle cx="436" cy="884" r="346" fill="url(#lg-globe-fade)" opacity="0.45" />
              <circle cx="436" cy="884" r="344" fill="url(#lg-dot-grid)" opacity="0.9" mask="url(#lg-globe-mask)" />
              <g fill="none" stroke="#d5e3de" strokeWidth="1.3" opacity="0.95">
                <circle cx="436" cy="884" r="344" />
                <ellipse cx="436" cy="884" rx="248" ry="344" strokeDasharray="1.5 7" />
                <ellipse cx="436" cy="884" rx="130" ry="344" strokeDasharray="1.5 7" />
                <ellipse cx="436" cy="884" rx="60" ry="344" strokeDasharray="1.5 7" />
                <ellipse cx="436" cy="884" rx="344" ry="112" strokeDasharray="1.5 7" />
                <ellipse cx="436" cy="884" rx="344" ry="206" strokeDasharray="1.5 7" />
                <ellipse cx="436" cy="884" rx="344" ry="282" strokeDasharray="1.5 7" />
              </g>
              <g filter="url(#lg-art-soft)" opacity="0.75">
                <ellipse cx="436" cy="548" rx="238" ry="42" fill="#ffffff" opacity="0.55" />
                <ellipse cx="436" cy="884" rx="340" ry="86" fill="#ffffff" opacity="0.6" />
              </g>
            </g>

            <g className="lg-art__shield" transform="translate(360 675) scale(0.78)">
              <path
                d="M108 4 204 42v78c0 62-39 107-96 132-57-25-96-70-96-132V42Z"
                fill="#ffffff"
                fillOpacity="0.84"
                stroke="#ffffff"
                strokeWidth="2.4"
              />
              <g fill="none" stroke="#c4d5d2" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="82" y="114" width="52" height="42" rx="9" />
                <path d="M92 114V96a16 16 0 0 1 32 0v18" />
                <circle cx="108" cy="134" r="4.5" fill="#c4d5d2" stroke="none" />
                <path d="M108 138v8" />
              </g>
            </g>

            <g className="lg-art__sparkles" fill="#ffffff">
              <circle cx="86" cy="508" r="2.4" opacity="0.9" />
              <circle cx="204" cy="752" r="3.2" opacity="0.8" />
              <circle cx="694" cy="698" r="2.6" opacity="0.9" />
              <circle cx="742" cy="776" r="1.8" opacity="0.75" />
              <circle cx="127" cy="848" r="1.9" opacity="0.85" />
              <circle cx="58" cy="292" r="2.2" opacity="0.5" />
              <circle cx="1470" cy="524" r="2.3" opacity="0.45" />
            </g>
          </svg>
          <span className="lg-art__speck lg-art__speck--one" />
          <span className="lg-art__speck lg-art__speck--two" />
          <span className="lg-art__speck lg-art__speck--three" />
        </div>

        <div className="lg-hero__inner">
          <section className="lg-intro" aria-labelledby="lg-title">
            <span className="lg-eyebrow">
              <i aria-hidden="true" />
              <strong>Sunrise Institute</strong>
              <span aria-hidden="true">·</span>
              <span>Assessment workspace</span>
            </span>

            <h1 id="lg-title" className="lg-title">
              Secure assessments,
              <br />
              built for the <em>classroom</em>.
            </h1>

            <p className="lg-lead">
              Create questions, assemble tests and assign them to students or levels. Monitor every attempt, review
              integrity signals and release results with reporting faculty can actually use.
            </p>

            <div className="lg-actions">
              <button type="button" className="lg-button lg-button--primary" onClick={focusAuth}>
                Open the portal
                <ArrowRight size={18} strokeWidth={1.9} />
              </button>
              <button type="button" className="lg-button lg-button--secondary" onClick={openWalkthrough}>
                See how it works
                <CirclePlay size={21} strokeWidth={1.5} className="lg-button__play" />
              </button>
            </div>

            <ul className="lg-trust" aria-label="Platform commitments">
              <li>
                <span className="lg-trust__icon lg-trust__icon--shield">
                  <Shield size={29} strokeWidth={1.45} />
                  <Lock size={11} strokeWidth={2} />
                </span>
                <span>
                  <strong>Browser-based</strong>
                  <small>for admins and students</small>
                </span>
              </li>
              <li>
                <span className="lg-trust__icon"><Clock3 size={28} strokeWidth={1.45} /></span>
                <span>
                  <strong>Server-timed</strong>
                  <small>attempts</small>
                </span>
              </li>
              <li>
                <span className="lg-trust__icon"><ShieldCheck size={29} strokeWidth={1.45} /></span>
                <span>
                  <strong>Integrity review</strong>
                  <small>built in</small>
                </span>
              </li>
            </ul>
          </section>

          <section className="lg-card" id="portal" ref={authRef} aria-labelledby="lg-card-title">
            <div className="lg-card__body">
              <span className="lg-card__kicker">
                {resetMode ? <KeyRound size={17} /> : mfaStage ? <ShieldCheck size={17} /> : <ShieldCheck size={17} />}
                {resetMode ? 'Account recovery' : mfaStage ? 'Account security' : 'Secure access'}
              </span>

              <h2 id="lg-card-title">
                {resetMode
                  ? 'Choose a new password'
                  : mfaStage
                    ? 'Two-step verification'
                    : 'Sign in to the portal'}
              </h2>
              <p className="lg-card__lead">
                {resetMode
                  ? 'Use the single-use recovery link to set a new password. All other sessions will be signed out.'
                  : mfaStage
                    ? 'Verify this sign-in with your authenticator app before the secure session starts.'
                    : 'Manage assessments or take a test in one secure workspace.'}
              </p>

              {session && !mfaStage && !resetMode && (
                <div className="lg-session">
                  <span>Signed in as <strong>{session.name}</strong></span>
                  <Link to={session.role === 'admin' ? '/admin' : '/student'}>
                    Continue <ArrowRight size={12} />
                  </Link>
                </div>
              )}

              {resetMode ? (
                <form className="lg-form" onSubmit={handleResetSubmit}>
                  <div className="lg-form__note">
                    <strong>Set a new password</strong>
                    <span>Single-use recovery link</span>
                  </div>

                  <Field label="New password" htmlFor="reset-password" required error={error}>
                    <div className="lg-input">
                      <Lock size={17} strokeWidth={1.7} />
                      <input
                        id="reset-password"
                        type="password"
                        value={newPassword}
                        onChange={(event) => setNewPassword(event.target.value)}
                        autoComplete="new-password"
                        placeholder="At least 10 characters"
                        autoFocus
                      />
                    </div>
                  </Field>

                  <Field label="Confirm new password" htmlFor="reset-password-confirm" required>
                    <div className="lg-input">
                      <Lock size={17} strokeWidth={1.7} />
                      <input
                        id="reset-password-confirm"
                        type="password"
                        value={confirmPassword}
                        onChange={(event) => setConfirmPassword(event.target.value)}
                        autoComplete="new-password"
                        placeholder="Re-enter the new password"
                      />
                    </div>
                  </Field>

                  <button type="submit" className="lg-button lg-button--primary lg-button--block" disabled={loading}>
                    {loading ? (
                      <><span className="spinner" /> Updating password…</>
                    ) : (
                      <>Update password <ArrowRight size={17} /></>
                    )}
                  </button>

                  <button type="button" className="lg-back" onClick={cancelReset}>
                    Back to sign in
                  </button>
                </form>
              ) : mfaStage ? (
                <form className="lg-form" onSubmit={handleMfaSubmit}>
                  {mfaStage === 'setup' && mfaData?.qrDataUrl && (
                    <div className="lg-mfa-setup">
                      <img src={mfaData.qrDataUrl} alt="Authenticator setup QR code" />
                      <div>
                        <strong>Scan this QR code</strong>
                        <p>Use an authenticator app, then enter the current 6-digit code.</p>
                        <span>Manual key</span>
                        <code>{mfaData.secret}</code>
                      </div>
                    </div>
                  )}

                  <div className="lg-form__note">
                    <strong>{mfaStage === 'setup' ? 'Finish admin MFA setup' : 'Confirm it’s you'}</strong>
                    <span>{email}</span>
                  </div>

                  <Field label="Authenticator code" htmlFor="login-mfa-code" required error={error}>
                    <div className="lg-input">
                      <KeyRound size={17} strokeWidth={1.7} />
                      <input
                        id="login-mfa-code"
                        className="lg-code"
                        value={mfaCode}
                        onChange={(event) => setMfaCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        placeholder="000000"
                        autoFocus
                      />
                    </div>
                  </Field>

                  <button type="submit" className="lg-button lg-button--primary lg-button--block" disabled={loading}>
                    {loading ? (
                      <><span className="spinner" /> Verifying code…</>
                    ) : (
                      <>{mfaStage === 'setup' ? 'Enable MFA & sign in' : 'Verify & sign in'} <ArrowRight size={17} /></>
                    )}
                  </button>

                  <button type="button" className="lg-back" onClick={backToCredentials}>
                    Use a different account
                  </button>
                </form>
              ) : (
                <>
                  <div className="lg-roles" role="group" aria-label="Choose portal">
                    <button
                      type="button"
                      className={`lg-role ${role === 'admin' ? 'is-active' : ''}`}
                      aria-pressed={role === 'admin'}
                      onClick={() => handleRole('admin')}
                    >
                      <span className="lg-role__icon"><ShieldCheck size={20} strokeWidth={1.6} /></span>
                      <span className="lg-role__text">
                        <strong>Administrator</strong>
                        <small>Manage &amp; assess</small>
                      </span>
                    </button>
                    <button
                      type="button"
                      className={`lg-role ${role === 'student' ? 'is-active' : ''}`}
                      aria-pressed={role === 'student'}
                      onClick={() => handleRole('student')}
                    >
                      <span className="lg-role__icon"><GraduationCap size={22} strokeWidth={1.55} /></span>
                      <span className="lg-role__text">
                        <strong>Student</strong>
                        <small>Learn &amp; take tests</small>
                      </span>
                    </button>
                  </div>

                  <form className="lg-form" onSubmit={handleSubmit}>
                    <Field label="Email or student ID" htmlFor="login-email" required>
                      <div className="lg-input">
                        <Mail size={17} strokeWidth={1.7} />
                        <input
                          id="login-email"
                          value={email}
                          onChange={(event) => setEmail(event.target.value)}
                          autoComplete="username"
                          placeholder="Enter email or student ID"
                        />
                      </div>
                    </Field>

                    <Field label="Password" htmlFor="login-password" required error={error}>
                      <div className="lg-input">
                        <Lock size={17} strokeWidth={1.7} />
                        <input
                          id="login-password"
                          type={showPassword ? 'text' : 'password'}
                          value={password}
                          onChange={(event) => setPassword(event.target.value)}
                          autoComplete="current-password"
                          placeholder="Enter your password"
                          className="lg-input--password"
                        />
                        <button
                          type="button"
                          className="lg-input__suffix"
                          onClick={() => setShowPassword((value) => !value)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                        >
                          {showPassword ? <EyeOff size={18} strokeWidth={1.7} /> : <Eye size={18} strokeWidth={1.7} />}
                        </button>
                      </div>
                    </Field>

                    <div className="lg-form__row">
                      <label className="lg-checkbox">
                        <input type="checkbox" defaultChecked />
                        <span className="lg-checkbox__box"><Check size={12} strokeWidth={3.2} /></span>
                        Keep me signed in
                      </label>
                      <button type="button" className="lg-forgot" onClick={handleForgotPassword}>
                        Forgot password?
                      </button>
                    </div>

                    <button type="submit" className="lg-button lg-button--primary lg-button--block" disabled={loading}>
                      {loading ? (
                        <><span className="spinner" /> Verifying secure session…</>
                      ) : (
                        <>Sign in as {role === 'admin' ? 'administrator' : 'student'} <ArrowRight size={17} strokeWidth={1.9} /></>
                      )}
                    </button>
                  </form>
                </>
              )}
            </div>

            <div className="lg-card__trust">
              <span><ShieldCheck size={18} strokeWidth={1.55} /> TOTP MFA</span>
              <span><Lock size={17} strokeWidth={1.6} /> HttpOnly session</span>
              <span><Clock3 size={18} strokeWidth={1.55} /> Idle lock</span>
            </div>
          </section>
        </div>
      </main>

      <footer className="lg-footer">
        <div className="lg-footer__inner">
          <p>
            <ShieldCheck size={20} strokeWidth={1.5} />
            <strong>Enterprise-grade security.</strong>
            <span>Trusted assessments.</span>
          </p>
          <div className="lg-footer__meta">
            <span>© 2026 Sunrise Assessment</span>
            <i aria-hidden="true" />
            <button type="button" onClick={() => toast('Privacy', 'info', 'Assessment data stays inside your institute workspace and is available only to authorised faculty and students.')}>
              Privacy
            </button>
            <button type="button" onClick={() => toast('Terms of use', 'info', 'This demo workspace is for evaluation. Production use requires an institute agreement and a configured API deployment.')}>
              Terms
            </button>
          </div>
        </div>
      </footer>

      {walkthroughOpen && (
        <div
          className="lg-overlay"
          role="presentation"
          onMouseDown={(event) => event.target === event.currentTarget && setWalkthroughOpen(false)}
        >
          <div className="lg-modal" role="dialog" aria-modal="true" aria-labelledby="lg-walkthrough-title">
            <button type="button" className="lg-modal__close" onClick={() => setWalkthroughOpen(false)} aria-label="Close">
              <X size={18} />
            </button>
            <span className="lg-card__kicker"><ScanLine size={17} /> How it works</span>
            <h2 id="lg-walkthrough-title">Inside the assessment workspace</h2>
            <p className="lg-modal__lead">One secure flow connects faculty, students and every attempt in between.</p>
            <div className="lg-steps">
              {WALKTHROUGH.map((step, index) => {
                const Icon = step.icon
                return (
                  <div className="lg-step" key={step.title}>
                    <span className="lg-step__number">{String(index + 1).padStart(2, '0')}</span>
                    <span className="lg-step__icon"><Icon size={20} strokeWidth={1.6} /></span>
                    <div>
                      <strong>{step.title}</strong>
                      <p>{step.copy}</p>
                    </div>
                  </div>
                )
              })}
            </div>
            <div className="lg-modal__footer">
              <a href={contactDetails.emailHref} className="lg-modal__help">
                <CircleHelp size={16} /> {contactDetails.email}
              </a>
              <button
                type="button"
                className="lg-button lg-button--primary"
                onClick={() => {
                  setWalkthroughOpen(false)
                  focusAuth()
                }}
              >
                Sign in to continue <ArrowRight size={17} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
