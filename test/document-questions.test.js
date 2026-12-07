import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { parseQuestionsFromText } from '../src/lib/documentQuestions.js'

describe('document question parser', () => {
  it('reads numbered questions with lettered options and answer lines', () => {
    const result = parseQuestionsFromText(`
      1. Which Nmap flag performs a TCP SYN scan?
      A) -sS
      B) -sV
      C) -sn
      D) -O
      Answer: A

      2. Which DNS record maps a hostname to IPv4?
      A) A
      B) AAAA
      C) MX
      D) TXT
      Correct answer: A
    `)
    assert.equal(result.questions.length, 2)
    assert.deepEqual(result.questions[0].options, ['-sS', '-sV', '-sn', '-O'])
    assert.deepEqual(result.questions[0].correct, [0])
    assert.equal(result.questions[0].type, 'Single choice')
  })

  it('reads questions and options that OCR has joined onto one line', () => {
    const result = parseQuestionsFromText(
      '1. Which Nmap flag performs a TCP SYN scan? A) -sS B) -sV C) -sn D) -O Answer: A 2. Which DNS record maps a hostname to IPv4? A) A B) AAAA C) MX D) TXT Answer: A',
    )
    assert.equal(result.questions.length, 2)
    assert.deepEqual(result.questions[0].options, ['-sS', '-sV', '-sn', '-O'])
    assert.deepEqual(result.questions[1].correct, [0])
  })

  it('reads table-style options and an answer key at the end', () => {
    const result = parseQuestionsFromText(`
      1. Which Nmap flag performs a TCP SYN scan?
      A  -sS
      B  -sV
      C  -sn
      D  -O
      2. Which DNS record maps a hostname to IPv4?
      A  A
      B  AAAA
      C  MX
      D  TXT

      Answer Key
      1. A
      2. A
    `)
    assert.equal(result.questions.length, 2)
    assert.deepEqual(result.questions[0].options, ['-sS', '-sV', '-sn', '-O'])
    assert.deepEqual(result.questions[0].correct, [0])
    assert.deepEqual(result.questions[1].correct, [0])
  })

  it('reads unlabelled options after a question stem', () => {
    const result = parseQuestionsFromText(`
      Which Nmap scan completes a full TCP handshake?
      -sS
      -sT
      -sn
      -O
      Answer: B
    `)
    assert.equal(result.questions.length, 1)
    assert.deepEqual(result.questions[0].options, ['-sS', '-sT', '-sn', '-O'])
    assert.deepEqual(result.questions[0].correct, [1])
  })

  it('reads numbered questions without punctuation between the number and text', () => {
    const result = parseQuestionsFromText(`
      1 Which tool enumerates SMB shares on Windows?
      A) enum4linux
      B) sqlmap
      C) hydra
      D) nmap
      Answer: A
    `)
    assert.equal(result.questions.length, 1)
    assert.equal(result.questions[0].text, 'Which tool enumerates SMB shares on Windows?')
    assert.deepEqual(result.questions[0].correct, [0])
  })

  it('reads Q-prefixed questions with numbered options and answer lines from OCR', () => {
    const result = parseQuestionsFromText(`
      Correct Answer : 4

      Q28. Computer uses the ___ number system to store data & perform calculations
      1. Decimal
      2. Hexadecimal
      3. Octal
      4. Binary

      Correct Answer : 4

      Q29. Arithmetic operations are ___
      1. Addition (+)
      2. Subtraction ()
      3. Multiplication (x)
      4. All of the above

      Correct Answer : 4

      Q30. With which tools any part of documents can be seen on the screen?
      1. Editing
      2. Searching
      3. Pasting
      4. Scrolling

      Correct Answer : 4

      Q31. What is a relational database?
      1. Attributes
      2. tables
      3. records
      4. fields

      Correct Answer : 2

      Q32. A__is the unique name that you give to a file of information.
      1. Device letter
      2. Folder
      3. Filename
    `)
    assert.equal(result.questions.length, 5)
    assert.equal(result.questions[0].text, 'Computer uses the ___ number system to store data & perform calculations')
    assert.deepEqual(result.questions[0].options, ['Decimal', 'Hexadecimal', 'Octal', 'Binary'])
    assert.deepEqual(result.questions[0].correct, [3])
    assert.deepEqual(result.questions[3].correct, [1])
    assert.equal(result.questions[4].options.length, 3)
    assert.equal(result.questions[4].hasAnswer, false)
  })

  it('keeps option numbering from consuming the next numbered question', () => {
    const result = parseQuestionsFromText(`
      4. What is the fourth question?
      1. Alpha
      2. Beta
      3. Gamma
      4. Delta
      Correct Answer : 2

      5. What is the fifth question?
      1. One
      2. Two
      3. Three
      4. Four
      Correct Answer : 4
    `)
    assert.equal(result.questions.length, 2)
    assert.equal(result.questions[0].options.length, 4)
    assert.equal(result.questions[1].text, 'What is the fifth question?')
    assert.deepEqual(result.questions[1].correct, [3])
  })

  it('marks questions without an answer key as requiring review', () => {
    const result = parseQuestionsFromText(`
      1. Which DNS record maps a hostname to IPv4?
      A) A
      B) AAAA
      C) MX
      D) TXT
    `)
    assert.equal(result.questions.length, 1)
    assert.equal(result.questions[0].hasAnswer, false)
    assert.equal(result.questions[0].needsReview, true)
  })
})
