import { Link } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Compass, Map, ShieldCheck, UserRound } from 'lucide-react'
import Logo from '../components/Logo'
import { useApp } from '../context/AppContext'

export default function NotFound() {
  const { session } = useApp()
  const home = session ? (session.role === 'admin' ? '/admin' : '/student') : '/login'
  const isAdmin = session?.role === 'admin'
  const secondary = !session
    ? null
    : isAdmin
      ? { to: '/admin/blueprint', label: 'Project blueprint', icon: Map }
      : { to: '/student/account', label: 'My account', icon: UserRound }

  return (
    <div className="notfound-page">
      <Link to={home} className="notfound-brand" aria-label="Sunrise CyberSec home">
        <Logo variant="on-dark" subtitle="CYBER SECURITY" />
      </Link>
      <div className="notfound-page__code">
        4<span>0</span>4
      </div>
      <span className="notfound-page__eyebrow">
        <Compass size={12} /> Page off the map
      </span>
      <h1>This page isn’t on the assessment route.</h1>
      <p>
        The link may be old, mistyped or intentionally unavailable. Your session and saved attempt data are unaffected.
      </p>
      <div className="notfound-actions">
        <Link to={home} className="btn btn--primary">
          <ArrowLeft size={15} /> Back to {session ? 'workspace' : 'sign in'}
        </Link>
        {secondary && (
          <Link to={secondary.to} className="btn btn--outline">
            <secondary.icon size={15} /> {secondary.label}
          </Link>
        )}
      </div>
      <div className="notfound-trust">
        <span><ShieldCheck size={12} /> Secure session preserved</span>
        <Link to={home}>
          Continue <ArrowRight size={11} />
        </Link>
      </div>
    </div>
  )
}
