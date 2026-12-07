import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCopy,
  Download,
  FileCode2,
  Flag,
  GitBranch,
  Layers3,
  Loader2,
  LockKeyhole,
  Printer,
  ShieldCheck,
  Sparkles,
  Timer,
  Workflow,
} from 'lucide-react'
import Logo from '../components/Logo'
import { useApp } from '../context/AppContext'
import { diagrams, getDiagramBlocks, buildGates } from '../data/flowcharts'

const mermaidTheme = {
  darkMode: false,
  background: '#FFFFFF',
  primaryColor: '#E9F1ED',
  primaryTextColor: '#0C3037',
  primaryBorderColor: '#013F48',
  lineColor: '#7B908F',
  secondaryColor: '#F6F9F8',
  tertiaryColor: '#ECF2EF',
  fontSize: '13px',
  fontFamily: "'Inter Variable', Inter, sans-serif",
  nodeBorder: '#D5E0DC',
  clusterBkg: '#F6F9F8',
  clusterBorder: '#E2EAE7',
  titleColor: '#0C3037',
  edgeLabelBackground: '#FFFFFF',
  actorBkg: '#E9F1ED',
  actorBorder: '#013F48',
  actorTextColor: '#0C3037',
  signalColor: '#7B908F',
  signalTextColor: '#0C3037',
  labelBoxBkgColor: '#F6F9F8',
  labelBoxBorderColor: '#E2EAE7',
  labelTextColor: '#52696B',
  loopTextColor: '#52696B',
  noteBkgColor: '#FAF5E6',
  noteBorderColor: '#C9A227',
  noteTextColor: '#7C5D0E',
  activationBkgColor: '#E9F1ED',
  activationBorderColor: '#013F48',
  sequenceNumberColor: '#FFFFFF',
  sectionBkgColor: '#F6F9F8',
  altSectionBkgColor: '#ECF2EF',
  sectionBkgColor2: '#F6F9F8',
  doneTaskBkgColor: '#ECF2EF',
  doneTaskBorderColor: '#D5E0DC',
  activeTaskBkgColor: '#E9F1ED',
  activeTaskBorderColor: '#013F48',
  taskBkgColor: '#F6F9F8',
  taskBorderColor: '#D5E0DC',
  taskTextColor: '#0C3037',
  taskTextLightColor: '#0C3037',
  taskTextOutsideColor: '#52696B',
  taskTextDarkColor: '#0C3037',
  gridColor: '#E2EAE7',
  todayLineColor: '#013F48',
}

let mermaidInitialised = false

async function getMermaid() {
  const module = await import('mermaid')
  const mermaid = module.default
  if (!mermaidInitialised) {
    mermaid.initialize({
      startOnLoad: false,
      theme: 'base',
      securityLevel: 'loose',
      themeVariables: mermaidTheme,
      flowchart: { curve: 'basis', htmlLabels: false, padding: 12, nodeSpacing: 36, rankSpacing: 38, wrappingWidth: 320 },
      sequence: { useMaxWidth: true },
      gantt: { useMaxWidth: false, useWidth: 900, fontSize: 14, sectionFontSize: 12, barHeight: 24, barGap: 5, topPadding: 46, leftPadding: 96 },
    })
    mermaidInitialised = true
  }
  return mermaid
}

const quickFacts = [
  { icon: Layers3, label: 'Two portals, one API', meta: 'Admin + student' },
  { icon: GitBranch, label: '8 live diagrams', meta: 'Flows + data model' },
  { icon: Workflow, label: '5-step test builder', meta: 'Validated at publish' },
  { icon: Timer, label: '10-week delivery', meta: '8 gated phases' },
]

