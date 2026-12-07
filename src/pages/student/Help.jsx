import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  Clock3,
  FileText,
  GraduationCap,
  LifeBuoy,
  Mail,
  MonitorCheck,
  Phone,
  Search,
  ShieldCheck,
  Wifi,
} from 'lucide-react'
import { useApp } from '../../context/AppContext'

const topics = [
  {
    id: 'getting-ready',
    label: 'Getting ready',
    icon: CalendarDays,
    blurb: 'Find what is due, check your device and arrive calm.',
    tone: 'lime',
  },
  {
    id: 'exam-day',
    label: 'During an attempt',
    icon: MonitorCheck,
    blurb: 'Timers, autosave, connection drops and submitting.',
    tone: 'blue',
  },
  {
    id: 'results',
    label: 'Results & scores',
    icon: BarChart3,
    blurb: 'Release dates, scoring, ranks and answer review.',
    tone: 'purple',
  },
  {
    id: 'integrity',
    label: 'Integrity & fairness',
    icon: ShieldCheck,
    blurb: 'What is recorded, who reviews it and how to ask.',
    tone: 'amber',
  },
  {
    id: 'technical',
    label: 'Technical help',
    icon: Wifi,
    blurb: 'Browsers, accessibility, lost connections and support.',
    tone: 'green',
  },
]

const faqs = [
  {
    topic: 'getting-ready',
    question: 'How do I know which assessment is next?',
    answer:
      'Your dashboard shows the assessment queue in date order. Anything in progress appears first, followed by upcoming papers. Each card shows the subject, duration, marks, question count and deadline. You can also filter the queue by In progress or Upcoming.',
  },
  {
    topic: 'getting-ready',
    question: 'What should I check before I start?',
    answer:
      'Use a laptop or desktop with a stable connection, keep the attempt tab open, and close unnecessary apps. Check that your name and student ID are correct on the instructions page. If you use headphones, test them before the timer starts.',
  },
  {
    topic: 'getting-ready',
    question: 'Can I take an assessment on my phone?',
    answer:
      'The portal is responsive, but timed assessments are designed for a larger screen. A laptop or desktop gives you more room for the question, the palette and the timer. If a phone is your only option, contact the assessment desk before the test so we can note it.',
  },
  {
    topic: 'exam-day',
    question: 'How does the timer work?',
    answer:
      'The timer starts when you confirm the instructions and begin the attempt. It runs continuously, so refreshing the page or reconnecting does not add time. When the clock reaches zero, the attempt submits automatically with the answers already saved.',
  },
  {
    topic: 'exam-day',
    question: 'What happens if my internet drops?',
    answer:
      'Keep the tab open and reconnect as soon as possible. Answers save automatically when you change a question or move between questions. If you cannot reconnect, call the assessment desk immediately and share your student ID and the test name. Faculty can verify the attempt and approve a recovery path.',
  },
  {
    topic: 'exam-day',
    question: 'Can I take a break or leave the tab?',
    answer:
      'The timer keeps running during a break, and leaving the assessment window is recorded as a focus signal. If you need to step away for an approved reason, speak to the invigilator or assessment desk first so the context is known.',
  },
  {
    topic: 'exam-day',
    question: 'How do I submit my attempt?',
    answer:
      'Use Review & submit at the end of the paper. The confirmation panel shows answered and unanswered questions before you submit. You can keep working until you confirm. Once submitted, answers cannot be changed.',
  },
  {
    topic: 'results',
    question: 'When are results released?',
    answer:
      'Results appear only after faculty release them. You will see them under My results and on your dashboard. Written answers may take longer if they need manual review. A pending label means the result is still being checked, not lost.',
  },
  {
    topic: 'results',
    question: 'How is my score calculated?',
    answer:
      'Objective questions are scored automatically against the frozen paper. Written answers enter a manual review queue. Negative marking applies only where the assessment rules allow it. The result page shows your score, percentage, rank and a topic-level breakdown.',
  },
  {
    topic: 'results',
    question: 'Can I review the answers after release?',
    answer:
      'If faculty enable review, the result page shows which questions were correct or incorrect and the topic for each one. Answer keys remain hidden until the release policy allows review. If review is not enabled, ask your faculty for a feedback session.',
  },
  {
    topic: 'integrity',
    question: 'What does the assessment record?',
    answer:
      'The attempt may record focus signals such as leaving the assessment window, exiting fullscreen or trying to paste content. These are stored with a timestamp as context for review. They are not treated as automatic proof of misconduct.',
  },
  {
    topic: 'integrity',
    question: 'Will one tab switch fail my assessment?',
    answer:
      'A single signal does not automatically fail an attempt. Faculty review the pattern and context before making a decision. If you switched tabs for a genuine reason, tell the assessment desk or your faculty as soon as possible.',
  },
  {
    topic: 'integrity',
    question: 'Who reviews integrity signals?',
    answer:
      'A faculty reviewer looks at the attempt, the signal timeline and any explanation you provide. The review outcome is recorded. You can ask your faculty or the assessment desk for the review status of your attempt.',
  },
  {
    topic: 'technical',
    question: 'Which browsers are supported?',
    answer:
      'Use a current version of Chrome, Edge, Firefox or Safari. Keep the browser updated and allow fullscreen when the attempt asks for focus mode. Avoid private browsing because saved answers and session recovery may not work correctly.',
  },
  {
    topic: 'technical',
    question: 'What if I need an accessibility accommodation?',
    answer:
      'Contact the assessment desk before the test with the accommodation you need, such as extra time, a larger text view or a separate room. Approved accommodations are applied to the assignment, not requested during the timer.',
  },
  {
    topic: 'technical',
    question: 'Who do I contact if something goes wrong?',
    answer:
      'For a live attempt, call the assessment desk on +91 77009 65216. For non-urgent questions, email sunrisecybersec@gmail.com with your student ID, the test name and a short description. Include a screenshot if it is safe to do so.',
  },
]

