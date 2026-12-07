import { escapeHtml, formatDate, renderDetailTable, renderEmailLayout } from './emailLayout.js'

export function levelRejectionStudentEmail({ request, dashboardUrl }) {
  const completed = request.completedLevelName || `Level ${request.completedLevelOrder}`
  const requested = request.requestedLevelName || `Level ${request.requestedLevelOrder}`
  const subject = `${requested} access request update – Sunrise Assessment`

  const html = renderEmailLayout({
    preheader: `Your ${requested} access request has been reviewed.`,
    eyebrow: 'Level progression · Reviewed',
    title: `${requested} access was not granted`,
    intro: `Hello ${request.studentName}, your request for ${requested} after completing ${completed} has been reviewed. The next level remains locked at this time.`,
    body: `
      ${renderDetailTable([
        ['Student name', request.studentName],
        ['Student ID', request.studentId || '—'],
        ['Completed level', completed],
        ['Requested level', requested],
        ['Assessment', request.assessmentName],
        ['Score', `${request.score} / ${request.totalMarks} (${request.percentage}%)`],
        ['Reviewed on', formatDate(request.reviewedAt || request.updatedAt)],
      ])}
      <div style="margin-top:18px;padding:14px 16px;border-left:3px solid #c0392b;background:#fdf3f2;border-radius:0 6px 6px 0;">
        <div style="color:#8f2b22;font-size:10px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;">Reason</div>
        <p style="margin:6px 0 0;color:#6f3e3a;font-size:13px;line-height:1.6;">${escapeHtml(request.rejectionReason || 'Please contact the assessment desk for more information.')}</p>
      </div>`,
    buttonLabel: 'Open Student Dashboard',
    buttonUrl: dashboardUrl,
    footnote: 'Contact the assessment desk if you believe this decision was made in error.',
  })

  const text = [
    `${requested} access was not granted`,
    '',
    `Hello ${request.studentName},`,
    `Your request for ${requested} after completing ${completed} has been reviewed. The next level remains locked.`,
    `Reason: ${request.rejectionReason || 'Please contact the assessment desk for more information.'}`,
    '',
    `Open your dashboard: ${dashboardUrl}`,
  ].join('\n')

  return { subject, html, text }
}
