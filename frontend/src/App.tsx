import { useEffect, useState } from 'react'
import { useSessionStore } from './store/sessionStore'
import { useCalendarStore } from './store/calendarStore'
import { useAuthStore } from './store/authStore'
import AppShell from './components/layout/AppShell'
import CalendarView from './components/calendar/CalendarView'
import SessionView from './components/session/SessionView'
import ArchiveView from './components/archive/ArchiveView'
import RosterSetup from './components/roster/RosterSetup'
import Banner from './components/ui/Banner'
import { DEFAULT_ROSTER } from './utils/roster'

type View = 'calendar' | 'archive' | 'month' | 'roster-setup' | 'roster-edit'

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/

// The URL is the source of truth for where you are, so the browser's Back and
// Forward buttons work: ?month=YYYY-MM → a month, ?view=archive → the archive,
// anything else → home.
function readLocation(): { view: 'calendar' | 'archive' | 'month'; month: string | null } {
  const params = new URLSearchParams(window.location.search)
  const month = params.get('month')
  if (month && MONTH_RE.test(month)) return { view: 'month', month }
  if (params.get('view') === 'archive') return { view: 'archive', month: null }
  return { view: 'calendar', month: null }
}

export default function App() {
  const { session, isLoading, error, loadOrCreateForMonth } = useSessionStore()
  const { roster, setRoster } = useCalendarStore()
  // AuthGate guarantees a signed-in user by the time App ever renders.
  const userId = useAuthStore((s) => s.userId!)
  const userName = useAuthStore((s) => s.userName!)
  const signOut = useAuthStore((s) => s.signOut)

  const [view, setView] = useState<View>('calendar')
  const [activeMonth, setActiveMonth] = useState<string | null>(null)

  // First run on this device: start from the default crew
  useEffect(() => {
    if (!roster) setRoster(DEFAULT_ROSTER)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Apply whatever the URL says — on first load and on Back/Forward.
  function applyLocation() {
    const currentRoster = useCalendarStore.getState().roster
    const loc = readLocation()
    window.scrollTo(0, 0)
    if (!currentRoster) {
      setView('roster-setup')
      return
    }
    if (loc.view === 'month' && loc.month) {
      setActiveMonth(loc.month)
      setView('month')
      loadOrCreateForMonth(loc.month, currentRoster)
    } else {
      setActiveMonth(null)
      setView(loc.view)
    }
  }

  useEffect(() => {
    applyLocation()
    window.addEventListener('popstate', applyLocation)
    return () => window.removeEventListener('popstate', applyLocation)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  function go(url: string) {
    window.history.pushState({ inApp: true }, '', url)
    applyLocation()
  }

  const handleHome = () => go(window.location.pathname)
  const handleOpenArchive = () => go(`${window.location.pathname}?view=archive`)
  const handleSelectMonth = (month: string) => go(`${window.location.pathname}?month=${month}`)

  function handleRosterDone() {
    window.history.replaceState({}, '', window.location.href)
    applyLocation()
  }

  // Cognito's `name` claim, the roster names, and Entry.selector all need to
  // match exactly. If they drift, phase detection silently gets stuck; surface it.
  const rosterMismatch = roster !== null && !roster.includes(userName)

  const navActive = view === 'calendar' ? 'home' : view === 'archive' ? 'archive' : null

  return (
    <AppShell
      active={navActive}
      onHome={handleHome}
      onArchive={handleOpenArchive}
      userName={userName}
      onSignOut={signOut}
    >
      {rosterMismatch && (
        <div className="mb-4">
          <Banner
            tone="warn"
            action={
              <button className="btn-ghost text-xs flex-shrink-0" onClick={() => setView('roster-edit')}>
                Edit crew
              </button>
            }
          >
            You're signed in as <strong>{userName}</strong>, but the crew is set to {roster!.join(', ')}.
          </Banner>
        </div>
      )}

      {view === 'roster-setup' && <RosterSetup onDone={handleRosterDone} isEdit={false} />}
      {view === 'roster-edit' && <RosterSetup onDone={() => setView('calendar')} isEdit={true} />}

      {view === 'archive' && <ArchiveView onSelectMonth={handleSelectMonth} onBack={handleHome} />}

      {view === 'calendar' && <CalendarView onSelectMonth={handleSelectMonth} userName={userName} />}

      {view === 'month' && (
        <>
          {isLoading ? (
            <div className="flex items-center justify-center h-64">
              <div
                className="animate-spin rounded-full h-8 w-8 border-2"
                style={{ borderColor: 'var(--accent)', borderTopColor: 'transparent' }}
                role="status"
                aria-label="Loading session"
              />
            </div>
          ) : error ? (
            <div className="flex flex-col items-center justify-center h-64 gap-3">
              <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                Couldn't load session: {error}
              </p>
              <button className="btn-ghost" onClick={handleHome}>← Back home</button>
            </div>
          ) : session ? (
            <SessionView
              session={session}
              identity={{ userId, userName }}
              month={activeMonth!}
              onBack={() => (window.history.state?.inApp ? window.history.back() : handleHome())}
            />
          ) : null}
        </>
      )}
    </AppShell>
  )
}
