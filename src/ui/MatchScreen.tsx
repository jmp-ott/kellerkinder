import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { aiEinstudiert, aiPlanner } from '../sim/ai'
import { DEFAULT_RULES, HALF, Match, TIMEOUTS } from '../sim/match'
import { analyzeTimeout, type Situation, type TimeoutOption } from '../sim/timeout'
import { practiceFromMatch } from '../sim/practice'
import { BOMB_TIME } from '../sim/round'
import { NORDWIND } from '../sim/teams'
import { REASON_TEXT, WEAPON_NAME, clock, eventText } from '../sim/texts'
import type { RoundEvent, RoundLog, Team } from '../sim/types'
import { MapView, type Shot } from '../viewer/MapView'
import { SPEED_RATE, frameAt, paceAt, scoreBefore, type FrameState, type Speed } from '../viewer/playback'
import { plannerFor, type TacticSettings } from '../state/tactics'
import Crest from './Crest'
import TacticsScreen from './TacticsScreen'
import TimeoutScreen from './TimeoutScreen'

const TRAIL_SECONDS = 6
const SHOT_SECONDS = 0.8
const BANNER_MS: Record<Speed, number> = { 1: 2000, 2: 1400, 5: 700 }

type Phase = 'live' | 'banner' | 'result'

function newMatch(opp: Team, s: TacticSettings) {
  return new Match({
    seed: Math.floor(Math.random() * 1_000_000),
    teams: [NORDWIND, opp],
    planners: [plannerFor(s), aiPlanner(opp.style!)],
    buyRules: [s.buyRules, DEFAULT_RULES],
    einstudiert: [s.einstudiert, aiEinstudiert(opp.style!)],
    autoTimeout: [false, true],
  })
}

interface Props {
  opponent: Team
  settings: TacticSettings
  onSettings: (s: TacticSettings) => void
  onExit: () => void
}

const money = (n: number) => `$ ${n.toLocaleString('de-DE')}`

export default function MatchScreen(props: Props) {
  // Für ein Rückspiel wird der Bildschirm frisch aufgebaut
  const [n, setN] = useState(0)
  return <MatchView key={n} {...props} onAgain={() => setN(n + 1)} />
}

