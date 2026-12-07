import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Bell,
  CalendarDays,
  ChevronDown,
  Home,
  ListChecks,
  LogOut,
  Menu,
  ShieldCheck,
  TimerReset,
  UserRound,
  X,
} from 'lucide-react'
import Logo from '../Logo'
import { Avatar } from '../ui'
import { useApp } from '../../context/AppContext'
import { useFacultyNotifications } from '../../hooks/useFacultyNotifications'
import { formatLevelSubject } from '../../lib/levels'
import { timeAgo } from '../../lib/utils'

const links = [
  { to: '/student', label: 'Home', icon: Home, end: true },
  { to: '/student/tests', label: 'My tests', icon: ListChecks },
  { to: '/student/account', label: 'Account', icon: UserRound },
]

const notificationIcons = {
  assignment: CalendarDays,
  extension: TimerReset,
  attempt: ListChecks,
  level: ShieldCheck,
  warning: ShieldCheck,
  info: Bell,
}

const notificationTone = {
  assignment: 'info',
  extension: 'warning',
  attempt: 'success',
  level: 'success',
  warning: 'warning',
  info: 'info',
}

export default function StudentLayout() {
  const { session, batches, logout, toast } = useApp()
  const facultyNotifications = useFacultyNotifications()
  const currentBatch =
    batches.find((batch) => batch.id === session?.batchId) ||
    batches.find((batch) => batch.name === session?.title) ||
    null
  const levelSubject = currentBatch
    ? formatLevelSubject(currentBatch.level, currentBatch.course)
    : session?.title || 'Level 01 · CEH v13 - EC Council'
  const [mobileOpen, setMobileOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const menuRef = useRef(null)
  const notifRef = useRef(null)
  const location = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    setMobileOpen(false)
    setMenuOpen(false)
    setNotifOpen(false)
    window.scrollTo({ top: 0 })
  }, [location.pathname])

  useEffect(() => {
    const onClick = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) setMenuOpen(false)
      if (notifRef.current && !notifRef.current.contains(event.target)) setNotifOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  useEffect(() => {
    if (!mobileOpen) return undefined
    const onKey = (event) => event.key === 'Escape' && setMobileOpen(false)
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [mobileOpen])

  const handleLogout = async () => {
    await logout()
    navigate('/login')
    toast('Signed out securely', 'info', 'See you at the next assessment.')
  }

  return (
    <div className="stu">
      <header className="stu-header">
        <div className="stu-header__inner">
          <NavLink to="/student" className="stu-brand" aria-label="Sunrise IT Education student home">
            <Logo full />
          </NavLink>

          <nav className="stu-nav" aria-label="Student navigation">
            {links.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
                className={({ isActive }) => `stu-nav__link ${isActive ? 'is-active' : ''}`}
              >
                {link.label}
              </NavLink>
            ))}
          </nav>

          <div className="stu-header__actions">
            <div className="stu-popover-wrap" ref={notifRef}>
              <button
                type="button"
                className="stu-icon-btn"
                aria-label={`Notifications${facultyNotifications.unread ? `, ${facultyNotifications.unread} unread` : ''}`}
                aria-expanded={notifOpen}
                onClick={() => {
                  setNotifOpen((open) => !open)
                  setMenuOpen(false)
                }}
              >
                <Bell size={18} />
                {facultyNotifications.unread > 0 && <span className="stu-dot" />}
              </button>
              {notifOpen && (
                <div className="stu-popover stu-notifications">
                  <div className="stu-popover__head">
                    <div>
                      <strong>Faculty notifications</strong>
                      <span>{facultyNotifications.unread ? `${facultyNotifications.unread} new` : 'All caught up'}</span>
                    </div>
                    {facultyNotifications.unread > 0 && (
                      <button
                        type="button"
                        className="stu-popover__mark"
                        onClick={() => facultyNotifications.markAllRead()}
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  {facultyNotifications.notifications.length ? (
                    facultyNotifications.notifications.slice(0, 6).map((item) => {
                      const Icon = notificationIcons[item.type] || Bell
                      const tone = notificationTone[item.type] || 'info'
                      return (
                        <button
                          type="button"
                          className={`stu-notification stu-notification--${tone} ${item.unread ? 'is-unread' : ''}`}
                          key={item.id}
                          onClick={() => facultyNotifications.markRead(item.id)}
                        >
                          <span className="stu-notification__icon"><Icon size={13} /></span>
                          <div>
                            <strong>{item.title}</strong>
                            <small>{item.body}</small>
                            <span className="stu-notification__time">
                              {item.actor || 'Faculty'} · {timeAgo(item.createdAt)}
                            </span>
                          </div>
                          {item.unread && <span className="stu-notification__dot" />}
                        </button>
                      )
                    })
                  ) : (
                    <p className="stu-notifications__empty">No faculty notifications yet.</p>
                  )}
                  <NavLink to="/student/tests" className="stu-popover__foot" onClick={() => setNotifOpen(false)}>
                    Open my tests
                  </NavLink>
                </div>
              )}
            </div>

            <div className="stu-popover-wrap" ref={menuRef}>
              <button
                type="button"
                className="stu-profile"
                aria-expanded={menuOpen}
                onClick={() => {
                  setMenuOpen((open) => !open)
                  setNotifOpen(false)
                }}
              >
                <Avatar name={session?.name} initials={session?.initials} color="#013F48" size="sm" src={session?.avatar} />
                <span>
                  <strong>{session?.name || 'Aarav Mehta'}</strong>
                  <small>{session?.id || 'STU-2026-041'}</small>
                </span>
                <ChevronDown size={13} />
              </button>
              {menuOpen && (
                <div className="stu-popover stu-profile-menu">
                  <div className="stu-profile-menu__identity">
                    <Avatar name={session?.name} initials={session?.initials} color="#013F48" size="md" src={session?.avatar} />
                    <div>
                      <strong>{session?.name || 'Aarav Mehta'}</strong>
                      <span>{levelSubject}</span>
                    </div>
                  </div>
                  <div className="stu-profile-menu__links">
                    <NavLink to="/student/account" onClick={() => setMenuOpen(false)}>
                      <UserRound size={14} /> My account
                    </NavLink>
                    <button type="button" onClick={handleLogout}>
                      <LogOut size={14} /> Sign out
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              className="stu-menu-btn"
              onClick={() => setMobileOpen((open) => !open)}
              aria-label={mobileOpen ? 'Close navigation' : 'Open navigation'}
              aria-expanded={mobileOpen}
            >
              {mobileOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <nav className="stu-mobile" aria-label="Mobile student navigation">
            {links.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
                className={({ isActive }) => (isActive ? 'is-active' : '')}
                onClick={() => setMobileOpen(false)}
              >
                <link.icon size={16} /> {link.label}
              </NavLink>
            ))}
            <div className="stu-mobile__meta">
              <ShieldCheck size={13} /> Secure session · {session?.id || 'STU-2026-041'}
            </div>
          </nav>
        )}
      </header>

      <main className="stu-main">
        <Outlet />
      </main>

      <footer className="stu-footer">
        <div className="stu-footer__inner">
          <div>
            <Logo variant="mark" />
            <span>Sunrise Institute · Secure cyber assessment portal</span>
          </div>
          <div>
            <span><ShieldCheck size={12} /> Secure &amp; monitored session</span>
            <NavLink to="/student/account">My account</NavLink>
          </div>
        </div>
      </footer>
    </div>
  )
}
