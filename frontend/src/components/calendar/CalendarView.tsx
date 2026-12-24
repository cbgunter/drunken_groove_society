import { useCalendarStore, getCalendarMonths, getCurrentMonth, CALENDAR_START } from '../../store/calendarStore'
import type { MonthSummary } from '../../store/calendarStore'
import MonthCell, { STATUS_CONFIG } from './MonthCell'
import ThisMonth from './ThisMonth'

interface Props {
  onSelectMonth: (month: string) => void
  userName: string
}

export default function CalendarView({ onSelectMonth, userName }: Props) {
  const { getMonthSummary, roster } = useCalendarStore()
  const months = getCalendarMonths()
  const currentMonth = getCurrentMonth()

  function effectiveSummary(month: string, summary: MonthSummary): MonthSummary {
    // Past months with picks display as done — unless explicitly skipped
    if (month < currentMonth && summary.status !== 'empty' && summary.status !== 'skipped') {
      return { ...summary, status: 'done' }
    }
    return summary
  }

  return (
    <div>
      {roster && <ThisMonth roster={roster} userName={userName} onOpen={onSelectMonth} />}

      <div className="flex items-center gap-4 mb-4">
        <img
          src="/logo-grid.jpg"
          alt=""
          className="w-14 h-14 object-contain rounded-xl flex-shrink-0"
          style={{ background: '#fff' }}
        />
        <div>
          <h1 className="text-xl font-bold">{CALENDAR_START.slice(0, 4)} sessions</h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            One pick per person per month
          </p>
        </div>
      </div>

      <ul className="flex flex-wrap gap-x-5 gap-y-1 mb-5 text-xs font-medium" aria-label="Status key">
        {Object.values(STATUS_CONFIG).map(({ label, glyph, color }) => (
          <li key={label} className="flex items-center gap-1.5" style={{ color }}>
            <span aria-hidden>{glyph}</span>
            {label}
          </li>
        ))}
      </ul>

      {/* 2 cols mobile → 3 tablet → 4 desktop */}
      <div className="grid grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 items-stretch">
        {months.map((month) => (
          <MonthCell
            key={month}
            month={month}
            summary={effectiveSummary(month, getMonthSummary(month))}
            isCurrent={month === currentMonth}
            onClick={() => onSelectMonth(month)}
          />
        ))}
      </div>
    </div>
  )
}
