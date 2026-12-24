import type { ReactNode } from 'react'

type Tone = 'warn' | 'danger' | 'success'

interface Props {
  tone: Tone
  children: ReactNode
  action?: ReactNode
}

// One banner for every inline notice, so colour and spacing stay consistent.
export default function Banner({ tone, children, action }: Props) {
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className="rounded-lg px-3 py-2 text-sm flex items-center justify-between gap-3 flex-wrap"
      style={{
        background: `var(--${tone}-bg)`,
        border: `1px solid var(--${tone}-border)`,
        color: `var(--${tone}-text)`,
      }}
    >
      <span>{children}</span>
      {action}
    </div>
  )
}
