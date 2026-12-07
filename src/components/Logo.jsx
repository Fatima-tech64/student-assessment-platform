/**
 * The single source of truth for the Sunrise CyberSec identity.
 *
 * variant="on-dark"  full-colour mark + light wordmark (navy surfaces)
 * variant="on-light" full-colour mark + dark wordmark (light surfaces)
 * variant="mark"     mark only (favicon, collapsed nav, compact footers)
 *
 * The official logo artwork is used as a transparent PNG mark and the
 * "SUNRISE / CYBER SECURITY" wordmark stays live text for crisp scaling.
 */
export default function Logo({
  variant = 'on-dark',
  compact = false,
  subtitle = 'CYBER SECURITY',
  className = '',
  markSize,
  full = false,
}) {
  if (full) {
    return (
      <span className={`brand-logo brand-logo--full ${className}`.trim()} role="img" aria-label="Sunrise IT Education">
        <img className="brand-full-logo" src={`${import.meta.env.BASE_URL}brand/sunrise-it-education.png`} alt="" draggable="false" />
      </span>
    )
  }

  const resolved = compact ? 'mark' : variant === 'dark' ? 'on-dark' : variant === 'light' ? 'on-light' : variant
  const markOnly = resolved === 'mark'
  const onDark = resolved !== 'on-light'

  return (
    <span
      className={`brand-logo brand-logo--${resolved} ${markOnly ? 'brand-logo--mark' : ''} ${className}`.trim()}
      role="img"
      aria-label={markOnly ? 'Sunrise Cyber Security' : `Sunrise Cyber Security ${subtitle ? subtitle.toLowerCase() : ''}`.trim()}
    >
      <img
        className="brand-mark"
        src={`${import.meta.env.BASE_URL}brand/sunrise-mark.png`}
        alt=""
        aria-hidden="true"
        draggable="false"
        style={markSize ? { width: markSize, height: markSize } : undefined}
      />
      {!markOnly && (
        <span className="brand-wordmark">
          <span className={`brand-name ${onDark ? 'brand-name--on-dark' : 'brand-name--on-light'}`}>
            SUNRISE<span className="brand-name__dot">.</span>
          </span>
          {subtitle && (
            <span className={`brand-subtitle ${onDark ? 'brand-subtitle--on-dark' : 'brand-subtitle--on-light'}`}>
              {subtitle}
            </span>
          )}
        </span>
      )}
    </span>
  )
}
