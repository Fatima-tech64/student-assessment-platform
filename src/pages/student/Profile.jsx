import { BadgeCheck, BookOpen, GraduationCap, KeyRound, LogOut, Mail, ShieldCheck, UserRound } from 'lucide-react'
import { AvatarUpload, Badge } from '../../components/ui'
import { useApp } from '../../context/AppContext'
import { useStudentProgression } from '../../hooks/useStudentProgression'
import { formatLevelSubject } from '../../lib/levels'

export default function Profile() {
  const { session, batches, logout, toast, updateProfile } = useApp()
  const { currentLevel } = useStudentProgression()
  const currentBatch =
    batches.find((batch) => batch.id === session?.batchId) ||
    batches.find((batch) => batch.name === session?.title) ||
    null
  const levelSubject = currentBatch
    ? formatLevelSubject(currentBatch.level, currentBatch.course)
    : session?.title || 'Level 01 · CEH v13 - EC Council'
  const authorizedLevelName = currentLevel?.name || levelSubject

  const handleLogout = async () => {
    await logout()
    toast('Signed out securely', 'info', 'See you at the next assessment.')
  }

  const handlePhoto = (avatar) => {
    updateProfile({ avatar })
    toast('Profile photo updated', 'success', 'Your new photo now appears across the student portal.')
  }

  const removePhoto = () => {
    updateProfile({ avatar: '' })
    toast('Profile photo removed', 'info', 'Your initials will be shown instead.')
  }

  return (
    <div className="stu-page">
      <header className="stu-page__head">
        <div>
          <span className="stu-page__eyebrow">Your account</span>
          <h1>Account</h1>
          <p>Your identity, level and session details.</p>
        </div>
      </header>

      <div className="stu-profile-grid">
        <section className="stu-panel stu-profile-card">
          <div className="stu-profile-card__banner" aria-hidden="true" />
          <div className="stu-profile-card__body">
            <AvatarUpload
              name={session?.name}
              initials={session?.initials}
              color="#013F48"
              size="xl"
              src={session?.avatar}
              showMeta={false}
              onUpload={handlePhoto}
              onRemove={removePhoto}
            />
            <div className="stu-profile-card__identity">
              <h2>{session?.name || 'Aarav Mehta'}</h2>
              <span>{authorizedLevelName}</span>
              <Badge tone="success" dot>Active student</Badge>
            </div>
          </div>

          <div className="stu-detail-list">
            <div>
              <span><Mail size={14} /> Email</span>
              <strong>{session?.email || 'aarav.mehta@student.sunrisecybersec.in'}</strong>
            </div>
            <div>
              <span><UserRound size={14} /> Student ID</span>
              <strong>{session?.id || 'STU-2026-041'}</strong>
            </div>
            <div>
              <span><GraduationCap size={14} /> Level</span>
              <strong>{authorizedLevelName}</strong>
            </div>
            <div>
              <span><BookOpen size={14} /> Enrolled course</span>
              <strong>{currentBatch?.course || 'CEH v13 - EC Council'}</strong>
            </div>
          </div>
        </section>

        <div className="stu-profile-side">
          <section className="stu-panel stu-profile-security">
            <div className="stu-panel__head">
              <div>
                <h2>Security</h2>
                <p>How your session is protected</p>
              </div>
              <span className="stu-profile-security__icon"><ShieldCheck size={18} /></span>
            </div>
            <ul>
              <li>
                <span><BadgeCheck size={15} /></span>
                <div><strong>Two-step verification</strong><small>Enabled for this account</small></div>
                <Badge tone="success">On</Badge>
              </li>
              <li>
                <span><KeyRound size={15} /></span>
                <div><strong>Secure session</strong><small>HttpOnly cookie · idle lock</small></div>
                <Badge tone="success">Active</Badge>
              </li>
            </ul>
            <p className="stu-profile-security__note">Your faculty controls level access and assessment windows.</p>
          </section>

          <section className="stu-panel stu-profile-actions">
            <h2>Session</h2>
            <p>Sign out when you finish using a shared device.</p>
            <button type="button" onClick={handleLogout}>
              <LogOut size={15} /> Sign out
            </button>
          </section>
        </div>
      </div>
    </div>
  )
}