const toneIcon = {
  lime: CalendarDays,
  blue: MonitorCheck,
  purple: BarChart3,
  amber: ShieldCheck,
  green: Wifi,
}

export default function StudentHelp() {
  const { session } = useApp()
  const location = useLocation()
  const [query, setQuery] = useState('')
  const [activeTopic, setActiveTopic] = useState('all')
  const firstName = (session?.name || 'Aarav').split(' ')[0]
  const requestedTopic = location.state?.topic

  useEffect(() => {
    if (!requestedTopic) return
    setActiveTopic(requestedTopic)
    const timer = window.setTimeout(() => {
      document.getElementById(`help-${requestedTopic}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 120)
    return () => window.clearTimeout(timer)
  }, [requestedTopic])

  useEffect(() => {
    const openForPrint = () => {
      document.querySelectorAll('.help-faq').forEach((item) => {
        if (!item.open) {
          item.dataset.printOpened = 'true'
          item.open = true
        }
      })
    }
    const restoreAfterPrint = () => {
      document.querySelectorAll('.help-faq[data-print-opened="true"]').forEach((item) => {
        item.open = false
        delete item.dataset.printOpened
      })
    }
    window.addEventListener('beforeprint', openForPrint)
    window.addEventListener('afterprint', restoreAfterPrint)
    return () => {
      window.removeEventListener('beforeprint', openForPrint)
      window.removeEventListener('afterprint', restoreAfterPrint)
    }
  }, [])

  const filteredFaqs = useMemo(() => {
    const term = query.trim().toLowerCase()
    return faqs.filter((item) => {
      const topicMatch = activeTopic === 'all' || item.topic === activeTopic
      const termMatch = !term || `${item.question} ${item.answer}`.toLowerCase().includes(term)
      return topicMatch && termMatch
    })
  }, [activeTopic, query])

  const chooseTopic = (id) => {
    setActiveTopic(id)
    setQuery('')
    document.getElementById('help-faqs')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const printGuide = () => {
    const closed = [...document.querySelectorAll('.help-faq')].filter((item) => !item.open)
    closed.forEach((item) => {
      item.open = true
    })
    const restore = () => {
      closed.forEach((item) => {
        item.open = false
      })
      window.removeEventListener('afterprint', restore)
    }
    window.addEventListener('afterprint', restore)
    window.print()
  }

  return (
    <div className="student-page help-page">
      <section className="help-hero">
        <div className="help-hero__copy">
          <span className="eyebrow"><LifeBuoy size={12} /> Student support</span>
          <h1>How can we help, {firstName}?</h1>
          <p>Clear answers for before, during and after an assessment.</p>
        </div>
        <label className="help-search">
          <Search size={16} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search timers, results, integrity…"
            aria-label="Search help topics"
          />
          {query && (
            <button type="button" onClick={() => setQuery('')} aria-label="Clear search">
              Clear
            </button>
          )}
        </label>
      </section>

      <section className="help-topics" aria-label="Help topics">
        {topics.map((topic) => {
          const Icon = toneIcon[topic.tone] || CircleHelp
          return (
            <button
              type="button"
              key={topic.id}
              className={`help-topic help-topic--${topic.tone} ${activeTopic === topic.id ? 'is-active' : ''}`}
              onClick={() => chooseTopic(topic.id)}
            >
              <span className="help-topic__icon"><Icon size={17} /></span>
              <strong>{topic.label}</strong>
              <p>{topic.blurb}</p>
              <span className="help-topic__arrow"><ArrowRight size={13} /></span>
            </button>
          )
        })}
      </section>

      <div className="help-layout" id="help-faqs">
        <section className="help-faq-panel">
          <div className="help-faq-panel__head">
            <div>
              <span className="eyebrow">Quick answers</span>
              <h2>{activeTopic === 'all' ? 'Frequently asked questions' : topics.find((item) => item.id === activeTopic)?.label}</h2>
              <p>{filteredFaqs.length} article{filteredFaqs.length === 1 ? '' : 's'} · updated for the 2026–27 session</p>
            </div>
            {activeTopic !== 'all' && (
              <button type="button" className="help-reset" onClick={() => setActiveTopic('all')}>
                Show all topics
              </button>
            )}
          </div>

          <div className="help-faq-list">
            {filteredFaqs.map((item) => (
              <details className="help-faq" key={item.question}>
                <summary>
                  <span>{item.question}</span>
                  <ChevronDown size={15} />
                </summary>
                <p>{item.answer}</p>
              </details>
            ))}
            {filteredFaqs.length === 0 && (
              <div className="help-empty">
                <Search size={20} />
                <strong>No article matched “{query}”.</strong>
                <span>Try a shorter phrase, or contact the assessment desk below.</span>
              </div>
            )}
          </div>
        </section>

        <aside className="help-rail">
          <section className="help-contact-card">
            <span className="help-contact-card__icon"><LifeBuoy size={18} /></span>
            <span className="eyebrow">Assessment desk</span>
            <h2>Talk to a person.</h2>
            <p>For live attempts, call first. For everything else, email with your student ID and test name.</p>
            <a href="tel:+917700965216" className="help-contact-link">
              <Phone size={14} />
              <span><strong>+91 77009 65216</strong><small>Mon–Sat · 8:00 AM – 7:00 PM IST</small></span>
            </a>
            <a href="mailto:sunrisecybersec@gmail.com" className="help-contact-link">
              <Mail size={14} />
              <span><strong>sunrisecybersec@gmail.com</strong><small>Replies within one working day</small></span>
            </a>
            <div className="help-contact-note">
              <Clock3 size={12} /> Test-day response target: 30 minutes
            </div>
          </section>

          <section className="help-urgent-card">
            <span className="eyebrow">In a live attempt?</span>
            <h2>Don’t close the tab.</h2>
            <ol>
              <li><span>1</span> Keep the attempt window open and reconnect.</li>
              <li><span>2</span> Note the time and what happened — the desk can check the saved attempt.</li>
              <li><span>3</span> Call the assessment desk with your student ID.</li>
            </ol>
            <Link to="/student" className="btn btn--outline btn--sm btn--block">
              Back to my assessments <ArrowRight size={12} />
            </Link>
          </section>

          <section className="help-doc-card">
            <span className="help-doc-card__icon"><FileText size={16} /></span>
            <div>
              <strong>Student assessment guide</strong>
              <p>Rules, timing, integrity review and result release — ready to print or save.</p>
              <button
                type="button"
                className="help-doc-card__link"
                onClick={printGuide}
              >
                Print this page <ArrowRight size={11} />
              </button>
            </div>
          </section>

          <section className="help-mini-card">
            <GraduationCap size={16} />
            <div>
              <strong>Accessibility</strong>
              <p>Need extra time, larger text or a separate room? Arrange it with the desk before the test.</p>
            </div>
          </section>
        </aside>
      </div>

      <section className="help-assurance">
        <div>
          <span className="help-assurance__icon"><ShieldCheck size={16} /></span>
          <div>
            <strong>Your attempt is reviewed by a person</strong>
            <p>Focus signals give context. They never replace a faculty judgement, and you can always ask for the review status.</p>
          </div>
        </div>
        <div>
          <span className="help-assurance__icon"><BookOpen size={16} /></span>
          <div>
            <strong>Rules are always visible before you start</strong>
            <p>Duration, marks, negative marking and result release are confirmed on the instructions page.</p>
          </div>
        </div>
        <div>
          <span className="help-assurance__icon"><CheckCircle2 size={16} /></span>
          <div>
            <strong>Answers save as you work</strong>
            <p>Changing a question or navigating the palette triggers an autosave. The status sits beside the question.</p>
          </div>
        </div>
      </section>
    </div>
  )
}
