const MAX_OPTIONS = 6
const QUESTION_START = /^(?:which|what|why|how|when|where|who|true\s+or\s+false|select|choose|identify|explain|describe|define|list|state|name)\b/i

const normaliseText = (value = '') =>
  String(value)
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[–—]/g, '-')
    .replace(/[•●▪]/g, '\n')
    .replace(/\t/g, '  ')
    .split('\n')
    .map((line) => line.replace(/[ ]+$/g, '').replace(/^[ ]+/g, ''))
    .filter(Boolean)

const tokensFrom = (value) => {
  const tokens = String(value || '').toUpperCase().match(/[A-F]|\d{1,2}/g) || []
  return [...new Set(tokens)]
}

const stripInlineAnswer = (line) => {
  const match = String(line).match(
    /(?:^|\s)(?:correct\s*answer|correct\s*option|answer|ans|key)\s*[:\-]?\s*(?:option\s*)?\(?([A-F](?:\s*[,/&]\s*[A-F])*|\d{1,2}(?:\s*[,/&]\s*\d{1,2})*)\)?[.)]?\s*$/i,
  )
  if (!match) return null
  return {
    text: line.slice(0, match.index).trim(),
    tokens: tokensFrom(match[1]),
  }
}

const answerFromLine = (line) => {
  const numbered = String(line).match(
    /^\(?(\d{1,3})\)?\s*[).:\-]?\s{1,3}([A-F](?:\s*[,/&]\s*[A-F])*)\)?$/i,
  )
  if (numbered) {
    const tokens = tokensFrom(numbered[2])
    if (tokens.length) return tokens
  }
  const match = String(line).match(
    /^(?:correct\s*(?:answer|option)?|answer|ans|key)\b\s*[:\-]?\s*(?:option\s*)?\(?([A-F](?:\s*[,/&]\s*[A-F])*|\d{1,2}(?:\s*[,/&]\s*\d{1,2})*)\)?\b/i,
  )
  if (!match) return null
  const tokens = tokensFrom(match[1])
  return tokens.length ? tokens : null
}

const optionMarkerPatterns = [
  /(?:^|\s)\(?([A-Fa-f])\)?\s*[).:,]\s+/g,
  /(?:^|\s{2,})([A-Fa-f])\s*[-\u2013\u2014]\s+/g,
]

/**
 * Finds inline options such as "A) one  B) two  C) three" or
 * "A. one B. two C. three". Returns the options and the text before the
 * first option marker.
 */
const extractInlineOptions = (line) => {
  const matches = []
  for (const pattern of optionMarkerPatterns) {
    for (const match of String(line).matchAll(pattern)) {
      matches.push({
        index: match.index,
        end: match.index + match[0].length,
        letter: match[1].toUpperCase(),
      })
    }
  }
  const unique = [...new Map(matches.map((match) => [match.index, match])).values()].sort(
    (left, right) => left.index - right.index,
  )
  if (unique.length < 2) return null
  const letters = unique.map((match) => match.letter)
  if (letters[0] !== 'A') return null
  const options = unique.map((match, index) => ({
    letter: match.letter,
    text: line
      .slice(match.end, index + 1 < unique.length ? unique[index + 1].index : line.length)
      .trim(),
  }))
  const answer = stripInlineAnswer(options[options.length - 1].text)
  if (answer) {
    options[options.length - 1].text = answer.text
    return {
      options: options.filter((option) => option.text),
      textBefore: line.slice(0, unique[0].index).trim(),
      answerTokens: answer.tokens,
    }
  }
  return {
    options: options.filter((option) => option.text),
    textBefore: line.slice(0, unique[0].index).trim(),
    answerTokens: [],
  }
}

/**
 * Numbered options such as "1. Decimal" / "2) Hexadecimal" are common in
 * exported question papers. They are only accepted as options while the
 * current question has no lettered options and the numbers run in sequence
 * from 1, so a following question number is never mistaken for an option.
 */
const numericOptionFromLine = (line) => {
  const text = String(line).trim()
  let match = text.match(/^\((\d{1,2})\)\s*(.+)$/)
  if (!match) match = text.match(/^(\d{1,2})\s*[).:]\s+(.+)$/)
  if (!match) return null
  const number = Number(match[1])
  const label = match[2].trim()
  if (!Number.isInteger(number) || number < 1 || !label) return null
  return { number, text: label }
}

const numericLineLooksLikeQuestion = (number, text) => {
  if (number <= 4) return false
  return (
    text.length > 60 ||
    /\?\s*$/.test(text) ||
    QUESTION_START.test(text)
  )
}

