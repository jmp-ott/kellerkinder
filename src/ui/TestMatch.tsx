import { useMemo, useState } from 'react'
import { aiEinstudiert, aiPlanner, simplePlanner } from '../sim/ai'
import { DEFAULT_RULES, simulateMatch } from '../sim/match'
import { AI_TEAMS, NORDWIND } from '../sim/teams'
import { BUY_NAME, REASON_TEXT, TACTIC_NAME, clock, eventText } from '../sim/texts'
import type { RoundLog, Team } from '../sim/types'

const NW_EINSTUDIERT = { rush: 90, default: 75, split: 40, fake: 20, standard: 75, stack: 60 }

const newSeed = () => Math.floor(Math.random() * 1_000_000)

export default function TestMatch({ onBack }: { onBack: () => void }) {
  const [opp, setOpp] = useState<Team>(AI_TEAMS[0])
  const [seed, setSeed] = useState(newSeed)

  const match = useMemo(
    () =>
      simulateMatch({
        seed,
        teams: [NORDWIND, opp],
        planners: [simplePlanner, aiPlanner(opp.style!)],
        buyRules: [DEFAULT_RULES, DEFAULT_RULES],
        einstudiert: [NW_EINSTUDIERT, aiEinstudiert(opp.style!)],
      }),
    [seed, opp],
  )
  const teams: [Team, Team] = [NORDWIND, opp]
  const [a, b] = match.score
  const result = match.winner === 0 ? 'Sieg' : match.winner === 1 ? 'Niederlage' : 'Unentschieden'
  const resultColor = match.winner === 0 ? 'var(--color-good)' : match.winner === 1 ? 'var(--color-bad)' : 'var(--color-warn)'

  return (
    <main
      className="mx-auto max-w-[430px] px-4"
      style={{ paddingTop: 'max(env(safe-area-inset-top), 16px)', paddingBottom: 'max(env(safe-area-inset-bottom), 24px)' }}
    >
      <div className="flex items-center justify-between">
        <button onClick={onBack} className="text-ink-2 -ml-2 h-11 px-2 text-[15px]">
          ‹ Zurück
        </button>
        <span className="label">Testmatch · Seed {seed}</span>
      </div>

      <h1 className="font-cond mt-2 text-[34px] leading-none font-extrabold">Simulation als Text</h1>
      <p className="text-ink-2 mt-2 text-[14px]">Ein ganzes Match auf Hafen, Runde für Runde. Noch ohne Grafik.</p>

      <div className="label mt-5">Gegner</div>
      <div className="mt-2 flex gap-2">
        {AI_TEAMS.map((t) => (
          <button
            key={t.id}
            onClick={() => setOpp(t)}
            className={`h-11 flex-1 rounded-full border text-[14px] font-semibold ${
              t.id === opp.id ? 'border-ink bg-ink text-bg' : 'border-line-strong text-ink-2'
            }`}
          >
            {t.name.split(' ')[0]}
          </button>
        ))}
      </div>

      <button
        onClick={() => setSeed(newSeed())}
        className="bg-own font-cond mt-4 h-12 w-full rounded-[10px] text-[20px] font-extrabold tracking-wide text-[#0A0A0B] uppercase"
      >
        Neues Match simulieren
      </button>

      <section className="border-line bg-surface mt-5 rounded-[14px] border p-4">
        <div className="flex items-center justify-between">
          <span className="label" style={{ color: resultColor }}>
            {result}
          </span>
          <span className="label">{match.rounds.length} Runden</span>
        </div>
        <div className="font-cond mt-2 flex items-center justify-between font-extrabold">
          <span className="text-own text-[22px]">NORDWIND</span>
          <span className="text-[40px] leading-none">
            {a} : {b}
          </span>
          <span className="text-enemy text-[22px]">{opp.short}</span>
        </div>
        <RoundBar rounds={match.rounds} />
        <p className="text-ink-3 mt-3 text-[13px]">
          Nordwind beginnt als {match.firstT === 0 ? 'Angreifer' : 'Verteidiger'}. Seitenwechsel nach Runde 12.
        </p>
      </section>

      <div className="mt-5 flex flex-col gap-3">
        {match.rounds.map((r) => (
          <RoundCard key={r.number} r={r} teams={teams} />
        ))}
      </div>
    </main>
  )
}

function RoundBar({ rounds }: { rounds: RoundLog[] }) {
  return (
    <div className="mt-3 flex items-center gap-[3px]">
      {rounds.map((r) => (
        <span
          key={r.number}
          className={`h-[6px] flex-1 rounded-[2px] ${r.winner === 0 ? 'bg-own' : 'bg-enemy'}`}
          style={{ marginLeft: r.number === 13 ? 6 : 0 }}
        />
      ))}
    </div>
  )
}

function RoundCard({ r, teams }: { r: RoundLog; teams: [Team, Team] }) {
  const [open, setOpen] = useState(false)
  const nwAttacks = r.tIdx === 0
  const won = r.winner === 0
  const money = (i: 0 | 1) => teams[i].players.reduce((s, p) => s + r.moneyBefore[p.id], 0)
  const plan = r.plans[0]

  return (
    <section className="border-line bg-surface rounded-[12px] border">
      <button onClick={() => setOpen(!open)} className="flex w-full items-center gap-3 p-3 text-left">
        <span className={`font-cond w-10 text-[22px] font-extrabold ${won ? 'text-own' : 'text-enemy'}`}>R{r.number}</span>
        <span className="flex-1">
          <span className="block text-[14px] font-semibold">
            {won ? 'Nordwind' : teams[1].name} gewinnt · {REASON_TEXT[r.reason]}
          </span>
          <span className="text-ink-3 block text-[12px]">
            Nordwind {nwAttacks ? 'greift an' : 'verteidigt'} ({TACTIC_NAME[plan.tactic]}) · {BUY_NAME[r.buys[0]]} gegen {BUY_NAME[r.buys[1]]}
          </span>
        </span>
        <span className="font-cond text-[18px] font-bold">
          {r.score[0]}:{r.score[1]}
        </span>
      </button>
      {open && (
        <div className="border-line border-t px-3 pt-2 pb-3">
          <div className="text-ink-3 flex justify-between text-[12px]">
            <span>Kasse Nordwind $ {money(0).toLocaleString('de-DE')}</span>
            <span>Kasse {teams[1].short} $ {money(1).toLocaleString('de-DE')}</span>
          </div>
          <ul className="mt-2 flex flex-col gap-1">
            {[...r.events].reverse().map((e, i) => (
              <li key={i} className="flex gap-2 text-[13px]">
                <span className="text-ink-3 w-9 shrink-0 tabular-nums">{clock(e.t)}</span>
                <span className="text-ink-2">{eventText(e, teams)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
