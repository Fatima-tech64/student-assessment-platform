import { useState } from 'react'
import {
  BadgeCheck,
  BellRing,
  Building2,
  Check,
  CheckCircle2,
  Clock3,
  Fingerprint,
  Globe2,
  KeyRound,
  Layers3,
  Lock,
  Mail,
  Palette,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  UserCog,
  UserRound,
  Users,
} from 'lucide-react'
import { Avatar, AvatarUpload, Field, PageHeader, Toggle } from '../../components/ui'
import { useApp } from '../../context/AppContext'
import { adminUser, institute } from '../../data/mockData'

const sections = [
  { id: 'institute', label: 'Institute profile', hint: 'Identity, contact & academic year', icon: Building2 },
  { id: 'defaults', label: 'Assessment defaults', hint: 'Timing, marking & integrity', icon: SlidersHorizontal },
  { id: 'branding', label: 'Branding & notices', hint: 'Colours, logo & messages', icon: Palette },
  { id: 'roles', label: 'Roles & access', hint: 'Permissions, MFA & sessions', icon: UserCog },
  { id: 'account', label: 'My account', hint: 'Profile photo & sign-in identity', icon: UserRound },
]

const initialProfile = {
  name: institute.name,
  legalName: institute.legalName,
  email: institute.email,
  phone: institute.phone,
  address: institute.address,
  academicYear: institute.academicYear,
  timezone: 'Asia/Kolkata (IST)',
  language: 'English (India)',
  website: 'https://sunrisecybersec.in',
}

const initialDefaults = {
  duration: 30,
  passPercent: 40,
  attempts: '1',
  shuffleQuestions: true,
  shuffleOptions: true,
  negativeMarking: true,
  releaseResults: 'Immediately after submission',
  leaderboard: true,
  leaderboardRelease: 'After test window closes',
  fullscreenLimit: 1,
  tabLimit: 2,
  action: 'Auto-submit after exceeding limit',
  autosave: true,
  latePolicy: 'Not allowed',
}

const initialBranding = {
  primary: '#0C3037',
  accent: '#013F48',
  canvas: '#0C3037',
  senderName: 'Sunrise Institute Assessments',
  replyTo: 'assessments@sunrisecybersec.in',
  footerNote: 'Sunrise CyberSec · Secure online assessments',
  showLogo: true,
  showCertificateSeal: true,
  studentHelp: 'Contact your batch mentor or write to sunrisecybersec@gmail.com for help.',
}

const roleSeed = [
  { role: 'Super administrator', description: 'Full workspace control, billing and role management', users: 1, mfa: true, manageStudents: true, manageTests: true, viewReports: true, reviewIntegrity: true, manageSettings: true },
  { role: 'Academic administrator', description: 'Students, batches, tests, reports and integrity review', users: 3, mfa: true, manageStudents: true, manageTests: true, viewReports: true, reviewIntegrity: true, manageSettings: false },
  { role: 'Mentor / evaluator', description: 'Assigned batches, question review and result release', users: 7, mfa: true, manageStudents: false, manageTests: true, viewReports: true, reviewIntegrity: false, manageSettings: false },
  { role: 'Student', description: 'Own assignments, attempts and released results only', users: 114, mfa: false, manageStudents: false, manageTests: false, viewReports: false, reviewIntegrity: false, manageSettings: false },
]