const optionFromLine = (line) => {
  const punctuation = line.match(/^\(?([A-Fa-f])\)?\s*[).:,]\s*(.+)$/)
  if (punctuation) {
    const answer = stripInlineAnswer(punctuation[2])
    return {
      letter: punctuation[1].toUpperCase(),
      text: (answer?.text || punctuation[2]).trim(),
      answerTokens: answer?.tokens || [],
    }
  }
  const table = line.match(/^([A-Fa-f])\s{2,}(.+)$/)
  if (table) {
    const answer = stripInlineAnswer(table[2])
    return {
      letter: table[1].toUpperCase(),
      text: (answer?.text || table[2]).trim(),
      answerTokens: answer?.tokens || [],
    }
  }
  const dashed = line.match(/^\(?([A-Fa-f])\)?\s+[-\u2013\u2014]\s+(.+)$/)
  if (dashed) {
    const answer = stripInlineAnswer(dashed[2])
    return {
      letter: dashed[1].toUpperCase(),
      text: (answer?.text || dashed[2]).trim(),
      answerTokens: answer?.tokens || [],
    }
  }
  const bare = line.match(/^\(?([A-Fa-f])\)?\s+([-(\[].+)$/)
  if (bare) {
    const answer = stripInlineAnswer(bare[2])
    return {
      letter: bare[1].toUpperCase(),
      text: (answer?.text || bare[2]).trim(),
      answerTokens: answer?.tokens || [],
    }
  }
  return null
}

const questionFromLine = (line) => {
  const patterns = [
    /^(?:q(?:uestion)?\s*[.:#-]?\s*)?\(?(\d{1,3})\)?\s*[).:]\s*(.+)$/i,
    /^q(?:uestion)?\s*(\d{1,3})\s*[).:\-]?\s*(.+)$/i,
    /^\((\d{1,3})\)\s*(.+)$/,
    /^(\d{1,3})\s+-\s+(.+)$/,
    /^(\d{1,3})\s+(.+\?.*)$/,
  ]
  for (const pattern of patterns) {
    const match = line.match(pattern)
    if (!match) continue
    let body = match[2].trim()
    const inlineAnswer = stripInlineAnswer(body)
    if (inlineAnswer) body = inlineAnswer.text
    const inlineOptions = extractInlineOptions(body)
    return {
      number: match[1],
      text: (inlineOptions?.textBefore || body).trim(),
      options: inlineOptions?.options || [],
      answerTokens: inlineAnswer?.tokens?.length
        ? inlineAnswer.tokens
        : inlineOptions?.answerTokens || [],
    }
  }
  return null
}

const toCorrectIndexes = (answerTokens, options) =>
  [...new Set(
    answerTokens
      .map((token) => {
        if (/^\d+$/.test(token)) return Number(token) - 1
        return options.findIndex((option) => option.letter === token)
      })
      .filter((index) => Number.isInteger(index) && index >= 0 && index < options.length),
  )]

const parseAnswerKey = (lines) => {
  const answerKey = new Map()
  if (!lines.length) return answerKey
  const joined = lines.join(' ')
  const matches = joined.matchAll(
    /(?:^|\s)(\d{1,3})\s*[).:\-]?\s*\(?([A-F](?:\s*[,/&]\s*[A-F])*)\)?(?=\s|$)/gi,
  )
  for (const match of matches) {
    answerKey.set(match[1], [...new Set(match[2].toUpperCase().match(/[A-F]/g) || [])])
  }
  return answerKey
}

const explodeLongLines = (lines) =>
  lines.flatMap((line) => {
    if (line.length < 110) return [line]
    const markers = line.match(/(?:^|\s)(?:q(?:uestion)?\s*)?\d{1,3}\s*[).:]\s+[A-Z]/gi) || []
    if (markers.length < 2) return [line]
    return line
      .split(/\s+(?=(?:q(?:uestion)?\s*)?\d{1,3}\s*[).:]\s+[A-Z])/gi)
      .map((part) => part.trim())
      .filter(Boolean)
  })

