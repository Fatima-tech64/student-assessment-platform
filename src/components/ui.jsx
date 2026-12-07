import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Info,
  Search,
  X,
  XCircle,
  Inbox,
} from 'lucide-react'

export function Avatar({ name, initials, color = '#2C6971', size = 'md', ring = false, className = '', src = '' }) {
  const value =
    initials ||
    (name
      ? name
          .split(' ')
          .map((part) => part[0])
          .slice(0, 2)
          .join('')
          .toUpperCase()
      : '?')
  return (
    <span
      className={`avatar avatar--${size} ${ring ? 'avatar--ring' : ''} ${src ? 'avatar--image' : ''} ${className}`}
      style={{ '--avatar-color': color }}
      aria-hidden="true"
    >
      {src ? <img src={src} alt="" /> : value}
    </span>
  )
}

const resizeAvatar = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('The file could not be read.'))
    reader.onload = () => {
      const image = new Image()
      image.onerror = () => reject(new Error('The image could not be opened.'))
      image.onload = () => {
        const max = 256
        const scale = Math.min(1, max / Math.max(image.width, image.height))
        const width = Math.max(1, Math.round(image.width * scale))
        const height = Math.max(1, Math.round(image.height * scale))
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const context = canvas.getContext('2d')
        if (!context) {
          reject(new Error('Image editing is unavailable in this browser.'))
          return
        }
        context.fillStyle = '#0C3037'
        context.fillRect(0, 0, width, height)
        context.drawImage(image, 0, 0, width, height)
        resolve(canvas.toDataURL('image/jpeg', 0.86))
      }
      image.src = reader.result
    }
    reader.readAsDataURL(file)
  })

export function AvatarUpload({
  name,
  initials,
  color = '#013F48',
  src = '',
  size = 'lg',
  showMeta = true,
  className = '',
  onUpload,
  onRemove,
}) {
  const inputRef = useRef(null)
  const [error, setError] = useState('')

  const handleFile = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!/^image\/(png|jpe?g|webp)$/i.test(file.type)) {
      setError('Choose a PNG, JPG or WebP image.')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Choose an image smaller than 5 MB.')
      return
    }
    try {
      const dataUrl = await resizeAvatar(file)
      setError('')
      onUpload?.(dataUrl)
    } catch (uploadError) {
      setError(uploadError?.message || 'The photo could not be added.')
    }
  }

  return (
    <div className={`avatar-upload ${showMeta ? '' : 'avatar-upload--compact'} ${className}`}>
      <Avatar name={name} initials={initials} color={color} src={src} size={size} ring />
      <div className="avatar-upload__copy">
        {showMeta && (
          <>
            <strong>{name || 'Your profile'}</strong>
            <span>{src ? 'Profile photo added' : 'Add a profile photo'}</span>
          </>
        )}
        <div className="avatar-upload__actions">
          <button type="button" className="btn btn--outline btn--sm" onClick={() => inputRef.current?.click()}>
            {src ? 'Change photo' : 'Upload photo'}
          </button>
          {src && (
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => {
                setError('')
                onRemove?.()
              }}
            >
              Remove
            </button>
          )}
        </div>
        {error && <small className="avatar-upload__error">{error}</small>}
        <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp" onChange={handleFile} hidden />
      </div>
    </div>
  )
}

const toneForStatus = (status = '') => {
  const value = status.toLowerCase()
  if (['active', 'live', 'passed', 'evaluated', 'clean', 'success', 'published', 'released'].some((item) => value.includes(item)))
    return 'success'
  if (['scheduled', 'upcoming', 'not started', 'draft', 'info'].some((item) => value.includes(item))) return 'info'
  if (['flagged', 'failed', 'expired', 'critical', 'inactive', 'high'].some((item) => value.includes(item))) return 'danger'
  if (['progress', 'invited', 'pending', 'warning', 'medium', 'review'].some((item) => value.includes(item))) return 'warning'
  if (['completed', 'archived', 'closed', 'never'].some((item) => value.includes(item))) return 'neutral'
  return 'neutral'
}

export function StatusBadge({ status, tone, dot = true, children }) {
  const resolved = tone || toneForStatus(status)
  return (
    <span className={`status-badge status-badge--${resolved}`}>
      {dot && <span className="status-badge__dot" />}
      {children || status}
    </span>
  )
}

export function ProgressBar({ value, color = '#013F48', height = 6, label }) {
  return (
    <div className="progress" aria-label={label || `${value}%`}>
      <span className="progress__track" style={{ height }}>
        <span
          className="progress__fill"
          style={{ width: `${Math.min(100, Math.max(0, value))}%`, background: color, height }}
        />
      </span>
    </div>
  )
}

