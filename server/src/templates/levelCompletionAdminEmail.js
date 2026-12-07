import { formatDate, renderDetailTable, renderEmailLayout } from './emailLayout.js'

export function levelCompletionAdminEmail({ request, reviewUrl }) {
  const completed = request.completedLevelName || `Level ${request.completedLevelOrder}`
  const requested = request.requestedLevelName || `Level ${request.requestedLevelOrder}`
  const subject = `Level ${request.completedLevelOrder} Completed – Level ${request.requestedLevelOrder} Access Approval Required`

  const html = renderEmailLayout({
    preheader: `${request.studentName} completed ${completed}. Review the request to unlock ${requested}.`,
    eyebrow: 'Level progression · Action required',
    title: `${completed} completed — review ${requested} access`,
    intro: `${request.studentName} has met the completion criteria for ${completed}. The next level remains locked until an administrator reviews and approves this request.`,
    body: renderDetailTable([
      ['Student name', request.studentName],
      ['Student ID', request.studentId || '—'],
      ['Student email', request.studentEmail],
      ['Completed level', completed],
      ['Assessment', request.assessmentName],
      ['Score', `${request.score} / ${request.totalMarks} (${request.percentage}%)`],
      ['Completion date', formatDate(request.completionDate)],
      ['Next level requested', requested],
      ['Current approval status', request.status],
    ]),
    buttonLabel: 'Review Student Request',
    buttonUrl: reviewUrl,
    footnote: 'Approving this request will update the student’s authorised level. The next level is never unlocked automatically.',
  })

  const text = [
    `${completed} completed — ${requested} access approval required`,
    '',
    `Student name: ${request.studentName}`,
    `Student ID: ${request.studentId || '—'}`,
    `Student email: ${request.studentEmail}`,
    `Completed level: ${completed}`,
    `Assessment: ${request.assessmentName}`,
    `Score: ${request.score} / ${request.totalMarks} (${request.percentage}%)`,
    `Completion date: ${formatDate(request.completionDate)}`,
    `Next level requested: ${requested}`,
    `Current approval status: ${request.status}`,
    '',
    `Review the request: ${reviewUrl}`,
    '',
    'The next level is never unlocked automatically.',
  ].join('\n')

  return { subject, html, text }
}
