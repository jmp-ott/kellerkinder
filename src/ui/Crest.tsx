// Einfache Wappen der erfundenen Teams.

const DARK = '#0A0A0B'

export default function Crest({ team, size = 26 }: { team: string; size?: number }) {
  const common = { width: size, height: size, viewBox: '0 0 36 36', 'aria-hidden': true }
  switch (team) {
    case 'nordwind':
      return (
        <svg {...common}>
          <path d="M18 2 L32 7 V18 C32 26 26 31 18 34 C10 31 4 26 4 18 V7 Z" fill="#FF6B1A" />
          <path d="M11 13h14M9 18h18M11 23h10" stroke={DARK} strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      )
    case 'kraken':
      return (
        <svg {...common}>
          <circle cx="18" cy="18" r="16" fill="#4DA3FF" />
          <path d="M9 21c2-3 4-3 6 0s4 3 6 0 4-3 6 0M12 14a6 6 0 0 1 12 0" fill="none" stroke={DARK} strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      )
    case 'rotfuchs':
      return (
        <svg {...common}>
          <path d="M4 6 L13 12 H23 L32 6 L28 22 L18 32 L8 22 Z" fill="#4DA3FF" />
          <path d="M13 19l3 2M23 19l-3 2" stroke={DARK} strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      )
    default:
      return (
        <svg {...common}>
          <rect x="3" y="7" width="30" height="24" rx="4" fill="#4DA3FF" />
          <path d="M8 13h4M16 13h4M24 13h4M8 19h20M8 25h20" stroke={DARK} strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      )
  }
}