function MatchView({ opponent, settings, onSettings, onExit, onAgain }: Props & { onAgain: () => void }) {
  const teams: [Team, Team] = useMemo(() => [NORDWIND, opponent], [opponent])
  const ids = useMemo(() => [...teams[0].players, ...teams[1].players].map((p) => p.id), [teams])
  const letters = useMemo(() => [...teams[0].players, ...teams[1].players].map((p) => p.nick[0].toUpperCase()), [teams])

  const [match] = useState(() => newMatch(opponent, settings))
  // Halbzeit: das Match wartet, bis du weiterdrückst
  const [halftime, setHalftime] = useState<'off' | 'wait' | 'edit'>('off')
  const [draft, setDraft] = useState(settings)
  // Timeout: angefordert während der Runde, offen nach der Runde
  const [timeoutReq, setTimeoutReq] = useState(false)
  const [situation, setSituation] = useState<Situation | null>(null)
  const [round, setRound] = useState<RoundLog | null>(null)
  const [phase, setPhase] = useState<Phase>('live')
  const [speed, setSpeed] = useState<Speed>(2)
  const [paused, setPaused] = useState(false)
  const [now, setNow] = useState(0)

  const t = useRef(0)
  const state = useRef({ round, phase, speed, paused, match, bannerUntil: 0, holdHalf: false, halfDone: false, timeoutReq })
  useEffect(() => {
    state.current = { ...state.current, round, phase, speed, paused, match, timeoutReq }
  }, [round, phase, speed, paused, match, timeoutReq])

  const mapBox = useRef<HTMLDivElement>(null)
  const view = useRef<MapView | null>(null)

  // PixiJS anlegen
  const hasRound = round !== null
  useEffect(() => {
    const box = mapBox.current
    if (!box) return
    const v = new MapView(box, box.clientWidth)
    view.current = v
    return () => {
      v.destroy()
      view.current = null
      box.innerHTML = ''
    }
  }, [hasRound])

  // Abspielschleife
  useEffect(() => {
    let raf = 0
    let last = performance.now()
    let lastUi = 0
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      const s = state.current
      const r = s.round
      if (!r) {
        // Erste Runde erst im Effekt simulieren, nicht beim Rendern
        if (!s.match.rounds.length) {
          const first = s.match.playRound()
          state.current = { ...state.current, round: first }
          setRound(first)
        }
      } else if (s.phase === 'live') {
        const f = frameAt(r, t.current)
        const pace = paceAt(r, t.current, f, teams)
        if (!s.paused) t.current += dt * SPEED_RATE[s.speed] * pace.factor
        if (t.current >= r.duration + 0.8) {
          t.current = r.duration
          state.current = { ...state.current, phase: 'banner', bannerUntil: now + BANNER_MS[s.speed] }
          setNow(t.current)
          setPhase('banner')
        }
        drawMap(view.current, r, t.current, f, pace.clutch, ids, letters)
      } else if (s.phase === 'banner' && !s.paused && now >= s.bannerUntil && !s.holdHalf) {
        if (s.timeoutReq && !s.match.finished) {
          state.current = { ...state.current, holdHalf: true, timeoutReq: false }
          setTimeoutReq(false)
          setSituation(analyzeTimeout(s.match, 0))
        } else if (r?.number === HALF && !s.match.finished && !s.halfDone) {
          state.current = { ...state.current, holdHalf: true, halfDone: true }
          setHalftime('wait')
        } else if (s.match.finished) {
          state.current = { ...state.current, phase: 'result' }
          setPhase('result')
        }
        else {
          t.current = 0
          const next = s.match.playRound()
          state.current = { ...state.current, round: next, phase: 'live' }
          setRound(next)
          setNow(0)
          setPhase('live')
        }
      }
      if (now - lastUi > 100) {
        lastUi = now
        setNow(t.current)
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [teams, ids, letters])

  const skip = () => {
    match.playAll()
    setHalftime('off')
    setPhase('result')
  }

  const chooseTimeout = (o: TimeoutOption) => {
    match.takeTimeout(0, o.effect, o.note)
    setSituation(null)
    resume()
  }

  const resume = () => {
    state.current = { ...state.current, holdHalf: false }
    setHalftime('off')
  }

  const applyHalftime = () => {
    match.setPlan(0, plannerFor(draft), draft.buyRules)
    onSettings({ ...settings, attack: draft.attack, defense: draft.defense, buyRules: draft.buyRules })
    resume()
  }

  // Nach dem Match: gespielte Taktiken sitzen besser
  const practiced = useRef(false)
  useEffect(() => {
    if (phase !== 'result' || practiced.current) return
    practiced.current = true
    onSettings({ ...settings, einstudiert: practiceFromMatch(settings.einstudiert, match.rounds, 0) })
  }, [phase, match, settings, onSettings])

  if (phase === 'result') return <Result match={match} teams={teams} onAgain={onAgain} onExit={onExit} />
  // Als Ebene über dem Match, damit die Map erhalten bleibt
  const editor = halftime === 'edit' && (
      <div
        className="bg-bg fixed inset-0 z-20 mx-auto flex max-w-[430px] flex-col overflow-y-auto px-4"
        style={{ paddingTop: 'max(env(safe-area-inset-top), 20px)', paddingBottom: 'calc(max(env(safe-area-inset-bottom), 16px) + 76px)' }}
      >
        <div className="label">Halbzeit · {match.score[0]}:{match.score[1]}</div>
        <h1 className="font-cond mt-1 mb-4 text-[34px] leading-none font-extrabold">Taktik ändern</h1>
        <TacticsScreen settings={draft} onChange={setDraft} opponent={opponent} halftime />
        <div
          className="fixed inset-x-0 bottom-0 border-t border-[#2A2A2E] bg-[#0A0A0B]/95 px-4 pt-3 backdrop-blur"
          style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 12px)' }}
        >
          <div className="mx-auto flex max-w-[430px] gap-2">
            <button onClick={() => setHalftime('wait')} className="border-line-strong h-12 flex-1 rounded-[10px] border text-[15px] font-semibold">
              Abbrechen
            </button>
            <button onClick={applyHalftime} className="bg-own font-cond h-12 flex-[2] rounded-[10px] text-[18px] font-extrabold text-[#0A0A0B] uppercase">
              Übernehmen
            </button>
          </div>
        </div>
      </div>
  )
  if (!round) return <main className="bg-bg h-full" />

  // ---------- Werte für die Anzeige ----------
  const frame = frameAt(round, now)
  const pace = paceAt(round, now, frame, teams)
  const done = phase === 'banner'
  const score = done ? round.score : scoreBefore(round)
  const cash = (i: 0 | 1) => teams[i].players.reduce((s, p) => s + (done ? round.moneyAfter : round.moneyBuy)[p.id], 0)
  const plant = round.events.find((e) => e.type === 'plant')
  const timeLabel = plant && now >= plant.t ? `Bombe ${clock(115 - (BOMB_TIME - (now - plant.t)))}` : clock(now)
  const played = match.rounds.filter((r) => r.number < round.number || done)

  return (
    <main
      className="mx-auto flex max-w-[430px] flex-col gap-[14px] px-4"
      style={{ paddingTop: 'max(env(safe-area-inset-top), 12px)', paddingBottom: 'max(env(safe-area-inset-bottom), 24px)' }}
    >
      {/* Scoreboard */}
      <section className="border-line bg-surface rounded-[14px] border px-3 py-[14px]">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <Crest team={teams[0].id} />
              <span className="font-cond text-[18px] font-extrabold tracking-[0.03em]">{teams[0].short}</span>
            </div>
            <span className="text-own text-[13px] font-bold">{money(cash(0))}</span>
          </div>
          <div className="flex flex-col items-center">
            <div className="font-cond text-[42px] leading-none font-extrabold">
              <span className="text-own">{score[0]}</span>
              <span className="text-[#6E6E76]"> : </span>
              <span className="text-enemy">{score[1]}</span>
            </div>
            <span className="text-ink-3 mt-[2px] text-[12px] whitespace-nowrap tabular-nums">
              Runde {round.number} · {timeLabel}
            </span>
          </div>
          <div className="flex flex-col items-end gap-1">
            <div className="flex items-center gap-2">
              <span className="font-cond text-[18px] font-extrabold tracking-[0.03em]">{teams[1].short}</span>
              <Crest team={teams[1].id} />
            </div>
            <span className="text-enemy text-[13px] font-bold">{money(cash(1))}</span>
          </div>
        </div>
        <div className="mt-3 flex h-[6px] items-center gap-[3px]">
          {played.map((r) => (
            <span
              key={r.number}
              className={`h-[6px] flex-1 rounded-[2px] ${r.winner === 0 ? 'bg-own' : 'bg-enemy'}`}
              style={{ marginLeft: r.number === HALF + 1 ? 8 : 0, maxWidth: 24 }}
            />
          ))}
        </div>
      </section>

      {/* Map */}
      <section className="relative">
        <div ref={mapBox} className="aspect-square w-full" />
        {pace.note && phase === 'live' && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 rounded-full border border-[#FFC53D] bg-[#0A0A0B]/85 px-3 py-1 text-[12px] font-bold whitespace-nowrap text-[#FFC53D]">
            Zeitlupe · {pace.note}
          </div>
        )}
        {paused && phase === 'live' && (
          <div className="label absolute top-3 left-3 rounded-full bg-[#0A0A0B]/85 px-3 py-1" style={{ color: 'var(--color-ink)' }}>
            Pause
          </div>
        )}
        {done && (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="border-line-strong rounded-[14px] border bg-[#0A0A0B]/90 px-6 py-4 text-center">
              <div className="label">Runde {round.number}</div>
              <div className={`font-cond mt-1 text-[30px] leading-none font-extrabold ${round.winner === 0 ? 'text-own' : 'text-enemy'}`}>
                {round.winner === 0 ? 'Runde an Nordwind' : `Runde an ${teams[1].name.split(' ')[0]}`}
              </div>
              <div className="text-ink-2 mt-1 text-[14px]">{REASON_TEXT[round.reason]}</div>
              {round.number === HALF && !match.finished && <div className="text-ink-3 mt-2 text-[12px]">Halbzeit · Seitenwechsel</div>}
              {halftime === 'wait' && (
                <div className="mt-4 flex flex-col gap-2">
                  <button
                    onClick={() => {
                      setDraft(settings)
                      setHalftime('edit')
                    }}
                    className="border-line-strong h-11 rounded-[10px] border px-4 text-[15px] font-semibold"
                  >
                    Taktik ändern
                  </button>
                  <button onClick={resume} className="bg-own h-11 rounded-[10px] px-4 text-[15px] font-bold text-[#0A0A0B]">
                    Weiter zur 2. Hälfte
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Steuerung */}
      <section className="flex flex-col gap-2">
        <div className="flex gap-2">
          <button
            aria-label={paused ? 'Weiter' : 'Pause'}
            onClick={() => setPaused(!paused)}
            className="border-line-strong bg-surface flex h-[46px] w-[46px] flex-none items-center justify-center rounded-[10px] border"
          >
            {paused ? (
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                <path d="M4 2.5v11l9-5.5z" fill="#F2F2F2" />
              </svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                <path d="M5 3v10M11 3v10" stroke="#F2F2F2" strokeWidth="2.4" strokeLinecap="round" />
              </svg>
            )}
          </button>
          <div className="border-line bg-surface grid flex-1 grid-cols-3 gap-[3px] rounded-[10px] border p-[3px]">
            {([1, 2, 5] as Speed[]).map((s) => (
              <button
                key={s}
                onClick={() => setSpeed(s)}
                className={`rounded-[7px] text-[14px] font-bold ${s === speed ? 'bg-ink text-bg' : 'text-ink-2'}`}
              >
                x{s}
              </button>
            ))}
          </div>
          <button
            disabled={match.timeoutsLeft[0] <= 0 || match.finished}
            onClick={() => setTimeoutReq(!timeoutReq)}
            className={`h-[46px] flex-none rounded-[10px] px-[14px] text-[14px] font-bold disabled:opacity-45 ${
              timeoutReq ? 'border-own text-own border-2' : 'bg-own text-[#0A0A0B]'
            }`}
          >
            {timeoutReq ? 'Nach der Runde' : `Timeout · ${match.timeoutsLeft[0]}`}
          </button>
        </div>
        <button onClick={skip} className="border-line-strong text-ink h-11 rounded-[10px] border text-[14px] font-semibold">
          Nur Ergebnis zeigen
        </button>
      </section>

      {/* Spieler */}
      <section className="grid grid-cols-2 gap-[10px]">
        {([0, 1] as const).map((side) => (
          <div key={side} className="flex flex-col gap-[6px]">
            {teams[side].players.map((p, i) => {
              const hp = Math.round(frame.p[side * 5 + i][2])
              const dead = hp <= 0
              const edge = dead ? '#3A3A40' : side === 0 ? '#FF6B1A' : '#4DA3FF'
              const hpColor = hp >= 60 ? '#3DDC84' : hp > 0 ? '#FFB020' : '#3A3A40'
              return (
                <div key={p.id} className="bg-surface rounded-[8px] px-[9px] py-[7px]" style={{ borderLeft: `3px solid ${edge}`, opacity: dead ? 0.5 : 1 }}>
                  <div className="flex justify-between text-[13px]">
                    <span className="font-bold" style={{ textDecoration: dead ? 'line-through' : 'none' }}>
                      {p.nick}
                    </span>
                    <span className="text-ink-3 tabular-nums">
                      {WEAPON_NAME[round.equip[p.id]] === 'AWP' ? 'AWP · ' : ''}
                      {money((done ? round.moneyAfter : round.moneyBuy)[p.id])}
                    </span>
                  </div>
                  <div className="bg-line mt-[5px] h-1 rounded-[2px]">
                    <div className="h-1 rounded-[2px]" style={{ width: `${Math.max(0, hp)}%`, background: hpColor }} />
                  </div>
                </div>
              )
            })}
          </div>
        ))}
      </section>

      {/* Ereignisse */}
      <section className="border-line bg-surface flex flex-col gap-2 rounded-[12px] border px-[14px] py-3">
        <div className="label flex justify-between">
          <span>Ereignisse</span>
          <span>Neueste oben</span>
        </div>
        {feed(match.rounds, round, now, done, teams).map((e) => (
          <div key={e.key} className="flex gap-[10px] text-[13.5px]">
            <span className="text-ink-3 w-[66px] flex-none tabular-nums">{e.when}</span>
            <span>{e.text}</span>
          </div>
        ))}
      </section>
      {editor}
      {situation && (
        <TimeoutScreen
          situation={situation}
          teams={teams}
          score={match.score}
          nextRound={match.nextRound}
          index={TIMEOUTS - match.timeoutsLeft[0] + 1}
          total={TIMEOUTS}
          onPick={chooseTimeout}
        />
      )}
    </main>
  )
}

// ---------- Map zeichnen ----------

function drawMap(v: MapView | null, r: RoundLog, t: number, f: FrameState, clutch: number | null, ids: string[], letters: string[]) {
  if (!v) return
  const trails: [number, number][][] = f.p.map((pos, i) => {
    if (i >= 5 || pos[2] <= 0) return []
    const pts: [number, number][] = []
    const from = Math.max(0, Math.floor((t - TRAIL_SECONDS) / 0.5))
    const to = Math.min(r.frames.length - 1, Math.floor(t / 0.5))
    for (let k = from; k <= to; k++) pts.push([r.frames[k].p[i][0], r.frames[k].p[i][1]])
    pts.push([pos[0], pos[1]])
    return pts
  })
  const shots: Shot[] = []
  for (const e of r.events) {
    if (e.type !== 'kill' || e.t > t || e.t < t - SHOT_SECONDS) continue
    const at = frameAt(r, e.t)
    const k = ids.indexOf(e.killer)
    const v2 = ids.indexOf(e.victim)
    shots.push({ from: [at.p[k][0], at.p[k][1]], to: [at.p[v2][0], at.p[v2][1]], alpha: 1 - (t - e.t) / SHOT_SECONDS, own: k < 5 })
  }
  const plant = r.events.find((e) => e.type === 'plant')
  v.render({ frame: f, letters, trails, shots, clutch, bombBlink: plant ? t - plant.t : 0 })
}

// ---------- Ereignisliste ----------

interface FeedItem {
  key: string
  when: string
  text: ReactNode
}

function richText(e: RoundEvent, teams: [Team, Team]): ReactNode {
  if (e.type !== 'kill') return eventText(e, teams)
  const nick = (id: string) => id.split(':')[1]
  const own = (id: string) => teams[0].players.some((p) => p.id === id)
  const name = (id: string) => (
    <b className={own(id) ? 'text-own' : 'text-enemy'} key={id}>
      {nick(id)}
    </b>
  )
  return (
    <>
      {name(e.killer)} erledigt {name(e.victim)} · {WEAPON_NAME[e.weapon]}
      {e.trade ? ' · Trade' : ''}
    </>
  )
}

function feed(rounds: RoundLog[], current: RoundLog, t: number, done: boolean, teams: [Team, Team]): FeedItem[] {
  const items: FeedItem[] = []
  for (const r of rounds) {
    if (r.number > current.number) break
    const isNow = r.number === current.number
    r.timeouts?.forEach((n, i) =>
      items.push({
        key: `${r.number}-to${i}`,
        when: `R${r.number}`,
        text: <span className={n.team === 0 ? 'text-own' : 'text-enemy'}>{n.text}</span>,
      }),
    )
    r.events.forEach((e, i) => {
      if (isNow && e.t > t) return
      items.push({ key: `${r.number}-${i}`, when: `R${r.number} · ${clock(e.t)}`, text: richText(e, teams) })
    })
    if (!isNow || done)
      items.push({
        key: `${r.number}-end`,
        when: `R${r.number}`,
        text: `${REASON_TEXT[r.reason].replace(/^./, (c) => c.toUpperCase())} · Runde an ${r.winner === 0 ? teams[0].name : teams[1].name.split(' ')[0]}`,
      })
  }
  return items.reverse().slice(0, 30)
}

// ---------- Ergebnis ----------

function Result({ match, teams, onAgain, onExit }: { match: Match; teams: [Team, Team]; onAgain: () => void; onExit: () => void }) {
  const w = match.winner
  const title = w === 0 ? 'Sieg' : w === 1 ? 'Niederlage' : 'Unentschieden'
  const color = w === 0 ? 'var(--color-good)' : w === 1 ? 'var(--color-bad)' : 'var(--color-warn)'
  return (
    <main
      className="mx-auto flex min-h-full max-w-[430px] flex-col px-4"
      style={{ paddingTop: 'max(env(safe-area-inset-top), 24px)', paddingBottom: 'max(env(safe-area-inset-bottom), 24px)' }}
    >
      <div className="label">Hafen · {match.rounds.length} Runden</div>
      <h1 className="font-cond mt-1 text-[44px] leading-none font-extrabold" style={{ color }}>
        {title}
      </h1>
      <section className="border-line bg-surface mt-5 rounded-[14px] border p-4">
        <div className="font-cond flex items-center justify-between font-extrabold">
          <span className="flex items-center gap-2 text-[20px]">
            <Crest team={teams[0].id} /> {teams[0].short}
          </span>
          <span className="text-[44px] leading-none">
            <span className="text-own">{match.score[0]}</span>
            <span className="text-[#6E6E76]"> : </span>
            <span className="text-enemy">{match.score[1]}</span>
          </span>
          <span className="flex items-center gap-2 text-[20px]">
            {teams[1].short} <Crest team={teams[1].id} />
          </span>
        </div>
        <div className="mt-4 flex items-center gap-[3px]">
          {match.rounds.map((r) => (
            <span
              key={r.number}
              className={`h-[6px] flex-1 rounded-[2px] ${r.winner === 0 ? 'bg-own' : 'bg-enemy'}`}
              style={{ marginLeft: r.number === HALF + 1 ? 8 : 0 }}
            />
          ))}
        </div>
      </section>
      <p className="text-ink-3 mt-4 text-[13px]">Der Debrief mit den Runden, in denen das Match gekippt ist, kommt in Schritt 6.</p>
      <div className="flex-1" />
      <button
        onClick={onAgain}
        className="bg-own font-cond mt-6 h-12 w-full rounded-[10px] text-[20px] font-extrabold tracking-wide text-[#0A0A0B] uppercase"
      >
        Rückspiel
      </button>
      <button onClick={onExit} className="border-line-strong text-ink mt-2 h-11 w-full rounded-[10px] border text-[14px] font-semibold">
        Zurück zum Start
      </button>
    </main>
  )
}
