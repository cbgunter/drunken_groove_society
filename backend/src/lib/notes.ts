// Per-user, per-entry notes: an ordered list of timestamped "passes" (one per
// listen) plus a few scalar fields. Merging is a union of passes by id, so two
// devices that each add a pass never clobber each other.

export type Reaction = 'loved' | 'mixed' | 'meh'

export interface PassVersion {
  updatedAt: string
  albumNotes: string
  trackNotes: Record<string, string>
}

export interface NotePass {
  id: string
  savedAt: string // when the pass was first saved
  updatedAt: string // last edit — decides which copy wins if the same id is edited twice
  albumNotes: string
  trackNotes: Record<string, string>
  history?: PassVersion[] // superseded versions of this pass, newest first
}

export interface EntryNotes {
  passes: NotePass[]
  rating?: number
  ratingAt?: string
  trackReactions?: Record<string, Reaction>
  trackReactionsAt?: string
  pickerNote?: string
  pickerNoteAt?: string
  savedAt?: string
}

export const MAX_PASSES_PER_ENTRY = 100
export const MAX_HISTORY_PER_PASS = 10
export const LEGACY_PASS_ID = 'legacy'

const REACTIONS = new Set<string>(['loved', 'mixed', 'meh'])

function str(v: unknown): string {
  return typeof v === 'string' ? v : ''
}

function strMap(v: unknown): Record<string, string> {
  const out: Record<string, string> = {}
  if (v && typeof v === 'object') {
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      if (typeof val === 'string') out[k] = val
    }
  }
  return out
}

function hasContent(albumNotes: string, trackNotes: Record<string, string>): boolean {
  return !!albumNotes.trim() || Object.values(trackNotes).some((n) => n.trim())
}

function sameContent(
  a: { albumNotes: string; trackNotes: Record<string, string> },
  b: { albumNotes: string; trackNotes: Record<string, string> },
): boolean {
  if (a.albumNotes !== b.albumNotes) return false
  const ak = Object.keys(a.trackNotes)
  if (ak.length !== Object.keys(b.trackNotes).length) return false
  return ak.every((k) => a.trackNotes[k] === b.trackNotes[k])
}

export function sanitizePass(raw: unknown): NotePass | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const id = str(r.id)
  if (!id || id.length > 64) return null
  const savedAt = str(r.savedAt)
  const history: PassVersion[] = Array.isArray(r.history)
    ? r.history
        .filter((h): h is Record<string, unknown> => !!h && typeof h === 'object')
        .map((h) => ({ updatedAt: str(h.updatedAt), albumNotes: str(h.albumNotes), trackNotes: strMap(h.trackNotes) }))
        .slice(0, MAX_HISTORY_PER_PASS)
    : []
  return {
    id,
    savedAt,
    updatedAt: str(r.updatedAt) || savedAt,
    albumNotes: str(r.albumNotes),
    trackNotes: strMap(r.trackNotes),
    ...(history.length ? { history } : {}),
  }
}

// Reads any stored shape. Entries written before the passes model were a flat
// { albumNotes, trackNotes, rating, ... } blob; those become one 'legacy' pass.
export function normalizeEntry(raw: unknown): EntryNotes {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  let passes: NotePass[]
  if (Array.isArray(r.passes)) {
    passes = r.passes.map(sanitizePass).filter((p): p is NotePass => !!p)
  } else {
    const albumNotes = str(r.albumNotes)
    const trackNotes = strMap(r.trackNotes)
    const savedAt = str(r.savedAt)
    passes = hasContent(albumNotes, trackNotes)
      ? [{ id: LEGACY_PASS_ID, savedAt, updatedAt: savedAt, albumNotes, trackNotes }]
      : []
  }

  const out: EntryNotes = { passes }
  if (typeof r.rating === 'number') out.rating = r.rating
  if (r.ratingAt) out.ratingAt = str(r.ratingAt)
  if (r.trackReactions && typeof r.trackReactions === 'object') {
    const tr: Record<string, Reaction> = {}
    for (const [k, v] of Object.entries(r.trackReactions as Record<string, unknown>)) {
      if (typeof v === 'string' && REACTIONS.has(v)) tr[k] = v as Reaction
    }
    out.trackReactions = tr
  }
  if (r.trackReactionsAt) out.trackReactionsAt = str(r.trackReactionsAt)
  if (typeof r.pickerNote === 'string') out.pickerNote = r.pickerNote
  if (r.pickerNoteAt) out.pickerNoteAt = str(r.pickerNoteAt)
  if (r.savedAt) out.savedAt = str(r.savedAt)
  return out
}

