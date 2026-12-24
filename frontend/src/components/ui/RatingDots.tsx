interface Props {
  rating: number
  /** show the numeric value after the dots */
  showValue?: boolean
  max?: number
}

// Read-only rating display. Interactive rating lives in RatingPicker.
export default function RatingDots({ rating, showValue = true, max = 5 }: Props) {
  const filled = Math.round(rating)
  return (
    <span className="inline-flex items-center gap-0.5" role="img" aria-label={`${rating.toFixed(1)} out of ${max}`}>
      {Array.from({ length: max }, (_, i) => (
        <span
          key={i}
          aria-hidden
          className="text-xs leading-none"
          style={{ color: i < filled ? 'var(--accent)' : 'var(--border)' }}
        >
          ●
        </span>
      ))}
      {showValue && (
        <span className="ml-1.5 text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
          {rating.toFixed(1)}
        </span>
      )}
    </span>
  )
}
