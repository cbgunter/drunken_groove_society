import type { EntryNotes, NotePass, TrackReaction } from '../types'

export const LEGACY_PASS_ID = 'legacy'

const REACTIONS = new Set(['loved', 'mixed', 'meh'])

export function newPassId(): string {
  return crypto.randomUUID()
}

export function passHasContent(p: { albumNotes: string; trackNotes: Record<string, string> }): boolean {
  return !!p.albumNotes?.trim() || Object.values(p.trackNotes ?? {}).some((n) => n?.trim())
}

export function sortPasses(passes: NotePass[]): NotePass[] {
  return [...passes].sort((a, b) => a.savedAt.localeCompare(b.savedAt) || a.id.localeCompare(b.id))
}

// Reads a notes entry from the API. The server already lifts old flat blobs to
// passes; this does the same defensively (e.g. a frontend deployed a moment
// before the backend) so the UI only ever sees EntryNotes.
export function normalizeEntry(raw: unknown): EntryNotes {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  let passes: NotePass[]
  if (Array.isArray(r.passes)) {
    passes = r.passes as NotePass[]
  } else {
    const albumNotes = typeof r.albumNotes === 'string' ? r.albumNotes : ''
    const trackNotes = (r.trackNotes && typeof r.trackNotes === 'object' ? r.trackNotes : {}) as Record<string, string>
    const savedAt = typeof r.savedAt === 'string' ? r.savedAt : ''
    passes = passHasContent({ albumNotes, trackNotes })
      ? [{ id: LEGACY_PASS_ID, savedAt, updatedAt: savedAt, albumNotes, trackNotes }]
      : []
  }
  const reactions: Record<string, TrackReaction> = {}
  for (const [k, v] of Object.entries((r.trackReactions ?? {}) as Record<string, string>)) {
    if (REACTIONS.has(v)) reactions[k] = v as TrackReaction
  }
  return {
    passes: sortPasses(passes),
    rating: typeof r.rating === 'number' ? r.rating : 0,
    ratingAt: r.ratingAt as string | undefined,
    trackReactions: reactions,
    trackReactionsAt: r.trackReactionsAt as string | undefined,
    pickerNote: typeof r.pickerNote === 'string' ? r.pickerNote : undefined,
    pickerNoteAt: r.pickerNoteAt as string | undefined,
  }
}

// Union by id; for the same id the later updatedAt wins.
export function mergePasses(a: NotePass[], b: NotePass[]): NotePass[] {
  const byId = new Map<string, NotePass>()
  for (const p of [...a, ...b]) {
    const prev = byId.get(p.id)
    if (!prev || p.updatedAt >= prev.updatedAt) byId.set(p.id, p)
  }
  return sortPasses([...byId.values()])
}

// Non-empty track notes for one track across passes, oldest first.
export function trackNotesFor(entry: EntryNotes | undefined, track: string): string[] {
  return (entry?.passes ?? []).map((p) => p.trackNotes?.[track]?.trim()).filter((n): n is string => !!n)
}

export function entryHasContent(entry: EntryNotes | undefined): boolean {
  if (!entry) return false
  return (
    entry.passes.some(passHasContent) ||
    (entry.rating ?? 0) > 0 ||
    !!entry.pickerNote?.trim() ||
    Object.keys(entry.trackReactions ?? {}).length > 0
  )
}
