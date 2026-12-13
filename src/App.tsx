import { useCallback, useMemo, useState } from 'react'
import type { Training } from './sim/debrief'
import type { Match } from './sim/match'
import { GROWTH, addPractice, addTraining, withProgress, type Progress } from './sim/progress'
import { KRAKEN, NORDWIND } from './sim/teams'
import { loadProgress, saveProgress } from './state/progress'
import { loadSettings, saveSettings, summary, type TacticSettings } from './state/tactics'
import MatchScreen from './ui/MatchScreen'
import NavBar, { type Tab } from './ui/NavBar'
import TacticsScreen from './ui/TacticsScreen'
import TestMatch from './ui/TestMatch'

const OPPONENT = KRAKEN

export default function App() {
  const [screen, setScreen] = useState<'tabs' | 'test' | 'match'>('tabs')
  const [tab, setTab] = useState<Tab>('start')
  const [settings, setSettingsState] = useState<TacticSettings>(loadSettings)
  const setSettings = useCallback((s: TacticSettings) => {
    setSettingsState(s)
    saveSettings(s)
  }, [])
  const [progress, setProgressState] = useState<Progress>(loadProgress)
  const updateProgress = useCallback((f: (p: Progress) => Progress) => {
    setProgressState((p) => {
      const next = f(p)
      saveProgress(next)
      return next
    })
  }, [])
  const own = useMemo(() => withProgress(NORDWIND, progress), [progress])

  const onPlayed = useCallback((_m: Match) => updateProgress((p) => addPractice(p, NORDWIND)), [updateProgress])
  const onTrain = (t: Training) => {
    if (t.kind === 'attr') updateProgress((p) => addTraining(p, t.player, t.attr))
    else if (t.kind === 'tactic')
      setSettings({ ...settings, einstudiert: { ...settings.einstudiert, [t.tactic]: Math.min(100, settings.einstudiert[t.tactic] + GROWTH.tactic) } })
    else setSettings({ ...settings, buyRules: { ...settings.buyRules, ...t.rules } })
  }

  if (screen === 'test') return <TestMatch onBack={() => setScreen('tabs')} />
  if (screen === 'match')
    return (
      <MatchScreen
        own={own}
        opponent={OPPONENT}
        settings={settings}
        onSettings={setSettings}
        onPlayed={onPlayed}
        onTrain={onTrain}
        onExit={() => setScreen('tabs')}
      />
    )

  return (
    <>
      <main
        className="mx-auto flex min-h-full max-w-[430px] flex-col px-4"
        style={{ paddingTop: 'max(env(safe-area-inset-top), 24px)', paddingBottom: 'calc(max(env(safe-area-inset-bottom), 0px) + 84px)' }}
      >
        {tab === 'taktik' ? (
          <TacticsScreen settings={settings} onChange={setSettings} opponent={OPPONENT} />
        ) : (
          <>
            <div className="label">Match-Prototyp</div>
            <h1 className="font-cond mt-1 text-[44px] leading-none font-extrabold">Kellerkinder</h1>
            <p className="text-ink-2 mt-3 text-[15px]">Fünf Unbekannte, ein Spielzimmer und eine Mini-Saison auf Hafen.</p>

            <section className="border-line bg-surface mt-6 rounded-[14px] border p-4">
              <div className="label">Nächstes Match</div>
              <div className="font-cond mt-2 flex items-baseline justify-between text-[28px] font-extrabold">
                <span className="text-own">Nordwind</span>
                <span className="text-ink-3 text-[20px]">vs</span>
                <span className="text-enemy">Kraken</span>
              </div>
              <div className="text-ink-3 mt-1 text-[13px]">Hafen · Spieltag 1 von 10</div>
              <button onClick={() => setTab('taktik')} className="border-line mt-3 flex w-full items-center justify-between border-t pt-3 text-left">
                <span>
                  <span className="label block">Deine Taktik</span>
                  <span className="mt-1 block text-[15px] font-semibold">{summary(settings)}</span>
                </span>
                <span className="text-own text-[14px] font-semibold">Ändern</span>
              </button>
            </section>

            <div className="min-h-8 flex-1" />

            <button
              onClick={() => setScreen('match')}
              className="bg-own font-cond h-12 w-full rounded-[10px] text-[20px] font-extrabold tracking-wide text-[#0A0A0B] uppercase"
            >
              Match starten
            </button>
            <button onClick={() => setScreen('test')} className="text-ink-3 mt-1 h-11 w-full text-[13px]">
              Testmatch als Text ansehen
            </button>
          </>
        )}
      </main>
      <NavBar tab={tab} onTab={setTab} />
    </>
  )
}
