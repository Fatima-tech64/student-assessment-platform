import { hashPassword } from '../lib/password.js'
import { Assignment } from '../models/Assignment.js'
import { Batch } from '../models/Batch.js'
import { Course } from '../models/Course.js'
import { Institute } from '../models/Institute.js'
import { Level } from '../models/Level.js'
import { Question } from '../models/Question.js'
import { QuestionVersion } from '../models/QuestionVersion.js'
import { StudentProfile } from '../models/StudentProfile.js'
import { Subject } from '../models/Subject.js'
import { Test } from '../models/Test.js'
import { Topic } from '../models/Topic.js'
import { User } from '../models/User.js'
import { createAssignments } from './assignment.service.js'
import { createTest, publishTest } from './test.service.js'

const instituteSeed = {
  code: 'SUNRISE',
  name: 'Sunrise Institute',
  legalName: 'Sunrise Institute of Cyber Security',
  tagline: 'Learn · Hack · Defend',
  email: 'sunrisecybersec@gmail.com',
  phone: '+91 77009 65216',
  address:
    'Office No 201, 2nd Floor, Shreeji Villa, Lohar Ali Rd, near Thane Railway Station, Jambli Naka, Thane West, Maharashtra 400601',
  academicYear: '2026–27',
  timezone: 'Asia/Kolkata',
  status: 'active',
}

const userSeeds = [
  {
    email: 'priya.nair@sunrisecybersec.in',
    password: 'Sunrise@2026',
    name: 'Priya Nair',
    role: 'admin',
    title: 'Director of Training',
    initials: 'PN',
    status: 'active',
  },
  {
    email: 'aarav.mehta@student.sunrisecybersec.in',
    password: 'Sunrise@2026',
    name: 'Aarav Mehta',
    role: 'student',
    studentId: 'STU-2026-041',
    title: 'CEH v13 · Batch 04',
    course: 'CEH v13',
    batchId: 'CEH-04',
    initials: 'AM',
    status: 'active',
  },
]

const courseSeeds = [
  { code: 'CEH', name: 'CEH v13', description: 'Certified Ethical Hacker v13 · offensive security' },
  { code: 'ADCS', name: 'Advance Diploma in Cyber Security', description: 'Six-month flagship cyber security programme' },
  { code: 'WNPT', name: 'Web & Network Penetration Testing', description: 'Web, network and infrastructure pentesting' },
  { code: 'AAPI', name: 'Android & API Penetration Testing', description: 'Mobile and API security testing' },
  { code: 'NVAPT', name: 'Network VAPT', description: 'Network vulnerability assessment and penetration testing' },
  { code: 'AISEC', name: 'AI Security', description: 'Securing AI systems and models' },
  { code: 'FORENSICS', name: 'Cyber Forensics', description: 'Incident response and digital forensics' },
]

const subjectSeeds = [
  { course: 'CEH', code: 'NET-SCAN', name: 'Network Security' },
  { course: 'WNPT', code: 'WEB-OWASP', name: 'Web Application Security' },
  { course: 'WNPT', code: 'PENTEST', name: 'Penetration Testing' },
  { course: 'NVAPT', code: 'VAPT', name: 'VAPT' },
  { course: 'AAPI', code: 'API-SEC', name: 'API Security' },
  { course: 'AAPI', code: 'MOBILE-SEC', name: 'Mobile Security' },
  { course: 'ADCS', code: 'CRYPTO', name: 'Cryptography' },
  { course: 'FORENSICS', code: 'FORENSICS', name: 'Cyber Forensics' },
  { course: 'AISEC', code: 'AI-SEC', name: 'AI Security' },
]

const topicSeeds = [
  { subject: 'NET-SCAN', code: 'SCAN', name: 'Scanning & Enumeration', order: 1 },
  { subject: 'NET-SCAN', code: 'RECON', name: 'Footprinting & Reconnaissance', order: 2 },
  { subject: 'WEB-OWASP', code: 'OWASP', name: 'OWASP Top 10', order: 1 },
  { subject: 'WEB-OWASP', code: 'SQLI', name: 'SQL Injection', order: 2 },
  { subject: 'PENTEST', code: 'EXPLOIT', name: 'Exploitation', order: 1 },
  { subject: 'VAPT', code: 'ANALYSIS', name: 'Vulnerability Analysis', order: 1 },
  { subject: 'VAPT', code: 'REPORT', name: 'VAPT Reporting', order: 2 },
  { subject: 'API-SEC', code: 'AUTH', name: 'API Authentication', order: 1 },
  { subject: 'MOBILE-SEC', code: 'ANDROID', name: 'Android Pentesting', order: 1 },
  { subject: 'CRYPTO', code: 'TLS', name: 'PKI & TLS', order: 1 },
  { subject: 'FORENSICS', code: 'IR', name: 'Incident Response', order: 1 },
  { subject: 'AI-SEC', code: 'THREAT', name: 'AI Threat Modelling', order: 1 },
]

