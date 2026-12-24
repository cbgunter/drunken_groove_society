import { useEffect, useState } from 'react'
import type { Session, UserSessionNotes } from '../../types'
import { useSessionStore } from '../../store/sessionStore'
import { useCalendarStore } from '../../store/calendarStore'
import { useNotesStore } from '../../store/notesStore'
import { useListeningStore } from '../../store/listeningStore'
import { formatMonthLabel } from '../../store/calendarStore'
import SelectionView from '../selection/SelectionView'
import ListeningView from '../listening/ListeningView'
import MeetingView from '../meeting/MeetingView'
import Banner from '../ui/Banner'
import { getPhase, getMonthStatus, toMonthPicks } from '../../utils/phase'

interface Props {
  session: Session
  identity: { userId: string; userName: string }
  month: string
  onBack: () => void
}

export default function SessionView({ session, identity, month, onBack }: Props) {
  const { saveToRemote, isSaving, isDirty, error: saveError, unlockSession } = useSessionStore()
  const { updateMonthSummary } = useCalendarStore()
  const { fetchPeerNotes, peerFetchError, isFetchingPeers } = useNotesStore()
  const hydrateFromServer = useListeningStore((s) => s.hydrateFromServer)

  // Pull this user's saved notes from DynamoDB the moment a session opens —
  // the local store has no idea what's on the server otherwise. Runs across
  // every phase (selection/listening/done) since SessionView is mounted for
  // all of them and remounts on month change.
  useEffect(() => {
    void hydrateFromServer(session.id, identity.userId)
  }, [session.id, identity.userId, hydrateFromServer])

  const [meetingMode, setMeetingMode] = useState(false)
  const [allNotes, setAllNotes] = useState<UserSessionNotes[]>([])
  const [isEditingPick, setIsEditingPick] = useState(false)

  const phase = getPhase(session, identity.userName)
  const { long } = formatMonthLabel(month)

  async function handleSave() {
    await saveToRemote()
    // Read live store state to avoid stale closure — session may have been updated
    // since the last render (e.g., lookup completed after the component re-rendered)
    const live = useSessionStore.getState().session
    if (live) {
      updateMonthSummary(month, {
        status: getMonthStatus(live),
        picks: toMonthPicks(live),
        overallRatings: live.overallRatings,
      })
    }
  }

  async function handleStartMeeting() {
    await fetchPeerNotes(session.id)
    setAllNotes(useNotesStore.getState().peerNotes)
    setMeetingMode(true)
  }

  function handleEndMeeting(_overallRatings: Record<string, number>) {
    setMeetingMode(false)
  }

  async function handleRetryNotes() {
    await fetchPeerNotes(session.id, true)
    setAllNotes(useNotesStore.getState().peerNotes)
  }

  async function handleUnlock() {
    unlockSession()
    await saveToRemote()
  }

  // ── Locked / done view ──────────────────────────────────────────────────
  if (phase === 'done' && !meetingMode) {
    return (
      <div className="space-y-4">
        <BackBar
          onBack={onBack}
          label={long}
          extra={
            <button
              className="btn-ghost text-xs"
              onClick={handleUnlock}
              disabled={isSaving}
            >
              {isSaving ? 'Unlocking…' : 'Unlock session'}
            </button>
          }
        />
        <Banner tone="success">✓ Meeting complete. This session is read-only.</Banner>
        <ListeningView session={session} identity={identity} locked={true} />
      </div>
    )
  }

  // ── Meeting mode ────────────────────────────────────────────────────────
  if (meetingMode) {
    return (
      <div className="space-y-4">
        <BackBar onBack={onBack} label={long} extra={
          <button className="btn-ghost text-xs" onClick={() => setMeetingMode(false)}>
            ← Back to listening
          </button>
        } />
        {peerFetchError && (
          <Banner
            tone="warn"
            action={
              <button className="btn-ghost text-xs flex-shrink-0" onClick={handleRetryNotes} disabled={isFetchingPeers}>
                {isFetchingPeers ? 'Loading…' : 'Retry'}
              </button>
            }
          >
            Could not load everyone's notes. Showing yours only.
          </Banner>
        )}
        <MeetingView
          session={session}
          identity={identity}
          allNotes={allNotes}
          onEndMeeting={handleEndMeeting}
        />
      </div>
    )
  }

  // ── Selection phase (or editing an existing pick) ──────────────────────
  if (phase === 'selection' || isEditingPick) {
    return (
      <div className="space-y-4">
        <BackBar
          onBack={onBack}
          label={long}
          extra={
            isEditingPick ? (
              <button className="btn-ghost text-xs" onClick={() => setIsEditingPick(false)}>
                ← Cancel
              </button>
            ) : undefined
          }
        />
        {saveError && <Banner tone="danger">Save failed. Check your connection and try again.</Banner>}
        <SelectionView
          session={session}
          userName={identity.userName}
          onSave={async () => { await handleSave(); setIsEditingPick(false) }}
          isSaving={isSaving}
        />
      </div>
    )
  }

  // ── Listening phase ─────────────────────────────────────────────────────
  return (
    <div className="space-y-4">
      <BackBar onBack={onBack} label={long} extra={
        <div className="flex gap-2">
          <button className="btn-ghost text-xs" onClick={() => setIsEditingPick(true)}>
            Edit my pick
          </button>
          <button className="btn-primary text-xs" onClick={handleStartMeeting}>
            Start meeting
          </button>
        </div>
      } />
      {(isDirty || saveError) && (
        <Banner
          tone={saveError ? 'danger' : 'warn'}
          action={
            <button className="btn-ghost text-xs flex-shrink-0" onClick={handleSave} disabled={isSaving}>
              {isSaving ? 'Saving…' : saveError ? 'Retry' : 'Save pick changes'}
            </button>
          }
        >
          {saveError ? "Your pick changes didn't save." : 'You have unsaved changes to the pick.'}
        </Banner>
      )}
      <ListeningView session={session} identity={identity} locked={false} />
    </div>
  )
}

function BackBar({
  onBack,
  label,
  extra,
}: {
  onBack: () => void
  label: string
  extra?: React.ReactNode
}) {
  return (
    <div className="flex items-center justify-between gap-3 flex-wrap">
      <button
        className="flex items-center gap-1.5 text-sm transition-colors"
        style={{ color: 'var(--text-secondary)' }}
        onClick={onBack}
      >
        ← Back
      </button>
      <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
        {label}
      </span>
      {extra}
    </div>
  )
}
