interface Props {
  value: number   // 0 = unrated, 1-5
  onChange: (v: number) => void
  readOnly?: boolean
}

export default function RatingPicker({ value, onChange, readOnly = false }: Props) {
  return (
    <div className="flex items-center gap-1">
      <span id="rating-label" className="text-xs font-semibold mr-1 uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
        Rating
      </span>
      <div role="radiogroup" aria-labelledby="rating-label" className="flex items-center">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            role="radio"
            aria-checked={value === n}
            aria-label={`${n} out of 5`}
            onClick={() => !readOnly && onChange(value === n ? 0 : n)}
            className="tap flex items-center justify-center text-xl leading-none transition-transform hover:scale-110 active:scale-95 disabled:hover:scale-100"
            style={{ color: n <= value ? 'var(--accent)' : 'var(--text-muted)', minWidth: 40 }}
            disabled={readOnly}
          >
            <span aria-hidden>{n <= value ? '●' : '○'}</span>
          </button>
        ))}
      </div>
      {value > 0 && (
        <span className="text-sm font-bold ml-1" style={{ color: 'var(--accent)' }} aria-hidden>
          {value}/5
        </span>
      )}
    </div>
  )
}
