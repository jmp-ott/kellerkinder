import { useState } from 'react'
import { KRAKEN } from './sim/teams'
import MatchScreen from './ui/MatchScreen'
import TestMatch from './ui/TestMatch'

export default function App() {
  const [screen, setScreen] = useState<'start' | 'test' | 'match'>('start')
  if (screen === 'test') return <TestMatch onBack={() => setScreen('start')} />
  if (screen === 'match') return <MatchScreen opponent={KRAKEN} onExit={() => setScreen('start')} />

  return (
    <main
      className="mx-auto flex h-full max-w-[430px] flex-col px-4"
      style={{ paddingTop: 'max(env(safe-area-inset-top), 24px)', paddingBottom: 'max(env(safe-area-inset-bottom), 24px)' }}
    >
      <div className="label">Match-Prototyp</div>
      <h1 className="font-cond mt-1 text-[44px] leading-none font-extrabold">Kellerkinder</h1>
      <p className="text-ink-2 mt-3 text-[15px]">
        Fünf Unbekannte, ein Spielzimmer und eine Mini-Saison auf Hafen.
      </p>

      <section className="border-line bg-surface mt-6 rounded-[14px] border p-4">
        <div className="label">Nächstes Match</div>
        <div className="font-cond mt-2 flex items-baseline justify-between text-[28px] font-extrabold">
          <span className="text-own">Nordwind</span>
          <span className="text-ink-3 text-[20px]">vs</span>
          <span className="text-enemy">Kraken</span>
        </div>
        <div className="text-ink-3 mt-1 text-[13px]">Hafen · Spieltag 1 von 10</div>
      </section>

      <div className="flex-1" />

      <button
        onClick={() => setScreen('match')}
        className="bg-own font-cond h-12 w-full rounded-[10px] text-[20px] font-extrabold tracking-wide text-[#0A0A0B] uppercase"
      >
        Match starten
      </button>
      <button onClick={() => setScreen('test')} className="text-ink-3 mt-1 h-11 w-full text-[13px]">
        Testmatch als Text ansehen
      </button>
    </main>
  )
}
