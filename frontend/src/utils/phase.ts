import type { Session, SessionPhase } from '../types'
import type { SessionStatus } from '../store/calendarStore'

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
