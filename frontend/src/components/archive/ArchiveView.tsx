import { useEffect, useState } from 'react'
import { api } from '../../api/client'
import type { Session } from '../../types'
import { useCalendarStore, getArchiveMonths, formatMonthLabel } from '../../store/calendarStore'

interface Props {
  onSelectMonth: (month: string) => void
  onBack: () => void
}

export default function ArchiveView({ onSelectMonth, onBack }: Props) {
  const { summaries, localSessions } = useCalendarStore()
  // Sessions saved to the server — covers months never opened on this device.
  const [remote, setRemote] = useState<Record<string, Session>>({})
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    Promise.all(
      getArchiveMonths().map((m) =>
        api.getSession(m).then((s) => [m, s] as const).catch(() => null),
      ),
    ).then((results) => {
      if (cancelled) return
      const next: Record<string, Session> = {}
      for (const r of results) if (r && r[1].entries?.length) next[r[0]] = r[1]
      setRemote(next)
      setLoading(false)
    })
    return () => { cancelled = true }
  }, [])

  const sessionFor = (m: string): Session | undefined => remote[m] ?? localSessions[m]
  const picksFor = (m: string) =>
    remote[m]?.entries.map((e) => ({ selector: e.selector, artist: e.artist, title: e.title })) ??
    summaries[m]?.picks ?? []

  // Newest first, grouped by year; months with no picks are omitted.
  const months = getArchiveMonths()
    .filter((m) => picksFor(m).length > 0)
    .reverse()
  const years = Array.from(new Set(months.map((m) => m.slice(0, 4))))

  function linkFor(month: string, artist: string, title: string) {
    return sessionFor(month)?.entries.find((e) => e.artist === artist && e.title === title)
      ?.external_link?.url
  }

  return (
    <div className="max-w-2xl">
      <button className="btn-ghost text-xs mb-4" onClick={onBack}>
        ← Back to calendar
      </button>
      <h1 className="text-xl font-bold mb-1">Archive</h1>
      <p className="text-sm mb-6" style={{ color: 'var(--text-secondary)' }}>
        Past sessions, December 2025 – December 2026.
      </p>

      {months.length === 0 && !loading && (
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>Nothing archived yet.</p>
      )}

      {loading && (
        <p className="text-xs mb-4" style={{ color: 'var(--text-muted)' }}>Loading…</p>
      )}

      {years.map((year) => (
        <section key={year} className="mb-8">
          <h2
            className="text-sm font-bold uppercase tracking-wide pb-1 mb-3 border-b"
            style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
          >
            {year}
          </h2>
          {months.filter((m) => m.startsWith(year)).map((month) => {
            const summary = summaries[month]
            const picks = picksFor(month)
            return (
              <div key={month} className="mb-5">
                <h3 className="font-semibold">
                  <a
                    href={`?month=${month}`}
                    className="underline"
                    style={{ color: 'var(--accent)' }}
                    onClick={(e) => { e.preventDefault(); onSelectMonth(month) }}
                  >
                    {formatMonthLabel(month).long}
                  </a>
                  {summary?.status === 'skipped' && (
                    <span className="ml-2 text-xs font-normal" style={{ color: 'var(--text-muted)' }}>
                      (no meeting held)
                    </span>
                  )}
                </h3>
                <ul className="list-disc pl-6 mt-1 text-sm space-y-0.5">
                  {picks.map((p) => {
                    const url = linkFor(month, p.artist, p.title)
                    const label = `${p.artist} — ${p.title}`
                    return (
                      <li key={`${p.selector}-${p.title}`}>
                        {url ? (
                          <a href={url} target="_blank" rel="noreferrer" className="underline">{label}</a>
                        ) : (
                          label
                        )}
                        <span style={{ color: 'var(--text-muted)' }}> · picked by {p.selector}</span>
                      </li>
                    )
                  })}
                </ul>
                <a
                  href={`?month=${month}`}
                  className="text-xs underline inline-block mt-1"
                  style={{ color: 'var(--text-secondary)' }}
                  onClick={(e) => { e.preventDefault(); onSelectMonth(month) }}
                >
                  Meeting notes →
                </a>
              </div>
            )
          })}
        </section>
      ))}
    </div>
  )
}
