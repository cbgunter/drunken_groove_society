import { useState } from 'react'
import type { Session, Entry, TrackReaction } from '../../types'
import { useSessionStore } from '../../store/sessionStore'
import { useListeningStore } from '../../store/listeningStore'
import EntryMeta from '../entry/EntryMeta'
import Cover from '../ui/Cover'
import RatingPicker from './RatingPicker'
import SavedPasses from './SavedPasses'
import { REACTIONS, reactionConfig } from './reactions'

interface Props {
  session: Session
  identity: { userId: string; userName: string }
  locked: boolean
}

// One track = one row: tap a reaction (one tap, no text needed), optionally add
// a note. Notes open inline so you never lose your place in the list.
function TrackList({
  tracks,
  trackNotes,
  trackReactions,
  onChange,
  onReaction,
  readOnly,
}: {
  tracks: string[]
  trackNotes: Record<string, string>
  trackReactions: Record<string, TrackReaction>
  onChange: (track: string, note: string) => void
  onReaction: (track: string, reaction: TrackReaction | null) => void
  readOnly: boolean
}) {
  const [openTrack, setOpenTrack] = useState<string | null>(null)

  if (!tracks.length) return null

  return (
    <div>
      <h4 className="text-xs font-semibold uppercase tracking-wide mb-2" style={{ color: 'var(--text-muted)' }}>
        Track by track
      </h4>
      <ol className="rounded-lg overflow-hidden" style={{ border: '1px solid var(--border)' }}>
        {tracks.map((track, i) => {
          const note = trackNotes[track] ?? ''
          const reaction = trackReactions[track]
          const isOpen = openTrack === track
          return (
            <li
              key={`${i}-${track}`}
              className="px-3 py-2 border-b last:border-b-0"
              style={{ borderColor: 'var(--border)', background: 'var(--bg)' }}
            >
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs w-5 text-right flex-shrink-0" style={{ color: 'var(--text-muted)' }}>{i + 1}</span>
                <span className="flex-1 min-w-[8rem] text-sm font-medium">{track}</span>

                {readOnly ? (
                  reaction && (
                    <span
                      className="text-xs font-medium px-2 py-1 rounded-full"
                      style={{ background: reactionConfig(reaction).bg, color: reactionConfig(reaction).text }}
                    >
                      {reactionConfig(reaction).glyph} {reactionConfig(reaction).label}
                    </span>
                  )
                ) : (
                  <div className="flex items-center gap-1" role="group" aria-label={`How did ${track} land?`}>
                    {REACTIONS.map((r) => {
                      const selected = reaction === r.value
                      return (
                        <button
                          key={r.value}
                          aria-pressed={selected}
                          onClick={() => onReaction(track, selected ? null : r.value)}
                          className="px-2.5 rounded-full text-xs font-medium transition-colors"
                          style={{
                            minHeight: 36,
                            background: selected ? r.bg : 'transparent',
                            border: `1px solid ${selected ? r.border : 'var(--border)'}`,
                            color: selected ? r.text : 'var(--text-secondary)',
                          }}
                        >
                          <span aria-hidden>{r.glyph}</span>
                          <span className="ml-1">{r.label}</span>
                        </button>
                      )
                    })}
                  </div>
                )}

                {!readOnly && (
                  <button
                    onClick={() => setOpenTrack(isOpen ? null : track)}
                    aria-expanded={isOpen}
                    aria-label={`${note.trim() ? 'Edit note' : 'Add note'} for ${track}`}
                    className="px-2.5 rounded-lg text-xs font-medium"
                    style={{
                      minHeight: 36,
                      border: `1px solid ${note.trim() ? 'var(--accent)' : 'var(--border)'}`,
                      color: note.trim() ? 'var(--accent)' : 'var(--text-secondary)',
                      background: note.trim() ? 'var(--accent-light)' : 'transparent',
                    }}
                  >
                    {note.trim() ? 'Note ✓' : '+ Note'}
                  </button>
                )}
              </div>

              {!isOpen && note.trim() && (
                <p className="text-xs mt-1 ml-7 truncate" style={{ color: 'var(--text-secondary)' }}>{note}</p>
              )}
              {readOnly && note.trim() && (
                <p className="text-sm mt-1 ml-7" style={{ color: 'var(--text-primary)' }}>{note}</p>
              )}

              {isOpen && !readOnly && (
                <textarea
                  autoFocus
                  aria-label={`Note for ${track}`}
                  className="mt-2 ml-7 w-[calc(100%-1.75rem)] rounded-lg px-3 py-2 text-sm resize-y min-h-[72px] outline-none"
                  style={{ background: 'var(--bg-surface)', border: '1px solid var(--accent)', color: 'var(--text-primary)' }}
                  placeholder="What stood out about this track?"
                  value={note}
                  onChange={(e) => onChange(track, e.target.value)}
                />
              )}
            </li>
          )
        })}
      </ol>
    </div>
  )
}