export function parseQuestionsFromText(rawText) {
  const allLines = explodeLongLines(normaliseText(rawText))
  const answerKeyIndex = allLines.findIndex((line) =>
    /^(?:answer\s*key|answers|correct\s*answers)\s*:?\s*$/i.test(line),
  )
  const lines = answerKeyIndex >= 0 ? allLines.slice(0, answerKeyIndex) : allLines
  const answerKey = answerKeyIndex >= 0 ? parseAnswerKey(allLines.slice(answerKeyIndex + 1)) : new Map()
  const questions = []
  const seen = new Set()
  let skipped = 0
  let missingAnswers = 0
  let current = null

  const appendText = (value) => {
    if (!value) return
    if (current.options.length) {
      const last = current.options[current.options.length - 1]
      last.text = `${last.text} ${value}`.trim()
    } else {
      current.textLines.push(value)
    }
  }

  const pushCurrent = () => {
    if (!current) return
    const text = current.textLines.join(' ').trim()
    let options = current.options
      .map((option) => ({ ...option, text: String(option.text || '').trim() }))
      .filter((option) => option.text)
      .slice(0, MAX_OPTIONS)

    if (!options.length && current.tailLines.length >= 2 && current.tailLines.length <= MAX_OPTIONS) {
      const candidates = current.tailLines.filter((line) => line.length <= 220)
      if (candidates.length >= 2) {
        options = candidates.map((line, index) => ({
          letter: String.fromCharCode(65 + index),
          text: line,
        }))
        current.tailLines = []
      }
    }

    if (text.length < 8 || options.length < 2) {
      skipped += 1
      current = null
      return
    }

    const uniqueOptions = [...new Map(options.map((option) => [option.letter, option])).values()]
    const answerTokens = current.answerTokens.length
      ? current.answerTokens
      : answerKey.get(String(current.number)) || []
    const correct = toCorrectIndexes(answerTokens, uniqueOptions)
    const hasAnswer = correct.length > 0
    if (!hasAnswer) missingAnswers += 1
    const trueFalse =
      uniqueOptions.length === 2 &&
      uniqueOptions.every((option) => /^(true|false)$/i.test(option.text.replace(/[.\s]/g, '')))
    const signature = text.toLowerCase().replace(/\s+/g, ' ')
    if (seen.has(signature)) {
      current = null
      return
    }
    seen.add(signature)
    questions.push({
      number: current.number,
      text,
      options: uniqueOptions.map((option) => option.text),
      optionLetters: uniqueOptions.map((option) => option.letter),
      correct: hasAnswer ? correct : [0],
      hasAnswer,
      needsReview: !hasAnswer,
      type: trueFalse ? 'True / false' : correct.length > 1 ? 'Multiple select' : 'Single choice',
      answerLetters: answerTokens,
    })
    current = null
  }

  for (const line of lines) {
    if (current) {
      const answerTokens = answerFromLine(line)
      if (answerTokens) {
        current.answerTokens = answerTokens
        continue
      }

      // Numbered options ("1. ...", "2) ...") must be consumed before the
      // question-number matcher, which would otherwise treat every option as
      // the start of a new question.
      const numericOption = numericOptionFromLine(line)
      if (
        numericOption &&
        (!current.options.length || current.numericOptions) &&
        numericOption.number === (current.nextOptionNumber || 1) &&
        !numericLineLooksLikeQuestion(numericOption.number, numericOption.text)
      ) {
        current.options.push({
          letter: String.fromCharCode(65 + current.options.length),
          text: numericOption.text,
        })
        current.numericOptions = true
        current.nextOptionNumber = numericOption.number + 1
        continue
      }
    }

    const parsedQuestion = questionFromLine(line)
    if (parsedQuestion) {
      if (current) pushCurrent()
      current = {
        number: parsedQuestion.number,
        textLines: [parsedQuestion.text],
        options: parsedQuestion.options,
        answerTokens: parsedQuestion.answerTokens,
        tailLines: [],
      }
      continue
    }

    if (!current) {
      const inline = extractInlineOptions(line)
      if (inline && inline.textBefore.length >= 8) {
        current = {
          number: '',
          textLines: [inline.textBefore],
          options: inline.options,
          answerTokens: inline.answerTokens,
          tailLines: [],
        }
        continue
      }
      if (/\?\s*$/.test(line) || (QUESTION_START.test(line) && line.length >= 12)) {
        current = { number: '', textLines: [line], options: [], answerTokens: [], tailLines: [] }
      }
      continue
    }

    const answerTokens = answerFromLine(line)
    if (answerTokens) {
      current.answerTokens = answerTokens
      continue
    }

    const option = optionFromLine(line)
    if (option) {
      current.options.push({ letter: option.letter, text: option.text })
      if (option.answerTokens.length) current.answerTokens = option.answerTokens
      continue
    }

    const inline = extractInlineOptions(line)
    if (inline) {
      if (!current.options.length) {
        if (inline.textBefore) current.textLines.push(inline.textBefore)
        current.options.push(...inline.options)
      } else {
        appendText(line)
      }
      if (inline.answerTokens.length) current.answerTokens = inline.answerTokens
      continue
    }

    const inlineAnswer = stripInlineAnswer(line)
    if (inlineAnswer) {
      if (inlineAnswer.text) appendText(inlineAnswer.text)
      current.answerTokens = inlineAnswer.tokens
      continue
    }

    if (current.options.length) {
      appendText(line)
    } else if (current.textLines.join(' ').trim().endsWith('?') || current.tailLines.length) {
      current.tailLines.push(line)
    } else {
      current.textLines.push(line)
    }
  }

  pushCurrent()

  return {
    questions,
    skipped,
    missingAnswers,
    warnings: [
      skipped ? `${skipped} block${skipped === 1 ? '' : 's'} could not be read as a question with at least two options.` : '',
      missingAnswers ? `${missingAnswers} question${missingAnswers === 1 ? '' : 's'} had no answer key; option A was used as a placeholder and the question was saved as Draft.` : '',
    ].filter(Boolean),
  }
}