export function Sparkline({ data = [], color = '#013F48', width = 92, height = 34 }) {
  const id = useId().replace(/:/g, '')
  if (!data.length) return null
  const max = Math.max(...data)
  const min = Math.min(...data)
  const span = max - min || 1
  const points = data.map((value, index) => {
    const x = (index / (data.length - 1)) * width
    const y = height - 3 - ((value - min) / span) * (height - 8)
    return `${x},${y}`
  })
  const area = `M0,${height} L${points.join(' L')} L${width},${height} Z`
  return (
    <svg className="sparkline" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <defs>
        <linearGradient id={`spark-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.22" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#spark-${id})`} />
      <polyline points={points.join(' ')} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function StatCard({ icon: Icon, label, value, delta, deltaLabel, note, tone = 'green', spark, sparkColor }) {
  return (
    <article className="stat-card">
      <div className="stat-card__top">
        <span className={`stat-card__icon stat-card__icon--${tone}`}>
          <Icon size={18} strokeWidth={1.9} />
        </span>
        {spark && <Sparkline data={spark} color={sparkColor || (tone === 'green' ? '#013F48' : '#7B908F')} />}
      </div>
      <p className="stat-card__label">{label}</p>
      <div className="stat-card__value-row">
        <strong className="stat-card__value">{value}</strong>
        {delta && (
          <span className={`stat-card__delta ${delta.startsWith('-') ? 'is-down' : ''}`}>
            {delta.startsWith('-') ? <ArrowDownRight size={13} /> : <ArrowUpRight size={13} />}
            {delta}
          </span>
        )}
      </div>
      {(note || deltaLabel) && <p className="stat-card__note">{deltaLabel || note}</p>}
    </article>
  )
}

export function PageHeader({ eyebrow, title, subtitle, actions, children }) {
  return (
    <header className="page-header">
      <div className="page-header__copy">
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
        {children}
      </div>
      {actions && <div className="page-header__actions">{actions}</div>}
    </header>
  )
}

export function SearchInput({ value, onChange, placeholder = 'Search…', className = '', shortcut }) {
  return (
    <label className={`search-field ${className}`}>
      <Search size={16} aria-hidden="true" />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
      />
      {shortcut && <kbd>{shortcut}</kbd>}
    </label>
  )
}

export function Tabs({ items, value, onChange, variant = 'pill', className = '' }) {
  return (
    <div className={`tabs tabs--${variant} ${className}`} role="tablist">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="tab"
          aria-selected={value === item.id}
          className={`tabs__item ${value === item.id ? 'is-active' : ''}`}
          onClick={() => onChange(item.id)}
        >
          {item.label}
          {item.count !== undefined && <span className="tabs__count">{item.count}</span>}
        </button>
      ))}
    </div>
  )
}

