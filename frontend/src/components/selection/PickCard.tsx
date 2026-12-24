import { useState } from 'react'
import type { Entry } from '../../types'
import { api } from '../../api/client'
import { useSessionStore } from '../../store/sessionStore'
import Cover from '../ui/Cover'

interface Props {
  entry: Entry
  onChange: (updates: Partial<Entry>) => void
  onSave: () => Promise<void> | void
  isSaving: boolean
}

function TracklistEditor({
  tracks,
  onChange,
}: {
  tracks: string[]
  onChange: (t: string[]) => void
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<string[]>([])

  if (!tracks.length) return null

  if (editing) {
    return (
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
          Edit tracklist
        </p>
        <div className="space-y-1 max-h-52 overflow-y-auto pr-1">
          {draft.map((track, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <span
                className="text-xs w-5 text-right flex-shrink-0"
                style={{ color: 'var(--text-muted)' }}
              >
                {i + 1}.
              </span>
              <input
                value={track}
                onChange={(e) => {
                  const next = [...draft]
                  next[i] = e.target.value
                  setDraft(next)
                }}
                className="flex-1 rounded px-2 py-0.5 text-xs outline-none"
                style={{
                  background: 'var(--bg)',
                  border: '1px solid var(--border)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>
          ))}
        </div>
        <div className="flex gap-1.5">
          <button
            className="btn-primary text-xs px-3 py-1.5"
            onClick={() => {
              onChange(draft.filter((t) => t.trim()))
              setEditing(false)
            }}
          >
            ✓ Confirm
          </button>
          <button
            className="btn-ghost text-xs px-3 py-1.5"
            onClick={() => setEditing(false)}
          >
            Cancel
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex items-start justify-between gap-2">
      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
        {tracks.length} tracks · {tracks.slice(0, 3).join(', ')}
        {tracks.length > 3 ? '…' : ''}
      </p>
      <button
        className="text-xs flex-shrink-0 underline"
        style={{ color: 'var(--accent)' }}
        onClick={() => {
          setDraft([...tracks])
          setEditing(true)
        }}
      >
        View / edit all
      </button>
    </div>
  )
}

export default function PickCard({ entry, onChange, onSave, isSaving }: Props) {
  const [artist, setArtist] = useState(entry.artist || '')
  const [album, setAlbum] = useState(entry.title || '')
  const [isLooking, setIsLooking] = useState(false)
  const [lookupError, setLookupError] = useState('')
  const alreadyLooked = entry.tracklist.length > 0 || entry.genre_tags.length > 0

  // Lookup result held in local state until the user confirms — calling onChange()
  // immediately would update the Zustand session, trigger getPhase → 'listening',
  // and switch the view to ListeningView before the user can confirm the pick.
  const [pending, setPending] = useState<Partial<Entry> | null>(alreadyLooked ? entry : null)
  // Step 1 = find, step 2 = review & lock in
  const [step, setStep] = useState<1 | 2>(alreadyLooked ? 2 : 1)

  const display = {
    artist: pending?.artist ?? entry.artist,
    title: pending?.title ?? entry.title,
    cover: pending?.cover_url ?? entry.cover_url,
    tracks: pending?.tracklist ?? entry.tracklist,
    tags: pending?.genre_tags ?? entry.genre_tags,
    year: pending?.year ?? entry.year,
    format: pending?.format ?? entry.format,
  }

  const inputStyle = {
    background: 'var(--bg)',
    border: '1px solid var(--border)',
    color: 'var(--text-primary)',
  }

  async function handleLookup() {
    if (!artist.trim() || !album.trim()) return
    setIsLooking(true)
    setLookupError('')
    try {
      const result = await api.lookupAlbum({ artist: artist.trim(), album: album.trim() })
      // Hold in local state — do NOT call onChange yet (would trigger phase change)
      setPending({
        artist: artist.trim(),
        title: album.trim(),
        about_band: result.about_band,
        about_album: result.about_album,
        genre_tags: result.genre_tags,
        year: result.year,
        format: result.format,
        fun_facts: result.fun_facts,
        tracklist: result.tracklist,
        external_link: result.external_link,
        cover_url: result.cover_url,
        badge_emoji: entry.badge_emoji,
      })
      setStep(2)
    } catch (e) {
      setLookupError((e as Error).message)
    } finally {
      setIsLooking(false)
    }
  }

  async function handleConfirm() {
    // Commit the pending result to the parent Zustand store.
    // Zustand's set() is synchronous, so saveToRemote's get() sees the update immediately.
    const updates = pending ?? { artist: artist.trim(), title: album.trim() }
    onChange(updates)
    await onSave()
    // Best-effort email to the whole crew; the server reads the saved pick back
    // from DynamoDB, so a failed save simply yields a 404 here. Never block the UI.
    const sessionId = useSessionStore.getState().session?.id
    if (sessionId && (updates.title || entry.title)) {
      api.notifyPick({ sessionId, entryId: entry.id }).catch(() => {})
    }
  }

  const lookupMessage = lookupError
    ? lookupError.includes('503') || lookupError.includes('configured') || lookupError.includes('502')
      ? "Couldn't find that album automatically. Check the spelling, or save it without details."
      : `Lookup failed: ${lookupError}`
    : ''

  const canSearch = !!artist.trim() && !!album.trim()

  return (
    <div className="rounded-xl p-4 sm:p-5 space-y-4" style={{ background: 'var(--bg-surface)', border: '1.5px solid var(--border)' }}>
      {/* Header + step indicator */}
      <div className="flex items-center gap-2">
        <span
          className="w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold flex-shrink-0"
          style={{ background: 'var(--accent)', color: '#fff' }}
          aria-hidden
        >
          {entry.selector[0]?.toUpperCase()}
        </span>
        <span className="font-bold text-sm uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
          {entry.selector}'s pick
        </span>
        <ol className="ml-auto flex items-center gap-2 text-xs font-semibold" aria-label="Steps">
          {['Find', 'Review & lock in'].map((label, i) => {
            const n = (i + 1) as 1 | 2
            const active = step === n
            return (
              <li
                key={label}
                aria-current={active ? 'step' : undefined}
                className="flex items-center gap-1.5"
                style={{ color: active ? 'var(--accent)' : 'var(--text-muted)' }}
              >
                <span
                  className="w-5 h-5 rounded-full flex items-center justify-center"
                  style={{
                    background: active ? 'var(--accent)' : 'transparent',
                    color: active ? '#fff' : 'var(--text-muted)',
                    border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
                  }}
                >
                  {n}
                </span>
                <span className={active ? '' : 'hidden sm:inline'}>{label}</span>
              </li>
            )
          })}
        </ol>
      </div>

      {step === 1 && (
        <>
          <div className="space-y-2">
            <label className="block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              Band / artist
              <input
                type="text"
                value={artist}
                onChange={(e) => setArtist(e.target.value)}
                className="mt-1 w-full rounded-lg px-3 py-2.5 text-sm outline-none font-normal"
                style={inputStyle}
                autoComplete="off"
              />
            </label>
            <label className="block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              Album title
              <input
                type="text"
                value={album}
                onChange={(e) => setAlbum(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleLookup()}
                className="mt-1 w-full rounded-lg px-3 py-2.5 text-sm outline-none font-normal"
                style={inputStyle}
                autoComplete="off"
              />
            </label>
          </div>

          {lookupMessage && <p role="alert" className="text-sm" style={{ color: 'var(--danger-text)' }}>{lookupMessage}</p>}

          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <button className="btn-primary justify-center tap" onClick={handleLookup} disabled={isLooking || !canSearch}>
              {isLooking ? 'Finding…' : 'Find album →'}
            </button>
            <button
              className="text-sm underline text-left"
              style={{ color: 'var(--text-secondary)' }}
              onClick={handleConfirm}
              disabled={isSaving || !canSearch}
              title="Saves the pick as typed, with no cover, tracklist or notes. You can edit it later."
            >
              {isSaving ? 'Saving…' : 'Skip lookup and save as typed'}
            </button>
          </div>
        </>
      )}

      {step === 2 && (
        <>
          <p className="text-sm font-semibold">Is this the right album?</p>
          <div className="flex gap-4 items-start">
            <Cover src={display.cover} alt={`${display.title} cover`} size={112} emoji={entry.badge_emoji} />
            <div className="min-w-0 flex-1 space-y-2">
              <div>
                <h3 className="text-lg font-bold leading-tight">{display.artist}</h3>
                <p className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>{display.title}</p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {display.year > 0 && <span className="pill">{display.year}</span>}
                {display.format !== 'Other' && <span className="pill">{display.format}</span>}
                {display.tags.map((t) => <span key={t} className="pill">{t}</span>)}
              </div>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Streaming matches sometimes pick a reissue. Check the year and tracklist match your copy.
              </p>
            </div>
          </div>

          <TracklistEditor
            tracks={display.tracks}
            onChange={(tracks) => setPending((prev) => ({ ...(prev ?? {}), tracklist: tracks }))}
          />

          <div className="pt-1 space-y-2">
            <div className="flex flex-col-reverse sm:flex-row gap-2">
              <button className="btn-ghost justify-center tap" onClick={() => setStep(1)} disabled={isSaving}>
                ← Not it — search again
              </button>
              <button className="btn-primary justify-center tap sm:flex-1" onClick={handleConfirm} disabled={isSaving}>
                {isSaving ? 'Saving…' : 'Lock in pick & notify the crew'}
              </button>
            </div>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              This saves your pick and emails the crew a link to listen.
            </p>
          </div>
        </>
      )}
    </div>
  )
}
