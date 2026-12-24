import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Session } from '../types'

export type SessionStatus = 'empty' | 'picking' | 'listening' | 'done' | 'skipped'

export interface MonthPick {
  selector: string
  artist: string
  title: string
}

export interface MonthSummary {
  status: SessionStatus
  picks: MonthPick[]
  overallRatings?: Record<string, number> // entryId → combined avg rating (1-5)
}

export interface CalendarState {
  roster: [string, string, string] | null
  summaries: Record<string, MonthSummary>   // keyed by YYYY-MM
  localSessions: Record<string, Session>    // seed/draft sessions not yet in DynamoDB
  seedVersion: number                        // bumped when seed data changes

  setRoster: (members: [string, string, string]) => void
  updateMonthSummary: (month: string, summary: MonthSummary) => void
  getMonthSummary: (month: string) => MonthSummary
  putLocalSession: (session: Session) => void
  getLocalSession: (month: string) => Session | null
  removeLocalSession: (month: string) => void
  markSeeded: (version: number) => void
}

const EMPTY_SUMMARY: MonthSummary = { status: 'empty', picks: [] }

export const useCalendarStore = create<CalendarState>()(
  persist(
    (set, get) => ({
      roster: null,
      summaries: {},
      localSessions: {},
      seedVersion: 0,

      setRoster: (members) => set({ roster: members }),

      updateMonthSummary: (month, summary) =>
        set((s) => ({ summaries: { ...s.summaries, [month]: summary } })),

      getMonthSummary: (month) => get().summaries[month] ?? EMPTY_SUMMARY,

      putLocalSession: (session) =>
        set((s) => ({
          localSessions: { ...s.localSessions, [session.month]: session },
        })),

      getLocalSession: (month) => get().localSessions[month] ?? null,

      // Once a session is saved to DynamoDB, remove it from local cache
      removeLocalSession: (month) =>
        set((s) => {
          const next = { ...s.localSessions }
          delete next[month]
          return { localSessions: next }
        }),

      markSeeded: (version) => set({ seedVersion: version }),
    }),
    { name: 'dgs-calendar' },
  ),
)

// Active calendar: fixed Jan–Dec 2027. Earlier months live on the Archive page.
export const CALENDAR_START = '2027-01'
export const CALENDAR_END = '2027-12'

function monthRange(start: string, end: string): string[] {
  const months: string[] = []
  let [y, m] = start.split('-').map(Number)
  while (`${y}-${String(m).padStart(2, '0')}` <= end) {
    months.push(`${y}-${String(m).padStart(2, '0')}`)
    if (++m > 12) { m = 1; y++ }
  }
  return months
}

export function getCalendarMonths(): string[] {
  return monthRange(CALENDAR_START, CALENDAR_END)
}

// Archived months: project start (Dec 2025) through Dec 2026.
export function getArchiveMonths(): string[] {
  return monthRange('2025-12', '2026-12')
}

export function formatMonthLabel(month: string): { short: string; long: string } {
  const [year, mon] = month.split('-')
  const date = new Date(Number(year), Number(mon) - 1, 1)
  return {
    short: date.toLocaleString('default', { month: 'long' }),
    long: date.toLocaleString('default', { month: 'long', year: 'numeric' }),
  }
}

export function getCurrentMonth(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}