async function extractPdfText(file, onProgress) {
  onProgress?.('Opening PDF...')
  const pdfjs = await import('pdfjs-dist')
  const workerModule = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = workerModule.default
  const data = new Uint8Array(await file.arrayBuffer())
  const document = await pdfjs.getDocument({ data }).promise
  let ocrWorker = null
  const pageTexts = []

  const readPageWithOcr = async (page) => {
    const viewport = page.getViewport({ scale: 2 })
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(viewport.width))
    canvas.height = Math.max(1, Math.round(viewport.height))
    const context = canvas.getContext('2d')
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    await page.render({ canvasContext: context, viewport, canvas }).promise
    if (!ocrWorker) ocrWorker = await createOcrWorker(onProgress)
    return recognizeImage(ocrWorker, canvas, 6, onProgress)
  }

  try {
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      onProgress?.(`Reading page ${pageNumber} of ${document.numPages}...`)
      const page = await document.getPage(pageNumber)
      const content = await page.getTextContent()
      const rows = new Map()
      content.items.forEach((item) => {
        if (!item.str) return
        const y = Math.round(item.transform[5])
        if (!rows.has(y)) rows.set(y, [])
        rows.get(y).push(item)
      })
      let pageText = [...rows.entries()]
        .sort((left, right) => right[0] - left[0])
        .map(([, items]) =>
          items
            .sort((left, right) => left.transform[4] - right.transform[4])
            .map((item) => item.str)
            .join(' '),
        )
        .join('\n')

      // Scanned PDFs have no embedded text. Render the page and OCR it.
      if (pageText.trim().length < 40) {
        onProgress?.(`Page ${pageNumber} looks scanned; running OCR...`)
        const ocrText = await readPageWithOcr(page).catch(() => '')
        if (ocrText.length > pageText.length) pageText = ocrText
      }

      pageTexts.push(pageText)
      page.cleanup?.()
    }

    // Some PDFs export their text in a reading order the parser cannot use
    // (columns, text boxes, tables). Re-read the pages with OCR and keep
    // whichever version yields more questions.
    let text = pageTexts.join('\n')
    if (!parseQuestionsFromText(text).questions.length) {
      onProgress?.('No questions found in the PDF text layer; running OCR...')
      const ocrPages = []
      const pageLimit = Math.min(document.numPages, 6)
      for (let pageNumber = 1; pageNumber <= pageLimit; pageNumber += 1) {
        onProgress?.(`OCR page ${pageNumber} of ${pageLimit}...`)
        const page = await document.getPage(pageNumber)
        const ocrText = await readPageWithOcr(page).catch(() => '')
        if (ocrText) ocrPages.push(ocrText)
        page.cleanup?.()
      }
      if (ocrPages.length) text = bestOcrText([text, ocrPages.join('\n')])
    }
    return text
  } finally {
    if (ocrWorker) await ocrWorker.terminate()
  }
}

const decodeHtmlEntities = (value = '') =>
  value
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")

