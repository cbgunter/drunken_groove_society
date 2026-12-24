import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'

type NavTarget = 'home' | 'archive'

interface Props {
  active: NavTarget | null
  onHome: () => void
  onArchive: () => void
  userName: string
  onSignOut: () => void
  children: ReactNode
}

export default function AppShell({ active, onHome, onArchive, userName, onSignOut, children }: Props) {
  const [open, setOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  const navItem = (id: NavTarget, label: string, onClick: () => void) => (
    <button
      key={id}
      onClick={onClick}
      aria-current={active === id ? 'page' : undefined}
      className="px-3 py-2 rounded-lg text-sm font-medium transition-colors"
      style={{
        color: active === id ? 'var(--accent)' : 'var(--text-secondary)',
        background: active === id ? 'var(--accent-light)' : 'transparent',
      }}
    >
      {label}
    </button>
  )

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg)' }}>
      <header
        className="sticky top-0 z-40 flex items-center justify-between gap-3 px-4 sm:px-6 py-2.5 border-b"
        style={{ background: 'var(--bg)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-1 sm:gap-4 min-w-0">
          <button
            onClick={onHome}
            className="flex items-center gap-3 transition-opacity hover:opacity-70 flex-shrink-0"
            aria-label="Drunken Groove Society — home"
          >
            <img src="/logo.jpg" alt="" className="w-8 h-8 rounded-full object-cover" />
            <span className="hidden sm:inline font-bold text-sm" style={{ letterSpacing: '0.04em' }}>
              Drunken Groove Society
            </span>
          </button>
          <nav aria-label="Main" className="flex items-center gap-1">
            {navItem('home', 'Home', onHome)}
            {navItem('archive', 'Archive', onArchive)}
          </nav>
        </div>

        <div className="relative" ref={menuRef}>
          <button
            onClick={() => setOpen((o) => !o)}
            aria-haspopup="menu"
            aria-expanded={open}
            aria-label={`Account menu for ${userName}`}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
            style={{ background: 'var(--accent-light)', color: 'var(--accent)', border: '1px solid var(--accent)' }}
          >
            <span
              className="w-5 h-5 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0"
              style={{ background: 'var(--accent)', color: '#fff' }}
              aria-hidden
            >
              {userName[0]?.toUpperCase()}
            </span>
            <span className="hidden sm:inline">{userName}</span>
          </button>
          {open && (
            <div
              role="menu"
              className="absolute right-0 mt-1 w-40 rounded-lg border py-1 text-sm shadow-sm"
              style={{ background: 'var(--bg)', borderColor: 'var(--border)' }}
            >
              <button
                role="menuitem"
                className="w-full text-left px-3 py-2 hover:opacity-70"
                onClick={() => { setOpen(false); onSignOut() }}
              >
                Sign out
              </button>
            </div>
          )}
        </div>
      </header>
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">{children}</main>
    </div>
  )
}
