import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Activity,
  BadgeCheck,
  Bell,
  BookOpenCheck,
  CalendarClock,
  ChevronDown,
  ChevronsUpDown,
  ClipboardList,
  Command,
  FileBarChart,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings,
  ShieldCheck,
  Trophy,
  Users,
  X,
} from 'lucide-react'
import Logo from '../Logo'
import { Avatar } from '../ui'
import { useApp } from '../../context/AppContext'
import { useLevelRequestQueue } from '../../hooks/useLevelRequestQueue'
import CommandPalette from '../CommandPalette'

const navGroups = [
  {
    label: 'Overview',
    items: [{ to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true }],
  },
  {
    label: 'People',
    items: [
      { to: '/admin/students', label: 'Students', icon: Users },
      { to: '/admin/levels', label: 'Levels', icon: GraduationCap },
      { to: '/admin/level-requests', label: 'Level requests', icon: BadgeCheck },
    ],
  },
  {
    label: 'Assessments',
    items: [
      { to: '/admin/tests', label: 'Tests', icon: ClipboardList },
      { to: '/admin/questions', label: 'Question bank', icon: BookOpenCheck },
      { to: '/admin/assignments', label: 'Assignments', icon: CalendarClock },
    ],
  },
  {
    label: 'Reports',
    items: [
      { to: '/admin/reports', label: 'Reports', icon: FileBarChart },
      { to: '/admin/leaderboard', label: 'Leaderboard', icon: Trophy },
    ],
  },
]

const pageLabels = {
  '': 'Dashboard',
  students: 'Students',
  levels: 'Levels',
  'level-requests': 'Level requests',
  questions: 'Question bank',
  tests: 'Tests',
  new: 'Create test',
  assignments: 'Assignments',
  reports: 'Reports',
  leaderboard: 'Leaderboard',
  security: 'Security',
  settings: 'Settings',
  blueprint: 'Project blueprint',
}

