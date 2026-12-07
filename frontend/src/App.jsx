
import { useEffect, useState } from 'react'
import AboutPage from './AboutPage'
import ATSAnalyzer from './ATSAnalyzer'
import AuthPage from './AuthPage'
import ResumeBuilder from './ResumeBuilder'
import JobMatching from './JobMatching'
import { currentUser, logout } from './authApi'
import './App.css'

function AboutNavIcon() {
  return (
    <svg className="atsx-nav-svg" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="8" r="3.2" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <path
        d="M5.5 19.2c1.4-3 3.6-4.4 6.5-4.4s5.1 1.4 6.5 4.4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  )
}

function App() {
  const [page, setPage] = useState('Dashboard')
  const [user, setUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [authView, setAuthView] = useState(
    () => window.location.pathname === '/register' ? 'register' : 'login'
  )
  const [authNotice, setAuthNotice] = useState('')
  const [logoutError, setLogoutError] = useState('')
  const [logoutLoading, setLogoutLoading] = useState(false)

  useEffect(() => {
    let active = true
    currentUser()
      .then((authenticatedUser) => {
        if (!active) return
        if (authenticatedUser) {
          setUser(authenticatedUser)
          if (window.location.pathname === '/login' || window.location.pathname === '/register') {
            window.history.replaceState({}, '', '/')
          }
        } else {
          setAuthView(window.location.pathname === '/register' ? 'register' : 'login')
        }
      })
      .catch((error) => {
        if (!active) return
        setAuthView(window.location.pathname === '/register' ? 'register' : 'login')
        setAuthNotice(error.message)
      })
      .finally(() => {
        if (active) setAuthLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    const handlePopState = () => {
      const path = window.location.pathname
      if (user) {
        if (path === '/login' || path === '/register') {
          window.history.replaceState({}, '', '/')
        }
        return
      }
      setAuthView(path === '/register' ? 'register' : 'login')
    }

    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [user])

  const menu = [
    { name: 'Dashboard', icon: '⌂' },
    { name: 'Resume Builder', icon: '▤' },
    { name: 'ATS Analyzer', icon: '◈' },
    { name: 'Job Matching', icon: '⌕' },
    { name: 'AI Optimizer', icon: '✧' },
    { name: 'Interview Studio', icon: '▣' },
    { name: 'About', icon: 'about' }
  ]

  const openPage = (name) => setPage(name)

  const switchAuthView = (nextView) => {
    const path = nextView === 'register' ? '/register' : '/login'
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path)
    }
    setAuthView(nextView)
    setAuthNotice('')
  }

  const handleAuthenticated = (authenticatedUser) => {
    if (!authenticatedUser) {
      setAuthNotice('The authentication service did not return a user profile. Please try again.')
      return
    }
    setUser(authenticatedUser)
    setAuthNotice('')
    setLogoutError('')
    setPage('Dashboard')
    window.history.replaceState({}, '', '/')
  }

  const handleLogout = async () => {
    setLogoutLoading(true)
    setLogoutError('')
    try {
      await logout()
      setUser(null)
      setAuthView('login')
      setPage('Dashboard')
      window.history.replaceState({}, '', '/login')
    } catch (error) {
      setLogoutError(error.message)
    } finally {
      setLogoutLoading(false)
    }
  }

  if (authLoading) {
    return (
      <div className="auth-shell auth-loading-shell" role="status" aria-live="polite">
        <div className="auth-loading-card">
          <span className="auth-loading-mark">✦</span>
          <strong>Restoring your secure session</strong>
          <span>Connecting to PRIRAT Resume Builder…</span>
        </div>
      </div>
    )
  }

  if (!user) {
    return (
      <AuthPage
        key={authView}
        mode={authView}
        notice={authNotice}
        onAuthenticated={handleAuthenticated}
        onSwitch={switchAuthView}
      />
    )
  }

  return (
    <div className="atsx-app">
      <style>{`
        .atsx-app {
          min-height: 100vh;
          display: flex;
          background: #080d19;
          color: #e8edf7;
          font-family: Inter, Arial, sans-serif;
        }

        .atsx-sidebar {
          width: 255px;
          min-width: 255px;
          min-height: 100vh;
          background: #0c1322;
          border-right: 1px solid #202b40;
          padding: 27px 17px;
          display: flex;
          flex-direction: column;
        }

        .atsx-brand {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 0 9px 32px;
        }

        .atsx-logo {
          width: 42px;
          height: 42px;
          display: block;
          object-fit: contain;
          border-radius: 13px;
          background: #080d19;
          border: 1px solid #26344b;
        }

        .atsx-brand h2 {
          font-size: 19px;
          margin: 0;
          color: #fff;
        }

        .atsx-brand span {
          display: block;
          color: #8793a9;
          font-size: 10px;
          margin-top: 4px;
          letter-spacing: 1px;
        }

        .atsx-menu-label {
          color: #64748b;
          font-size: 10px;
          letter-spacing: 1.5px;
          font-weight: 700;
          padding: 0 12px;
          margin: 12px 0;
        }

        .atsx-nav {
          display: flex;
          flex-direction: column;
          gap: 7px;
        }

        .atsx-nav button {
          width: 100%;
          border: 1px solid transparent;
          background: transparent;
          color: #9aa7bb;
          padding: 13px 14px;
          border-radius: 10px;
          text-align: left;
          display: flex;
          align-items: center;
          gap: 13px;
          font-size: 13px;
          cursor: pointer;
          transition: .2s;
        }

        .atsx-nav button:hover {
          background: #172238;
          color: white;
        }

        .atsx-nav button.active {
          background: linear-gradient(90deg, #3730a3, #272b54);
          border-color: #5145cd;
          color: white;
        }

        .atsx-nav-icon {
          font-size: 19px;
          width: 23px;
          text-align: center;
        }

        .atsx-nav-svg {
          width: 18px;
          height: 18px;
          display: block;
          margin: 0 auto;
        }

        .atsx-sidebar-bottom {
          margin-top: auto;
          padding: 18px 10px 0;
          border-top: 1px solid #202b40;
          color: #8491a8;
          font-size: 11px;
          line-height: 1.8;
        }

        .atsx-sidebar-bottom strong {
          display: block;
          color: #cbd5e1;
          font-size: 12px;
        }

        .atsx-sidebar-bottom small {
          display: block;
          margin-top: 2px;
          color: #8794aa;
          overflow-wrap: anywhere;
        }

        .atsx-logout {
          margin-top: 13px;
          padding: 8px 11px;
          border: 1px solid #34425b;
          border-radius: 8px;
          background: #131e31;
          color: #dce4f2;
          font-size: 11px;
        }

        .atsx-logout:hover:not(:disabled) {
          border-color: #7772f5;
          background: #24234f;
        }

        .atsx-logout:disabled {
          cursor: wait;
          opacity: .7;
        }

        .atsx-logout-error {
          margin: 0 0 18px;
          border: 1px solid #7f1d1d;
          border-radius: 9px;
          background: #451a1a;
          padding: 11px 14px;
          color: #fecaca;
          font-size: 12px;
        }

        .atsx-main {
          flex: 1;
          min-width: 0;
          padding: 30px 36px;
        }

        .atsx-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 15px;
          margin-bottom: 30px;
        }

        .atsx-header h1 {
          margin: 0;
          font-size: 26px;
          color: #fff;
        }

        .atsx-header p {
          color: #8491a8;
          font-size: 13px;
          margin: 8px 0 0;
        }

        .atsx-profile {
          display: flex;
          align-items: center;
          gap: 10px;
          background: #131e31;
          border: 1px solid #26354d;
          border-radius: 30px;
          padding: 8px 15px 8px 9px;
          font-size: 12px;
        }

        .atsx-avatar {
          width: 31px;
          height: 31px;
          border-radius: 50%;
          display: grid;
          place-items: center;
          background: #4f46e5;
          color: white;
          font-weight: 700;
        }

        .atsx-hero {
          position: relative;
          overflow: hidden;
          background: linear-gradient(115deg, #25236c, #30235c 55%, #172b50);
          border: 1px solid #4943a0;
          border-radius: 18px;
          padding: 36px;
          margin-bottom: 27px;
        }

        .atsx-hero h2 {
          font-size: 27px;
          color: white;
          margin: 0 0 12px;
        }

        .atsx-hero p {
          color: #d0d3f4;
          font-size: 13px;
          max-width: 570px;
          line-height: 1.8;
          margin: 0 0 22px;
        }

        .atsx-primary {
          background: #fff;
          color: #28246b;
          border: none;
          border-radius: 9px;
          padding: 12px 18px;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
        }

        .atsx-primary:hover {
          background: #e4e5ff;
        }

        .atsx-section-title {
          font-size: 17px;
          color: white;
          margin: 30px 0 16px;
        }

        .atsx-stats {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 17px;
        }

        .atsx-card {
          background: #111b2c;
          border: 1px solid #243149;
          border-radius: 14px;
          padding: 20px;
          min-width: 0;
        }

        .atsx-card-label {
          color: #9aa7bb;
          font-size: 12px;
        }

        .atsx-card strong {
          display: block;
          font-size: 28px;
          color: white;
          margin: 15px 0 7px;
        }

        .atsx-card small {
          color: #8290a8;
          font-size: 11px;
        }

        .atsx-tools {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 17px;
        }

        .atsx-tool-card {
          background: #111b2c;
          border: 1px solid #243149;
          border-radius: 14px;
          padding: 21px;
          transition: .2s;
        }

        .atsx-tool-card:hover {
          border-color: #6366f1;
          transform: translateY(-2px);
        }

        .atsx-tool-icon {
          width: 42px;
          height: 42px;
          display: grid;
          place-items: center;
          border-radius: 11px;
          background: #25245b;
          color: #aaa8ff;
          font-size: 21px;
          margin-bottom: 17px;
        }

        .atsx-tool-card h3 {
          color: white;
          font-size: 14px;
          margin: 0 0 9px;
        }

        .atsx-tool-card p {
          color: #8794aa;
          font-size: 11px;
          line-height: 1.7;
          min-height: 38px;
        }

        .atsx-tool-card button {
          margin-top: 10px;
          width: 100%;
          padding: 10px;
          background: #202c43;
          border: 1px solid #34425b;
          border-radius: 8px;
          color: #dce4f2;
          font-size: 11px;
          cursor: pointer;
        }

        .atsx-tool-card button:hover {
          background: #4338ca;
          border-color: #6366f1;
          color: white;
        }

        .atsx-page-frame {
          width: 100%;
          height: calc(100vh - 60px);
          min-height: 650px;
          border: 1px solid #243149;
          border-radius: 13px;
          background: #020617;
        }

        .atsx-placeholder {
          background: #111b2c;
          border: 1px solid #243149;
          border-radius: 15px;
          padding: 35px;
          max-width: 800px;
        }

        .atsx-placeholder h2 {
          color: white;
          margin-top: 0;
        }

        .atsx-placeholder p {
          color: #9aa7bb;
          font-size: 13px;
          line-height: 1.8;
        }

        @media(max-width: 1000px) {
          .atsx-sidebar {
            width: 215px;
            min-width: 215px;
          }
          .atsx-main {
            padding: 24px 20px;
          }
          .atsx-tools {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }

        @media(max-width: 650px) {
          .atsx-app {
            flex-direction: column;
          }
          .atsx-sidebar {
            width: auto;
            min-width: 0;
            min-height: auto;
            padding: 15px;
          }
          .atsx-brand {
            padding-bottom: 15px;
          }
          .atsx-nav {
            flex-direction: row;
            overflow-x: auto;
          }
          .atsx-nav button {
            min-width: max-content;
            width: auto;
            padding: 10px;
          }
          .atsx-menu-label {
            display: none;
          }
          .atsx-sidebar-bottom {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            margin-top: 12px;
            padding: 8px 0 0;
          }
          .atsx-sidebar-bottom > div {
            min-width: 0;
          }
          .atsx-sidebar-bottom > span {
            display: none;
          }
          .atsx-logout {
            flex: 0 0 auto;
            margin: 0;
          }
          .atsx-main {
            padding: 20px 14px;
          }
          .atsx-stats, .atsx-tools {
            grid-template-columns: 1fr;
          }
          .atsx-hero {
            padding: 25px 20px;
          }
          .atsx-hero h2 {
            font-size: 22px;
          }
          .atsx-header h1 {
            font-size: 21px;
          }
          .atsx-page-frame {
            height: 750px;
          }
        }
      `}</style>

      {/* SIDEBAR */}
      <aside className="atsx-sidebar">
        <div className="atsx-brand">
          <img className="atsx-logo" src="/prirat-logo.png" alt="" />
          <div>
            <h2>PRIRAT</h2>
            <span>RESUME BUILDER</span>
          </div>
        </div>

        <p className="atsx-menu-label">WORKSPACE</p>

        <nav className="atsx-nav">
          {menu.map((item) => (
            <button
              key={item.name}
              className={page === item.name ? 'active' : ''}
              onClick={() => openPage(item.name)}
            >
              <span className="atsx-nav-icon">
                {item.icon === 'about' ? <AboutNavIcon /> : item.icon}
              </span>
              {item.name}
            </button>
          ))}
        </nav>

        <div className="atsx-sidebar-bottom">
          <div>
            <strong>{user.name}</strong>
            <small>{user.email}</small>
          </div>
          <button
            className="atsx-logout"
            disabled={logoutLoading}
            onClick={handleLogout}
            type="button"
          >
            {logoutLoading ? 'Signing out…' : 'Sign out'}
          </button>
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <main className="atsx-main">

        {page !== 'Interview Studio' && (
          <header className="atsx-header">
            <div>
              <h1>{page}</h1>
              <p>
                {page === 'Dashboard'
                  ? 'Welcome to your AI-powered career workspace.'
                  : page === 'About'
                    ? 'Profile, project overview, and contact details.'
                    : `Manage and improve your ${page.toLowerCase()} experience.`}
              </p>
            </div>

            <div className="atsx-profile">
              <div className="atsx-avatar">{user.name?.trim().charAt(0).toUpperCase() || 'U'}</div>
              {user.name}
            </div>
          </header>
        )}

        {logoutError && (
          <div className="atsx-logout-error" role="alert">
            Could not sign out: {logoutError} Your session has not been cleared.
          </div>
        )}

        {/* DASHBOARD */}
        {page === 'Dashboard' && (
          <>
            <section className="atsx-hero">
              <h2>Build Your Career with AI</h2>
              <p>
                Create professional ATS-friendly resumes, discover suitable
                job opportunities, improve your profile and prepare for
                technical and HR interviews in one place.
              </p>
              <button
                className="atsx-primary"
                onClick={() => openPage('Resume Builder')}
              >
                Start Building Your Resume →
              </button>
            </section>

            <h2 className="atsx-section-title">Your Career Overview</h2>

            <section className="atsx-stats">
              <div className="atsx-card">
                <span className="atsx-card-label">Resume Score</span>
                <strong>--</strong>
                <small>Analyze your resume to get a score</small>
              </div>

              <div className="atsx-card">
                <span className="atsx-card-label">Job Match</span>
                <strong>--</strong>
                <small>Check your job compatibility</small>
              </div>

              <div className="atsx-card">
                <span className="atsx-card-label">Resumes Created</span>
                <strong>0</strong>
                <small>Start creating your first resume</small>
              </div>
            </section>

            <h2 className="atsx-section-title">Explore AI Career Tools</h2>

            <section className="atsx-tools">
              {menu.filter((item) => item.name !== 'About').slice(1).map((item) => (
                <div className="atsx-tool-card" key={item.name}>
                  <div className="atsx-tool-icon">{item.icon}</div>
                  <h3>{item.name}</h3>
                  <p>
                    {item.name === 'Resume Builder' &&
                      'Create a professional resume with structured sections.'}
                    {item.name === 'ATS Analyzer' &&
                      'Analyze resume compatibility and identify missing keywords.'}
                    {item.name === 'Job Matching' &&
                      'Compare your skills with job descriptions.'}
                    {item.name === 'AI Optimizer' &&
                      'Improve your resume content and professional wording.'}
                    {item.name === 'Interview Studio' &&
                      'Practice technical, HR and company-specific interviews.'}
                  </p>
                  <button onClick={() => openPage(item.name)}>
                    Open {item.name} →
                  </button>
                </div>
              ))}
            </section>
          </>
        )}

        {/* EXISTING PROJECT COMPONENTS */}
        {page === 'Resume Builder' && <ResumeBuilder />}

        {page === 'ATS Analyzer' && <ATSAnalyzer />}

        {page === 'Job Matching' && <JobMatching />}

        {/* AI OPTIMIZER */}
        {page === 'AI Optimizer' && (
          <section className="atsx-placeholder">
            <h2>✦ AI Resume Optimizer</h2>
            <p>
              Improve your resume with professional wording, stronger action
              verbs, relevant skills and job-specific keywords.
            </p>
            <p>
              This section is ready for integration with your AI optimization
              backend.
            </p>
            <button
              className="atsx-primary"
              onClick={() => openPage('ATS Analyzer')}
            >
              Go to ATS Analyzer →
            </button>
          </section>
        )}

        {/* INTERVIEW STUDIO */}
        {page === 'Interview Studio' && (
          <iframe
            src="/interview-studio.html"
            title="AI Interview Studio"
            className="atsx-page-frame"
          />
        )}

        {page === 'About' && <AboutPage />}

      </main>
    </div>
  )
}

export default App