const levelSeeds = [
  { code: 'LEVEL1', name: 'Level 1', order: 1, progressionOrder: 1 },
  { code: 'LEVEL2', name: 'Level 2', order: 2, progressionOrder: 2 },
  { code: 'LEVEL3', name: 'Level 3', order: 3, progressionOrder: 3 },
  { code: 'BEGINNER', name: 'Beginner', order: 4 },
  { code: 'INTERMEDIATE', name: 'Intermediate', order: 5 },
  { code: 'ADVANCED', name: 'Advanced', order: 6 },
]

async function upsertUser(seed) {
  const { password, ...profile } = seed
  const passwordHash = await hashPassword(password)
  return User.findOneAndUpdate(
    { email: profile.email },
    {
      $set: {
        ...profile,
        passwordHash,
        passwordChangedAt: new Date(),
        failedLoginAttempts: 0,
        mfaEnabled: false,
      },
      $unset: {
        lockedUntil: 1,
        mfaSecret: 1,
        mfaEnrolledAt: 1,
      },
    },
    { new: true, upsert: true, setDefaultsOnInsert: true, runValidators: true },
  )
}

export async function seedDemoData() {
  const institute = await Institute.findOneAndUpdate(
    { code: instituteSeed.code },
    { $set: instituteSeed },
    { new: true, upsert: true, setDefaultsOnInsert: true, runValidators: true },
  )

  const users = []
  for (const seed of userSeeds) users.push(await upsertUser(seed))
  const admin = users.find((user) => user.role === 'admin')
  const student = users.find((user) => user.role === 'student')

  const courses = {}
  for (const seed of courseSeeds) {
    courses[seed.code] = await Course.findOneAndUpdate(
      { institute: institute._id, code: seed.code },
      { $set: { ...seed, institute: institute._id, status: 'active' } },
      { new: true, upsert: true, setDefaultsOnInsert: true, runValidators: true },
    )
  }

  const subjects = {}
  for (const seed of subjectSeeds) {
    subjects[seed.code] = await Subject.findOneAndUpdate(
      { course: courses[seed.course]._id, code: seed.code },
      {
        $set: {
          course: courses[seed.course]._id,
          code: seed.code,
          name: seed.name,
          status: 'active',
        },
      },
      { new: true, upsert: true, setDefaultsOnInsert: true, runValidators: true },
    )
  }

  const topics = {}
  for (const seed of topicSeeds) {
    topics[seed.code] = await Topic.findOneAndUpdate(
      { subject: subjects[seed.subject]._id, code: seed.code },
      {
        $set: {
          subject: subjects[seed.subject]._id,
          code: seed.code,
          name: seed.name,
          order: seed.order,
          status: 'active',
        },
      },
      { new: true, upsert: true, setDefaultsOnInsert: true, runValidators: true },
    )
  }

  const levels = {}
  for (const seed of levelSeeds) {
    levels[seed.code] = await Level.findOneAndUpdate(
      { institute: institute._id, code: seed.code },
      { $set: { ...seed, institute: institute._id, status: 'active' } },
      { new: true, upsert: true, setDefaultsOnInsert: true, runValidators: true },
    )
  }

  const batch = await Batch.findOneAndUpdate(
    { institute: institute._id, code: 'CEH-04' },
    {
      $set: {
        institute: institute._id,
        code: 'CEH-04',
        name: 'CEH v13 · Batch 04',
        course: courses.CEH._id,
        mentor: admin._id,
        academicYear: '2026–27',
        capacity: 32,
        schedule: 'Mon · Wed · Fri · 9:00 AM',
        status: 'active',
      },
    },
    { new: true, upsert: true, setDefaultsOnInsert: true, runValidators: true },
  )

  await StudentProfile.findOneAndUpdate(
    { user: student._id },
    {
      $set: {
        user: student._id,
        phone: '+91 98450 21148',
        guardianName: 'Rakesh Mehta',
        guardianPhone: '+91 98450 00000',
        course: courses.CEH._id,
        batch: batch._id,
        joinedAt: new Date('2026-06-12T00:00:00.000Z'),
        notes: 'Demo student profile',
      },
    },
    { new: true, upsert: true, setDefaultsOnInsert: true, runValidators: true },
  )

  const questionSeeds = [
    {
      course: 'CEH',
      subject: 'NET-SCAN',
      topic: 'SCAN',
      level: 'LEVEL2',
      type: 'single_choice',
      text: 'Which Nmap flag enables service and version detection on open ports?',
      options: ['-sS', '-sV', '-sn', '-O'],
      correct: [1],
      marks: 4,
      negativeMarks: 1,
      explanation: 'The -sV flag probes open ports to identify service names and versions.',
      tags: ['nmap', 'scanning'],
      status: 'published',
    },
    {
      course: 'CEH',
      subject: 'NET-SCAN',
      topic: 'RECON',
      level: 'LEVEL2',
      type: 'single_choice',
      text: 'Which DNS record type maps a hostname to an IPv4 address?',
      options: ['A', 'AAAA', 'MX', 'TXT'],
      correct: [0],
      marks: 4,
      negativeMarks: 1,
      explanation: 'An A record maps a domain name to an IPv4 address; AAAA maps to IPv6.',
      tags: ['dns', 'footprinting'],
      status: 'published',
    },
    {
      course: 'CEH',
      subject: 'NET-SCAN',
      topic: 'SCAN',
      level: 'BEGINNER',
      type: 'true_false',
      text: 'A TCP connect scan completes the full three-way handshake for every probed port.',
      options: ['True', 'False'],
      correct: [0],
      marks: 3,
      negativeMarks: 1,
      explanation: 'A TCP connect scan uses the operating system connect call, so the handshake completes.',
      tags: ['nmap', 'tcp'],
      status: 'published',
    },
    {
      course: 'CEH',
      subject: 'NET-SCAN',
      topic: 'SCAN',
      level: 'LEVEL2',
      type: 'single_choice',
      text: 'Which tool is commonly used to enumerate SMB shares, users and password policies on Windows hosts?',
      options: ['enum4linux', 'sqlmap', 'aircrack-ng', 'hydra'],
      correct: [0],
      marks: 4,
      negativeMarks: 1,
      explanation: 'enum4linux wraps Samba tools to enumerate SMB and NetBIOS information.',
      tags: ['smb', 'enumeration'],
      status: 'published',
    },
    {
      course: 'WNPT',
      subject: 'WEB-OWASP',
      topic: 'OWASP',
      level: 'INTERMEDIATE',
      type: 'single_choice',
      text: 'Which Burp Suite tool lets you manually edit and resend a single captured request?',
      options: ['Proxy', 'Repeater', 'Intruder', 'Decoder'],
      correct: [1],
      marks: 4,
      negativeMarks: 1,
      explanation: 'Repeater is used to modify a request and analyse the response repeatedly.',
      tags: ['burp-suite', 'owasp'],
      status: 'published',
    },
    {
      course: 'CEH',
      subject: 'NET-SCAN',
      topic: 'SCAN',
      level: 'INTERMEDIATE',
      type: 'multiple_select',
      text: 'Which of the following are valid Nmap scan techniques? Select all that apply.',
      options: ['TCP SYN scan (-sS)', 'UDP scan (-sU)', 'Ping sweep (-sn)', 'SQL injection (-sqli)', 'Version detection (-sV)'],
      correct: [0, 1, 2, 4],
      marks: 5,
      negativeMarks: 1,
      explanation: '-sS, -sU, -sn and -sV are Nmap options; SQL injection is an attack class, not a scan flag.',
      tags: ['nmap', 'enumeration'],
      status: 'published',
    },
    {
      course: 'WNPT',
      subject: 'WEB-OWASP',
      topic: 'OWASP',
      level: 'BEGINNER',
      type: 'true_false',
      text: 'A 200 OK response can still come from an endpoint that is vulnerable to injection.',
      options: ['True', 'False'],
      correct: [0],
      marks: 3,
      negativeMarks: 1,
      explanation: 'HTTP status codes describe the response, not the security of the underlying implementation.',
      tags: ['http', 'owasp'],
      status: 'published',
    },
    {
      course: 'NVAPT',
      subject: 'VAPT',
      topic: 'ANALYSIS',
      level: 'INTERMEDIATE',
      type: 'short_answer',
      text: 'Explain the difference between vulnerability scanning and penetration testing.',
      options: [],
      correct: [],
      answerText:
        'Vulnerability scanning automatically detects known weaknesses, while penetration testing manually validates and exploits them to measure real business impact.',
      marks: 4,
      negativeMarks: 0,
      explanation: 'Scanners enumerate candidates; pentesters confirm exploitability and document impact.',
      tags: ['vapt', 'methodology'],
      status: 'published',
    },
  ]

  for (const seed of questionSeeds) {
    const existing = await Question.findOne({
      institute: institute._id,
      course: courses[seed.course]._id,
      text: seed.text,
    })
    if (existing) continue

    const question = await Question.create({
      institute: institute._id,
      course: courses[seed.course]._id,
      subject: subjects[seed.subject]._id,
      topic: topics[seed.topic]._id,
      level: levels[seed.level]._id,
      type: seed.type,
      text: seed.text,
      options: seed.options,
      correct: seed.correct,
      answerText: seed.answerText || '',
      marks: seed.marks,
      negativeMarks: seed.negativeMarks,
      explanation: seed.explanation,
      tags: seed.tags,
      status: seed.status,
      version: 1,
      createdBy: admin._id,
      updatedBy: admin._id,
    })

    await QuestionVersion.create({
      question: question._id,
      version: 1,
      snapshot: {
        course: question.course,
        subject: question.subject,
        topic: question.topic,
        level: question.level,
        type: question.type,
        text: question.text,
        options: question.options,
        correct: question.correct,
        answerText: question.answerText,
        marks: question.marks,
        negativeMarks: question.negativeMarks,
        explanation: question.explanation,
        tags: question.tags,
      },
      reason: 'Demo seed',
      createdBy: admin._id,
    })
  }

  const demoQuestions = await Question.find({
    institute: institute._id,
    course: courses.CEH._id,
    status: 'published',
  })
    .sort({ createdAt: 1 })
    .limit(5)
    .lean()

  let demoTest = await Test.findOne({ institute: institute._id, title: 'CEH v13 · Recon & Scanning Diagnostic' })
  if (!demoTest) {
    const created = await createTest(
      {
        title: 'CEH v13 · Recon & Scanning Diagnostic',
        description: 'A short diagnostic covering footprinting, scanning, enumeration and OWASP fundamentals.',
        instructions:
          'Read each question carefully. Answers save automatically. Do not refresh, close the tab or leave fullscreen during the test.',
        courseId: courses.CEH._id,
        subjectId: subjects['NET-SCAN']._id,
        levelId: levels.LEVEL1._id,
        rules: {
          durationMinutes: 30,
          passPercent: 40,
          negativeMarking: true,
          shuffleQuestions: false,
          shuffleOptions: true,
          navigation: 'free',
          attemptsAllowed: 1,
          releaseResults: 'immediate',
          showLeaderboard: true,
          leaderboardRelease: 'after_window',
          fullscreenLimit: 1,
          tabLimit: 2,
          integrityAction: 'auto_submit',
          latePolicy: 'not_allowed',
          penaltyPercent: 0,
        },
        selection: { mode: 'manual', questionIds: demoQuestions.map((question) => question._id.toString()) },
      },
      admin._id,
    )
    demoTest = await Test.findById(created.id)
  }
  if (demoTest.status === 'archived') {
    demoTest.status = 'draft'
    demoTest.archivedAt = null
    await demoTest.save()
  }
  if (demoTest.status !== 'published' || !demoTest.publishedVersion) {
    await publishTest(demoTest._id, admin._id)
    demoTest = await Test.findById(demoTest._id)
  }

  const startsAt = new Date(Date.now() - 2 * 60 * 60 * 1000)
  const endsAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)
  const existingAssignment = await Assignment.findOne({ test: demoTest._id, student: student._id })
  if (!existingAssignment) {
    await createAssignments(
      {
        testId: demoTest._id,
        studentId: student._id,
        startsAt,
        endsAt,
        dueAt: endsAt,
        attemptsAllowed: 1,
      },
      admin._id,
    )
  } else {
    await Assignment.updateOne(
      { _id: existingAssignment._id },
      {
        $set: {
          startsAt,
          endsAt,
          dueAt: endsAt,
          cancelledAt: null,
          cancelReason: '',
        },
      },
    )
  }

  return { institute, users, courses, subjects, topics, levels, batch, demoTest }
}
