import type { MonthSummary, SessionStatus } from '../../store/calendarStore'
import { formatMonthLabel } from '../../store/calendarStore'
import Cover from '../ui/Cover'
import RatingDots from '../ui/RatingDots'

interface Props {
  month: string
  summary: MonthSummary
  isCurrent: boolean
  onClick: () => void
}

// Each state gets its own hue plus a glyph and a word — never colour alone.
export const STATUS_CONFIG: Record<SessionStatus, { label: string; glyph: string; color: string }> = {
  empty:     { label: 'Not started', glyph: '○', color: 'var(--status-empty)' },
  picking:   { label: 'Picking',     glyph: '◔', color: 'var(--status-picking)' },
  listening: { label: 'Listening',   glyph: '♪', color: 'var(--status-listening)' },
  done:      { label: 'Complete',    glyph: '✓', color: 'var(--status-done)' },
  skipped:   { label: 'Skipped',     glyph: '–', color: 'var(--status-skipped)' },
}

export default function MonthCell({ month, summary, isCurrent, onClick }: Props) {
  const { short, long } = formatMonthLabel(month)
  const cfg = STATUS_CONFIG[summary.status]
  const isDone = summary.status === 'done'

  const ratings = summary.overallRatings ? Object.values(summary.overallRatings).filter((r) => r > 0) : []
  const avgRating = ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : null

  return (
    <button
      className="w-full h-full text-left rounded-xl p-4 transition-all hover:scale-[1.01] active:scale-[0.99]"
      style={{
        background: 'var(--bg-surface)',
        border: `1.5px solid ${isCurrent ? 'var(--accent)' : 'var(--border)'}`,
        boxShadow: isCurrent ? '0 0 0 3px var(--accent-light)' : undefined,
      }}
      onClick={onClick}
      aria-label={`${long}, ${cfg.label}`}
    >
      <div className="flex items-center justify-between mb-3 gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-sm font-bold tracking-tight">{short}</span>
          {isCurrent && (
            <span
              className="text-xs font-bold px-2 py-0.5 rounded-full flex-shrink-0 uppercase tracking-wide"
              style={{ background: 'var(--accent)', color: '#fff' }}
            >
              Now
            </span>
          )}
        </div>
        <span className="flex items-center gap-1 text-xs font-semibold flex-shrink-0" style={{ color: cfg.color }}>
          <span aria-hidden>{cfg.glyph}</span>
          {cfg.label}
        </span>
      </div>

      <div className="space-y-2.5">
        {summary.picks.length > 0
          ? summary.picks.map((pick, i) => {
              // Ratings are keyed by entry id; fall back to position only for
              // summaries cached before picks carried their id.
              const entryRating = pick.entryId
                ? summary.overallRatings?.[pick.entryId]
                : summary.overallRatings ? Object.values(summary.overallRatings)[i] : undefined
              return (
                <div key={pick.entryId ?? i} className="flex items-center gap-2.5">
                  <Cover src={pick.cover_url} alt="" size={40} />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
                      {pick.selector}
                    </p>
                    <p className="text-xs font-semibold leading-snug truncate">{pick.artist || '—'}</p>
                    <p className="text-xs leading-snug truncate" style={{ color: 'var(--text-secondary)' }}>
                      {pick.title || ''}
                    </p>
                  </div>
                  {isDone && entryRating ? <RatingDots rating={entryRating} showValue={false} /> : null}
                </div>
              )
            })
          : [0, 1, 2].map((i) => (
              <div key={i} className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-lg" style={{ background: 'var(--bg-elevated)' }} />
                <div className="h-2.5 rounded flex-1" style={{ background: 'var(--bg-elevated)', maxWidth: `${55 + i * 14}%` }} />
              </div>
            ))}
      </div>

      {isDone && avgRating !== null && (
        <p className="text-xs font-medium mt-3 pt-2 border-t" style={{ color: 'var(--text-muted)', borderColor: 'var(--border)' }}>
          Month average {avgRating.toFixed(1)} / 5
        </p>
      )}
    </button>
  )
}