export default function AdminLayout() {
  const { session, logout, notifications, markNotificationsRead, toast } = useApp()
  const { counts: levelRequestCounts } = useLevelRequestQueue(1)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [userOpen, setUserOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const notifRef = useRef(null)
  const userRef = useRef(null)
  const location = useLocation()
  const navigate = useNavigate()

  const unread = notifications.filter((item) => item.unread).length
  const segments = location.pathname.split('/').filter(Boolean)
  const currentSegment = segments[1] || ''
  const isCreate = segments.includes('new')
  const label = isCreate ? 'Create test' : pageLabels[currentSegment] || 'Dashboard'

  useEffect(() => {
    setMobileOpen(false)
    setNotifOpen(false)
    setUserOpen(false)
    window.scrollTo({ top: 0 })
  }, [location.pathname])

  useEffect(() => {
    const onKey = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setPaletteOpen((open) => !open)
      }
    }
    const onClick = (event) => {
      if (notifRef.current && !notifRef.current.contains(event.target)) setNotifOpen(false)
      if (userRef.current && !userRef.current.contains(event.target)) setUserOpen(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onClick)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onClick)
    }
  }, [])

  const handleLogout = async () => {
    await logout()
    navigate('/login')
    toast('Signed out securely', 'info', 'Your session has been invalidated.')
  }

  return (
    <div className={`adm adm-v2 ${collapsed ? 'is-collapsed' : ''}`}>
      {mobileOpen && <button type="button" className="adm-scrim" aria-label="Close menu" onClick={() => setMobileOpen(false)} />}

      <aside className={`adm-sidebar ${mobileOpen ? 'is-open' : ''}`}>
        <div className="adm-sidebar__brand">
          <NavLink to="/admin" aria-label="Sunrise IT Education admin dashboard">
            <Logo variant={collapsed ? 'mark' : 'on-dark'} full={!collapsed} />
          </NavLink>
          <button type="button" className="adm-sidebar__close" onClick={() => setMobileOpen(false)} aria-label="Close navigation">
            <X size={18} />
          </button>
        </div>

        <button
          type="button"
          className="adm-workspace"
          onClick={() => toast('Workspace switching', 'info', 'Single-workspace demo for Sunrise Institute.')}
          title="Sunrise Institute workspace"
        >
          <span className="adm-workspace__mark">SI</span>
          <span className="adm-workspace__copy">
            <strong>Sunrise Institute</strong>
            <small>Cyber security workspace</small>
          </span>
          <ChevronsUpDown size={14} />
        </button>

        <nav className="adm-nav" aria-label="Main navigation">
          {navGroups.map((group) => (
            <div className="adm-nav__group" key={group.label}>
              <p className="adm-nav__label">{group.label}</p>
              {group.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => `adm-nav__item ${isActive ? 'is-active' : ''}`}
                  title={item.label}
                >
                  <item.icon size={18} strokeWidth={1.9} />
                  <span>{item.label}</span>
                  {item.to === '/admin/level-requests' && levelRequestCounts.pending > 0 && (
                    <span className="adm-nav__count">{levelRequestCounts.pending}</span>
                  )}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="adm-sidebar__foot">
          <NavLink
            to="/admin/settings"
            className={({ isActive }) => `adm-nav__item ${isActive ? 'is-active' : ''}`}
            title="Settings"
          >
            <Settings size={18} strokeWidth={1.9} />
            <span>Settings</span>
          </NavLink>
          <div className="adm-sidebar__version">
            <span>Sunrise v1.0</span>
            <span className="adm-sidebar__status"><i /> Operational</span>
          </div>
        </div>
      </aside>

      <div className="adm-main">
        <header className="adm-topbar">
          <div className="adm-topbar__left">
            <button type="button" className="adm-icon-btn adm-topbar__menu" onClick={() => setMobileOpen(true)} aria-label="Open navigation">
              <Menu size={19} />
            </button>
            <button
              type="button"
              className="adm-icon-btn adm-topbar__collapse"
              onClick={() => setCollapsed((value) => !value)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              <Menu size={19} />
            </button>
            <nav className="adm-breadcrumb" aria-label="Breadcrumb">
              <span>Admin</span>
              <span>/</span>
              <strong>{label}</strong>
            </nav>
          </div>

          <div className="adm-topbar__right">
            <button type="button" className="adm-command" onClick={() => setPaletteOpen(true)}>
              <Search size={15} />
              <span>Search anything…</span>
              <kbd><Command size={11} />K</kbd>
            </button>

            <NavLink to="/admin/security" className="adm-icon-btn adm-security" aria-label="Security status: all systems operational">
              <ShieldCheck size={18} />
              <span className="adm-security__dot" />
            </NavLink>

            <div className="adm-popover-wrap" ref={notifRef}>
              <button
                type="button"
                className={`adm-icon-btn ${notifOpen ? 'is-active' : ''}`}
                onClick={() => setNotifOpen((open) => !open)}
                aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
              >
                <Bell size={18} />
                {unread > 0 && <span className="adm-count">{unread > 9 ? '9+' : unread}</span>}
              </button>
              {notifOpen && (
                <div className="adm-popover adm-popover--notifications">
                  <div className="adm-popover__head">
                    <div>
                      <strong>Notifications</strong>
                      <span>{unread} unread</span>
                    </div>
                    <button type="button" className="link-btn" onClick={markNotificationsRead}>
                      Mark all read
                    </button>
                  </div>
                  <div className="adm-notifications">
                    {notifications.map((item) => (
                      <div key={item.id} className={`adm-notification ${item.unread ? 'is-unread' : ''}`}>
                        <span className={`adm-notification__icon adm-notification__icon--${item.type}`}>
                          {item.type === 'alert' ? <ShieldCheck size={15} /> : item.type === 'success' ? <BookOpenCheck size={15} /> : <Activity size={15} />}
                        </span>
                        <div>
                          <strong>{item.title}</strong>
                          <p>{item.body}</p>
                          <small>{item.time}</small>
                        </div>
                      </div>
                    ))}
                  </div>
                  <NavLink to="/admin/security" className="adm-popover__foot" onClick={() => setNotifOpen(false)}>
                    Open security centre
                  </NavLink>
                </div>
              )}
            </div>

            <div className="adm-popover-wrap" ref={userRef}>
              <button type="button" className="adm-user" onClick={() => setUserOpen((open) => !open)} aria-expanded={userOpen}>
                <Avatar name={session?.name} initials={session?.initials} color="#013F48" size="sm" src={session?.avatar} />
                <span>
                  <strong>{session?.name}</strong>
                  <small>{session?.title}</small>
                </span>
                <ChevronDown size={14} />
              </button>
              {userOpen && (
                <div className="adm-popover adm-popover--user">
                  <div className="adm-popover__identity">
                    <Avatar name={session?.name} initials={session?.initials} color="#013F48" size="md" src={session?.avatar} />
                    <div>
                      <strong>{session?.name}</strong>
                      <span>{session?.email}</span>
                    </div>
                  </div>
                  <div className="adm-popover__links">
                    <NavLink to="/admin/settings" onClick={() => setUserOpen(false)}>
                      <Settings size={15} /> Account settings
                    </NavLink>
                    <NavLink to="/admin/security" onClick={() => setUserOpen(false)}>
                      <ShieldCheck size={15} /> Security centre
                    </NavLink>
                  </div>
                  <button type="button" className="adm-popover__signout" onClick={handleLogout}>
                    <LogOut size={15} /> Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="adm-content">
          <Outlet />
        </main>

        <footer className="adm-footer">
          <span>Sunrise Institute · Cyber security assessment workspace</span>
          <span>Demo data only · No live student records</span>
        </footer>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  )
}