// Same id on both sides: the newer edit wins and the loser's content is kept in
// `history`, so a concurrent edit is never silently lost.
function mergePass(a: NotePass, b: NotePass): NotePass {
  const [winner, loser] = b.updatedAt >= a.updatedAt ? [b, a] : [a, b]
  const versions: PassVersion[] = [...(winner.history ?? []), ...(loser.history ?? [])]
  if (!sameContent(winner, loser)) {
    versions.push({ updatedAt: loser.updatedAt, albumNotes: loser.albumNotes, trackNotes: loser.trackNotes })
  }
  const seen = new Set<string>()
  const history = versions
    .filter((v) => !sameContent(v, winner))
    .sort((x, y) => y.updatedAt.localeCompare(x.updatedAt))
    .filter((v) => {
      const key = `${v.updatedAt}|${v.albumNotes}|${JSON.stringify(v.trackNotes)}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .slice(0, MAX_HISTORY_PER_PASS)
  const { history: _drop, ...rest } = winner
  return { ...rest, savedAt: a.savedAt && b.savedAt ? (a.savedAt < b.savedAt ? a.savedAt : b.savedAt) : a.savedAt || b.savedAt, ...(history.length ? { history } : {}) }
}

export function mergePasses(existing: NotePass[], incoming: NotePass[]): NotePass[] {
  const byId = new Map<string, NotePass>()
  for (const p of existing) byId.set(p.id, p)
  for (const p of incoming) {
    const prev = byId.get(p.id)
    byId.set(p.id, prev ? mergePass(prev, p) : p)
  }
  return [...byId.values()].sort((a, b) => a.savedAt.localeCompare(b.savedAt) || a.id.localeCompare(b.id))
}

export interface EntryPatch {
  passes?: unknown
  rating?: unknown
  ratingAt?: unknown
  trackReactions?: unknown
  trackReactionsAt?: unknown
  pickerNote?: unknown
  pickerNoteAt?: unknown
}

// Applies a client patch to the stored entry. Passes union by id; each scalar
// is last-writer-wins by its own timestamp (ties go to the incoming write).
export function applyPatch(existing: EntryNotes, patch: EntryPatch, now: string): EntryNotes {
  const next: EntryNotes = { ...existing }

  if (Array.isArray(patch.passes)) {
    const incoming = patch.passes.map(sanitizePass).filter((p): p is NotePass => !!p)
    // Incoming passes are the client's own writes — they carry no history of
    // their own; history is only ever built here, server-side.
    next.passes = mergePasses(existing.passes, incoming.map(({ history: _h, ...p }) => p))
    if (next.passes.length > MAX_PASSES_PER_ENTRY) throw new Error('Too many passes')
  }

  if (typeof patch.rating === 'number' && patch.rating >= 0 && patch.rating <= 5) {
    const at = str(patch.ratingAt)
    if (at >= (existing.ratingAt ?? '')) {
      next.rating = Math.round(patch.rating)
      next.ratingAt = at
    }
  }

  if (patch.trackReactions && typeof patch.trackReactions === 'object') {
    const at = str(patch.trackReactionsAt)
    if (at >= (existing.trackReactionsAt ?? '')) {
      next.trackReactions = normalizeEntry({ trackReactions: patch.trackReactions }).trackReactions ?? {}
      next.trackReactionsAt = at
    }
  }

  if (typeof patch.pickerNote === 'string') {
    const at = str(patch.pickerNoteAt)
    if (at >= (existing.pickerNoteAt ?? '')) {
      next.pickerNote = patch.pickerNote
      next.pickerNoteAt = at
    }
  }

  next.savedAt = now
  return next
}
