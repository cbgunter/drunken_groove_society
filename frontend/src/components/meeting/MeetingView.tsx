import { useState } from 'react'
import type { Entry, Session, TrackReaction, UserSessionNotes } from '../../types'
import { useSessionStore } from '../../store/sessionStore'
import { useListeningStore } from '../../store/listeningStore'
import { useCalendarStore } from '../../store/calendarStore'
import { api } from '../../api/client'
import { renderMarkdown } from '../../utils/markdown'
import { normalizeEntry, passHasContent, trackNotesFor } from '../../utils/notes'
import { toMonthPicks } from '../../utils/phase'
import { analyzeAlbum, analyzeSession } from '../../utils/insights'
import type { AlbumInsights } from '../../utils/insights'
import { REACTIONS } from '../listening/reactions'
import Cover from '../ui/Cover'
import Banner from '../ui/Banner'
import RatingDots from '../ui/RatingDots'

interface Props {
  session: Session
  identity: { userId: string; userName: string }
  allNotes: UserSessionNotes[]
  onEndMeeting: (overallRatings: Record<string, number>) => void
}

const REACTION_CONFIG = Object.fromEntries(
  REACTIONS.map((r) => [r.value, { label: r.label, color: r.bg, text: r.text }]),
) as Record<TrackReaction, { label: string; color: string; text: string }>

function ReactionPill({ reaction, count }: { reaction: TrackReaction; count: number }) {
  const cfg = REACTION_CONFIG[reaction]
  return (
    <span
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium"
      style={{ background: cfg.color, color: cfg.text }}
    >
      {cfg.label} {count}
    </span>
  )
}

function RatingBadge({ rating }: { rating: number }) {
  if (!rating) return <span style={{ color: 'var(--text-muted)' }}>—</span>
  return (
    <span className="flex items-center gap-0.5">
      {Array.from({ length: 5 }, (_, i) => (
        <span key={i} className="text-xs" style={{ color: i < rating ? 'var(--accent)' : 'var(--border)' }}>●</span>
      ))}
      <span className="ml-1 text-xs font-semibold" style={{ color: 'var(--accent)' }}>{rating}/5</span>
    </span>
  )
}

