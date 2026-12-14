import type { ReactElement } from 'react'

export type Tab = 'start' | 'kader' | 'taktik' | 'liga'

const ICONS: Record<Tab, (c: string) => ReactElement> = {
  start: (c) => (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 10.5L12 4l8 6.5V20H4z" fill="none" stroke={c} strokeWidth="2" strokeLinejoin="round" />
    </svg>
  ),
  kader: (c) => (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="9" cy="8" r="3.5" fill="none" stroke={c} strokeWidth="2" />
      <path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5" fill="none" stroke={c} strokeWidth="2" strokeLinecap="round" />
      <path d="M16 4.8a3.3 3.3 0 010 6.4M18.5 14.8c1.6.8 2.6 2.5 3 5.2" fill="none" stroke={c} strokeWidth="2" strokeLinecap="round" />
    </svg>
  ),
  taktik: (c) => (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3.5" y="3.5" width="17" height="17" rx="3" fill="none" stroke={c} strokeWidth="2" />
      <path d="M7 15l3.5-4 3 2.5L17 9" fill="none" stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  liga: (c) => (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 20V11M10 20V6M15 20V9M20 20V4" stroke={c} strokeWidth="2" strokeLinecap="round" />
    </svg>
  ),
}

const LABEL: Record<Tab, string> = { start: 'Start', kader: 'Kader', taktik: 'Taktik', liga: 'Liga' }

export default function NavBar({ tab, onTab }: { tab: Tab; onTab: (t: Tab) => void }) {
  return (
    <nav className="border-line fixed inset-x-0 bottom-0 z-10 border-t bg-[#0A0A0B]/95 backdrop-blur" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <div className="mx-auto grid max-w-[430px] grid-cols-4">
        {(['start', 'kader', 'taktik', 'liga'] as Tab[]).map((t) => {
          const c = t === tab ? '#FF6B1A' : '#9A9AA2'
          return (
            <button key={t} onClick={() => onTab(t)} className="flex h-[60px] flex-col items-center justify-center gap-1">
              {ICONS[t](c)}
              <span className="text-[12px] font-semibold" style={{ color: c }}>
                {LABEL[t]}
              </span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}
