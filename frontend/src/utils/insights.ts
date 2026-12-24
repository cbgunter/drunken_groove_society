import type { Entry, TrackReaction, UserSessionNotes } from '../types'

// Where the crew lined up and where it split, computed straight from what
// people rated and reacted. Nothing generated: every line points at real input.

export interface PersonRating {
  name: string
  rating: number // 0 = didn't rate
}

export interface TrackAgreement {
  track: string
  reaction: TrackReaction
  names: string[]
}

export interface TrackSplit {
  track: string
  loved: string[]
  meh: string[]
}

export interface AlbumInsights {
  entryId: string
  ratings: PersonRating[]
  avg: number            // 0 if nobody rated
  spread: number         // max - min among rated (0 if fewer than 2 ratings)
  agreed: TrackAgreement[]
  split: TrackSplit[]
  untouched: string[]    // tracks nobody reacted to or wrote about
}

const nameOf = (u: UserSessionNotes) => u.userName || u.userId.slice(0, 6)

export function analyzeAlbum(entry: Entry, users: UserSessionNotes[]): AlbumInsights {
  const ratings = users.map((u) => ({ name: nameOf(u), rating: u.entries[entry.id]?.rating ?? 0 }))
  const rated = ratings.filter((r) => r.rating > 0).map((r) => r.rating)
  const avg = rated.length ? rated.reduce((a, b) => a + b, 0) / rated.length : 0
  const spread = rated.length > 1 ? Math.max(...rated) - Math.min(...rated) : 0

  const agreed: TrackAgreement[] = []
  const split: TrackSplit[] = []
  const untouched: string[] = []

  for (const track of entry.tracklist) {
    const byReaction: Record<TrackReaction, string[]> = { loved: [], mixed: [], meh: [] }
    let anySignal = false
    for (const u of users) {
      const rev = u.entries[entry.id]
      const reaction = rev?.trackReactions?.[track]
      if (reaction) byReaction[reaction].push(nameOf(u))
      if (reaction || rev?.passes?.some((p) => p.trackNotes?.[track]?.trim())) anySignal = true
    }
    if (!anySignal) untouched.push(track)

    if (byReaction.loved.length && byReaction.meh.length) {
      split.push({ track, loved: byReaction.loved, meh: byReaction.meh })
    } else {
      for (const reaction of ['loved', 'mixed', 'meh'] as TrackReaction[]) {
        if (byReaction[reaction].length >= 2) agreed.push({ track, reaction, names: byReaction[reaction] })
      }
    }
  }

  return { entryId: entry.id, ratings, avg, spread, agreed, split, untouched }
}

export interface SessionStandouts {
  highest?: { entry: Entry; avg: number }
  lowest?: { entry: Entry; avg: number }
  mostDivided?: { entry: Entry; spread: number }
}

export function analyzeSession(entries: Entry[], insights: AlbumInsights[]): SessionStandouts {
  const rated = insights
    .filter((i) => i.avg > 0)
    .map((i) => ({ entry: entries.find((e) => e.id === i.entryId)!, avg: i.avg, spread: i.spread }))
  if (!rated.length) return {}
  const sorted = [...rated].sort((a, b) => b.avg - a.avg)
  const divided = [...rated].sort((a, b) => b.spread - a.spread)[0]
  return {
    highest: sorted[0],
    lowest: sorted.length > 1 ? sorted[sorted.length - 1] : undefined,
    mostDivided: divided.spread >= 2 ? { entry: divided.entry, spread: divided.spread } : undefined,
  }
}