export default function Settings() {
  const { toast, session, updateProfile } = useApp()
  const [tab, setTab] = useState('institute')
  const [profile, setProfile] = useState(initialProfile)
  const [defaults, setDefaults] = useState(initialDefaults)
  const [branding, setBranding] = useState(initialBranding)
  const [roles, setRoles] = useState(roleSeed)
  const [saved, setSaved] = useState('')

  const persist = (label) => {
    setSaved(label)
    toast('Settings saved', 'success', `${label} was updated. Changes are written to the audit log.`)
    window.setTimeout(() => setSaved(''), 2200)
  }

  const reset = () => {
    setProfile(initialProfile)
    setDefaults(initialDefaults)
    setBranding(initialBranding)
    setRoles(roleSeed)
    toast('Demo settings restored', 'info', 'All values were returned to the showcase defaults.')
  }

  const updateRole = (roleName, field, value) => {
    setRoles((current) => current.map((role) => (role.role === roleName ? { ...role, [field]: value } : role)))
  }

  const handlePhoto = (avatar) => {
    updateProfile({ avatar })
    toast('Profile photo updated', 'success', 'Your photo now appears in the admin top bar and account menu.')
  }

  const removePhoto = () => {
    updateProfile({ avatar: '' })
    toast('Profile photo removed', 'info', 'Your initials will be shown instead.')
  }

  const permissionColumns = [
    { id: 'manageStudents', label: 'Students' },
    { id: 'manageTests', label: 'Tests' },
    { id: 'viewReports', label: 'Reports' },
    { id: 'reviewIntegrity', label: 'Integrity' },
    { id: 'manageSettings', label: 'Settings' },
  ]

  return (
    <div className="page settings-page">
      <PageHeader
        eyebrow="Governance · Workspace configuration"
        title="Settings"
        subtitle="Shape how Sunrise Institute runs assessments. Defaults apply to new tests only; active attempts keep their original snapshot."
        actions={
          <>
            <button type="button" className="btn btn--outline" onClick={reset}>
              <RotateCcw size={14} /> Restore demo
            </button>
            <button type="button" className="btn btn--primary" onClick={() => persist(sections.find((item) => item.id === tab)?.label)}>
              <Save size={15} /> Save changes
            </button>
          </>
        }
      />

      <div className="settings-layout">
        <aside className="card settings-rail">
          <div className="settings-rail__head">
            <span>Workspace</span>
            <strong>Sunrise Institute</strong>
            <small>{profile.academicYear} · Admin workspace</small>
          </div>
          <nav className="settings-nav" aria-label="Settings sections">
            {sections.map((section) => (
              <button
                key={section.id}
                type="button"
                className={`settings-nav__item ${tab === section.id ? 'is-active' : ''}`}
                onClick={() => setTab(section.id)}
              >
                <span className="settings-nav__icon"><section.icon size={16} /></span>
                <span>
                  <strong>{section.label}</strong>
                  <small>{section.hint}</small>
                </span>
                {saved === section.label && <Check size={14} />}
              </button>
            ))}
          </nav>
          <div className="settings-rail__foot">
            <span><ShieldCheck size={13} /> Environment protected</span>
            <small>Last audit: Today, 8:42 AM</small>
          </div>
        </aside>

        <div className="stack settings-content">
          {tab === 'institute' && (
            <>
              <section className="card settings-panel">
                <div className="settings-panel__head">
                  <div>
                    <span className="eyebrow">Identity</span>
                    <h2>Institute profile</h2>
                    <p>Shown on student portals, result sheets and exported reports.</p>
                  </div>
                  <span className="settings-seal"><Building2 size={19} /></span>
                </div>
                <div className="settings-panel__body">
                  <div className="field-grid">
                    <Field label="Display name" required htmlFor="institute-name">
                      <input id="institute-name" className="input" value={profile.name} onChange={(event) => setProfile({ ...profile, name: event.target.value })} />
                    </Field>
                    <Field label="Legal name" htmlFor="institute-legal">
                      <input id="institute-legal" className="input" value={profile.legalName} onChange={(event) => setProfile({ ...profile, legalName: event.target.value })} />
                    </Field>
                    <Field label="Assessment email" htmlFor="institute-email" hint="Used as the reply-to on student notices.">
                      <input id="institute-email" type="email" className="input" value={profile.email} onChange={(event) => setProfile({ ...profile, email: event.target.value })} />
                    </Field>
                    <Field label="Phone number" htmlFor="institute-phone">
                      <input id="institute-phone" className="input" value={profile.phone} onChange={(event) => setProfile({ ...profile, phone: event.target.value })} />
                    </Field>
                    <Field label="Campus address" htmlFor="institute-address" className="field-span-2">
                      <input id="institute-address" className="input" value={profile.address} onChange={(event) => setProfile({ ...profile, address: event.target.value })} />
                    </Field>
                    <Field label="Website" htmlFor="institute-website">
                      <div className="input-group">
                        <Globe2 size={15} />
                        <input id="institute-website" className="input" value={profile.website} onChange={(event) => setProfile({ ...profile, website: event.target.value })} />
                      </div>
                    </Field>
                    <Field label="Academic year" htmlFor="institute-year">
                      <input id="institute-year" className="input" value={profile.academicYear} onChange={(event) => setProfile({ ...profile, academicYear: event.target.value })} />
                    </Field>
                  </div>
                </div>
                <div className="settings-panel__foot">
                  <span><Lock size={13} /> Institute details are visible to authorised staff and on released reports.</span>
                  <button type="button" className="btn btn--outline btn--sm" onClick={() => persist('Institute profile')}>Save identity</button>
                </div>
              </section>

              <section className="card settings-panel">
                <div className="settings-panel__head">
                  <div>
                    <span className="eyebrow">Locale</span>
                    <h2>Time &amp; language</h2>
                    <p>Server time drives test windows, timers and audit entries.</p>
                  </div>
                  <span className="settings-seal settings-seal--blue"><Clock3 size={19} /></span>
                </div>
                <div className="settings-panel__body">
                  <div className="field-grid">
                    <Field label="Operating timezone" htmlFor="institute-timezone" hint="All schedules and deadlines use this timezone.">
                      <select id="institute-timezone" className="select" value={profile.timezone} onChange={(event) => setProfile({ ...profile, timezone: event.target.value })}>
                        <option>Asia/Kolkata (IST)</option>
                        <option>Asia/Dubai (GST)</option>
                        <option>Europe/London (GMT)</option>
                        <option>UTC</option>
                      </select>
                    </Field>
                    <Field label="Default language" htmlFor="institute-language">
                      <select id="institute-language" className="select" value={profile.language} onChange={(event) => setProfile({ ...profile, language: event.target.value })}>
                        <option>English (India)</option>
                        <option>English (UK)</option>
                        <option>English (US)</option>
                        <option>हिन्दी</option>
                      </select>
                    </Field>
                  </div>
                  <div className="settings-callout">
                    <Clock3 size={15} />
                    <div>
                      <strong>Server time is authoritative</strong>
                      <p>The browser clock never controls remaining time. Students see the same countdown even if their device clock is wrong.</p>
                    </div>
                  </div>
                </div>
              </section>
            </>
          )}

          {tab === 'defaults' && (
            <>
              <section className="card settings-panel">
                <div className="settings-panel__head">
                  <div>
                    <span className="eyebrow">Assessment defaults</span>
                    <h2>Timing &amp; marking</h2>
                    <p>Pre-filled in the guided builder. Every test can still override these values.</p>
                  </div>
                  <span className="settings-seal"><SlidersHorizontal size={19} /></span>
                </div>
                <div className="settings-panel__body">
                  <div className="field-grid field-grid--three">
                    <Field label="Duration" htmlFor="default-duration">
                      <div className="input-suffix">
                        <input id="default-duration" type="number" min="5" max="300" className="input" value={defaults.duration} onChange={(event) => setDefaults({ ...defaults, duration: event.target.value })} />
                        <span>min</span>
                      </div>
                    </Field>
                    <Field label="Pass percentage" htmlFor="default-pass">
                      <div className="input-suffix">
                        <input id="default-pass" type="number" min="1" max="100" className="input" value={defaults.passPercent} onChange={(event) => setDefaults({ ...defaults, passPercent: event.target.value })} />
                        <span>%</span>
                      </div>
                    </Field>
                    <Field label="Attempts allowed" htmlFor="default-attempts">
                      <select id="default-attempts" className="select" value={defaults.attempts} onChange={(event) => setDefaults({ ...defaults, attempts: event.target.value })}>
                        <option value="1">1 attempt</option>
                        <option value="2">2 attempts</option>
                        <option value="3">3 attempts</option>
                      </select>
                    </Field>
                  </div>
                  <div className="settings-toggles">
                    <Toggle label="Shuffle question order" hint="A unique question order is generated per attempt." checked={defaults.shuffleQuestions} onChange={(value) => setDefaults({ ...defaults, shuffleQuestions: value })} />
                    <Toggle label="Shuffle answer options" hint="Reduces answer sharing between adjacent students." checked={defaults.shuffleOptions} onChange={(value) => setDefaults({ ...defaults, shuffleOptions: value })} />
                    <Toggle label="Negative marking" hint="Apply each question's configured negative marks for incorrect answers." checked={defaults.negativeMarking} onChange={(value) => setDefaults({ ...defaults, negativeMarking: value })} />
                    <Toggle label="Autosave answers" hint="Save each answer while the student writes. Recommended for resilience." checked={defaults.autosave} onChange={(value) => setDefaults({ ...defaults, autosave: value })} />
                  </div>
                </div>
              </section>

              <section className="card settings-panel">
                <div className="settings-panel__head">
                  <div>
                    <span className="eyebrow">Integrity</span>
                    <h2>Default fairness rules</h2>
                    <p>Browser signals are policy inputs, never automatic proof of misconduct.</p>
                  </div>
                  <span className="settings-seal settings-seal--amber"><ShieldCheck size={19} /></span>
                </div>
                <div className="settings-panel__body">
                  <div className="field-grid field-grid--three">
                    <Field label="Fullscreen exits allowed" htmlFor="default-fullscreen">
                      <input id="default-fullscreen" type="number" min="0" max="20" className="input" value={defaults.fullscreenLimit} onChange={(event) => setDefaults({ ...defaults, fullscreenLimit: event.target.value })} />
                    </Field>
                    <Field label="Tab changes allowed" htmlFor="default-tabs">
                      <input id="default-tabs" type="number" min="0" max="20" className="input" value={defaults.tabLimit} onChange={(event) => setDefaults({ ...defaults, tabLimit: event.target.value })} />
                    </Field>
                    <Field label="When a limit is crossed" htmlFor="default-action">
                      <select id="default-action" className="select" value={defaults.action} onChange={(event) => setDefaults({ ...defaults, action: event.target.value })}>
                        <option>Auto-submit after exceeding limit</option>
                        <option>Auto-submit on reaching limit</option>
                        <option>Warn only, require admin review</option>
                      </select>
                    </Field>
                  </div>
                  <div className="settings-callout settings-callout--amber">
                    <Fingerprint size={15} />
                    <div>
                      <strong>Honest limitation</strong>
                      <p>These controls deter casual behaviour and create a review trail. They cannot prove cheating or prevent a second device. Always allow authorised human review.</p>
                    </div>
                  </div>
                </div>
              </section>

              <section className="card settings-panel">
                <div className="settings-panel__head">
                  <div>
                    <span className="eyebrow">Release</span>
                    <h2>Results &amp; leaderboard</h2>
                    <p>What students see after submitting, and when.</p>
                  </div>
                  <span className="settings-seal settings-seal--blue"><Layers3 size={19} /></span>
                </div>
                <div className="settings-panel__body">
                  <div className="field-grid">
                    <Field label="Result release" htmlFor="default-release">
                      <select id="default-release" className="select" value={defaults.releaseResults} onChange={(event) => setDefaults({ ...defaults, releaseResults: event.target.value })}>
                        <option>Immediately after submission</option>
                        <option>After test window closes</option>
                        <option>When admin releases</option>
                      </select>
                    </Field>
                    <Field label="Leaderboard release" htmlFor="default-board-release">
                      <select id="default-board-release" className="select" value={defaults.leaderboardRelease} onChange={(event) => setDefaults({ ...defaults, leaderboardRelease: event.target.value })}>
                        <option>After test window closes</option>
                        <option>After results release</option>
                        <option>Immediately</option>
                      </select>
                    </Field>
                    <Field label="Late submission" htmlFor="default-late" className="field-span-2">
                      <select id="default-late" className="select" value={defaults.latePolicy} onChange={(event) => setDefaults({ ...defaults, latePolicy: event.target.value })}>
                        <option>Not allowed</option>
                        <option>Allow with 10% penalty</option>
                        <option>Allow with admin approval</option>
                      </select>
                    </Field>
                  </div>
                  <Toggle label="Enable leaderboards by default" hint="Still governed by each test's release rules and privacy settings." checked={defaults.leaderboard} onChange={(value) => setDefaults({ ...defaults, leaderboard: value })} />
                </div>
                <div className="settings-panel__foot">
                  <span><Sparkles size={13} /> Defaults apply to new tests; existing attempts keep their snapshot.</span>
                  <button type="button" className="btn btn--outline btn--sm" onClick={() => persist('Assessment defaults')}>Save defaults</button>
                </div>
              </section>
            </>
          )}

          {tab === 'branding' && (
            <>
              <section className="card settings-panel">
                <div className="settings-panel__head">
                  <div>
                    <span className="eyebrow">Brand</span>
                    <h2>Visual identity</h2>
                    <p>Used across the portal, report sheets and student certificates.</p>
                  </div>
                  <span className="settings-seal"><Palette size={19} /></span>
                </div>
                <div className="settings-panel__body">
                  <div className="branding-layout">
                    <div className="branding-controls">
                      <div className="field-grid">
                        <Field label="Primary / navy" htmlFor="brand-primary">
                          <div className="colour-input">
                            <input type="color" id="brand-primary" value={branding.primary} onChange={(event) => setBranding({ ...branding, primary: event.target.value })} />
                            <input className="input" value={branding.primary} onChange={(event) => setBranding({ ...branding, primary: event.target.value })} />
                          </div>
                        </Field>
                        <Field label="Accent / lime" htmlFor="brand-accent">
                          <div className="colour-input">
                            <input type="color" id="brand-accent" value={branding.accent} onChange={(event) => setBranding({ ...branding, accent: event.target.value })} />
                            <input className="input" value={branding.accent} onChange={(event) => setBranding({ ...branding, accent: event.target.value })} />
                          </div>
                        </Field>
                        <Field label="Canvas" htmlFor="brand-canvas">
                          <div className="colour-input">
                            <input type="color" id="brand-canvas" value={branding.canvas} onChange={(event) => setBranding({ ...branding, canvas: event.target.value })} />
                            <input className="input" value={branding.canvas} onChange={(event) => setBranding({ ...branding, canvas: event.target.value })} />
                          </div>
                        </Field>
                        <Field label="Notification sender" htmlFor="brand-sender">
                          <input id="brand-sender" className="input" value={branding.senderName} onChange={(event) => setBranding({ ...branding, senderName: event.target.value })} />
                        </Field>
                      </div>
                      <Toggle label="Show institute logo on reports" hint="Placed top-left with the Sunrise CyberSec assessment mark." checked={branding.showLogo} onChange={(value) => setBranding({ ...branding, showLogo: value })} />
                      <Toggle label="Show certificate seal" hint="Adds a verified seal and report reference to result sheets." checked={branding.showCertificateSeal} onChange={(value) => setBranding({ ...branding, showCertificateSeal: value })} />
                    </div>
                    <div className="branding-preview">
                      <div className="branding-preview__label"><Palette size={12} /> Report preview</div>
                      <div className="branding-sheet" style={{ '--preview-navy': branding.primary, '--preview-lime': branding.accent, '--preview-canvas': branding.canvas }}>
                        <div className="branding-sheet__head">
                          <div className="branding-sheet__mark">OA</div>
                          <div>
                            <strong>{profile.legalName}</strong>
                            <span>Assessment report · {profile.academicYear}</span>
                          </div>
                          {branding.showCertificateSeal && <BadgeCheck size={24} />}
                        </div>
                        <div className="branding-sheet__hero">
                          <span>Student performance</span>
                          <h3>{profile.name}</h3>
                          <p>Verified assessment summary · generated from server-authoritative scores.</p>
                        </div>
                        <div className="branding-sheet__bars">
                          <span style={{ width: '84%' }} />
                          <span style={{ width: '68%' }} />
                          <span style={{ width: '92%' }} />
                        </div>
                        <div className="branding-sheet__foot">
                          <span>{branding.footerNote}</span>
                          <strong>SUNRISE-RPT-2026-1201-014</strong>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              <section className="card settings-panel">
                <div className="settings-panel__head">
                  <div>
                    <span className="eyebrow">Student communication</span>
                    <h2>Notices &amp; help</h2>
                    <p>Clear wording reduces support requests and builds trust.</p>
                  </div>
                  <span className="settings-seal settings-seal--blue"><Mail size={19} /></span>
                </div>
                <div className="settings-panel__body">
                  <div className="field-grid">
                    <Field label="Reply-to email" htmlFor="brand-reply" className="field-span-2">
                      <input id="brand-reply" type="email" className="input" value={branding.replyTo} onChange={(event) => setBranding({ ...branding, replyTo: event.target.value })} />
                    </Field>
                    <Field label="Teacher / help message" htmlFor="brand-help" className="field-span-2" hint="Shown in the student help drawer and on the instructions screen.">
                      <textarea id="brand-help" className="textarea" rows="3" value={branding.studentHelp} onChange={(event) => setBranding({ ...branding, studentHelp: event.target.value })} />
                    </Field>
                  </div>
                  <div className="settings-callout">
                    <BellRing size={15} />
                    <div>
                      <strong>Notification cadence</strong>
                      <p>Students receive one reminder 24 hours before a deadline and a final reminder 2 hours before. Administrators can resend invitations from the student directory.</p>
                    </div>
                  </div>
                </div>
                <div className="settings-panel__foot">
                  <span><CheckCircle2 size={13} /> Preview updates instantly; nothing is emailed in this prototype.</span>
                  <button type="button" className="btn btn--outline btn--sm" onClick={() => persist('Branding & notices')}>Save branding</button>
                </div>
              </section>
            </>
          )}

          {tab === 'roles' && (
            <>
              <section className="card settings-panel">
                <div className="settings-panel__head">
                  <div>
                    <span className="eyebrow">Access control</span>
                    <h2>Role permissions</h2>
                    <p>Role-based access is enforced on every API request, not only in the interface.</p>
                  </div>
                  <span className="settings-seal"><ShieldCheck size={19} /></span>
                </div>
                <div className="settings-panel__body">
                  <div className="role-matrix-wrap">
                    <table className="role-matrix mobile-stack-table">
                      <thead>
                        <tr>
                          <th>Role</th>
                          <th>Users</th>
                          <th>MFA</th>
                          {permissionColumns.map((column) => <th key={column.id}>{column.label}</th>)}
                        </tr>
                      </thead>
                      <tbody>
                        {roles.map((role) => (
                          <tr key={role.role}>
                            <td className="mobile-stack-table__primary">
                              <strong>{role.role}</strong>
                              <span>{role.description}</span>
                            </td>
                            <td data-label="Users">{role.users}</td>
                            <td data-label="MFA">
                              {role.role === 'Student' ? (
                                <span className="chip">Optional</span>
                              ) : (
                                <label className="switch-mini">
                                  <input type="checkbox" checked={role.mfa} onChange={(event) => updateRole(role.role, 'mfa', event.target.checked)} />
                                  <span />
                                </label>
                              )}
                            </td>
                            {permissionColumns.map((column) => (
                              <td key={column.id} data-label={column.label}>
                                <label className="permission-check">
                                  <input
                                    type="checkbox"
                                    checked={role[column.id]}
                                    onChange={(event) => updateRole(role.role, column.id, event.target.checked)}
                                    disabled={role.role === 'Super administrator'}
                                    aria-label={`${role.role} can access ${column.label}`}
                                  />
                                  <span>{role[column.id] ? <Check size={11} /> : null}</span>
                                </label>
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="settings-callout settings-callout--amber">
                    <Lock size={15} />
                    <div>
                      <strong>Super administrator permissions are fixed</strong>
                      <p>At least one super administrator must retain full access. Grant this role sparingly and review it every term.</p>
                    </div>
                  </div>
                </div>
                <div className="settings-panel__foot">
                  <span><Users size={13} /> 125 demo accounts · 4 role templates</span>
                  <button type="button" className="btn btn--outline btn--sm" onClick={() => persist('Role permissions')}>Save permissions</button>
                </div>
              </section>

              <section className="card settings-panel">
                <div className="settings-panel__head">
                  <div>
                    <span className="eyebrow">Session security</span>
                    <h2>Administrator sessions</h2>
                    <p>Short idle timeouts and MFA keep privileged access contained.</p>
                  </div>
                  <span className="settings-seal settings-seal--blue"><Fingerprint size={19} /></span>
                </div>
                <div className="settings-panel__body">
                  <div className="field-grid field-grid--three">
                    <Field label="Idle timeout" htmlFor="session-timeout">
                      <select id="session-timeout" className="select" defaultValue="30 minutes">
                        <option>15 minutes</option>
                        <option>30 minutes</option>
                        <option>60 minutes</option>
                      </select>
                    </Field>
                    <Field label="Absolute session" htmlFor="session-absolute">
                      <select id="session-absolute" className="select" defaultValue="12 hours">
                        <option>8 hours</option>
                        <option>12 hours</option>
                        <option>24 hours</option>
                      </select>
                    </Field>
                    <Field label="Concurrent sessions" htmlFor="session-concurrent">
                      <select id="session-concurrent" className="select" defaultValue="1 device">
                        <option>1 device</option>
                        <option>2 devices</option>
                      </select>
                    </Field>
                  </div>
                  <div className="admin-account-card">
                    <Avatar name={session?.name || adminUser.name} initials={session?.initials || adminUser.initials} color="#013F48" size="md" src={session?.avatar} />
                    <div>
                      <strong>{session?.name || adminUser.name}</strong>
                      <span>{session?.email || adminUser.email} · Super administrator</span>
                      <small><ShieldCheck size={11} /> MFA verified · current session · last active just now</small>
                    </div>
                    <button type="button" className="btn btn--outline btn--sm" onClick={() => toast('MFA reset requested', 'info', 'A re-enrolment challenge would be issued in production.')}>
                      <KeyRound size={13} /> Reset MFA
                    </button>
                  </div>
                </div>
              </section>
            </>
          )}

          {tab === 'account' && (
            <>
              <section className="card settings-panel">
                <div className="settings-panel__head">
                  <div>
                    <span className="eyebrow">Your profile</span>
                    <h2>Account photo</h2>
                    <p>This photo appears in the admin top bar, account menu and audit timeline.</p>
                  </div>
                  <span className="settings-seal"><UserRound size={19} /></span>
                </div>
                <div className="settings-panel__body">
                  <div className="account-photo-panel">
                    <AvatarUpload
                      name={session?.name || adminUser.name}
                      initials={session?.initials || adminUser.initials}
                      color="#013F48"
                      size="xl"
                      src={session?.avatar}
                      onUpload={handlePhoto}
                      onRemove={removePhoto}
                    />
                    <div className="account-photo-meta">
                      <div><span>Full name</span><strong>{session?.name || adminUser.name}</strong></div>
                      <div><span>Email</span><strong>{session?.email || adminUser.email}</strong></div>
                      <div><span>Workspace role</span><strong>{session?.title || 'Director of Training'}</strong></div>
                      <div><span>Sign-in protection</span><strong>Password + MFA verified</strong></div>
                    </div>
                  </div>
                  <div className="settings-callout" style={{ marginTop: 16 }}>
                    <ShieldCheck size={15} />
                    <div>
                      <strong>Private by default</strong>
                      <p>Your photo is stored with this browser profile and is only shown to signed-in administrators. Use a clear, professional headshot.</p>
                    </div>
                  </div>
                </div>
                <div className="settings-panel__foot">
                  <span><Lock size={13} /> PNG, JPG or WebP · up to 5 MB · cropped and resized automatically.</span>
                  <button type="button" className="btn btn--outline btn--sm" onClick={() => persist('My account')}>Save account</button>
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
