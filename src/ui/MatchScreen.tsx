import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { aiEinstudiert, aiPlanner, type OpponentMemory } from '../sim/ai'
import { DEFAULT_RULES, HALF, Match, TIMEOUTS } from '../sim/match'
import { analyzeTimeout, type Situation, type TimeoutOption } from '../sim/timeout'
import { askCoach, type Answer, type Question } from '../sim/question'
import { REASON_LABEL, SAFE_BEFORE, highlightReason, startAt, type HighlightReason } from '../viewer/highlights'
import { practiceBook, practiceFromMatch } from '../sim/practice'
import { describeRound, type Training } from '../sim/debrief'
import { BOMB_TIME } from '../sim/round'
import { REASON_TEXT, TACTIC_NAME, WEAPON_NAME, clock, eventText } from '../sim/texts'
import type { RoundEvent, RoundLog, Team } from '../sim/types'
import { MapView, type Shot } from '../viewer/MapView'
import { SPEED_RATE, frameAt, paceAt, scoreBefore, type FrameState, type Speed } from '../viewer/playback'
import { applyMain, plannerFor, type TacticSettings } from '../state/tactics'
import Crest from './Crest'
import DebriefScreen from './DebriefScreen'
import TacticsScreen from './TacticsScreen'
import TimeoutScreen from './TimeoutScreen'

const TRAIL_SECONDS = 6
const SHOT_SECONDS = 0.8
const BANNER_MS: Record<Speed, number> = { 1: 2000, 2: 1400, 5: 700 }
/** Übersprungene Runde im Highlight-Modus: kurz das Ergebnis, dann weiter */
const SKIP_MS = 1100
const HL_KEY = 'kellerkinder.highlights'
const VIEW_KEY = 'kellerkinder.ansicht'

type Phase = 'live' | 'banner' | 'result'

function newMatch(own: Team, opp: Team, s: TacticSettings, seed: number, memory?: OpponentMemory) {
  return new Match({
    seed,
    teams: [own, opp],
    planners: [plannerFor(s), aiPlanner(opp.style!, memory)],
    buyRules: [s.buyRules, DEFAULT_RULES],
    einstudiert: [s.einstudiert, aiEinstudiert(opp.style!)],
    autoTimeout: [false, true],
  })
}

interface Props {
  own: Team
  opponent: Team
  /** Fester Zufallswert des Spieltags */
  seed: number
  /** Was der Gegner über eure Angriffe weiß */
  memory?: OpponentMemory
  settings: TacticSettings
  onSettings: (s: TacticSettings) => void
  /** Nach dem Match: Spielpraxis für das eigene Team */
  onPlayed: (m: Match) => void
  onTrain: (t: Training) => void
  onExit: () => void
}

const money = (n: number) => `$ ${n.toLocaleString('de-DE')}`
const BUY_LABEL = { pistol: 'Pistolen', eco: 'Eco', force: 'Force', full: 'Voll' } as const

export default function MatchScreen(props: Props) {
  return <MatchView {...props} />
}

