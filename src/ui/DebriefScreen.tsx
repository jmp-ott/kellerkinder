import { AUFGABE_NAME, setupStats } from '../sim/setup'
import { useMemo, useState } from 'react'
import { ATTR_NAME, bestPlayer, coachQuote, findings, keyRounds, type Finding, type Training } from '../sim/debrief'
import { HALF, type Match } from '../sim/match'
import { GROWTH } from '../sim/progress'
import { POINTS } from '../sim/season'
import { TACTIC_NAME } from '../sim/texts'
import type { Team } from '../sim/types'
import type { TacticSettings } from '../state/tactics'
import Crest from './Crest'

interface Props {
  match: Match
  teams: [Team, Team]
  settings: TacticSettings
  onTrain: (t: Training) => void
  onExit: () => void
}

const de = (n: number) => n.toLocaleString('de-DE', { maximumFractionDigits: 1 })

/** Was das Training bewirkt, in einem kurzen Satz */
function trainingText(t: Training, team: Team, s: TacticSettings): string {
  if (t.kind === 'attr') {
    const p = team.players.find((x) => x.id === t.player)!
    const v = p.attrs[t.attr]
    return `${p.nick}: ${ATTR_NAME[t.attr]} ${de(v)} → ${de(Math.min(20, v + GROWTH.training))}`
  }
  if (t.kind === 'tactic') {
    const v = s.einstudiert[t.tactic]
    return `${TACTIC_NAME[t.tactic]}: ${v} % → ${Math.min(100, v + GROWTH.tactic)} % einstudiert`
  }
  return 'Kaufregeln: unter 2.000 $ sparen, kein Force-Buy nach der Pistolenrunde'
}

