import type { Session, SessionPhase } from '../types'
import type { MonthPick, SessionStatus } from '../store/calendarStore'

// What a given person should see for a session. A person can start listening
// once *their own* pick is saved, so this depends on who's asking.
export function getPhase(session: Session, userName: string): SessionPhase {
  if (session.locked || session.phase === 'done') return 'done'
  const myEntry = session.entries.find((e) => e.selector === userName)
  if (!myEntry || !myEntry.artist.trim() || !myEntry.title.trim()) return 'selection'
  return 'listening'
}

// The calendar-grid status of a session, independent of who's looking.
export function getMonthStatus(session: Session): SessionStatus {
  if (session.skipped) return 'skipped'
  if (session.locked || session.phase === 'done') return 'done'
  return session.entries.some((e) => e.artist.trim()) ? 'listening' : 'picking'
}

// The calendar-cell picks for a session. `entryId` keys overallRatings so a
// rating can never land on the wrong pick.
export function toMonthPicks(session: Session): MonthPick[] {
  return session.entries.map((e) => ({
    entryId: e.id,
    selector: e.selector,
    artist: e.artist,
    title: e.title,
    cover_url: e.cover_url,
  }))
}

export interface MemberProgress {
  name: string
  isMe: boolean
  picked: boolean
  entry?: Session['entries'][number]
}

export interface MonthBrief {
  state: 'not-started' | 'need-my-pick' | 'listening' | 'done' | 'skipped'
  headline: string
  detail: string
  cta: string
  members: MemberProgress[]
}

// What the home screen tells *this* person about the current month, in one
// glance: where things stand and the single next thing for them to do.
// `session` is null when nothing has been saved for the month yet.
export function describeMonth(
  session: Session | null,
  roster: readonly string[],
  userName: string,
): MonthBrief {
  const entryFor = (name: string) => session?.entries.find((e) => e.selector === name)
  const members: MemberProgress[] = roster.map((name) => {
    const entry = entryFor(name)
    return { name, isMe: name === userName, picked: !!entry && !!entry.artist.trim() && !!entry.title.trim(), entry }
  })
  const me = members.find((m) => m.isMe)
  const waiting = members.filter((m) => !m.picked && !m.isMe).map((m) => m.name)

  if (session?.skipped) {
    return { state: 'skipped', headline: 'No meeting this month', detail: 'The picks were made but the crew skipped the meeting.', cta: 'View picks', members }
  }
  if (session && (session.locked || session.phase === 'done')) {
    return { state: 'done', headline: 'Meeting complete', detail: 'Read back the notes and ratings.', cta: 'See the notes', members }
  }
  if (!me?.picked) {
    return {
      state: me ? 'need-my-pick' : 'not-started',
      headline: me ? 'Your pick is due' : 'Nothing picked yet',
      detail: waiting.length < members.length - 1
        ? `${members.length - 1 - waiting.length} of ${members.length - 1} others are in.`
        : 'Nobody has picked yet. Be the first.',
      cta: 'Pick your album',
      members,
    }
  }
  return {
    state: 'listening',
    headline: waiting.length ? `Waiting on ${waiting.join(' and ')}` : "Everyone's in",
    detail: waiting.length
      ? 'You can start on the picks that are in.'
      : 'Listen to all three, then meet.',
    cta: 'Start listening',
    members,
  }
}