function MatchView({ own, opponent, seed, memory, settings, onSettings, onPlayed, onTrain, onExit }: Props) {
  const teams: [Team, Team] = useMemo(() => [own, opponent], [own, opponent])
  const ids = useMemo(() => [...teams[0].players, ...teams[1].players].map((p) => p.id), [teams])
  const letters = useMemo(() => [...teams[0].players, ...teams[1].players].map((p) => p.nick[0].toUpperCase()), [teams])

  const [match] = useState(() => newMatch(own, opponent, settings, seed, memory))
  // Halbzeit: das Match wartet, bis du weiterdrückst
  const [halftime, setHalftime] = useState<'off' | 'wait' | 'edit'>('off')
  const [draft, setDraft] = useState(settings)
  // Timeout: angefordert während der Runde, offen nach der Runde
  const [timeoutReq, setTimeoutReq] = useState(false)
  const [situation, setSituation] = useState<Situation | null>(null)
  const [round, setRound] = useState<RoundLog | null>(null)
  const [phase, setPhase] = useState<Phase>('live')
  // Ticker: das Match als kurze Liste der Runden, die Karte nur auf Wunsch
  const [mode, setMode] = useState<'ticker' | 'karte'>(() => (localStorage.getItem(VIEW_KEY) === 'karte' ? 'karte' : 'ticker'))
  const [speed, setSpeed] = useState<Speed>(() => (localStorage.getItem(VIEW_KEY) === 'karte' ? 2 : 5))
  const [paused, setPaused] = useState(false)
  const [now, setNow] = useState(0)
  // Highlights: nur sehenswerte Runden abspielen
  const [hlChoice, setHighlights] = useState(() => localStorage.getItem(HL_KEY) !== 'aus')
  const highlights = mode === 'ticker' || hlChoice
  const [hlReason, setHlReason] = useState<HighlightReason | null>(null)
  // Fragen von mrtz zwischen den Runden
  const [question, setQuestion] = useState<Question | null>(null)
  const asked = useRef<number[]>([])
  const picked = useMemo(() => settings.picked.map((id) => settings.book.find((b) => b.id === id)).filter((b) => !!b), [settings])

  const t = useRef(0)
  const state = useRef({ round, phase, speed, paused, match, bannerUntil: 0, holdHalf: false, halfDone: false, timeoutReq, highlights, picked, mode })
  useEffect(() => {
    state.current = { ...state.current, round, phase, speed, paused, match, timeoutReq, highlights, picked, mode }
  }, [round, phase, speed, paused, match, timeoutReq, highlights, picked, mode])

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
  }, [hasRound, mode])

  // Abspielschleife
  useEffect(() => {
    let raf = 0
    let last = performance.now()
    let lastUi = 0
    // Neue Runde zeigen: im Highlight-Modus unspektakuläre Runden nur kurz als Ergebnis
    const begin = (next: RoundLog, now: number) => {
      const s = state.current
      const before = s.match.rounds.slice(0, -1)
      const why = highlightReason(next, before, asked.current, teams, s.match.finished)
      setRound(next)
      setHlReason(s.highlights ? why : null)
      if (s.highlights && !why) {
        t.current = next.duration
        state.current = { ...state.current, round: next, phase: 'banner', bannerUntil: now + SKIP_MS }
        drawMap(view.current, next, next.duration, frameAt(next, next.duration), null, ids, letters)
        setNow(next.duration)
        setPhase('banner')
        return
      }
      t.current = s.highlights ? startAt(next) : 0
      state.current = { ...state.current, round: next, phase: 'live' }
      setNow(t.current)
      setPhase('live')
    }
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      const s = state.current
      const r = s.round
      if (!r) {
        // Erste Runde erst im Effekt simulieren, nicht beim Rendern
        if (!s.match.rounds.length) begin(s.match.playRound(), now)
      } else if (s.phase === 'live') {
        const f = frameAt(r, t.current)
        const pace = paceAt(r, t.current, f, teams)
        // Im Ticker ohne Zeitlupe und etwas schneller: Es zählt, was passiert, nicht wie es aussieht
        if (!s.paused) t.current += s.mode === 'ticker' ? dt * SPEED_RATE[s.speed] * 1.6 : dt * SPEED_RATE[s.speed] * pace.factor
        if (t.current >= r.duration + 0.8) {
          t.current = r.duration
          state.current = { ...state.current, phase: 'banner', bannerUntil: now + BANNER_MS[s.speed] }
          setNow(t.current)
          setPhase('banner')
        }
        drawMap(view.current, r, t.current, f, pace.clutch, ids, letters)
      } else if (s.phase === 'banner' && !s.paused && now >= s.bannerUntil && !s.holdHalf) {
        const q = s.match.finished || s.timeoutReq ? null : askCoach(s.match, 0, s.picked, asked.current)
        if (q) {
          asked.current = [...asked.current, s.match.nextRound]
          state.current = { ...state.current, holdHalf: true }
          setQuestion(q)
        } else if (s.timeoutReq && !s.match.finished) {
          state.current = { ...state.current, holdHalf: true, timeoutReq: false }
          setTimeoutReq(false)
          setSituation(analyzeTimeout(s.match, 0))
        } else if (r?.number === HALF && !s.match.finished && !s.halfDone) {
          state.current = { ...state.current, holdHalf: true, halfDone: true }
          setHalftime('wait')
        } else if (s.match.finished) {
          state.current = { ...state.current, phase: 'result' }
          setPhase('result')
        } else begin(s.match.playRound(), now)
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

  const answer = (a: Answer) => {
    match.coachCall(0, a.effect, a.note)
    setQuestion(null)
    resume()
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
    onSettings({ ...settings, attack: draft.attack, defense: draft.defense, buyRules: draft.buyRules, book: draft.book, picked: draft.picked })
    resume()
  }

  // Nach dem Match: gespielte Taktiken sitzen besser
  const practiced = useRef(false)
  useEffect(() => {
    if (phase !== 'result' || practiced.current) return
    practiced.current = true
    onSettings(
      applyMain({ ...settings, einstudiert: practiceFromMatch(settings.einstudiert, match.rounds, 0), book: practiceBook(settings.book, match.rounds, 0) }),
    )
    onPlayed(match)
  }, [phase, match, settings, onSettings, onPlayed])

  if (phase === 'result') return <DebriefScreen match={match} teams={teams} settings={settings} onTrain={onTrain} onExit={onExit} />
  // Als Ebene über dem Match, damit die Map erhalten bleibt
  const editor = halftime === 'edit' && (
    <div
      className="bg-bg fixed inset-0 z-20 mx-auto flex max-w-[430px] flex-col overflow-y-auto px-4"
      style={{ paddingTop: 'max(env(safe-area-inset-top), 20px)', paddingBottom: 'calc(max(env(safe-area-inset-bottom), 16px) + 76px)' }}
    >
      <div className="label">
        Halbzeit · {match.score[0]}:{match.score[1]}
      </div>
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
            <span className="text-own text-[13px] font-bold">
              {money(cash(0))}
              <span className="text-ink-3 ml-[6px] text-[11px] font-semibold tracking-[0.08em] uppercase">{BUY_LABEL[round.buys[0]]}</span>
            </span>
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
            <span className="text-enemy text-[13px] font-bold">
              <span className="text-ink-3 mr-[6px] text-[11px] font-semibold tracking-[0.08em] uppercase">{BUY_LABEL[round.buys[1]]}</span>
              {money(cash(1))}
            </span>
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
      <section className={`relative ${mode === 'ticker' ? 'hidden' : ''}`}>
        <div ref={mapBox} className="aspect-square w-full" />
        {pace.note && phase === 'live' && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 rounded-full border border-[#FFC53D] bg-[#0A0A0B]/85 px-3 py-1 text-[12px] font-bold whitespace-nowrap text-[#FFC53D]">
            Zeitlupe · {pace.note}
          </div>
        )}
        {hlReason && phase === 'live' && !pace.note && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 rounded-full border border-[#FF6B1A66] bg-[#0A0A0B]/85 px-3 py-1 text-[12px] font-bold whitespace-nowrap text-[#FF6B1A]">
            {SAFE_BEFORE.includes(hlReason) ? `Highlight · ${REASON_LABEL[hlReason]}` : 'Highlight'}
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
              {hlReason && !SAFE_BEFORE.includes(hlReason) && <div className="text-own mt-1 text-[13px] font-bold">{REASON_LABEL[hlReason]}</div>}
              {round.number === HALF && !match.finished && <div className="text-ink-3 mt-2 text-[12px]">Halbzeit · Seitenwechsel</div>}
              {halftime === 'wait' && (
                <HalftimeButtons
                  onEdit={() => {
                    setDraft(settings)
                    setHalftime('edit')
                  }}
                  onGo={resume}
                />
              )}
            </div>
          </div>
        )}
      </section>
      <div className={`-mt-1 min-h-[18px] items-center gap-2 px-1 text-[13px] ${mode === 'ticker' ? 'hidden' : 'flex'}`}>
        <span className="label">{round.tIdx === 0 ? 'Angriff' : 'Verteidigung'}</span>
        <span className="text-own font-bold">{planName(round)}</span>
      </div>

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
              <button key={s} onClick={() => setSpeed(s)} className={`rounded-[7px] text-[14px] font-bold ${s === speed ? 'bg-ink text-bg' : 'text-ink-2'}`}>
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
        <div className={`grid gap-2 ${mode === 'karte' ? 'grid-cols-3' : 'grid-cols-2'}`}>
          <button
            onClick={() => {
              const next = mode === 'ticker' ? 'karte' : 'ticker'
              localStorage.setItem(VIEW_KEY, next)
              setMode(next)
            }}
            className="border-line-strong text-ink h-11 rounded-[10px] border text-[14px] font-semibold"
          >
            {mode === 'ticker' ? 'Karte zeigen' : 'Ticker'}
          </button>
          {mode === 'karte' && (
            <button
              onClick={() => {
                localStorage.setItem(HL_KEY, hlChoice ? 'aus' : 'an')
                setHighlights(!hlChoice)
              }}
              role="switch"
              aria-checked={hlChoice}
              className={`h-11 rounded-[10px] text-[14px] font-semibold ${hlChoice ? 'bg-ink text-bg' : 'border-line-strong text-ink border'}`}
            >
              Highlights
            </button>
          )}
          <button onClick={skip} className="border-line-strong text-ink h-11 rounded-[10px] border text-[14px] font-semibold">
            Nur Ergebnis
          </button>
        </div>
      </section>

      {mode === 'ticker' && (
        <Ticker
          match={match}
          current={round}
          t={now}
          done={done}
          live={phase === 'live'}
          teams={teams}
          halftime={
            halftime === 'wait' ? (
              <HalftimeButtons
                onEdit={() => {
                  setDraft(settings)
                  setHalftime('edit')
                }}
                onGo={resume}
              />
            ) : null
          }
        />
      )}

      {/* Spieler */}
      <section className={`grid-cols-2 gap-[10px] ${mode === 'ticker' ? 'hidden' : 'grid'}`}>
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
      <section className={`border-line bg-surface flex-col gap-2 rounded-[12px] border px-[14px] py-3 ${mode === 'ticker' ? 'hidden' : 'flex'}`}>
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
      {question && <QuestionSheet q={question} score={match.score} nextRound={match.nextRound} onPick={answer} />}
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

function HalftimeButtons({ onEdit, onGo }: { onEdit: () => void; onGo: () => void }) {
  return (
    <div className="mt-4 flex flex-col gap-2">
      <button onClick={onEdit} className="border-line-strong h-11 rounded-[10px] border px-4 text-[15px] font-semibold">
        Taktik ändern
      </button>
      <button onClick={onGo} className="bg-own h-11 rounded-[10px] px-4 text-[15px] font-bold text-[#0A0A0B]">
        Weiter zur 2. Hälfte
      </button>
    </div>
  )
}

/** Das Match als Liveticker: neueste Runde oben, die laufende Runde wächst Zeile für Zeile */
function Ticker(props: { match: Match; current: RoundLog; t: number; done: boolean; live: boolean; teams: [Team, Team]; halftime: ReactNode }) {
  const { match, current, t, done, live, teams, halftime } = props
  const rounds = match.rounds.filter((r) => r.number < current.number || (r.number === current.number && done))
  const opp = teams[1].name.split(' ')[0]
  return (
    <section className="flex flex-col gap-2">
      {halftime && (
        <div className="border-own bg-surface rounded-[14px] border-2 p-[14px] text-center">
          <div className="label">Halbzeit · Seitenwechsel</div>
          <div className="font-cond mt-1 text-[28px] leading-none font-extrabold">
            {match.score[0]}:{match.score[1]}
          </div>
          {halftime}
        </div>
      )}
      {live && current.number > rounds.length && (
        <article className="border-line-strong bg-surface rounded-[14px] border p-[14px]">
          <div className="flex items-baseline justify-between gap-3">
            <span className="font-cond text-[22px] leading-none font-bold">Runde {current.number}</span>
            <span className="text-own animate-pulse text-[12px] font-bold tracking-[0.1em] uppercase">Live</span>
          </div>
          <div className="text-ink-3 mt-1 text-[13px]">
            {current.tIdx === 0 ? 'Angriff' : 'Verteidigung'} · <span className="text-own font-semibold">{planName(current)}</span>
          </div>
          <div className="mt-2 flex flex-col gap-1">
            {current.events
              .filter((e) => e.t <= t && e.type !== 'rotate')
              .slice(-5)
              .map((e, i) => (
                <div key={i} className="text-ink-2 text-[14px] leading-snug">
                  {eventText(e, teams)}
                </div>
              ))}
          </div>
        </article>
      )}
      {[...rounds].reverse().map((r) => {
        const d = describeRound(r, match.rounds, teams)
        const won = r.winner === 0
        return (
          <article key={r.number} className="border-line bg-surface rounded-[14px] border px-[14px] py-3">
            {r.timeouts?.map((n, i) => (
              <div key={i} className={`mb-2 text-[13px] font-semibold ${n.team === 0 ? 'text-own' : 'text-enemy'}`}>
                {n.text}
              </div>
            ))}
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-ink-3 text-[13px] font-semibold tabular-nums">
                R{r.number} · {r.score[0]}:{r.score[1]}
              </span>
              <span className={`text-[14px] font-bold ${won ? 'text-good' : 'text-bad'}`}>
                {won ? d.tag : d.tag.replace('Runde verloren', `Runde an ${opp}`)}
              </span>
            </div>
            <p className="text-ink-2 mt-1 text-[14px] leading-snug">{d.text}</p>
            <div className="text-ink-3 mt-1 text-[12px]">
              {r.tIdx === 0 ? 'Angriff' : 'Verteidigung'} · {planName(r)}
            </div>
          </article>
        )
      })}
    </section>
  )
}

/** mrtz kommt zwischen zwei Runden mit einer Frage */
function QuestionSheet({ q, score, nextRound, onPick }: { q: Question; score: [number, number]; nextRound: number; onPick: (a: Answer) => void }) {
  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-[#0A0A0B]/70">
      <section
        className="border-line-strong bg-surface w-full max-w-[430px] rounded-t-[20px] border-t px-5 pt-5"
        style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 20px)' }}
      >
        <div className="label flex justify-between">
          <span className="text-own">mrtz fragt</span>
          <span>
            {score[0]}:{score[1]} · vor Runde {nextRound}
          </span>
        </div>
        <p className="text-ink-2 mt-3 text-[15px] leading-snug">{q.lage}</p>
        <p className="font-cond mt-2 text-[26px] leading-tight font-bold">{q.quote}</p>
        <div className="mt-4 flex flex-col gap-2">
          {q.answers.map((a, i) => (
            <button
              key={a.id}
              onClick={() => onPick(a)}
              className={`flex min-h-[54px] items-center justify-between gap-3 rounded-[12px] px-4 text-left ${i === 0 ? 'bg-own text-[#0A0A0B]' : 'border-line-strong border'}`}
            >
              <span className="text-[16px] font-bold">{a.label}</span>
              <span className={`text-[12px] font-semibold ${i === 0 ? 'opacity-70' : 'text-ink-3'}`}>{a.by}</span>
            </button>
          ))}
        </div>
        <p className="text-ink-3 mt-3 text-[12px]">Gilt für die nächsten vier Runden. Kostet kein Timeout.</p>
      </section>
    </div>
  )
}

/** Was Nordwind in dieser Runde spielt, etwa „Rush B“ oder „Stack auf A“ */
function planName(r: RoundLog): string {
  const p = r.plans[0]
  if (r.tIdx === 0) return p.setup?.name ?? TACTIC_NAME[p.tactic]
  if (p.tactic !== 'stack') return 'Standard'
  const e = r.events.find((x) => x.type === 'stack')
  return `Stack auf ${e && e.type === 'stack' ? e.site : p.sliders.ziel}`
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