export default function DebriefScreen({ match, teams, settings, onTrain, onExit }: Props) {
  const keys = useMemo(() => keyRounds(match.rounds, teams, match.score), [match, teams])
  const learn = useMemo(() => findings(match.rounds, teams), [match, teams])
  const quote = useMemo(() => coachQuote(match.rounds, teams), [match, teams])
  const best = useMemo(() => bestPlayer(match.rounds, teams[0]), [match, teams])
  const setups = useMemo(() => setupStats(match.rounds, 0, teams[0].players), [match, teams])
  const [pick, setPick] = useState<Finding>(learn[0])
  const [trained, setTrained] = useState<string | null>(null)

  const w = match.winner
  const title = w === 0 ? 'Sieg' : w === 1 ? 'Niederlage' : 'Unentschieden'
  const color = w === 0 ? 'var(--color-good)' : w === 1 ? 'var(--color-bad)' : 'var(--color-warn)'
  const points = w === 0 ? POINTS.win : w === null ? POINTS.draw : POINTS.loss
  const marked = new Set(keys.map((k) => k.round.number))

  return (
    <main
      className="mx-auto flex min-h-full max-w-[430px] flex-col gap-4 px-4"
      style={{ paddingTop: 'max(env(safe-area-inset-top), 24px)', paddingBottom: 'max(env(safe-area-inset-bottom), 24px)' }}
    >
      <header>
        <div className="text-[11px] font-bold tracking-[0.16em] uppercase" style={{ color }}>
          {title}
        </div>
        <div className="font-cond mt-1 text-[64px] leading-none font-extrabold">
          <span className="text-own">{match.score[0]}</span>
          <span className="text-[#6E6E76]"> : </span>
          <span className="text-enemy">{match.score[1]}</span>
        </div>
        <p className="text-ink-2 mt-2 text-[15px]">gegen {teams[1].name} · Hafen</p>
      </header>

      <section className="grid grid-cols-2 gap-[10px]">
        <div className="border-line bg-surface rounded-[12px] border px-[14px] py-3">
          <div className="label">Tabellenpunkte</div>
          <div className="font-cond mt-1 text-[30px] leading-none font-extrabold">+{points}</div>
        </div>
        <div className="border-line bg-surface rounded-[12px] border px-[14px] py-3">
          <div className="label">Bester Spieler</div>
          <div className="font-cond mt-1 text-[30px] leading-none font-extrabold">
            {best.nick} <span className="text-ink-3 text-[16px]">{best.kills} Kills</span>
          </div>
        </div>
      </section>

      {setups.length > 0 && (
        <section>
          <div className="label">Deine Setups im Angriff</div>
          <div className="mt-3 flex flex-col gap-[10px]">
            {setups.map((st) => (
              <article key={st.id} className="border-line bg-surface rounded-[12px] border p-[14px]">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-cond text-[22px] leading-none font-bold">{st.name}</span>
                  <span className={`text-[15px] font-bold ${st.won * 2 >= st.played ? 'text-good' : 'text-bad'}`}>
                    {st.won} von {st.played} {st.played === 1 ? 'Runde' : 'Runden'}
                  </span>
                </div>
                <p className="text-ink-2 mt-2 text-[14px] leading-snug">
                  Eröffnungsduell {st.openings}-mal gewonnen.
                  {st.best && ` Bester: ${st.best.nick} mit ${st.best.kills} ${st.best.kills === 1 ? 'Kill' : 'Kills'} (${AUFGABE_NAME[st.best.aufgabe]}).`}
                </p>
              </article>
            ))}
          </div>
        </section>
      )}

      <section>
        <div className="label">Hier ist das Match gekippt</div>
        <div className="mt-3 flex items-center gap-[3px]">
          {match.rounds.map((r) => {
            const m = marked.has(r.number)
            return (
              <span
                key={r.number}
                className={`flex-1 rounded-[3px] ${r.winner === 0 ? 'bg-own' : 'bg-enemy'}`}
                style={{
                  height: m ? 20 : 10,
                  marginLeft: r.number === HALF + 1 ? 8 : 0,
                  outline: m ? '2px solid #F2F2F2' : 'none',
                  outlineOffset: 1,
                  maxWidth: 16,
                }}
              />
            )
          })}
        </div>
        <div className="mt-3 flex flex-col gap-[10px]">
          {keys.map((k) => (
            <article key={k.round.number} className="border-line bg-surface rounded-[12px] border p-[14px]">
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-cond text-[24px] leading-none font-bold">Runde {k.round.number}</span>
                <span className={`text-right text-[14px] font-bold ${k.good ? 'text-good' : 'text-bad'}`}>{k.tag}</span>
              </div>
              <p className="text-ink-2 mt-2 text-[15px] leading-snug">{k.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section>
        <div className="label">Was du daraus lernst</div>
        <div className="mt-3 flex flex-col gap-[10px]">
          {learn.map((f) => {
            const sel = f.text === pick.text
            return (
              <button
                key={f.text}
                disabled={!!trained}
                onClick={() => setPick(f)}
                aria-pressed={sel}
                className="bg-surface flex items-start gap-3 rounded-[12px] p-[14px] text-left"
                style={{ border: sel ? '2px solid #FF6B1A' : '1px solid #2A2A2E', margin: sel ? 0 : 1 }}
              >
                <span className="bg-bad mt-[7px] h-[9px] w-[9px] flex-none rounded-full" />
                <span>
                  <span className="block text-[16px] leading-snug font-semibold">{f.text}</span>
                  {!trained && <span className="text-ink-3 mt-1 block text-[13px]">Training: {trainingText(f.training, teams[0], settings)}</span>}
                </span>
              </button>
            )
          })}
        </div>
      </section>

      {quote && (
        <section className="flex gap-3 rounded-[12px] border border-[#1E2A3A] bg-[#10141A] p-[14px]">
          <Crest team={teams[1].id} size={28} />
          <div>
            <div className="text-enemy text-[14px] font-bold">Im Ticker · {teams[1].name.split(' ')[0]}-Coach</div>
            <p className="mt-1 text-[15px] leading-snug">{quote}</p>
          </div>
        </section>
      )}

      <div className="mt-2 flex flex-col gap-2">
        {trained ? (
          <div className="border-good text-good flex min-h-12 items-center justify-center rounded-[10px] border px-4 text-center text-[15px] font-semibold">
            Trainiert · {trained}
          </div>
        ) : (
          <button
            onClick={() => {
              onTrain(pick.training)
              setTrained(trainingText(pick.training, teams[0], settings))
            }}
            className="bg-own h-12 rounded-[10px] text-[17px] font-bold text-[#0A0A0B]"
          >
            Training darauf ausrichten
          </button>
        )}
        <button onClick={onExit} className="border-line-strong h-12 rounded-[10px] border text-[16px] font-semibold">
          Weiter
        </button>
      </div>
    </main>
  )
}