function UserNoteAccordion({
  userName,
  entryId,
  notes,
  tracklist,
}: {
  userName: string
  entryId: string
  notes: UserSessionNotes
  tracklist: string[]
}) {
  const [expanded, setExpanded] = useState(true)
  const rev = notes.entries[entryId]
  const passes = (rev?.passes ?? []).filter(passHasContent)
  const hasContent = !!rev && (passes.length > 0 || (rev.rating ?? 0) > 0)

  return (
    <div className="border-b last:border-b-0" style={{ borderColor: 'var(--border)' }}>
      <button
        className="w-full text-left px-3 py-2 flex items-center justify-between gap-2"
        onClick={() => setExpanded(!expanded)}
      >
        <span className="text-xs font-semibold flex items-center gap-1.5" style={{ color: 'var(--accent)' }}>
          <span>{expanded ? '▾' : '▸'}</span>
          <span>{userName || 'Unknown'}</span>
        </span>
        <RatingBadge rating={rev?.rating ?? 0} />
      </button>

      {expanded && (
        <div className="px-3 pb-3 space-y-1.5">
          {!hasContent ? (
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>No notes from {userName}.</p>
          ) : (
            <>
              {passes.map((pass, i) => (
                <div key={pass.id} className="space-y-1">
                  {passes.length > 1 && (
                    <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
                      Listen {i + 1}{pass.savedAt ? ` · ${new Date(pass.savedAt).toLocaleDateString()}` : ''}
                    </p>
                  )}
                  {pass.albumNotes && (
                    <p className="text-sm whitespace-pre-wrap leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                      {pass.albumNotes}
                    </p>
                  )}
                  {tracklist.map((track) => {
                    const note = pass.trackNotes?.[track]
                    if (!note?.trim()) return null
                    return (
                      <div key={track} className="text-xs">
                        <span className="font-semibold" style={{ color: 'var(--accent)' }}>{track}: </span>
                        <span style={{ color: 'var(--text-secondary)' }}>{note}</span>
                      </div>
                    )
                  })}
                </div>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  )
}

function TrackByTrackView({ entry, allMerged }: { entry: Entry; allMerged: UserSessionNotes[] }) {
  if (!entry.tracklist.length) {
    return (
      <div className="p-3 text-xs" style={{ color: 'var(--text-muted)' }}>
        No tracklist available — switch to album notes view.
      </div>
    )
  }

  // Build per-track signal data
  const trackData = entry.tracklist.map((track, i) => {
    const userNotes = allMerged
      .map((u) => {
        const rev = u.entries[entry.id]
        return {
          name: u.userName || u.userId.slice(0, 6),
          // One line per listen, oldest first
          note: trackNotesFor(rev, track).join(' / '),
          reaction: rev?.trackReactions?.[track] as TrackReaction | undefined,
        }
      })
      .filter((x) => x.note || x.reaction)

    const reactionCounts = { loved: 0, mixed: 0, meh: 0 } as Record<TrackReaction, number>
    userNotes.forEach((x) => { if (x.reaction) reactionCounts[x.reaction]++ })

    return { track, index: i, userNotes, reactionCounts, hasSignal: userNotes.length > 0 }
  })

  const withSignal = trackData.filter((t) => t.hasSignal)
  const withoutSignal = trackData.filter((t) => !t.hasSignal)

  function renderTrack({ track, index, userNotes, reactionCounts }: typeof trackData[0]) {
    return (
      <div key={index} className="px-3 py-2.5 border-b last:border-b-0" style={{ borderColor: 'var(--border)' }}>
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <p className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
            {index + 1}. {track}
          </p>
          <div className="flex items-center gap-1 flex-wrap justify-end">
            {(Object.entries(reactionCounts) as [TrackReaction, number][])
              .filter(([, count]) => count > 0)
              .map(([reaction, count]) => (
                <ReactionPill key={reaction} reaction={reaction} count={count} />
              ))}
          </div>
        </div>
        <div className="space-y-1">
          {userNotes.map(({ name, note, reaction }) => (
            <div key={name} className="flex gap-2 text-xs items-baseline">
              <span className="font-semibold flex-shrink-0" style={{ color: 'var(--accent)' }}>
                {name}:
              </span>
              {note ? (
                <span style={{ color: 'var(--text-primary)' }}>{note}</span>
              ) : reaction ? (
                <span className="italic" style={{ color: 'var(--text-muted)' }}>
                  {REACTION_CONFIG[reaction].label.toLowerCase()}
                </span>
              ) : null}
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
      {withSignal.map(renderTrack)}
      {withoutSignal.length > 0 && (
        <div className="px-3 py-2" style={{ opacity: 0.4 }}>
          <p className="text-xs font-semibold uppercase tracking-wide mb-1" style={{ color: 'var(--text-muted)' }}>
            No notes — {withoutSignal.map((t) => t.track).join(', ')}
          </p>
        </div>
      )}
    </div>
  )
}

function AlbumHeader({ entry, insight }: { entry: Entry; insight: AlbumInsights }) {
  return (
    <div className="flex gap-4 items-center flex-wrap p-4" style={{ background: 'var(--bg-elevated)', borderBottom: '1px solid var(--border)' }}>
      <Cover src={entry.cover_url} emoji={entry.badge_emoji} alt={`${entry.title} cover`} size={88} />
      <div className="flex-1 min-w-[12rem]">
        <p className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
          {entry.selector}'s pick
        </p>
        <h3 className="text-xl font-bold leading-tight">{entry.artist}</h3>
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
          {entry.title}{entry.year ? ` · ${entry.year}` : ''}
        </p>
      </div>
      <ul className="space-y-1" aria-label="Ratings">
        {insight.ratings.map((r) => (
          <li key={r.name} className="flex items-center justify-between gap-3 text-sm">
            <span className="font-medium">{r.name}</span>
            {r.rating > 0 ? <RatingDots rating={r.rating} showValue={false} /> : <span style={{ color: 'var(--text-muted)' }}>not rated</span>}
          </li>
        ))}
      </ul>
    </div>
  )
}

// Agreement and divergence, laid out as discussion prompts.
function InsightCards({ insight }: { insight: AlbumInsights }) {
  const ratedLow = insight.ratings.filter((r) => r.rating > 0).sort((a, b) => a.rating - b.rating)
  const hasGap = insight.spread >= 2 && ratedLow.length > 1
  const nothing = !hasGap && insight.split.length === 0 && insight.agreed.length === 0

  if (nothing) {
    return (
      <p className="px-4 py-3 text-sm" style={{ color: 'var(--text-muted)' }}>
        Not enough ratings or reactions yet to compare. Ask the table what stood out.
      </p>
    )
  }

  return (
    <div className="grid gap-3 p-4 md:grid-cols-2">
      <div className="rounded-lg p-3" style={{ background: 'var(--warn-bg)', border: '1px solid var(--warn-border)' }}>
        <h4 className="text-xs font-bold uppercase tracking-wide mb-2" style={{ color: 'var(--warn-text)' }}>Where we split</h4>
        {!hasGap && insight.split.length === 0 ? (
          <p className="text-sm" style={{ color: 'var(--warn-text)' }}>No clear disagreements.</p>
        ) : (
          <ul className="space-y-1.5 text-sm" style={{ color: 'var(--warn-text)' }}>
            {hasGap && (
              <li>
                Ratings range from <strong>{ratedLow[0].rating}</strong> ({ratedLow[0].name}) to{' '}
                <strong>{ratedLow[ratedLow.length - 1].rating}</strong> ({ratedLow[ratedLow.length - 1].name}).
              </li>
            )}
            {insight.split.map((s) => (
              <li key={s.track}>
                <strong>{s.track}</strong>: ♥ {s.loved.join(', ')} vs – {s.meh.join(', ')}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="rounded-lg p-3" style={{ background: 'var(--success-bg)', border: '1px solid var(--success-border)' }}>
        <h4 className="text-xs font-bold uppercase tracking-wide mb-2" style={{ color: 'var(--success-text)' }}>Where we agreed</h4>
        {insight.agreed.length === 0 ? (
          <p className="text-sm" style={{ color: 'var(--success-text)' }}>No tracks with matching reactions.</p>
        ) : (
          <ul className="space-y-1.5 text-sm" style={{ color: 'var(--success-text)' }}>
            {insight.agreed.map((a) => (
              <li key={`${a.track}-${a.reaction}`}>
                <strong>{a.track}</strong>: {REACTION_CONFIG[a.reaction].label.toLowerCase()} ({a.names.join(', ')})
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

function AlbumSection({
  entry, insight, allMerged, viewMode, onViewMode,
}: {
  entry: Entry
  insight: AlbumInsights
  allMerged: UserSessionNotes[]
  viewMode: 'track' | 'album'
  onViewMode: (m: 'track' | 'album') => void
}) {
  const pickerNote = allMerged.find((u) => u.userName === entry.selector)?.entries[entry.id]?.pickerNote

  return (
    <section className="rounded-xl overflow-hidden" style={{ border: '1px solid var(--border)', background: 'var(--bg-surface)' }} aria-label={`${entry.artist} — ${entry.title}`}>
      <AlbumHeader entry={entry} insight={insight} />

      {pickerNote && (
        <div className="px-4 py-3" style={{ background: 'var(--accent-light)', borderBottom: '1px solid var(--accent)' }}>
          <p className="text-xs font-semibold mb-1" style={{ color: 'var(--accent)' }}>Why {entry.selector} picked it</p>
          <p className="text-sm leading-relaxed">{pickerNote}</p>
        </div>
      )}

      <InsightCards insight={insight} />

      <div className="px-4 pb-2 flex items-center justify-between gap-2" style={{ borderTop: '1px solid var(--border)' }}>
        <h4 className="text-xs font-semibold uppercase tracking-wide pt-3" style={{ color: 'var(--text-muted)' }}>The notes</h4>
        <div className="flex gap-1 p-1 rounded-lg mt-2" role="group" aria-label="Group notes by" style={{ background: 'var(--bg)', border: '1px solid var(--border)' }}>
          {(['track', 'album'] as const).map((mode) => (
            <button
              key={mode}
              aria-pressed={viewMode === mode}
              className="px-3 py-1 text-xs rounded-md font-medium transition-colors"
              style={{ background: viewMode === mode ? 'var(--accent)' : 'transparent', color: viewMode === mode ? '#fff' : 'var(--text-secondary)' }}
              onClick={() => onViewMode(mode)}
            >
              {mode === 'track' ? 'By track' : 'By person'}
            </button>
          ))}
        </div>
      </div>

      {viewMode === 'track' ? (
        <TrackByTrackView entry={entry} allMerged={allMerged} />
      ) : (
        <div>
          {allMerged.map((userNotes) => (
            <UserNoteAccordion
              key={userNotes.userId}
              userName={userNotes.userName || userNotes.userId.slice(0, 6)}
              entryId={entry.id}
              notes={userNotes}
              tracklist={entry.tracklist}
            />
          ))}
        </div>
      )}
    </section>
  )
}

function Overview({
  entries, insights, standouts, onStart,
}: {
  entries: Entry[]
  insights: AlbumInsights[]
  standouts: ReturnType<typeof analyzeSession>
  onStart?: () => void
}) {
  return (
    <section className="rounded-xl p-4 sm:p-5 space-y-4" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}>
      <div>
        <h2 className="text-lg font-bold">The room at a glance</h2>
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>Here's how the month landed before you dig in.</p>
      </div>

      <ul className="grid gap-3 sm:grid-cols-3">
        {entries.map((e, i) => {
          const ins = insights[i]
          return (
            <li key={e.id} className="rounded-lg p-3 flex gap-3 items-center" style={{ background: 'var(--bg)', border: '1px solid var(--border)' }}>
              <Cover src={e.cover_url} emoji={e.badge_emoji} alt="" size={56} />
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>{e.selector}</p>
                <p className="text-sm font-semibold truncate">{e.title}</p>
                {ins.avg > 0 ? <RatingDots rating={ins.avg} /> : <span className="text-xs" style={{ color: 'var(--text-muted)' }}>No ratings</span>}
              </div>
            </li>
          )
        })}
      </ul>

      {(standouts.highest || standouts.lowest || standouts.mostDivided) && (
        <ul className="text-sm space-y-1">
          {standouts.highest && (
            <li>★ <strong>Highest rated:</strong> {standouts.highest.entry.title} ({standouts.highest.avg.toFixed(1)})</li>
          )}
          {standouts.lowest && (
            <li>▽ <strong>Lowest rated:</strong> {standouts.lowest.entry.title} ({standouts.lowest.avg.toFixed(1)})</li>
          )}
          {standouts.mostDivided && (
            <li>⇄ <strong>Most divided:</strong> {standouts.mostDivided.entry.title}, ratings {standouts.mostDivided.spread} points apart</li>
          )}
        </ul>
      )}

      {onStart && (
        <button className="btn-primary tap" onClick={onStart}>
          Begin with {entries[0]?.selector}'s pick →
        </button>
      )}
    </section>
  )
}

export default function MeetingView({ session, identity, allNotes, onEndMeeting }: Props) {
  const { lockSession, saveToRemote } = useSessionStore()
  const { getUserSessionNotes } = useListeningStore()
  const { updateMonthSummary } = useCalendarStore()

  const [summary, setSummary] = useState('')
  const [isGenerating, setIsGenerating] = useState(false)
  const [genError, setGenError] = useState('')
  const [copied, setCopied] = useState(false)
  const [emailStatus, setEmailStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const [isEnding, setIsEnding] = useState(false)
  const [viewMode, setViewMode] = useState<'track' | 'album'>('track')
  const [mode, setMode] = useState<'guided' | 'all'>('guided')
  // 0 = overview, 1..n = albums, n+1 = wrap-up
  const [step, setStep] = useState(0)

  const myNotes = getUserSessionNotes(
    session.id,
    session.entries.map((e) => e.id),
    identity.userId,
    identity.userName,
  )
  const allMerged: UserSessionNotes[] = [
    myNotes,
    ...allNotes
      .filter((n) => n.userId !== identity.userId)
      .map((n) => ({
        ...n,
        entries: Object.fromEntries(Object.entries(n.entries ?? {}).map(([id, raw]) => [id, normalizeEntry(raw)])),
      })),
  ]

  const insights = session.entries.map((e) => analyzeAlbum(e, allMerged))
  const standouts = analyzeSession(session.entries, insights)
  const lastStep = session.entries.length + 1

  async function sendEmail(text: string) {
    setEmailStatus('sending')
    try {
      await api.sendSummary({ summary: text, sessionMonth: session.id })
      setEmailStatus('sent')
    } catch {
      setEmailStatus('error')
    }
  }

  async function handleGenerate() {
    setIsGenerating(true)
    setGenError('')
    try {
      const result = await api.generateSummary({ session, allNotes: allMerged })
      setSummary(result.summary)
      if (emailStatus === 'idle') {
        void sendEmail(result.summary)
      }
    } catch (err) {
      setGenError((err as Error).message)
    } finally {
      setIsGenerating(false)
    }
  }

  async function handleEndMeeting() {
    setIsEnding(true)
    const overallRatings: Record<string, number> = {}
    for (const entry of session.entries) {
      const ratings = allMerged
        .map((u) => u.entries[entry.id]?.rating ?? 0)
        .filter((r) => r > 0)
      overallRatings[entry.id] = ratings.length
        ? Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10
        : 0
    }

    lockSession(overallRatings)

    updateMonthSummary(session.id, {
      status: 'done',
      picks: toMonthPicks(session),
      overallRatings,
    })

    try {
      await saveToRemote()
    } catch {
      // Local state is already updated; remote failure is non-blocking
    }

    setIsEnding(false)
    onEndMeeting(overallRatings)
  }

  const wrapUp = (
    <section className="rounded-xl p-4 sm:p-5 space-y-4" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}>
      <div>
        <h2 className="text-lg font-bold">Wrap up</h2>
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
          Generate a discussion guide to email the crew, then end the meeting to lock in the ratings.
        </p>
      </div>

      <div className="flex gap-2 flex-wrap items-center">
        <button className="btn-primary tap" onClick={handleGenerate} disabled={isGenerating}>
          {isGenerating ? 'Writing the guide…' : summary ? '↻ Regenerate guide' : 'Generate discussion guide'}
        </button>
        <button
          className="btn-ghost tap"
          style={{ background: 'var(--success-text)', color: '#fff', borderColor: 'var(--success-text)' }}
          onClick={handleEndMeeting}
          disabled={isEnding || isGenerating}
        >
          {isEnding ? 'Ending…' : '✓ End meeting & lock ratings'}
        </button>
      </div>

      {isGenerating && (
        <p role="status" aria-live="polite" className="text-sm" style={{ color: 'var(--text-secondary)' }}>
          This can take up to a minute. You can keep reading the notes above while it works.
        </p>
      )}

      {genError && (
        <Banner
          tone="danger"
          action={<button className="btn-ghost text-xs" onClick={handleGenerate} disabled={isGenerating}>Try again</button>}
        >
          {genError.includes('503') || genError.includes('504') || /time/i.test(genError)
            ? 'The guide took too long to come back. Try again.'
            : genError}
        </Banner>
      )}

      {summary && (
        <div className="rounded-lg p-4" style={{ background: 'var(--bg)', border: '1px solid var(--border)' }}>
          <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
            <h3 className="text-sm font-semibold">Discussion guide</h3>
            <div className="flex items-center gap-2">
              {emailStatus === 'sent' && <span className="text-xs" style={{ color: 'var(--success-text)' }}>✓ Sent to crew</span>}
              {emailStatus === 'sending' && <span className="text-xs" style={{ color: 'var(--text-muted)' }}>Sending…</span>}
              {emailStatus === 'error' && (
                <button className="btn-ghost text-xs" onClick={() => sendEmail(summary)}>↻ Resend email</button>
              )}
              <button
                className="btn-ghost text-xs"
                onClick={async () => {
                  await navigator.clipboard.writeText(summary)
                  setCopied(true)
                  setTimeout(() => setCopied(false), 2000)
                }}
              >
                {copied ? '✓ Copied' : 'Copy'}
              </button>
            </div>
          </div>
          <div className="text-sm leading-relaxed" dangerouslySetInnerHTML={{ __html: renderMarkdown(summary) }} />
        </div>
      )}
    </section>
  )

  const albumFor = (i: number) => (
    <AlbumSection
      key={session.entries[i].id}
      entry={session.entries[i]}
      insight={insights[i]}
      allMerged={allMerged}
      viewMode={viewMode}
      onViewMode={setViewMode}
    />
  )

  const stepLabel =
    step === 0 ? 'Overview' : step === lastStep ? 'Wrap up' : `${session.entries[step - 1].selector}'s pick`

  return (
    <div className="space-y-4 pb-24">
      {/* Header */}
      <div className="rounded-xl p-4 flex items-center justify-between flex-wrap gap-3" style={{ background: 'var(--accent-light)', border: '1px solid var(--accent)' }}>
        <div>
          <h2 className="text-base font-bold" style={{ color: 'var(--accent)' }}>Meeting in progress</h2>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            {mode === 'guided' ? `Step ${step + 1} of ${lastStep + 1} · ${stepLabel}` : 'Showing every album on one page'}
          </p>
        </div>
        <div className="flex gap-1 p-1 rounded-lg" role="group" aria-label="Meeting layout" style={{ background: 'var(--bg)', border: '1px solid var(--border)' }}>
          {([['guided', 'Step through'], ['all', 'Show all']] as const).map(([m, label]) => (
            <button
              key={m}
              aria-pressed={mode === m}
              className="px-3 py-1.5 text-xs rounded-md font-medium transition-colors"
              style={{ background: mode === m ? 'var(--accent)' : 'transparent', color: mode === m ? '#fff' : 'var(--text-secondary)' }}
              onClick={() => setMode(m)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {mode === 'all' ? (
        <>
          <Overview entries={session.entries} insights={insights} standouts={standouts} />
          {session.entries.map((_, i) => albumFor(i))}
          {wrapUp}
        </>
      ) : (
        <>
          {step === 0 && (
            <Overview entries={session.entries} insights={insights} standouts={standouts} onStart={() => setStep(1)} />
          )}
          {step > 0 && step < lastStep && albumFor(step - 1)}
          {step === lastStep && wrapUp}

          {/* Step nav */}
          <nav
            aria-label="Meeting steps"
            className="fixed bottom-0 inset-x-0 z-30 border-t px-4 py-3"
            style={{ background: 'var(--bg)', borderColor: 'var(--border)' }}
          >
            <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
              <button className="btn-ghost tap" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>
                ← Previous
              </button>
              <ol className="flex items-center gap-1.5" aria-label="Progress">
                {Array.from({ length: lastStep + 1 }, (_, i) => (
                  <li key={i}>
                    <button
                      aria-label={i === 0 ? 'Overview' : i === lastStep ? 'Wrap up' : `${session.entries[i - 1].selector}'s pick`}
                      aria-current={i === step ? 'step' : undefined}
                      onClick={() => setStep(i)}
                      className="w-3 h-3 rounded-full"
                      style={{ background: i === step ? 'var(--accent)' : 'var(--border)' }}
                    />
                  </li>
                ))}
              </ol>
              <button className="btn-primary tap" onClick={() => setStep((s) => Math.min(lastStep, s + 1))} disabled={step === lastStep}>
                Next →
              </button>
            </div>
          </nav>
        </>
      )}
    </div>
  )
}