function SamplePlayer({ url }: { url: string }) {
  const [open, setOpen] = useState(false)

  function getEmbedUrl(rawUrl: string): string | null {
    if (rawUrl.includes('open.spotify.com/')) {
      try {
        const path = new URL(rawUrl).pathname
        return `https://open.spotify.com/embed${path}`
      } catch {
        return null
      }
    }
    const ytMatch = rawUrl.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([A-Za-z0-9_-]+)/)
    if (ytMatch) return `https://www.youtube.com/embed/${ytMatch[1]}`
    return null
  }

  const embedUrl = getEmbedUrl(url)
  if (!embedUrl) return null

  const isSpotify = url.includes('spotify.com')

  return (
    <div className="space-y-1.5">
      <button
        className="text-xs flex items-center gap-1"
        style={{ color: 'var(--accent)' }}
        onClick={() => setOpen(!open)}
      >
        {open ? '▾ Hide player' : '▸ Play sample'}
      </button>
      {open && (
        <iframe
          src={embedUrl}
          width="100%"
          height={isSpotify ? 152 : 200}
          frameBorder="0"
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
          allowFullScreen
          loading="lazy"
          title="Music player"
          style={{ borderRadius: '8px', display: 'block' }}
        />
      )}
    </div>
  )
}

function ListeningHints({ entry }: { entry: Entry }) {
  const hasContent = entry.about_band || entry.about_album || entry.fun_facts.length > 0

  if (!hasContent) return null

  return (
    <div
      className="rounded-xl p-4 space-y-3"
      style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}
    >
      <h3 className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--accent)' }}>
        Listening Hints
      </h3>

      {entry.about_band && (
        <div>
          <p className="text-xs font-semibold mb-0.5" style={{ color: 'var(--text-secondary)' }}>About the band</p>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-primary)' }}>{entry.about_band}</p>
        </div>
      )}
      {entry.about_album && (
        <div>
          <p className="text-xs font-semibold mb-0.5" style={{ color: 'var(--text-secondary)' }}>About the album</p>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-primary)' }}>{entry.about_album}</p>
        </div>
      )}

      {entry.fun_facts.length > 0 && (
        <div>
          <p className="text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>Quick facts</p>
          <ul className="space-y-1">
            {entry.fun_facts.map((fact, i) => (
              <li key={i} className="text-xs leading-relaxed flex gap-1.5" style={{ color: 'var(--text-primary)' }}>
                <span className="flex-shrink-0" style={{ color: 'var(--accent)' }}>•</span>
                {fact}
              </li>
            ))}
          </ul>
        </div>
      )}

    </div>
  )
}

