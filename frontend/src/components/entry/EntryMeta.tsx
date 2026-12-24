import type { Entry } from '../../types'
import Cover from '../ui/Cover'

interface Props {
  entry: Entry
}

export default function EntryMeta({ entry }: Props) {
  const details = [
    entry.year ? String(entry.year) : '',
    entry.format && entry.format !== 'Other' ? entry.format : '',
  ].filter(Boolean).join(' · ')

  return (
    <div className="flex gap-4 items-start">
      <Cover src={entry.cover_url} emoji={entry.badge_emoji} alt={`${entry.title || 'Album'} cover`} size={96} />
      <div className="flex-1 min-w-0">
        {entry.selector && (
          <p className="text-xs font-semibold uppercase tracking-wider mb-0.5" style={{ color: 'var(--accent)' }}>
            {entry.selector}'s pick
          </p>
        )}
        <h2 className="text-lg font-bold leading-tight">
          {entry.artist || <span style={{ color: 'var(--text-muted)' }}>Artist</span>}
        </h2>
        <p className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>
          {entry.title || <span style={{ color: 'var(--text-muted)' }}>Title</span>}
          {details && ` · ${details}`}
        </p>
        <div className="flex flex-wrap gap-1 mt-1.5">
          {entry.genre_tags.map((tag) => (
            <span key={tag} className="pill">{tag}</span>
          ))}
        </div>
      </div>
    </div>
  )
}