const principles = [
  {
    title: 'One API boundary',
    body: 'Every role check, validation and audit event happens server-side. The React clients never receive answer keys or trust browser timers.',
    icon: ShieldCheck,
  },
  {
    title: 'Snapshot, never mutate',
    body: 'Publishing freezes the test and question versions used by an attempt. Editing the question bank cannot change a live paper.',
    icon: LockKeyhole,
  },
  {
    title: 'Design for interruption',
    body: 'Answers autosave incrementally, the server owns the clock, and submission is idempotent. A refresh or dropped connection never loses an attempt.',
    icon: Timer,
  },
]

export default function Blueprint({ standalone = false }) {
  const { session, toast } = useApp()
  const [svgs, setSvgs] = useState({})
  const [renderErrors, setRenderErrors] = useState({})
  const [loading, setLoading] = useState(true)
  const [activeTag, setActiveTag] = useState('All')
  const [openSource, setOpenSource] = useState('')
  const renderCount = useRef(0)

  const tags = useMemo(() => ['All', ...Array.from(new Set(diagrams.map((diagram) => diagram.tag)))], [])
  const visibleDiagrams = useMemo(
    () => (activeTag === 'All' ? diagrams : diagrams.filter((diagram) => diagram.tag === activeTag)),
    [activeTag],
  )

  useEffect(() => {
    let cancelled = false
    renderCount.current += 1
    const nonce = renderCount.current

    const render = async () => {
      setLoading(true)
      if (document.fonts?.ready) await document.fonts.ready
      const mermaid = await getMermaid()
      const rendered = {}
      const errors = {}
      for (const diagram of diagrams) {
        const parts = diagram.panels?.length ? diagram.panels : [{ source: diagram.source }]
        for (const [index, part] of parts.entries()) {
          try {
            const { svg } = await mermaid.render(`mmd-${diagram.id}-${index}-${nonce}`, part.source)
            if (cancelled) return
            rendered[`${diagram.id}:${index}`] = svg
          } catch (error) {
            errors[`${diagram.id}:${index}`] = error?.message || 'Diagram could not be rendered.'
          }
        }
      }
      if (cancelled) return
      setSvgs(rendered)
      setRenderErrors(errors)
      setLoading(false)
    }

    render().catch((error) => {
      if (cancelled) return
      setRenderErrors({ all: error?.message || 'Diagram engine failed to load.' })
      setLoading(false)
    })

    return () => {
      cancelled = true
    }
  }, [])

  const copyText = async (text, message, detail = 'Ready to paste into your Mermaid editor or documentation.') => {
    try {
      await navigator.clipboard.writeText(text)
      toast(message, 'success', detail)
    } catch {
      toast('Could not access the clipboard', 'error', 'Select the source text and copy it manually.')
    }
  }

  const sourceMarkdown = (diagram) =>
    getDiagramBlocks(diagram)
      .map((block) =>
        block.label
          ? `**${block.label}**\n\n\`\`\`mermaid\n${block.source}\n\`\`\``
          : `\`\`\`mermaid\n${block.source}\n\`\`\``,
      )
      .join('\n\n')

  const copyDiagramSource = (diagram) => {
    const blocks = getDiagramBlocks(diagram)
    if (blocks.length === 1) {
      copyText(blocks[0].source, `${diagram.title} source copied`)
      return
    }
    copyText(
      sourceMarkdown(diagram),
      `${diagram.title} panels copied`,
      `${blocks.length} separate Mermaid graphs, copied as Markdown code blocks.`,
    )
  }

  const downloadSources = () => {
    const header = `# Online Student Assessment Platform — implementation flows\n\nGenerated from the Sunrise CyberSec interactive prototype.\n`
    const body = diagrams
      .map(
        (diagram) =>
          `## ${diagram.number}. ${diagram.title}\n\n_${diagram.subtitle}_\n\n${diagram.description}\n\n${sourceMarkdown(diagram)}`,
      )
      .join('\n\n---\n\n')
    const blob = new Blob([`${header}\n${body}\n`], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'sunrise-assessment-flows.md'
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    URL.revokeObjectURL(url)
    toast('Blueprint downloaded', 'success', 'Eight Mermaid sources saved as a Markdown file.')
  }

  const renderPart = (diagram, index) => {
    const key = `${diagram.id}:${index}`
    if (renderErrors[key]) {
      return (
        <div className="diagram-error">
          <FileCode2 size={18} />
          <div>
            <strong>Diagram could not render</strong>
            <p>{renderErrors[key]}</p>
          </div>
        </div>
      )
    }
    if (!svgs[key]) {
      return (
        <div className="diagram-skeleton">
          <Loader2 size={20} className="spin" />
          <span>Rendering {diagram.title.toLowerCase()}…</span>
        </div>
      )
    }
    const svgMarkup = svgs[key]
    const intrinsicWidth = Number(svgMarkup.match(/viewBox="0 0 ([\d.]+)/)?.[1] || 0)
    const maxWidth = diagram.panels?.length ? Math.ceil(intrinsicWidth) : Math.max(680, Math.ceil(intrinsicWidth))
    return (
      <div
        className="mermaid-canvas"
        style={intrinsicWidth ? { maxWidth: `${maxWidth}px` } : undefined}
        dangerouslySetInnerHTML={{ __html: svgMarkup }}
      />
    )
  }

  const renderDiagram = (diagram) => {
    if (!diagram.panels?.length) return renderPart(diagram, 0)

    return (
      <div className={`mermaid-parts ${diagram.layout === 'stack' ? 'mermaid-parts--stack' : ''}`}>
        {diagram.panels.map((panel, index) => {
          const markup = svgs[`${diagram.id}:${index}`] || ''
          const panelWidth = Number(markup.match(/viewBox="0 0 ([\d.]+)/)?.[1] || 0)
          return (
            <Fragment key={panel.label}>
              {index > 0 && (
                <div className="mermaid-link" aria-hidden="true">
                  <span>next</span>
                  <ArrowRight size={14} />
                </div>
              )}
              <div
                className="mermaid-panel"
                style={panelWidth ? { width: `${Math.ceil(panelWidth)}px` } : undefined}
              >
                <span className="mermaid-panel__label">{panel.label}</span>
                {renderPart(diagram, index)}
              </div>
            </Fragment>
          )
        })}
      </div>
    )
  }

  return (
    <div className={`blueprint-page ${standalone ? 'blueprint-page--standalone' : ''}`}>
      {standalone && (
        <header className="blueprint-topbar">
          <Link to="/login" className="blueprint-brand" aria-label="Sunrise IT Education sign in">
            <Logo full />
          </Link>
          <div className="blueprint-topbar__actions">
            <button type="button" className="btn btn--ghost-light btn--sm" onClick={downloadSources}>
              <Download size={14} /> Sources
            </button>
            <Link to={session ? (session.role === 'admin' ? '/admin' : '/student') : '/login'} className="btn btn--accent btn--sm">
              {session ? 'Open workspace' : 'Sign in to demo'} <ArrowRight size={14} />
            </Link>
          </div>
        </header>
      )}

      <main className={standalone ? 'blueprint-main' : 'page blueprint-page__inner'}>
        {!standalone && (
          <div className="blueprint-back-row">
            <Link to="/admin" className="link-arrow">
              <ArrowLeft size={14} /> Back to dashboard
            </Link>
            <span className="chip chip--lime">
              <Sparkles size={12} /> Implementation blueprint
            </span>
          </div>
        )}

        <section className="blueprint-hero">
          <div className="blueprint-hero__copy">
            <span className="eyebrow eyebrow--light">Prototype documentation · Sunrise CyberSec</span>
            <h1>
              The platform,
              <span> mapped end to end.</span>
            </h1>
            <p>
              Architecture, role flows, attempt states, integrity policy, data relationships and the delivery plan — rendered
              from the same source that should drive implementation.
            </p>
            <div className="blueprint-hero__actions">
              <button type="button" className="btn btn--accent" onClick={() => window.print()}>
                <Printer size={15} /> Print blueprint
              </button>
              <button type="button" className="btn btn--ghost-light" onClick={downloadSources}>
                <Download size={15} /> Download Mermaid sources
              </button>
            </div>
            <div className="blueprint-hero__note">
              <CheckCircle2 size={13} />
              <span>Eight diagrams · five-step test builder · ten-week roadmap</span>
            </div>
          </div>
          <div className="blueprint-hero__panel" aria-hidden="true">
            <div className="blueprint-orbit blueprint-orbit--one" />
            <div className="blueprint-orbit blueprint-orbit--two" />
            <div className="blueprint-map">
              <div className="blueprint-map__node blueprint-map__node--admin">
                <span><ShieldCheck size={13} /> Admin</span>
                <strong>Build &amp; govern</strong>
              </div>
              <div className="blueprint-map__spine">
                <span />
                <span />
                <span />
              </div>
              <div className="blueprint-map__node blueprint-map__node--api">
                <span><LockKeyhole size={13} /> Server</span>
                <strong>Validate &amp; audit</strong>
              </div>
              <div className="blueprint-map__spine">
                <span />
                <span />
                <span />
              </div>
              <div className="blueprint-map__node blueprint-map__node--student">
                <span><BookOpen size={13} /> Student</span>
                <strong>Attempt &amp; learn</strong>
              </div>
            </div>
            <div className="blueprint-chip blueprint-chip--top">
              <span className="dot dot--live" /> Server timer
            </div>
            <div className="blueprint-chip blueprint-chip--bottom">
              <ShieldCheck size={11} /> Audited events
            </div>
          </div>
        </section>

        <section className="blueprint-facts" aria-label="Blueprint at a glance">
          {quickFacts.map((fact) => (
            <div className="blueprint-fact" key={fact.label}>
              <span className="blueprint-fact__icon"><fact.icon size={16} /></span>
              <div>
                <strong>{fact.label}</strong>
                <small>{fact.meta}</small>
              </div>
            </div>
          ))}
        </section>

        <section className="blueprint-principles" aria-label="Design principles">
          {principles.map((principle) => (
            <article key={principle.title} className="blueprint-principle">
              <span className="blueprint-principle__icon"><principle.icon size={17} /></span>
              <h2>{principle.title}</h2>
              <p>{principle.body}</p>
            </article>
          ))}
        </section>

        <div className="blueprint-layout">
          <aside className="blueprint-index">
            <div className="blueprint-index__head">
              <span className="eyebrow">Contents</span>
              <strong>Eight working views</strong>
            </div>
            <nav aria-label="Blueprint diagrams">
              {diagrams.map((diagram) => (
                <a key={diagram.id} href={`#diagram-${diagram.id}`} className="blueprint-index__link">
                  <span>{diagram.number}</span>
                  <div>
                    <strong>{diagram.title}</strong>
                    <small>{diagram.tag}</small>
                  </div>
                </a>
              ))}
            </nav>
            <div className="blueprint-index__foot">
              <ShieldCheck size={15} />
              <p>Integrity signals are indicators, not proof. Review stays human.</p>
            </div>
          </aside>

          <div className="blueprint-stack">
            <div className="blueprint-toolbar">
              <div>
                <span className="eyebrow">Diagram library</span>
                <h2>Implementation flows</h2>
              </div>
              <div className="blueprint-filter" role="group" aria-label="Filter diagrams">
                {tags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    className={activeTag === tag ? 'is-active' : ''}
                    onClick={() => setActiveTag(tag)}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>

            {visibleDiagrams.map((diagram) => {
              const blocks = getDiagramBlocks(diagram)
              return (
              <article className="diagram-card" id={`diagram-${diagram.id}`} key={diagram.id}>
                <header className="diagram-card__head">
                  <div className="diagram-card__title">
                    <span className="diagram-card__number">{diagram.number}</span>
                    <div>
                      <div className="diagram-card__tag"><Flag size={11} /> {diagram.tag}</div>
                      <h2>{diagram.title}</h2>
                      <p>{diagram.subtitle}</p>
                    </div>
                  </div>
                  <div className="diagram-card__actions">
                    <button type="button" className="btn btn--outline btn--sm" onClick={() => copyDiagramSource(diagram)}>
                      <ClipboardCopy size={13} /> Copy source
                    </button>
                    <button
                      type="button"
                      className={`btn btn--ghost btn--sm ${openSource === diagram.id ? 'is-active' : ''}`}
                      onClick={() => setOpenSource((current) => (current === diagram.id ? '' : diagram.id))}
                    >
                      <FileCode2 size={13} /> {openSource === diagram.id ? 'Hide source' : 'Source'}
                    </button>
                  </div>
                </header>

                <p className="diagram-card__description">{diagram.description}</p>

                {openSource === diagram.id && (
                  <div className="diagram-source">
                    {blocks.map((block, index) => (
                      <div className="diagram-source__block" key={block.label || index}>
                        <div className="diagram-source__head">
                          <span>
                            Mermaid · {diagram.id}{blocks.length > 1 ? `-${index + 1}` : ''}.mmd
                            {block.label ? ` · ${block.label}` : ''}
                          </span>
                          <button
                            type="button"
                            className="link-btn"
                            onClick={() => copyText(block.source, block.label ? `${block.label} copied` : 'Mermaid source copied')}
                          >
                            <ClipboardCopy size={12} /> Copy
                          </button>
                        </div>
                        <pre>{block.source}</pre>
                      </div>
                    ))}
                  </div>
                )}

                <div className="diagram-card__canvas">{renderDiagram(diagram)}</div>
                <footer className="diagram-card__foot">
                  <span><GitBranch size={12} /> {diagram.panels?.length ? 'Two linked Mermaid panels' : 'Rendered from Mermaid source'}</span>
                  <span>Scales to fit · export from Source</span>
                </footer>
              </article>
              )
            })}

            {loading && (
              <p className="blueprint-render-note">
                <Loader2 size={13} className="spin" /> Rendering diagrams locally in your browser — no data leaves this demo.
              </p>
            )}
          </div>
        </div>

        <section className="roadmap-section">
          <div className="roadmap-section__head">
            <span className="eyebrow">Delivery plan</span>
            <h2>Eight gates from sign-off to launch</h2>
            <p>
              Each phase ends in something demonstrable. Security, load and integrity review are built into the plan rather
              than deferred to launch week.
            </p>
          </div>
          <div className="roadmap-gates">
            {buildGates.map((gate, index) => (
              <article className="roadmap-gate" key={gate.title}>
                <div className="roadmap-gate__marker">
                  <span>{String(index + 1).padStart(2, '0')}</span>
                  <span className="roadmap-gate__line" />
                </div>
                <div className="roadmap-gate__body">
                  <span className="roadmap-gate__week">{gate.week}</span>
                  <h3>{gate.title}</h3>
                  <div className="roadmap-gate__gate"><CheckCircle2 size={13} /> {gate.gate}</div>
                </div>
              </article>
            ))}
          </div>
          <div className="roadmap-callout">
            <span className="roadmap-callout__icon"><ShieldCheck size={18} /></span>
            <div>
              <strong>Launch is a gate, not a date.</strong>
              <p>Go-live requires signed UAT, a clean critical/high security review and a tested backup + restore drill.</p>
            </div>
            <Link to={session?.role === 'admin' ? '/admin/security' : '/login'} className="btn btn--outline btn--sm">
              {session?.role === 'admin' ? 'Open security centre' : 'Sign in to explore'} <ArrowRight size={13} />
            </Link>
          </div>
        </section>
      </main>

      {standalone && (
        <footer className="blueprint-footer">
          <Logo variant="mark" />
          <span>Sunrise CyberSec · Interactive prototype · Demo data only</span>
          <span>© 2026 Sunrise Institute of Cyber Security</span>
        </footer>
      )}
    </div>
  )
}
