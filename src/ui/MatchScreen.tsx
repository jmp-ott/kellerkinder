// Der Ablauf eines Matches: Runde für Runde, dazwischen Fragen, Timeouts und die Halbzeit.

import { useEffect, useMemo, useRef, useState } from 'react'
import { aiEinstudiert, aiPlanner, type OpponentMemory } from '../sim/ai'
import type { Training } from '../sim/debrief'
import { DEFAULT_RULES, HALF, Match, TIMEOUTS, type OpenRound } from '../sim/match'
import { practiceBook, practiceFromMatch } from '../sim/practice'
import { askCoach, type Answer, type Question } from '../sim/question'
import { analyzeTimeout, type Situation, type TimeoutOption } from '../sim/timeout'
import type { Team } from '../sim/types'
import { applyMain, plannerFor, type TacticSettings } from '../state/tactics'
import DebriefScreen from './DebriefScreen'
import RoundStage from './RoundStage'
import TacticsScreen from './TacticsScreen'
import TimeoutScreen from './TimeoutScreen'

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

export default function MatchScreen({ own, opponent, seed, memory, settings, onSettings, onPlayed, onTrain, onExit }: Props) {
  const teams: [Team, Team] = useMemo(() => [own, opponent], [own, opponent])
  const [match] = useState(() => newMatch(own, opponent, settings, seed, memory))
  const [open, setOpen] = useState<OpenRound | null>(null)
  const [over, setOver] = useState(false)
  const [halftime, setHalftime] = useState<'off' | 'wait' | 'edit'>('off')
  const [draft, setDraft] = useState(settings)
  const [timeoutReq, setTimeoutReq] = useState(false)
  const [situation, setSituation] = useState<Situation | null>(null)
  const [question, setQuestion] = useState<Question | null>(null)
  const asked = useRef<number[]>([])
  const halfDone = useRef(false)
  const picked = useMemo(() => settings.picked.map((id) => settings.book.find((b) => b.id === id)).filter((b) => !!b), [settings])

  // Die erste Runde öffnen, erst im Effekt und nur einmal
  const started = useRef(false)
  useEffect(() => {
    if (started.current) return
    started.current = true
    // eslint-disable-next-line react/set-state-in-effect
    setOpen(match.openRound())
  }, [match])

  /** Was zwischen zwei Runden ansteht, dann die nächste Runde */
  const next = (skipTimeout = false) => {
    if (match.finished) return setOver(true)
    if (timeoutReq && !skipTimeout) {
      setTimeoutReq(false)
      return setSituation(analyzeTimeout(match, 0))
    }
    if (match.rounds.length === HALF && !halfDone.current) {
      halfDone.current = true
      return setHalftime('wait')
    }
    const q = skipTimeout ? null : askCoach(match, 0, picked, asked.current)
    if (q) {
      asked.current = [...asked.current, match.nextRound]
      return setQuestion(q)
    }
    setOpen(match.openRound())
  }

  const answer = (a: Answer) => {
    match.coachCall(0, a.effect, a.note)
    setQuestion(null)
    next(true)
  }
  const chooseTimeout = (o: TimeoutOption) => {
    match.takeTimeout(0, o.effect, o.note)
    setSituation(null)
    next(true)
  }
  const go = () => {
    setHalftime('off')
    next(true)
  }
  const applyHalftime = () => {
    match.setPlan(0, plannerFor(draft), draft.buyRules)
    onSettings({ ...settings, attack: draft.attack, defense: draft.defense, buyRules: draft.buyRules, book: draft.book, picked: draft.picked })
    go()
  }

  // Nach dem Match: gespielte Taktiken sitzen besser
  const practiced = useRef(false)
  useEffect(() => {
    if (!over || practiced.current) return
    practiced.current = true
    onSettings(
      applyMain({ ...settings, einstudiert: practiceFromMatch(settings.einstudiert, match.rounds, 0), book: practiceBook(settings.book, match.rounds, 0) }),
    )
    onPlayed(match)
  }, [over, match, settings, onSettings, onPlayed])

  if (over) return <DebriefScreen match={match} teams={teams} settings={settings} onTrain={onTrain} onExit={onExit} />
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
  return (
    <>
      {open && (
        <RoundStage
          match={match}
          open={open}
          teams={teams}
          timeoutReq={timeoutReq}
          onTimeout={() => setTimeoutReq(!timeoutReq)}
          onNext={() => next()}
          onSkip={() => {
            match.playAll()
            setOver(true)
          }}
        />
      )}
      {halftime === 'wait' && (
        <div className="fixed inset-0 z-20 flex items-end justify-center bg-[#0A0A0B]/75">
          <section
            className="border-line-strong bg-surface w-full max-w-[430px] rounded-t-[20px] border-t px-5 pt-5 text-center"
            style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 20px)' }}
          >
            <div className="text-ink-2 text-[15px]">Halbzeit, Seitenwechsel</div>
            <div className="font-cond mt-1 text-[52px] leading-none font-extrabold">
              {match.score[0]}:{match.score[1]}
            </div>
            <HalftimeButtons
              onEdit={() => {
                setDraft(settings)
                setHalftime('edit')
              }}
              onGo={go}
            />
          </section>
        </div>
      )}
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
