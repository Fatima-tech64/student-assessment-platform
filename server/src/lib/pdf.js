const PAGE_WIDTH = 595.28
const PAGE_HEIGHT = 841.89
const MARGIN = 48
const BOTTOM = 58

const escapePdfText = (value) =>
  String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/[^\x20-\x7E]/g, '?')

function wrapText(text, maxChars = 96) {
  const source = String(text ?? '')
  if (!source) return ['']
  const words = source.split(/\s+/)
  const lines = []
  let current = ''
  for (const word of words) {
    if (!current) {
      current = word.length > maxChars ? word.slice(0, maxChars) : word
      if (word.length > maxChars) lines.push(current), (current = word.slice(maxChars))
    } else if (`${current} ${word}`.length <= maxChars) {
      current = `${current} ${word}`
    } else {
      lines.push(current)
      current = word.length > maxChars ? word.slice(0, maxChars) : word
      if (word.length > maxChars) lines.push(current), (current = word.slice(maxChars))
    }
  }
  if (current) lines.push(current)
  return lines.length ? lines : ['']
}

function buildPageContent(lines, { pageNumber, totalPages, reference, generatedAt, firstPage }) {
  const commands = []
  let y = PAGE_HEIGHT - MARGIN

  if (firstPage) {
    commands.push('q', '0.06 0.13 0.25 rg', `0 ${PAGE_HEIGHT - 72} ${PAGE_WIDTH} 72 re f`, 'Q')
    commands.push('BT', '/F2 20 Tf', '1 1 1 rg', `${MARGIN} ${PAGE_HEIGHT - 38} Td`, '(Sunrise CyberSec Assessment) Tj', 'ET')
    commands.push('BT', '/F1 9 Tf', '0.78 0.86 0.72 rg', `${MARGIN} ${PAGE_HEIGHT - 55} Td`, '(Assessment report) Tj', 'ET')
    y = PAGE_HEIGHT - 100
  }

  for (const line of lines) {
    if (y < BOTTOM) break
    const font = line.bold ? '/F2' : line.mono ? '/F3' : '/F1'
    const size = line.size || 9.5
    const color = line.color || '0.16 0.20 0.24'
    commands.push('BT', `${font} ${size} Tf`, `${color} rg`, `${MARGIN} ${y} Td`, `(${escapePdfText(line.text)}) Tj`, 'ET')
    y -= line.gap || Math.max(12, size + 4)
  }

  commands.push('q', '0.86 0.88 0.90 RG', `0.5 w`, `${MARGIN} 42 m ${PAGE_WIDTH - MARGIN} 42 l S`, 'Q')
  commands.push(
    'BT',
    '/F1 7.5 Tf',
    '0.45 0.49 0.53 rg',
    `${MARGIN} 30 Td`,
    `(${escapePdfText(`${reference} · Generated ${generatedAt} · Page ${pageNumber} of ${totalPages}`)}) Tj`,
    'ET',
  )
  return commands.join('\n')
}

export function createPdf({ title, subtitle = '', meta = [], sections = [], reference, generatedAt }) {
  const lines = []
  lines.push({ text: title, bold: true, size: 17, color: '0.06 0.13 0.25', gap: 24 })
  if (subtitle) lines.push({ text: subtitle, size: 10, color: '0.35 0.39 0.43', gap: 18 })
  for (const item of meta) lines.push({ text: item, size: 9, color: '0.30 0.34 0.38', gap: 13 })
  lines.push({ text: '', size: 6, gap: 10 })

  for (const section of sections) {
    if (section.heading) {
      lines.push({ text: section.heading, bold: true, size: 11.5, color: '0.06 0.13 0.25', gap: 19 })
    }
    for (const entry of section.lines || []) {
      for (const wrapped of wrapText(entry)) {
        lines.push({ text: wrapped, size: 9.3, gap: 13 })
      }
    }
    lines.push({ text: '', size: 4, gap: 8 })
  }

  const pages = []
  let current = []
  let y = PAGE_HEIGHT - (MARGIN + 52)
  for (const line of lines) {
    const height = line.gap || 13
    if (y - height < BOTTOM && current.length) {
      pages.push(current)
      current = []
      y = PAGE_HEIGHT - MARGIN
    }
    current.push(line)
    y -= height
  }
  if (current.length) pages.push(current)
  if (!pages.length) pages.push([{ text: 'No data matched the selected filters.', size: 10 }])

  const pageCount = pages.length
  const objects = []
  const pageObjectStart = 5
  const contentObjectStart = pageObjectStart + pageCount
  const pageObjectNumbers = pages.map((_, index) => pageObjectStart + index)
  const contentObjectNumbers = pages.map((_, index) => contentObjectStart + index)

  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>'
  objects[2] = `<< /Type /Pages /Kids [${pageObjectNumbers.map((number) => `${number} 0 R`).join(' ')}] /Count ${pageCount} >>`
  objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'
  objects[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>'
  objects[6 + pageCount] = '<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>'

  pages.forEach((pageLines, index) => {
    const content = buildPageContent(pageLines, {
      pageNumber: index + 1,
      totalPages: pageCount,
      reference,
      generatedAt,
      firstPage: index === 0,
    })
    const contentNumber = contentObjectNumbers[index]
    objects[contentNumber] = `<< /Length ${Buffer.byteLength(content, 'latin1')} >>\nstream\n${content}\nendstream`
    objects[pageObjectNumbers[index]] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] ` +
      `/Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 ${6 + pageCount} 0 R >> >> /Contents ${contentNumber} 0 R >>`
  })

  const maxObject = 6 + pageCount
  let body = '%PDF-1.4\n'
  const offsets = []
  for (let index = 1; index <= maxObject; index += 1) {
    offsets[index] = Buffer.byteLength(body, 'latin1')
    body += `${index} 0 obj\n${objects[index] || '<< >>'}\nendobj\n`
  }
  const xrefOffset = Buffer.byteLength(body, 'latin1')
  body += `xref\n0 ${maxObject + 1}\n0000000000 65535 f \n`
  for (let index = 1; index <= maxObject; index += 1) {
    body += `${String(offsets[index]).padStart(10, '0')} 00000 n \n`
  }
  body += `trailer\n<< /Size ${maxObject + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  return Buffer.from(body, 'latin1')
}
