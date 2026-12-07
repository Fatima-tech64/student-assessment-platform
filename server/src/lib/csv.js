import { parse } from 'csv-parse/sync'

export const CSV_FORMULA_PREFIX = /^[=+\-@\t\r]/

export function parseCsv(text) {
  return parse(text, {
    bom: true,
    columns: (header) => header.map((column) => String(column).trim()),
    skip_empty_lines: true,
    trim: true,
    relax_column_count: true,
  })
}

export function csvCell(value) {
  const normalized = value === null || value === undefined ? '' : String(value)
  const safe = CSV_FORMULA_PREFIX.test(normalized) ? `'${normalized}` : normalized
  return `"${safe.replace(/"/g, '""')}"`
}

export function toCsv(headers, rows) {
  return [headers.map(csvCell).join(','), ...rows.map((row) => row.map(csvCell).join(','))].join('\r\n')
}

export function sendCsv(res, filename, csv) {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8')
  res.setHeader('Content-Disposition', `attachment; filename="${filename.replace(/"/g, '')}"`)
  res.status(200).send(`\uFEFF${csv}`)
}

export function compactObject(value) {
  return Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined))
}
