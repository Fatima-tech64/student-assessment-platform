import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Archive,
  ArchiveRestore,
  CalendarClock,
  ChevronRight,
  ClipboardList,
  Clock3,
  Copy,
  Eye,
  FileQuestion,
  LayoutGrid,
  List,
  MoreHorizontal,
  PenLine,
  Plus,
  RotateCcw,
  SearchX,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react'
import {
  EmptyState,
  Modal,
  PageHeader,
  ProgressBar,
  SearchInput,
  StatusBadge,
  Tabs,
} from '../../components/ui'
import { useApp } from '../../context/AppContext'
import { formatLevelSubject } from '../../lib/levels'

const boardColumns = [
  { id: 'Draft', label: 'Draft', tone: 'neutral' },
  { id: 'Scheduled', label: 'Scheduled', tone: 'info' },
  { id: 'Live', label: 'Live', tone: 'success' },
  { id: 'Completed', label: 'Completed', tone: 'purple' },
]

const formatArchivedAt = (value) => {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date)
}

export default function Tests() {
  const { tests, toast, addTest, updateTest, archiveTest, deleteTest } = useApp()
  const navigate = useNavigate()
  const [tab, setTab] = useState('all')
  const [view, setView] = useState('board')
  const [query, setQuery] = useState('')
  const [subject, setSubject] = useState('all')
  const [menuId, setMenuId] = useState(null)
  const [archiveTarget, setArchiveTarget] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)

  const subjectOptions = useMemo(() => {
    const seen = new Map()
    tests.forEach((test) => {
      if (test.subject && !seen.has(test.subject)) seen.set(test.subject, test.level)
    })
    return [...seen.entries()]
      .map(([subjectName, level]) => ({
        subject: subjectName,
        level,
        label: formatLevelSubject(level, subjectName),
      }))
      .sort((left, right) => String(left.level).localeCompare(String(right.level)))
  }, [tests])

  useEffect(() => {
    if (!menuId) return undefined
    const closeMenu = (event) => {
      if (!event.target.closest('.test-actions')) setMenuId(null)
    }
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setMenuId(null)
    }
    document.addEventListener('mousedown', closeMenu)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('mousedown', closeMenu)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [menuId])

  const activeTests = useMemo(() => tests.filter((test) => !test.archived), [tests])
  const archivedTests = useMemo(() => tests.filter((test) => test.archived), [tests])

  const filtered = useMemo(() => {
    const source = tab === 'archived' ? archivedTests : activeTests
    return source.filter((test) => {
      const matchesTab = tab === 'archived' || tab === 'all' || test.status.toLowerCase() === tab
      const matchesQuery = `${test.title} ${test.id}`.toLowerCase().includes(query.toLowerCase())
      const matchesSubject = subject === 'all' || test.subject === subject
      return matchesTab && matchesQuery && matchesSubject
    })
  }, [activeTests, archivedTests, tab, query, subject])

  const counts = {
    all: activeTests.length,
    live: activeTests.filter((test) => test.status === 'Live').length,
    scheduled: activeTests.filter((test) => test.status === 'Scheduled').length,
    draft: activeTests.filter((test) => test.status === 'Draft').length,
    completed: activeTests.filter((test) => test.status === 'Completed').length,
    archived: archivedTests.length,
  }

  const duplicateTest = (test) => {
    const copy = addTest({
      ...test,
      id: `T-${Math.floor(210 + Math.random() * 90)}`,
      title: `${test.title} (copy)`,
      status: 'Draft',
      archived: false,
      archivedAt: null,
      attempted: 0,
      avgScore: 0,
      passRate: 0,
      assigned: 0,
      batches: [],
      studentIds: [],
      startDate: '—',
      startTime: '—',
      endDate: '—',
      endTime: '—',
      updated: 'Just now',
    })
    toast('Test duplicated as draft', 'success', `${test.title} · copy created. Review questions before publishing.`)
    navigate(`/admin/tests/${copy.id}/edit`)
  }

  const unpublishTest = (test) => {
    setMenuId(null)
    if (test.status === 'Live') {
      toast('Live test cannot be unpublished', 'warning', 'Wait for the live window to close before moving this test back to draft.')
      return
    }
    updateTest(test.id, {
      status: 'Draft',
      startDate: '—',
      startTime: '—',
      endDate: '—',
      endTime: '—',
      assigned: 0,
      updated: 'Just now',
    })
    toast('Test moved to draft', 'success', `${test.title} is no longer published to students.`)
  }

  const requestArchive = (test) => {
    setMenuId(null)
    if (test.status === 'Live') {
      toast('Live test cannot be archived', 'warning', 'Wait for the live window to close before archiving this test.')
      return
    }
    setArchiveTarget(test)
  }

  const requestDelete = (test) => {
    setMenuId(null)
    if (test.status === 'Live') {
      toast('Live test cannot be deleted', 'warning', 'Wait for the live window to close before deleting this test.')
      return
    }
    setDeleteTarget(test)
  }

  const confirmArchive = () => {
    if (!archiveTarget) return
    archiveTest(archiveTarget.id)
    toast('Test archived', 'success', `${archiveTarget.title} is now in Archived. Restore it any time from the Archived tab.`)
    setArchiveTarget(null)
  }

  const restoreTest = (test) => {
    archiveTest(test.id, false)
    toast('Test restored', 'success', `${test.title} is active again.`)
  }

  const confirmDelete = () => {
    if (!deleteTarget) return
    deleteTest(deleteTarget.id)
    toast('Test deleted', 'success', `${deleteTarget.title} was permanently deleted.`)
    setDeleteTarget(null)
  }

  return (
    <div className="page tests-page">
      <PageHeader
        eyebrow="Assessments · Test studio"
        title="Tests"
        subtitle="Build a test in five guided steps, preview it as a student, then assign and publish with confidence."
        actions={
          <>
            <button type="button" className="btn btn--outline" onClick={() => navigate('/admin/questions')}>
              <FileQuestion size={15} /> Question bank
            </button>
            <Link to="/admin/tests/new" className="btn btn--primary">
              <Plus size={16} /> Create test
            </Link>
          </>
        }
      />

      <div className="summary-strip">
        <div className="summary-item">
          <span className="summary-item__icon summary-item__icon--navy"><ClipboardList size={16} /></span>
          <div><strong>{counts.all}</strong><span>Active tests</span></div>
          <small className="summary-item__note">all live statuses</small>
        </div>
        <div className="summary-item">
          <span className="summary-item__icon summary-item__icon--green"><ShieldCheck size={16} /></span>
          <div><strong>{counts.live}</strong><span>Live now</span></div>
          <small className="summary-item__note">server-timed</small>
        </div>
        <div className="summary-item">
          <span className="summary-item__icon summary-item__icon--blue"><Users size={16} /></span>
          <div><strong>114</strong><span>Students assigned</span></div>
          <small className="summary-item__note">across cohorts</small>
        </div>
        <div className="summary-item">
          <span className="summary-item__icon summary-item__icon--amber"><Clock3 size={16} /></span>
          <div><strong>{counts.scheduled}</strong><span>Upcoming</span></div>
          <small className="summary-item__note">next 7 days</small>
        </div>
      </div>

      <section className="card card--flush tests-workspace">
        <div className="tests-tabs-bar">
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { id: 'all', label: 'All', count: counts.all },
              { id: 'live', label: 'Live', count: counts.live },
              { id: 'scheduled', label: 'Scheduled', count: counts.scheduled },
              { id: 'draft', label: 'Drafts', count: counts.draft },
              { id: 'completed', label: 'Completed', count: counts.completed },
              { id: 'archived', label: 'Archived', count: counts.archived },
            ]}
          />
        </div>
        <div className="filter-bar tests-toolbar">
          <div className="filter-bar__left">
            <SearchInput value={query} onChange={setQuery} placeholder="Search tests…" />
            <select className="select select--compact" value={subject} onChange={(event) => setSubject(event.target.value)} aria-label="Filter by subject">
              <option value="all">All subjects</option>
              {subjectOptions.map((option) => (
                <option key={option.subject} value={option.subject}>{option.label}</option>
              ))}
            </select>
          </div>
          <div className="filter-bar__right">
            {tab !== 'archived' && (
              <div className="view-switch" role="group" aria-label="View style">
                <button type="button" className={view === 'board' ? 'is-active' : ''} onClick={() => setView('board')} aria-label="Board view">
                  <LayoutGrid size={15} />
                </button>
                <button type="button" className={view === 'list' ? 'is-active' : ''} onClick={() => setView('list')} aria-label="List view">
                  <List size={15} />
                </button>
              </div>
            )}
          </div>
        </div>

        {tab === 'archived' ? (
          filtered.length === 0 ? (
            <EmptyState
              icon={Archive}
              title="No archived tests"
              description="Archive a test from the board or list view and it will appear here, ready to restore."
            />
          ) : (
            <div className="table-wrap">
              <table className="data-table archived-tests-table mobile-stack-table">
                <thead>
                  <tr>
                    <th>Test</th>
                    <th>Level &amp; subject</th>
                    <th>Previous status</th>
                    <th>Questions</th>
                    <th>Archived</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((test) => (
                    <tr key={test.id}>
                      <td className="mobile-stack-table__primary">
                        <div className="test-title-cell">
                          <span className="test-title-cell__bar" style={{ background: test.accent }} />
                          <div>
                            <Link to={`/admin/tests/${test.id}`} className="cell-title">{test.title}</Link>
                            <span className="cell-sub">{test.id} · {test.duration} min</span>
                          </div>
                        </div>
                      </td>
                      <td data-label="Level & subject">
                        <span className="cell-title" style={{ fontWeight: 500 }}>{formatLevelSubject(test.level, test.subject)}</span>
                      </td>
                      <td data-label="Previous status"><StatusBadge status={test.status} /></td>
                      <td data-label="Questions">{test.questions}</td>
                      <td data-label="Archived">{formatArchivedAt(test.archivedAt)}</td>
                      <td className="mobile-stack-table__actions">
                        <div className="row-actions archived-actions">
                          <button type="button" className="btn btn--outline btn--sm" onClick={() => restoreTest(test)}>
                            <ArchiveRestore size={14} /> Restore
                          </button>
                          <button type="button" className="icon-btn is-danger" onClick={() => requestDelete(test)} aria-label={`Delete ${test.title}`}>
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title="No tests found"
            description="Adjust the filters or start a new test with the guided builder."
            action={<Link to="/admin/tests/new" className="btn btn--primary btn--sm"><Plus size={14} /> Create test</Link>}
          />
        ) : view === 'board' ? (
          <div className="kanban-board">
            {boardColumns.map((column) => {
              const columnTests = filtered.filter((test) => test.status === column.id)
              return (
                <div className="kanban-column" key={column.id}>
                  <div className="kanban-column__head">
                    <div>
                      <span className={`kanban-dot kanban-dot--${column.tone}`} />
                      <strong>{column.label}</strong>
                      <span className="kanban-count">{columnTests.length}</span>
                    </div>
                    <button type="button" className="icon-btn" onClick={() => navigate('/admin/tests/new')} aria-label={`Create test in ${column.label}`}>
                      <Plus size={14} />
                    </button>
                  </div>
                  <div className="kanban-column__body">
                    {columnTests.map((test) => (
                      <article
                        key={test.id}
                        className={`kanban-card ${menuId === test.id ? 'is-menu-open' : ''}`}
                        role="button"
                        tabIndex={0}
                        onClick={() => navigate(`/admin/tests/${test.id}`)}
                        onKeyDown={(event) => event.key === 'Enter' && navigate(`/admin/tests/${test.id}`)}
                      >
                        <div className="kanban-card__topline" style={{ background: test.accent }} />
                        <div className="kanban-card__head">
                          <span className="kanban-card__id">{test.id}</span>
                          <div className="kanban-card__tools">
                            <button type="button" className="icon-btn" onClick={(event) => { event.stopPropagation(); navigate(`/admin/tests/${test.id}/edit`) }} aria-label="Edit test">
                              <PenLine size={13} />
                            </button>
                            <div className="test-actions" onClick={(event) => event.stopPropagation()}>
                              <button
                                type="button"
                                className="icon-btn"
                                onClick={() => setMenuId(menuId === test.id ? null : test.id)}
                                aria-haspopup="menu"
                                aria-expanded={menuId === test.id}
                                aria-label={`Manage ${test.title}`}
                              >
                                <MoreHorizontal size={14} />
                              </button>
                              {menuId === test.id && (
                                <div className="test-actions__menu" role="menu">
                                  <button type="button" role="menuitem" onClick={() => { duplicateTest(test); setMenuId(null) }}>
                                    <Copy size={14} /> Duplicate
                                  </button>
                                  {test.status !== 'Draft' && (
                                    <button type="button" role="menuitem" onClick={() => unpublishTest(test)}>
                                      <RotateCcw size={14} /> Unpublish to draft
                                    </button>
                                  )}
                                  <button type="button" role="menuitem" onClick={() => requestArchive(test)}>
                                    <Archive size={14} /> Archive
                                  </button>
                                  <button type="button" role="menuitem" className="is-danger" onClick={() => requestDelete(test)}>
                                    <Trash2 size={14} /> Delete
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                        <h3>{test.title}</h3>
                        <p>{formatLevelSubject(test.level, test.subject)}</p>
                        <div className="kanban-card__stats">
                          <span><ClipboardList size={11} /> {test.questions} Qs</span>
                          <span><Clock3 size={11} /> {test.duration}m</span>
                          <span>{test.totalMarks} marks</span>
                        </div>
                        {test.status === 'Live' ? (
                          <div className="kanban-card__progress">
                            <div className="row-between"><span>Attempted</span><span>{test.attempted}/{test.assigned}</span></div>
                            <ProgressBar value={(test.attempted / Math.max(1, test.assigned)) * 100} color="#013F48" height={4} />
                          </div>
                        ) : test.status === 'Scheduled' ? (
                          <div className="kanban-card__schedule">
                            <CalendarClock size={12} />
                            <span>{test.startDate} · {test.startTime}</span>
                          </div>
                        ) : test.status === 'Completed' ? (
                          <div className="kanban-card__schedule kanban-card__schedule--done">
                            <ShieldCheck size={12} />
                            <span>{test.attempted}/{test.assigned} attempted · Avg {test.avgScore}%</span>
                          </div>
                        ) : (
                          <div className="kanban-card__schedule kanban-card__schedule--draft">
                            <span>Draft · not visible to students</span>
                          </div>
                        )}
                        <div className="kanban-card__foot">
                          <StatusBadge status={test.status} />
                          <span className="kanban-card__open">Open <ChevronRight size={11} /></span>
                        </div>
                      </article>
                    ))}
                    {columnTests.length === 0 && (
                      <div className="kanban-empty">
                        <span>No tests</span>
                        <button type="button" onClick={() => navigate('/admin/tests/new')}>Create one <ChevronRight size={11} /></button>
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table mobile-stack-table">
              <thead>
                <tr>
                  <th>Test</th>
                  <th>Level &amp; subject</th>
                  <th>Window</th>
                  <th>Questions</th>
                  <th>Assigned</th>
                  <th>Average</th>
                  <th>Status</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((test) => (
                  <tr key={test.id}>
                    <td className="mobile-stack-table__primary">
                      <div className="test-title-cell">
                        <span className="test-title-cell__bar" style={{ background: test.accent }} />
                        <div>
                          <Link to={`/admin/tests/${test.id}`} className="cell-title">{test.title}</Link>
                          <span className="cell-sub">{test.id} · {test.duration} min</span>
                        </div>
                      </div>
                    </td>
                    <td data-label="Level & subject">
                      <span className="cell-title" style={{ fontWeight: 500 }}>{formatLevelSubject(test.level, test.subject)}</span>
                    </td>
                    <td data-label="Window">
                      <span className="cell-title" style={{ fontWeight: 500 }}>{test.startDate}</span>
                      <span className="cell-sub">{test.startTime !== '—' ? `${test.startTime} → ${test.endTime}` : 'Not scheduled'}</span>
                    </td>
                    <td data-label="Questions">{test.questions}</td>
                    <td data-label="Assigned">{test.attempted}/{test.assigned || '—'}</td>
                    <td data-label="Average">{test.avgScore ? `${test.avgScore}%` : '—'}</td>
                    <td data-label="Status"><StatusBadge status={test.status} /></td>
                    <td className="mobile-stack-table__actions">
                      <div className="row-actions">
                        <button type="button" className="icon-btn" onClick={() => navigate(`/admin/tests/${test.id}`)} aria-label="Open test"><Eye size={15} /></button>
                        <button type="button" className="icon-btn" onClick={() => navigate(`/admin/tests/${test.id}/edit`)} aria-label="Edit test"><PenLine size={15} /></button>
                        <button type="button" className="icon-btn" onClick={() => duplicateTest(test)} aria-label="Duplicate test"><Copy size={15} /></button>
                        {test.status !== 'Draft' && (
                          <button type="button" className="icon-btn" onClick={() => unpublishTest(test)} aria-label="Unpublish to draft"><RotateCcw size={15} /></button>
                        )}
                        <button type="button" className="icon-btn" onClick={() => requestArchive(test)} aria-label="Archive test"><Archive size={15} /></button>
                        <button type="button" className="icon-btn is-danger" onClick={() => requestDelete(test)} aria-label="Delete test"><Trash2 size={15} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="table-footer">
          {tab === 'archived' ? (
            <>
              <span>{filtered.length} archived test{filtered.length === 1 ? '' : 's'} in view</span>
              <span>Restore to make a test active again · deletion is permanent</span>
            </>
          ) : (
            <>
              <span>{filtered.length} test{filtered.length === 1 ? '' : 's'} in view · students only see published assignments</span>
              <span>Archived tests live in the Archived tab · in-flight attempts keep their snapshot</span>
            </>
          )}
        </div>
      </section>

      <Modal
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        title="Archive this test?"
        subtitle={archiveTarget ? `${archiveTarget.id} · ${archiveTarget.title}` : ''}
        width="480px"
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setArchiveTarget(null)}>Cancel</button>
            <button type="button" className="btn btn--primary" onClick={confirmArchive}>
              <Archive size={15} /> Archive test
            </button>
          </>
        }
      >
        <div className="test-manage-note">
          <span className="test-manage-note__icon"><Archive size={18} /></span>
          <div>
            <strong>Hidden, not deleted</strong>
            <p>The test disappears from active planning and student views. You can restore it later from the Archived tab.</p>
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete this test permanently?"
        subtitle={deleteTarget ? `${deleteTarget.id} · ${deleteTarget.title}` : ''}
        width="480px"
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setDeleteTarget(null)}>Cancel</button>
            <button type="button" className="btn btn--primary btn--danger" onClick={confirmDelete}>
              <Trash2 size={15} /> Delete permanently
            </button>
          </>
        }
      >
        <div className="test-manage-note is-danger">
          <span className="test-manage-note__icon"><Trash2 size={18} /></span>
          <div>
            <strong>This cannot be undone</strong>
            <p>The test will be removed from the workspace. Existing result records remain available for audit and reporting.</p>
          </div>
        </div>
      </Modal>
    </div>
  )
}
