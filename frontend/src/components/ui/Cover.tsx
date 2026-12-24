import { useState } from 'react'

interface Props {
  src?: string
  emoji?: string
  alt: string
  /** px; the cover is always square */
  size?: number
  className?: string
}

// Album art with a graceful fallback. The Cover Art Archive 404s for releases
// without uploaded art, so a failed load degrades to the entry's badge emoji.
export default function Cover({ src, emoji = '🎵', alt, size = 64, className = '' }: Props) {
  const [failed, setFailed] = useState(false)
  const showImg = !!src && !failed
  return (
    <div
      className={`flex-shrink-0 overflow-hidden rounded-lg flex items-center justify-center ${className}`}
      style={{
        width: size,
        height: size,
        background: 'var(--bg-elevated)',
        border: '1px solid var(--border)',
        fontSize: size * 0.45,
      }}
    >
      {showImg ? (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <span role="img" aria-label={alt}>{emoji}</span>
      )}
    </div>
  )
}
