import { formatDate, renderDetailTable, renderEmailLayout } from './emailLayout.js'

export function levelApprovalStudentEmail({ request, dashboardUrl }) {
  const completed = request.completedLevelName || `Level ${request.completedLevelOrder}`
  const requested = request.requestedLevelName || `Level ${request.requestedLevelOrder}`
  const subject = `${requested} access approved – Sunrise Assessment`

  const html = renderEmailLayout({
    preheader: `Your ${requested} access has been approved by the assessment team.`,
    eyebrow: 'Level progression · Approved',
    title: `${requested} is now available`,
    intro: `Hello ${request.studentName}, your completion of ${completed} has been reviewed and approved. ${requested} is now unlocked in your assessment workspace.`,
    body: renderDetailTable([
      ['Student name', request.studentName],
      ['Student ID', request.studentId || '—'],
      ['Completed level', completed],
      ['New authorised level', requested],
      ['Assessment', request.assessmentName],
      ['Score', `${request.score} / ${request.totalMarks} (${request.percentage}%)`],
      ['Approved on', formatDate(request.reviewedAt || request.updatedAt)],
    ]),
    buttonLabel: 'Open Student Dashboard',
    buttonUrl: dashboardUrl,
    footnote: 'Levels are granted manually after faculty review. Any later level remains locked until it is completed and approved.',
  })

  const text = [
    `${requested} is now available`,
    '',
    `Hello ${request.studentName},`,
    `Your completion of ${completed} has been reviewed and approved. ${requested} is now unlocked.`,
    '',
    `Student ID: ${request.studentId || '—'}`,
    `Assessment: ${request.assessmentName}`,
    `Score: ${request.score} / ${request.totalMarks} (${request.percentage}%)`,
    `Approved on: ${formatDate(request.reviewedAt || request.updatedAt)}`,
    '',
    `Open your dashboard: ${dashboardUrl}`,
  ].join('\n')

  return { subject, html, text }
}
