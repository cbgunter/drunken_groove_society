import type { TrackReaction } from '../../types'

// One definition of how a track "landed", shared by listening and the meeting.
// Each has a glyph as well as a colour so it never relies on colour alone.
export const REACTIONS: { value: TrackReaction; label: string; glyph: string; bg: string; border: string; text: string }[] = [
  { value: 'loved', label: 'Loved it', glyph: '♥', bg: 'var(--success-bg)', border: 'var(--success-border)', text: 'var(--success-text)' },
  { value: 'mixed', label: 'Mixed',    glyph: '≈', bg: 'var(--warn-bg)',    border: 'var(--warn-border)',    text: 'var(--warn-text)' },
  { value: 'meh',   label: 'Meh',      glyph: '–', bg: 'var(--bg-elevated)', border: 'var(--border)',       text: 'var(--text-secondary)' },
]

export function reactionConfig(r: TrackReaction) {
  return REACTIONS.find((x) => x.value === r)!
}
