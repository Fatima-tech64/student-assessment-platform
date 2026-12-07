const TEAL = '#013f48'
const TEAL_DARK = '#032a30'
const GOLD = '#c9a227'
const INK = '#0c3037'
const MUTED = '#52696b'
const LINE = '#e2eae7'
const SOFT = '#f4f8f6'

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(date)
}

function row(label, value) {
  return `
    <tr>
      <td style="padding:11px 0;border-bottom:1px solid ${LINE};color:${MUTED};font-size:13px;line-height:1.5;width:42%;vertical-align:top;">${escapeHtml(label)}</td>
      <td style="padding:11px 0;border-bottom:1px solid ${LINE};color:${INK};font-size:13px;line-height:1.5;font-weight:600;text-align:right;vertical-align:top;">${escapeHtml(value)}</td>
    </tr>`
}

export function renderEmailLayout({
  preheader = '',
  eyebrow = 'Sunrise Assessment',
  title,
  intro = '',
  body = '',
  buttonLabel = '',
  buttonUrl = '',
  footnote = '',
}) {
  const button = buttonLabel && buttonUrl
    ? `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:24px 0 4px;">
        <tr>
          <td style="border-radius:7px;background:${TEAL};">
            <a href="${escapeHtml(buttonUrl)}" style="display:inline-block;padding:13px 22px;color:#ffffff;font-size:13px;font-weight:700;text-decoration:none;letter-spacing:0.01em;">${escapeHtml(buttonLabel)} &nbsp;→</a>
          </td>
        </tr>
      </table>`
    : ''

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light">
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background:${SOFT};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:${INK};">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:${SOFT};padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;background:#ffffff;border:1px solid ${LINE};border-radius:14px;overflow:hidden;box-shadow:0 16px 40px rgba(12,48,55,0.07);">
          <tr>
            <td style="background:${TEAL_DARK};padding:22px 28px;">
              <div style="color:#ffffff;font-size:20px;font-weight:800;letter-spacing:0.13em;line-height:1;">SUNRISE<span style="color:${GOLD};">.</span></div>
              <div style="margin-top:7px;color:rgba(230,244,240,0.58);font-size:9px;font-weight:600;letter-spacing:0.24em;text-transform:uppercase;">IT Education · Assessment</div>
            </td>
          </tr>
          <tr>
            <td style="padding:30px 28px 26px;">
              <div style="color:${GOLD};font-size:10px;font-weight:700;letter-spacing:0.15em;text-transform:uppercase;">${escapeHtml(eyebrow)}</div>
              <h1 style="margin:10px 0 0;color:${INK};font-size:25px;line-height:1.25;font-weight:700;letter-spacing:-0.02em;">${escapeHtml(title)}</h1>
              ${intro ? `<p style="margin:12px 0 0;color:${MUTED};font-size:14px;line-height:1.65;">${escapeHtml(intro)}</p>` : ''}
              ${body}
              ${button}
              ${footnote ? `<p style="margin:18px 0 0;color:${MUTED};font-size:11.5px;line-height:1.6;">${escapeHtml(footnote)}</p>` : ''}
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px;border-top:1px solid ${LINE};background:#fbfdfc;">
              <p style="margin:0;color:${MUTED};font-size:11px;line-height:1.6;">This is an automated notification from the Sunrise Assessment portal. Please do not reply to this email.</p>
              <p style="margin:6px 0 0;color:#7b908f;font-size:10.5px;line-height:1.6;">© ${new Date().getFullYear()} Sunrise IT Education · Secure assessment workspace</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

export function renderDetailTable(rows) {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:20px;border-collapse:collapse;">${rows
    .map(([label, value]) => row(label, value))
    .join('')}</table>`
}
