import { ROLE_NAME } from '../sim/timeout'
import type { OpponentMemory } from '../sim/ai'
import type { Result } from '../sim/season'
import type { Team } from '../sim/types'
import { analystNote, knowledgeText } from '../state/tactics'
import Crest from './Crest'

interface Props {
  opponent: Team
  memory: OpponentMemory
  /** Eure bisherigen Matches gegen dieses Team */
  past: Result[]
  onClose: () => void
}

const avg = (t: Team) => {
  const all = t.players.flatMap((p) => Object.values(p.attrs))
  return all.reduce((a, b) => a + b, 0) / all.length
}

export default function OpponentReport({ opponent, memory, past, onClose }: Props) {
  const name = opponent.name.split(' ')[0]
  const know = knowledgeText(name, memory)
  return (
    <div
      className="bg-bg fixed inset-0 z-20 overflow-y-auto"
      style={{ paddingTop: 'max(env(safe-area-inset-top), 20px)', paddingBottom: 'max(env(safe-area-inset-bottom), 24px)' }}
    >
      <div className="mx-auto flex max-w-[430px] flex-col gap-4 px-4">
        <div className="flex items-center gap-3">
          <Crest team={opponent.id} size={48} />
          <div>
            <div className="text-enemy text-[11px] font-bold tracking-[0.16em] uppercase">Gegnerbericht</div>
            <h1 className="font-cond text-[32px] leading-none font-extrabold">{opponent.name}</h1>
          </div>
        </div>

        <section className="border-line bg-surface rounded-[12px] border p-[14px]">
          <div className="label">So spielen sie</div>
          <p className="mt-2 text-[15px] leading-snug">{analystNote(opponent.style)}</p>
          <p className="text-ink-3 mt-2 text-[13px]">Durchschnitt aller Werte: {avg(opponent).toLocaleString('de-DE', { maximumFractionDigits: 1 })}</p>
        </section>

        <section className="border-line bg-surface rounded-[12px] border p-[14px]">
          <div className="label">Was sie über euch wissen</div>
          <p className="mt-2 text-[15px] leading-snug">{know ?? 'Noch nicht viel. Sie haben euch kaum spielen sehen.'}</p>
          {past.length > 0 && (
            <p className="text-ink-3 mt-2 text-[13px]">
              Bisher gegen {name}: {past.map((r) => `${r.score[0]}:${r.score[1]}`).join(', ')}
            </p>
          )}
        </section>

        <section className="border-line bg-surface rounded-[12px] border p-[14px]">
          <div className="label">Aufstellung</div>
          <div className="mt-2 flex flex-col">
            {opponent.players.map((p) => (
              <div key={p.id} className="border-line flex justify-between border-b py-2 text-[15px] last:border-b-0">
                <span className="font-semibold">{p.nick}</span>
                <span className="text-ink-3">
                  {ROLE_NAME[p.role]} · Aim {p.attrs.aim}
                </span>
              </div>
            ))}
          </div>
        </section>

        <button onClick={onClose} className="border-line-strong h-12 rounded-[10px] border text-[16px] font-semibold">
          Schließen
        </button>
      </div>
    </div>
  )
}
