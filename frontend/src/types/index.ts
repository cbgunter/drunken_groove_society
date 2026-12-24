export type EntryFormat = 'LP' | 'EP' | 'Single' | 'Live' | 'Compilation' | 'Other'

export interface ExternalLink {
  label: string
  url: string
}

export interface Entry {
  id: string
  selector: string       // crew member who picked this album
  artist: string
  title: string
  year: number
  format: EntryFormat
  genre_tags: string[]
  badge_emoji: string
  about_band: string
  about_album: string
  fun_facts: string[]
  tracklist: string[]
  external_link?: ExternalLink
  cover_url?: string     // album art (Spotify, else Cover Art Archive)
}

export type SessionPhase = 'selection' | 'listening' | 'done'

export interface Session {
  id: string        // the month, YYYY-MM
  title: string
  date: string      // YYYY-MM-DD (first day of month)
  entries: Entry[]
  phase: SessionPhase
  locked: boolean   // true after meeting is ended
  skipped?: boolean // picks were chosen but no meeting was held
  overallRatings?: Record<string, number> // entryId → avg combined rating
  createdAt: string
  updatedAt: string
}

export type TrackReaction = 'loved' | 'mixed' | 'meh'

// A superseded copy of a pass — kept server-side so no edit is ever truly lost
export interface PassVersion {
  updatedAt: string
  albumNotes: string
  trackNotes: Record<string, string>
}

// One listen. A user's notes for an album are an ordered list of these;
// devices merge by id, so passes added on different devices all survive.
export interface NotePass {
  id: string
  savedAt: string       // first saved
  updatedAt: string     // last edit — newer wins if the same pass is edited twice
  albumNotes: string
  trackNotes: Record<string, string>   // track name → note
  history?: PassVersion[]              // superseded versions, newest first
}

// A user's notes for one album. Scalars are last-writer-wins by their own *At.
export interface EntryNotes {
  passes: NotePass[]                   // chronological
  rating?: number                      // 1–5, 0/undefined = not rated
  ratingAt?: string
  trackReactions?: Record<string, TrackReaction>
  trackReactionsAt?: string
  pickerNote?: string                  // only the selector fills this in
  pickerNoteAt?: string
}

// What gets stored in DynamoDB per user per session
export interface UserSessionNotes {
  userId: string
  userName: string
  entries: Record<string, EntryNotes>  // entryId → notes
  updatedAt: string
}

export interface SessionNotes {
  sessionId: string
  users: UserSessionNotes[]
}

export interface LookupRequest {
  artist: string
  album: string
}

export interface LookupResult {
  about_band: string
  about_album: string
  genre_tags: string[]
  year: number
  format: EntryFormat
  fun_facts: string[]
  tracklist: string[]
  external_link?: { label: string; url: string }
  cover_url?: string
}

export interface SummaryRequest {
  session: Session
  allNotes: UserSessionNotes[]
}

export interface SummaryResponse {
  summary: string
}
