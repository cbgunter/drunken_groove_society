import type { Session } from '../../types'
import { useSessionStore } from '../../store/sessionStore'
import { formatMonthLabel } from '../../store/calendarStore'
import PickCard from './PickCard'

interface Props {
  session: Session
  userName: string
  onSave: () => void
  isSaving: boolean
}

export default function SelectionView({ session, userName, onSave, isSaving }: Props) {
  const { updateEntry } = useSessionStore()
  const { long } = formatMonthLabel(session.id)

  // Show only this user's entry
  const myEntry = session.entries.find((e) => e.selector === userName)
  const others = session.entries.filter((e) => e.selector !== userName)

  if (!myEntry) {
    return (
      <div className="space-y-3 max-w-xl">
        <h2 className="text-lg font-bold">{long}</h2>
        <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
          There's no pick slot for <strong>{userName}</strong> this month. The slots are {session.entries.map((e) => e.selector).join(', ') || 'not set up yet'}.
        </p>
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
          If that looks wrong, the crew names may not match your account. Ask the person who runs the app to check them.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-5 max-w-xl">
      <div>
        <h2 className="text-lg font-bold">{long}</h2>
        <p className="text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>
          Pick your album. We'll find it, fill in the details, and let you check before it goes to the crew.
        </p>
      </div>

      <PickCard
        entry={myEntry}
        onChange={(updates) => updateEntry(myEntry.id, updates)}
        onSave={onSave}
        isSaving={isSaving}
      />

      {others.length > 0 && (
        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
          {others.map((o) => `${o.selector}: ${o.title.trim() ? 'picked' : 'not yet'}`).join(' · ')}
        </p>
      )}
    </div>
  )
}
