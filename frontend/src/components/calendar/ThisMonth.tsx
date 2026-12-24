import { useEffect, useState } from 'react'
import { api } from '../../api/client'
import type { Session } from '../../types'
import { CALENDAR_START, formatMonthLabel, getCurrentMonth } from '../../store/calendarStore'
import { describeMonth } from '../../utils/phase'
import Cover from '../ui/Cover'

interface Props {
  roster: readonly string[]
  userName: string
  onOpen: (month: string) => void
}

// The home screen's lead: where this month stands and the one thing you do next.
export default function ThisMonth({ roster, userName, onOpen }: Props) {
  // Before the active calendar begins, lead with its first month rather than
  // a month that now lives on the Archive page.
  const current = getCurrentMonth()
  const upcoming = current < CALENDAR_START
  const month = upcoming ? CALENDAR_START : current
  const { long } = formatMonthLabel(month)
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    api.getSession(month)
      .then((s) => { if (!cancelled) setSession(s) })
      .catch(() => { if (!cancelled) setSession(null) }) // no session yet is normal
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [month])

  const brief = describeMonth(session, roster, userName)

  return (
    <section
      aria-labelledby="this-month-heading"
      className="rounded-2xl p-5 mb-8"
      style={{ background: 'var(--accent-light)', border: '1.5px solid var(--accent)' }}
    >
      <p className="text-xs font-bold uppercase tracking-widest mb-1" style={{ color: 'var(--accent)' }}>
        {upcoming ? 'Up next' : 'This month'} · {long}
      </p>

      {loading ? (
        <div className="h-16 flex items-center">
          <div
            className="animate-spin rounded-full h-5 w-5 border-2"
            style={{ borderColor: 'var(--accent)', borderTopColor: 'transparent' }}
            role="status"
            aria-label="Loading this month"
          />
        </div>
      ) : (
        <div className="flex flex-col md:flex-row md:items-center gap-5">
          <div className="flex-1 min-w-0">
            <h2 id="this-month-heading" className="text-xl font-bold">{brief.headline}</h2>
            <p className="text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>{brief.detail}</p>
            <button className="btn-primary mt-4 tap" onClick={() => onOpen(month)}>
              {brief.cta} →
            </button>
          </div>

          <ul className="flex gap-3 flex-wrap" aria-label="Crew progress">
            {brief.members.map((m) => (
              <li key={m.name} className="flex flex-col items-center gap-1.5 w-[88px] text-center">
                {m.picked ? (
                  <Cover src={m.entry?.cover_url} emoji={m.entry?.badge_emoji} alt={`${m.entry?.title} cover`} size={72} />
                ) : (
                  <div
                    className="w-[72px] h-[72px] rounded-lg flex items-center justify-center text-xl"
                    style={{ border: '1.5px dashed var(--accent)', color: 'var(--accent)' }}
                    aria-hidden
                  >
                    ?
                  </div>
                )}
                <span className="text-xs font-bold" style={{ color: 'var(--accent)' }}>
                  {m.name}{m.isMe ? ' (you)' : ''}
                </span>
                <span className="text-xs leading-tight truncate w-full" style={{ color: 'var(--text-secondary)' }}>
                  {m.picked ? m.entry?.title : 'Not picked'}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