export default function ListeningView({ session, identity, locked }: Props) {
  const { activeEntryId, setActiveEntry } = useSessionStore()
  const {
    getDraft, setDraft,
    setRating, getRating,
    getPasses, getDraftPassId, saveDraft,
    getTrackReactions, setTrackReaction,
    getPickerNote, setPickerNote,
    isSaving, saveError,
    hydrationStatus,
  } = useListeningStore()

  const activeEntry = session.entries.find((e) => e.id === activeEntryId) ?? session.entries[0]
  const dirtyFields = useListeningStore((s) => (activeEntry ? s.dirty[`${session.id}:${activeEntry.id}`] : undefined))

  if (!activeEntry) return null

  const albumNotes = getDraft(session.id, activeEntry.id, 'album')
  const trackNotes = getDraft(session.id, activeEntry.id, 'tracks') as Record<string, string>
  const trackReactions = getTrackReactions(session.id, activeEntry.id)
  const pickerNote = getPickerNote(session.id, activeEntry.id)
  const rating = getRating(session.id, activeEntry.id)
  // A saved pass whose id is still the draft's means the user kept typing
  // after a save — it lives in the text box, not in the saved list.
  const draftPassId = getDraftPassId(session.id, activeEntry.id)
  const savedPasses = getPasses(session.id, activeEntry.id).filter((p) => p.id !== draftPassId)

  const isPicker = activeEntry.selector === identity.userName

  const isHydrating = hydrationStatus[session.id] === 'loading'
  const hasDraft =
    (typeof albumNotes === 'string' && albumNotes.trim().length > 0) ||
    Object.values(trackNotes ?? {}).some((n) => n.trim().length > 0)
  const hasLocalContent = hasDraft || Object.keys(trackNotes).length > 0 || savedPasses.length > 0 || rating > 0 || !!pickerNote
  const hasUnsaved = hasDraft || (dirtyFields?.length ?? 0) > 0

  async function handleSave() {
    await saveDraft(session.id, activeEntry.id)
  }

  const saveStatus = isSaving
    ? { text: 'Saving…', tone: 'var(--text-secondary)' }
    : saveError
      ? { text: "Couldn't save. Your notes are still on this device.", tone: 'var(--danger-text)' }
      : hasUnsaved
        ? { text: 'Not shared with the crew yet', tone: 'var(--warn-text)' }
        : { text: '✓ All saved', tone: 'var(--success-text)' }

  return (
    <div className="space-y-4 pb-24">
      {/* Album tabs */}
      <div role="tablist" aria-label="Albums" className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
        {session.entries.map((entry) => {
          const isActive = entry.id === activeEntry.id
          return (
            <button
              key={entry.id}
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveEntry(entry.id)}
              className="flex items-center gap-2 pl-1.5 pr-3 py-1.5 rounded-lg text-sm font-medium whitespace-nowrap flex-shrink-0 transition-colors"
              style={{
                background: isActive ? 'var(--accent)' : 'var(--bg-surface)',
                color: isActive ? '#fff' : 'var(--text-secondary)',
                border: `1px solid ${isActive ? 'var(--accent)' : 'var(--border)'}`,
              }}
            >
              <Cover src={entry.cover_url} emoji={entry.badge_emoji} alt="" size={32} />
              <span className="text-left">
                <span className="block leading-tight">{entry.selector}{entry.selector === identity.userName ? ' (you)' : ''}</span>
                <span className="block text-xs leading-tight max-w-[140px] truncate" style={{ opacity: 0.8 }}>
                  {entry.title || 'No pick yet'}
                </span>
              </span>
            </button>
          )
        })}
      </div>

      {/* Album card */}
      <div role="tabpanel" className="rounded-xl p-4 space-y-3" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}>
        <EntryMeta entry={activeEntry} />

        {activeEntry.external_link && (
          <div className="space-y-2">
            <a
              href={activeEntry.external_link.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-sm font-medium"
              style={{ background: 'var(--accent)', color: '#fff' }}
            >
              ▶ {activeEntry.external_link.label}
            </a>
            <SamplePlayer url={activeEntry.external_link.url} />
          </div>
        )}
      </div>

      <ListeningHints entry={activeEntry} />

      {/* Notes */}
      <div className="rounded-xl p-4 space-y-5" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)' }}>
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h3 className="text-base font-semibold">Your listen</h3>
          <RatingPicker value={rating} onChange={(v) => setRating(session.id, activeEntry.id, v)} readOnly={locked} />
        </div>

        {isHydrating && !hasLocalContent ? (
          <div className="flex items-center justify-center py-8">
            <div
              className="animate-spin rounded-full h-6 w-6 border-2"
              style={{ borderColor: 'var(--accent)', borderTopColor: 'transparent' }}
              role="status"
              aria-label="Loading your notes"
            />
          </div>
        ) : (
          <>
            {isPicker && (
              <div className="rounded-lg p-3 space-y-1.5" style={{ background: 'var(--bg)', border: '1px dashed var(--accent)' }}>
                <label htmlFor="picker-note" className="block text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--accent)' }}>
                  Why did you pick this album?
                </label>
                <textarea
                  id="picker-note"
                  className="w-full rounded-lg px-3 py-2 text-sm resize-y min-h-[72px] outline-none"
                  style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', color: 'var(--text-primary)', lineHeight: '1.6' }}
                  placeholder="What made you want to bring this one to the group?"
                  value={pickerNote}
                  readOnly={locked}
                  onChange={(e) => !locked && setPickerNote(session.id, activeEntry.id, e.target.value)}
                />
                {!locked && (
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Shown to the group at the start of your album's discussion.
                  </p>
                )}
              </div>
            )}

            <TrackList
              tracks={activeEntry.tracklist}
              trackNotes={typeof trackNotes === 'object' ? trackNotes : {}}
              trackReactions={trackReactions}
              onChange={(track, note) => {
                const next = { ...(typeof trackNotes === 'object' ? trackNotes : {}), [track]: note }
                setDraft(session.id, activeEntry.id, 'tracks', next)
              }}
              onReaction={(track, reaction) => setTrackReaction(session.id, activeEntry.id, track, reaction)}
              readOnly={locked}
            />

            <div>
              <label htmlFor="album-notes" className="block text-xs font-semibold uppercase tracking-wide mb-1.5" style={{ color: 'var(--text-muted)' }}>
                {savedPasses.length > 0 ? `Overall notes · listen ${savedPasses.length + 1}` : 'Overall notes'}
              </label>
              <textarea
                id="album-notes"
                className="w-full rounded-lg px-3 py-2.5 text-sm resize-y min-h-[140px] outline-none"
                style={{ background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text-primary)', lineHeight: '1.6' }}
                placeholder="Overall impressions, themes, how it made you feel…"
                value={typeof albumNotes === 'string' ? albumNotes : ''}
                readOnly={locked}
                onChange={(e) => !locked && setDraft(session.id, activeEntry.id, 'album', e.target.value)}
              />
            </div>

            <SavedPasses sessionId={session.id} entryId={activeEntry.id} passes={savedPasses} locked={locked} />
          </>
        )}
      </div>

      {/* Sticky save bar: status always visible, one clear action */}
      {!locked && (
        <div
          className="fixed bottom-0 inset-x-0 z-30 border-t px-4 py-3"
          style={{ background: 'var(--bg)', borderColor: 'var(--border)' }}
        >
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-3 flex-wrap">
            <div className="min-w-0">
              <p role="status" aria-live="polite" className="text-sm font-medium" style={{ color: saveStatus.tone }}>
                {saveStatus.text}
              </p>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Each save records one listen. Listens from your other devices are kept too.
              </p>
            </div>
            <button className="btn-primary tap" onClick={handleSave} disabled={isSaving || !hasUnsaved}>
              {isSaving ? 'Saving…' : saveError ? 'Retry' : 'Save listen'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
