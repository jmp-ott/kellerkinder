import { useState } from 'react'
import type { Situation, TimeoutOption } from '../sim/timeout'
import type { Team } from '../sim/types'

interface Props {
  situation: Situation
  teams: [Team, Team]
  score: [number, number]
  nextRound: number
  /** Das wievielte Timeout, etwa 1 von 2 */
  index: number
  total: number
  onPick: (o: TimeoutOption) => void
}

export default function TimeoutScreen({ situation, teams, score, nextRound, index, total, onPick }: Props) {
  const [pick, setPick] = useState(situation.options[0])
  return (
    <div
      className="bg-bg fixed inset-0 z-20 overflow-y-auto"
      style={{ paddingTop: 'max(env(safe-area-inset-top), 16px)', paddingBottom: 'max(env(safe-area-inset-bottom), 24px)' }}
    >
      <div className="mx-auto flex max-w-[430px] flex-col gap-4 px-4">
        <div className="border-line bg-surface flex items-center justify-between rounded-[12px] border px-[14px] py-[10px]">
          <span className="font-cond text-[16px] font-extrabold tracking-[0.03em] uppercase">
            {teams[0].short} <span className="text-own">{score[0]}</span> : <span className="text-enemy">{score[1]}</span> {teams[1].short}
          </span>
          <span className="text-ink-3 text-[12px]">Runde {nextRound} · pausiert</span>
        </div>

        <header>
          <span className="text-own text-[11px] font-bold tracking-[0.16em] uppercase">
            Timeout · {index} von {total}
          </span>
          <h1 className="font-cond mt-[6px] text-[30px] leading-[1.05] font-extrabold">Wem folgst du?</h1>
        </header>

        <section className="flex gap-3 rounded-[12px] border border-[#3A2A1E] bg-[#1A1410] p-[14px]">
          <div className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-[#2A1E14]">
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
              <circle cx="8" cy="8" r="5" fill="none" stroke="#FF6B1A" strokeWidth="1.8" />
              <path d="M12 12l4 4" stroke="#FF6B1A" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </div>
          <div>
            <div className="text-own text-[13px] font-bold">Die Lage</div>
            <p className="mt-1 text-[14px] leading-[1.4]">{situation.lage}</p>
          </div>
        </section>

        <section className="flex flex-col gap-[10px]">
          {situation.options.map((o) => {
            const sel = o === pick
            return (
              <button
                key={o.id}
                onClick={() => setPick(o)}
                aria-pressed={sel}
                className="bg-surface flex flex-col gap-[10px] rounded-[12px] p-[14px] text-left"
                style={{ border: sel ? '2px solid #FF6B1A' : '1px solid #2A2A2E', margin: sel ? 0 : 1 }}
              >
                <div className="flex items-center gap-[10px]">
                  <div className="flex h-[38px] w-[38px] flex-none items-center justify-center rounded-full border border-[#3A3A40] bg-[#1F1F23] text-[13px] font-bold">
                    {o.player ? (
                      o.player.nick.slice(0, 2).toUpperCase()
                    ) : (
                      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
                        <path d="M2 14l4-5 3 3 5-7" fill="none" stroke="#F2F2F2" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    )}
                  </div>
                  <div>
                    <div className="text-[15px] font-bold">{o.title}</div>
                    <div className="text-ink-3 text-[12px]">{o.subtitle}</div>
                  </div>
                </div>
                <p className="text-[15px] leading-[1.4]">{o.quote}</p>
                <div className="flex flex-col gap-1 text-[13px]">
                  {o.pros.map((t) => (
                    <span key={t} className="text-good">
                      + {t}
                    </span>
                  ))}
                  {o.cons.map((t) => (
                    <span key={t} className="text-bad">
                      − {t}
                    </span>
                  ))}
                </div>
              </button>
            )
          })}
        </section>

        <button
          onClick={() => onPick(pick)}
          className="bg-own font-cond h-[50px] rounded-[10px] text-[19px] font-bold tracking-[0.06em] text-[#0A0A0B] uppercase"
        >
          {pick.player ? `${pick.player.nick} folgen` : 'Beim Plan bleiben'}
        </button>
      </div>
    </div>
  )
}
