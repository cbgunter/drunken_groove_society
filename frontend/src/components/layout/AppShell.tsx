import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'

interface Props {
  onHome: () => void
  userName: string
  onSignOut: () => void
  onArchive: () => void
  children: ReactNode
}

export default function AppShell({ onHome, userName, onSignOut, onArchive, children }: Props) {
  const [open, setOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])
  return (
    <div className="min-h-screen" style={{ background: 'var(--bg)' }}>
      <header
        className="sticky top-0 z-40 flex items-center justify-between px-6 py-3 border-b"
        style={{ background: 'var(--bg)', borderColor: 'var(--border)' }}
      >
        <button
          onClick={onHome}
          className="flex items-center gap-3 transition-opacity hover:opacity-70"
        >
          <img src="/logo.jpg" alt="DGS" className="w-7 h-7 rounded-full object-cover" />
          <span className="font-bold text-sm tracking-wide" style={{ letterSpacing: '0.04em' }}>
            Drunken Groove Society
          </span>
        </button>

        <div className="relative" ref={menuRef}>
        <button
          onClick={() => setOpen((o) => !o)}
          aria-haspopup="menu"
          aria-expanded={open}
          className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
          style={{
            background: userName ? 'var(--accent-light)' : 'var(--bg-elevated)',
            color: userName ? 'var(--accent)' : 'var(--text-muted)',
            border: `1px solid ${userName ? 'var(--accent)' : 'var(--border)'}`,
          }}
          title="User menu"
        >
          {userName && (
            <span
              className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold flex-shrink-0"
              style={{ background: 'var(--accent)', color: '#fff' }}
            >
              {userName[0].toUpperCase()}
            </span>
          )}
          {userName || 'Who are you?'}
        </button>
        {open && (
          <div
            role="menu"
            className="absolute right-0 mt-1 w-40 rounded-lg border py-1 text-sm shadow-sm"
            style={{ background: 'var(--bg)', borderColor: 'var(--border)' }}
          >
            <button role="menuitem" className="w-full text-left px-3 py-1.5 hover:opacity-70"
              onClick={() => { setOpen(false); onArchive() }}>
              Archive
            </button>
            <button role="menuitem" className="w-full text-left px-3 py-1.5 hover:opacity-70"
              onClick={() => { setOpen(false); onSignOut() }}>
              Sign out
            </button>
          </div>
        )}
        </div>
      </header>
      <main className="max-w-6xl mx-auto px-6 py-8">{children}</main>
    </div>
  )
}