const htmlToText = (html = '') =>
  decodeHtmlEntities(
    String(html)
      .replace(/<\/(?:p|div|tr|li|h[1-6]|table|blockquote)>/gi, '\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/t[dh]>/gi, '  ')
      .replace(/<[^>]+>/g, ' '),
  )
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n')

async function extractDocxText(file, onProgress) {
  onProgress?.('Reading Word document...')
  const mammothModule = await import('mammoth/mammoth.browser.js')
  const mammoth = mammothModule.default || mammothModule
  const arrayBuffer = await file.arrayBuffer()
  const result = await mammoth.extractRawText({ arrayBuffer })
  const raw = result.value || ''
  // Tables and text boxes lose their line structure in raw text. Convert the
  // document to HTML as well and keep the version the parser understands.
  let tableAware = ''
  try {
    const converted = await mammoth.convertToHtml({ arrayBuffer })
    tableAware = htmlToText(converted.value || '')
  } catch {
    tableAware = ''
  }
  return bestOcrText([raw, tableAware]) || raw
}

const clampByte = (value) => Math.max(0, Math.min(255, Math.round(value)))

/**
 * Produces a high-contrast, correctly oriented canvas image for OCR. Dark
 * backgrounds are inverted so the text becomes dark on white.
 */
async function enhanceImage(file) {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(2.4, Math.max(1.2, 1800 / Math.max(1, bitmap.width)))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const context = canvas.getContext('2d', { willReadFrequently: true })
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close?.()

  const image = context.getImageData(0, 0, canvas.width, canvas.height)
  const pixels = image.data
  let total = 0
  for (let index = 0; index < pixels.length; index += 4) {
    const gray = pixels[index] * 0.299 + pixels[index + 1] * 0.587 + pixels[index + 2] * 0.114
    total += gray
  }
  const average = total / Math.max(1, pixels.length / 4)
  const invert = average < 105
  for (let index = 0; index < pixels.length; index += 4) {
    let gray = pixels[index] * 0.299 + pixels[index + 1] * 0.587 + pixels[index + 2] * 0.114
    gray = (gray - 128) * 1.45 + 132
    if (invert) gray = 255 - gray
    const value = clampByte(gray)
    pixels[index] = value
    pixels[index + 1] = value
    pixels[index + 2] = value
    pixels[index + 3] = 255
  }
  context.putImageData(image, 0, 0)
  return canvas.toDataURL('image/png')
}

async function recognizeImage(worker, input, psm, onProgress) {
  try {
    await worker.setParameters({
      tessedit_pageseg_mode: String(psm),
      preserve_interword_spaces: '1',
    })
  } catch {
    /* Older Tesseract builds may not expose setParameters; defaults still work. */
  }
  const result = await worker.recognize(input, {}, { text: true })
  onProgress?.(`Reading image... ${Math.round((result?.data?.confidence || 0))}% confidence`)
  return result?.data?.text || ''
}

const bestOcrText = (texts) => {
  const scored = texts
    .map((text) => ({ text, count: parseQuestionsFromText(text).questions.length }))
    .sort((left, right) => right.count - left.count || right.text.length - left.text.length)
  return scored[0]?.text || ''
}

async function createOcrWorker(onProgress) {
  const { createWorker } = await import('tesseract.js')
  return createWorker('eng', 1, {
    logger: (message) => {
      if (message.status === 'recognizing text') {
        onProgress?.(`Reading image... ${Math.round((message.progress || 0) * 100)}%`)
      } else if (message.status) {
        onProgress?.(`${message.status}...`)
      }
    },
  })
}

async function extractImageText(file, onProgress) {
  onProgress?.('Starting OCR engine...')
  const worker = await createOcrWorker(onProgress)
  try {
    onProgress?.('Enhancing image for OCR...')
    const enhanced = await enhanceImage(file).catch(() => file)
    const first = await recognizeImage(worker, enhanced, 6, onProgress)
    if (parseQuestionsFromText(first).questions.length) return first

    onProgress?.('Trying the original image...')
    const original = await recognizeImage(worker, file, 3, onProgress)
    const second = await recognizeImage(worker, enhanced, 3, onProgress).catch(() => '')
    onProgress?.('Trying a single-column layout...')
    const singleColumn = await recognizeImage(worker, file, 4, onProgress).catch(() => '')
    const sparse = await recognizeImage(worker, enhanced, 11, onProgress).catch(() => '')
    return bestOcrText([first, original, second, singleColumn, sparse])
  } finally {
    await worker.terminate()
  }
}

export async function extractDocumentText(file, onProgress) {
  const name = String(file?.name || '').toLowerCase()
  const type = String(file?.type || '').toLowerCase()
  if (!file) throw new Error('Choose a file to import.')
  if (file.size > 12 * 1024 * 1024) throw new Error('Files must be 12 MB or smaller.')
  if (name.endsWith('.pdf') || type === 'application/pdf') return extractPdfText(file, onProgress)
  if (name.endsWith('.docx')) return extractDocxText(file, onProgress)
  if (type.startsWith('image/')) return extractImageText(file, onProgress)
  if (name.endsWith('.txt')) return file.text()
  throw new Error('Upload a PDF, DOCX or image file.')
}