export function Toggle({ checked, onChange, label, hint, disabled = false, id, className = '' }) {
  const inputId = id || (label ? `toggle-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : undefined)
  return (
    <label className={`toggle-row ${className}`} htmlFor={inputId}>
      {(label || hint) && (
        <span className="toggle-row__copy">
          {label && <strong>{label}</strong>}
          {hint && <p>{hint}</p>}
        </span>
      )}
      <span className={`toggle ${disabled ? 'is-disabled' : ''}`}>
        <input
          id={inputId}
          type="checkbox"
          checked={Boolean(checked)}
          onChange={(event) => onChange?.(event.target.checked)}
          disabled={disabled}
        />
        <span className="toggle__track" />
      </span>
    </label>
  )
}

export function Field({ label, hint, required, error, htmlFor, children, className = '' }) {
  return (
    <div className={`field ${className}`}>
      {label && (
        <label className="field__label" htmlFor={htmlFor}>
          {label}
          {required && <span className="field__required">*</span>}
        </label>
      )}
      {children}
      {error ? <p className="field__error">{error}</p> : hint ? <p className="field__hint">{hint}</p> : null}
    </div>
  )
}

export function EmptyState({ icon: Icon = Inbox, title, description, action }) {
  return (
    <div className="empty-state">
      <span className="empty-state__icon">
        <Icon size={22} />
      </span>
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {action}
    </div>
  )
}

export function Modal({ open, onClose, title, subtitle, children, footer, width = '560px', className = '' }) {
  useEffect(() => {
    if (!open) return undefined
    const onKey = (event) => {
      if (event.key === 'Escape') onClose?.()
    }
    document.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [open, onClose])

  if (!open) return null
  return createPortal(
    <div className="overlay" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose?.()}>
      <div className={`modal ${className}`} style={{ '--modal-width': width }} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal__header">
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close dialog">
            <X size={18} />
          </button>
        </div>
        <div className="modal__body">{children}</div>
        {footer && <div className="modal__footer">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

export function Drawer({ open, onClose, title, subtitle, children, footer, width = '480px' }) {
  useEffect(() => {
    if (!open) return undefined
    const onKey = (event) => {
      if (event.key === 'Escape') onClose?.()
    }
    document.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [open, onClose])

  if (!open) return null
  return createPortal(
    <div className="overlay overlay--drawer" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose?.()}>
      <aside className="drawer" style={{ '--drawer-width': width }} role="dialog" aria-modal="true" aria-label={title}>
        <div className="drawer__header">
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close panel">
            <X size={18} />
          </button>
        </div>
        <div className="drawer__body">{children}</div>
        {footer && <div className="drawer__footer">{footer}</div>}
      </aside>
    </div>,
    document.body,
  )
}

const toastIcons = {
  success: CheckCircle2,
  error: XCircle,
  warning: AlertTriangle,
  info: Info,
}

export function ToastHost({ toasts, onDismiss }) {
  if (!toasts.length) return null
  return createPortal(
    <div className="toast-stack" aria-live="polite">
      {toasts.map((toast) => {
        const Icon = toastIcons[toast.type] || Info
        return (
          <div key={toast.id} className={`toast toast--${toast.type}`}>
            <span className="toast__icon">
              <Icon size={18} />
            </span>
            <div className="toast__copy">
              <strong>{toast.message}</strong>
              {toast.description && <p>{toast.description}</p>}
            </div>
            <button type="button" className="toast__close" onClick={() => onDismiss(toast.id)} aria-label="Dismiss">
              <X size={14} />
            </button>
          </div>
        )
      })}
    </div>,
    document.body,
  )
}

export function Pagination({ page = 1, pages = 1, onPage, total, label = 'items' }) {
  return (
    <div className="pagination">
      <span>
        Page {page} of {pages}
        {total !== undefined ? ` · ${total} ${label}` : ''}
      </span>
      <div className="pagination__controls">
        <button type="button" className="btn btn--outline btn--sm" disabled={page <= 1} onClick={() => onPage?.(page - 1)}>
          Previous
        </button>
        <button type="button" className="btn btn--outline btn--sm" disabled={page >= pages} onClick={() => onPage?.(page + 1)}>
          Next
        </button>
      </div>
    </div>
  )
}

/* --------------------------------------------------------------------------
   Design-system primitives
   -------------------------------------------------------------------------- */

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  icon: Icon,
  iconRight: IconRight,
  loading = false,
  disabled = false,
  className = '',
  ...props
}) {
  return (
    <button
      className={`btn btn--${variant} btn--${size} ${className}`.trim()}
      disabled={loading || disabled}
      {...props}
    >
      {loading ? <span className="spinner" aria-hidden="true" /> : Icon ? <Icon size={size === 'sm' ? 14 : 16} /> : null}
      {children}
      {IconRight && !loading ? <IconRight size={size === 'sm' ? 14 : 16} /> : null}
    </button>
  )
}

export function Card({ children, className = '', as: Tag = 'section', ...props }) {
  return (
    <Tag className={`ui-card ${className}`.trim()} {...props}>
      {children}
    </Tag>
  )
}

export function CardHeader({ title, subtitle, action, className = '' }) {
  return (
    <div className={`ui-card__header ${className}`.trim()}>
      <div>
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}

export function Badge({ children, tone = 'neutral', dot = false, className = '' }) {
  return (
    <span className={`ui-badge ui-badge--${tone} ${className}`.trim()}>
      {dot && <span className="ui-badge__dot" />}
      {children}
    </span>
  )
}

export function Input({ label, hint, error, id, className = '', icon: Icon, ...props }) {
  return (
    <label className={`ui-input ${className}`.trim()} htmlFor={id}>
      {label && <span className="ui-input__label">{label}</span>}
      <span className={`ui-input__control ${error ? 'is-invalid' : ''}`}>
        {Icon && <Icon size={16} aria-hidden="true" />}
        <input id={id} {...props} />
      </span>
      {error ? <span className="ui-input__error">{error}</span> : hint ? <span className="ui-input__hint">{hint}</span> : null}
    </label>
  )
}

export function Table({ children, className = '', tableClassName = '', ...props }) {
  return (
    <div className={`ui-table-wrap ${className}`.trim()}>
      <table className={`ui-table ${tableClassName}`.trim()} {...props}>
        {children}
      </table>
    </div>
  )
}

export function Skeleton({ width = '100%', height = 16, radius = 8, className = '' }) {
  return (
    <span
      className={`ui-skeleton ${className}`.trim()}
      style={{ width, height, borderRadius: radius }}
      aria-hidden="true"
    />
  )
}

export function LoadingState({ label = 'Loading…', rows = 3 }) {
  return (
    <div className="ui-loading" role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }).map((_, index) => (
        <div className="ui-loading__row" key={index}>
          <Skeleton width={40} height={40} radius={12} />
          <div>
            <Skeleton width={`${58 + index * 8}%`} height={13} />
            <Skeleton width="38%" height={11} />
          </div>
        </div>
      ))}
    </div>
  )
}

export function ErrorState({ title = 'Something went wrong', description, action, onRetry }) {
  return (
    <div className="ui-error" role="alert">
      <span className="ui-error__icon">
        <AlertTriangle size={20} />
      </span>
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {action || (onRetry && <button type="button" className="btn btn--outline btn--sm" onClick={onRetry}>Try again</button>)}
    </div>
  )
}
