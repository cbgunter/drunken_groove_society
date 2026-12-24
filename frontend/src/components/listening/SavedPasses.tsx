import { useState } from 'react'
import type { NotePass } from '../../types'
import { useListeningStore } from '../../store/listeningStore'

interface Props {
  sessionId: string
  entryId: string
  passes: NotePass[]
  locked: boolean
}

function when(iso: string): string {
  if (!iso) return 'earlier'
  const diff = Date.now() - new Date(iso).getTime()
  const m = Math.floor(diff / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  return new Date(iso).toLocaleDateString()
}

const textareaStyle = {
  background: 'var(--bg)',
  border: '1px solid var(--accent)',
  color: 'var(--text-primary)',
  lineHeight: '1.6',
}

function PassCard({ sessionId, entryId, pass, index, locked }: { sessionId: string; entryId: string; pass: NotePass; index: number; locked: boolean }) {
  const editPass = useListeningStore((s) => s.editPass)
  const [editing, setEditing] = useState(false)
  const [album, setAlbum] = useState('')
  const [tracks, setTracks] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [showHistory, setShowHistory] = useState(false)

  const trackEntries = Object.entries(pass.trackNotes ?? {}).filter(([, n]) => n?.trim())
  const history = pass.history ?? []

  function startEdit() {
    setAlbum(pass.albumNotes)
    setTracks({ ...pass.trackNotes })
    setError('')
    setEditing(true)
  }

  async function save() {
    setBusy(true)
    setError('')
    try {
      await editPass(sessionId, entryId, pass.id, { albumNotes: album, trackNotes: tracks })
      setEditing(false)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="rounded-lg px-3 py-2.5 space-y-1.5"
      style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)' }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
          Listen {index + 1} · {when(pass.savedAt)}
          {pass.updatedAt > pass.savedAt && ' · edited'}
        </span>
        {!locked && !editing && (
          <button className="text-xs" style={{ color: 'var(--accent)' }} onClick={startEdit}>Edit</button>
        )}
      </div>

      {editing ? (
        <div className="space-y-2">
          <textarea
            className="w-full rounded-lg px-3 py-2 text-sm resize-y min-h-[100px] outline-none"
            style={textareaStyle}
            value={album}
            onChange={(e) => setAlbum(e.target.value)}
          />
          {Object.keys(tracks).map((track) => (
            <div key={track}>
              <label className="text-xs font-semibold" style={{ color: 'var(--accent)' }}>{track}</label>
              <textarea
                className="w-full rounded-lg px-3 py-1.5 text-sm resize-y min-h-[48px] outline-none"
                style={textareaStyle}
                value={tracks[track]}
                onChange={(e) => setTracks({ ...tracks, [track]: e.target.value })}
              />
            </div>
          ))}
          <div className="flex items-center gap-2">
            <button className="btn-primary text-xs" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
            <button className="btn-ghost text-xs" onClick={() => setEditing(false)} disabled={busy}>Cancel</button>
            {error && <span className="text-xs" style={{ color: 'var(--danger-text)' }}>{error}</span>}
          </div>
        </div>
      ) : (
        <>
          {pass.albumNotes && (
            <p className="text-sm whitespace-pre-wrap leading-relaxed" style={{ color: 'var(--text-primary)' }}>{pass.albumNotes}</p>
          )}
          {trackEntries.map(([track, note]) => (
            <div key={track} className="text-xs">
              <span className="font-semibold" style={{ color: 'var(--accent)' }}>{track}: </span>
              <span style={{ color: 'var(--text-secondary)' }}>{note}</span>
            </div>
          ))}
        </>
      )}

      {history.length > 0 && !editing && (
        <div>
          <button className="text-xs" style={{ color: 'var(--text-muted)' }} onClick={() => setShowHistory((v) => !v)}>
            {showHistory ? '▲' : '▼'} {history.length} earlier version{history.length > 1 ? 's' : ''}
          </button>
          {showHistory && (
            <div className="mt-1.5 space-y-2">
              {history.map((v, i) => (
                <div key={i} className="text-xs rounded px-2 py-1.5" style={{ opacity: 0.8, border: '1px dashed var(--border)' }}>
                  <div className="mb-0.5" style={{ color: 'var(--text-muted)' }}>{when(v.updatedAt)}</div>
                  {v.albumNotes && <p className="whitespace-pre-wrap" style={{ color: 'var(--text-secondary)' }}>{v.albumNotes}</p>}
                  {Object.entries(v.trackNotes ?? {}).map(([t, n]) =>
                    n?.trim() ? (
                      <div key={t}>
                        <span className="font-semibold" style={{ color: 'var(--accent)' }}>{t}: </span>
                        <span style={{ color: 'var(--text-secondary)' }}>{n}</span>
                      </div>
                    ) : null,
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// This user's saved listens for an album, oldest first. Each is editable; the
// previous text of an edited pass stays available under "earlier versions".
export default function SavedPasses({ sessionId, entryId, passes, locked }: Props) {
  if (!passes.length) return null
  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
        Your earlier listens
      </p>
      {passes.map((p, i) => (
        <PassCard key={p.id} sessionId={sessionId} entryId={entryId} pass={p} index={i} locked={locked} />
      ))}
    </div>
  )
}
