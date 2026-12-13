import { useState } from 'react'
import { EDGES, MAP_SIZE, NODES } from '../sim/map'
import { AUFGABE_NAME, AUFGABE_TEXT, ROLE_TASK, WEG_NAME, fit, type AttackSetup, type Aufgabe, type Weg } from '../sim/setup'
import type { Level, Player, Target } from '../sim/types'

const WEGE: Weg[] = ['A_unten', 'A_mitte', 'B_mitte', 'B_unten']
const AUFGABEN: Aufgabe[] = ['erster', 'nach', 'lurk', 'linie', 'laerm']
/** Wo die Spieler eines Wegs auf der Karte warten */
const WAIT: Record<Weg, string> = { A_unten: 'TL', A_mitte: 'MT', B_unten: 'TB', B_mitte: 'M' }
const ROLE_NAME = { igl: 'Ingame-Leader', awp: 'AWP', entry: 'Entry', support: 'Support', lurker: 'Lurker' }

interface Props {
  setup: AttackSetup
  players: Player[]
  onSave: (s: AttackSetup) => void
  onDelete?: () => void
  onClose: () => void
}

export default function PlaybookEditor({ setup, players, onSave, onDelete, onClose }: Props) {
  const [s, setS] = useState(setup)
  const [open, setOpen] = useState<string | null>(null)
  const order = (p: Player) => s.orders[p.id] ?? { weg: 'B_unten' as Weg, aufgabe: 'nach' as Aufgabe }
  const setOrder = (p: Player, patch: Partial<{ weg: Weg; aufgabe: Aufgabe }>) => setS({ ...s, orders: { ...s.orders, [p.id]: { ...order(p), ...patch } } })

  return (
    <div className="bg-bg fixed inset-0 z-50 overflow-y-auto">
      <div className="mx-auto flex max-w-[430px] flex-col px-5 pt-[max(env(safe-area-inset-top),16px)] pb-[calc(env(safe-area-inset-bottom)+24px)]">
        <div className="flex items-center justify-between">
          <button onClick={onClose} className="text-ink-2 h-11 text-[16px] font-semibold">
            Abbrechen
          </button>
          <button onClick={() => onSave(s)} className="bg-own h-11 rounded-[10px] px-5 text-[16px] font-bold text-[#0A0A0B]">
            Speichern
          </button>
        </div>

        <input
          value={s.name}
          onChange={(e) => setS({ ...s, name: e.target.value.slice(0, 24) })}
          className="font-cond border-line-strong mt-3 border-b bg-transparent pb-1 text-[34px] leading-none font-extrabold outline-none"
          aria-label="Name des Setups"
        />

        <MiniMap setup={s} players={players} />

        <Segment
          label="Ziel"
          options={['A', 'Offen', 'B']}
          value={(['A', 'offen', 'B'] as Target[]).indexOf(s.ziel ?? 'offen')}
          onPick={(i) => setS({ ...s, ziel: (['A', 'offen', 'B'] as Target[])[i] })}
        />
        <p className="text-ink-3 mt-2 text-[13px] leading-snug">Bei „Offen“ entscheidet mrtz spät, wohin es geht.</p>
        <Segment
          label="Tempo"
          options={['Langsam', 'Normal', 'Schnell']}
          value={s.sofort ? 2 : (s.tempo ?? 1)}
          onPick={(i) => setS({ ...s, tempo: i as Level })}
        />
        <button
          onClick={() => setS({ ...s, sofort: !s.sofort, tempo: !s.sofort ? 2 : s.tempo })}
          role="switch"
          aria-checked={s.sofort}
          className="border-line bg-surface mt-3 flex min-h-[54px] w-full items-center justify-between gap-3 rounded-[12px] border px-[14px] text-left"
        >
          <span>
            <span className="block text-[15px] font-semibold">Sofort rein (Rush)</span>
            <span className="text-ink-3 block text-[13px]">Kein Warten, alle laufen direkt auf den Platz</span>
          </span>
          <span className={`flex h-7 w-12 flex-none items-center rounded-full p-[3px] ${s.sofort ? 'bg-own justify-end' : 'bg-line-strong justify-start'}`}>
            <span className="h-[22px] w-[22px] rounded-full bg-[#F2F2F2]" />
          </span>
        </button>

        <div className="label mt-6">Spieler</div>
        <div className="mt-2 flex flex-col gap-2">
          {players.map((p) => {
            const o = order(p)
            const f = gain(p, o.aufgabe)
            const isOpen = open === p.id
            return (
              <div key={p.id} className="border-line bg-surface rounded-[14px] border">
                <button onClick={() => setOpen(isOpen ? null : p.id)} className="flex w-full items-center gap-3 p-[12px] text-left">
                  <span className="flex-1">
                    <span className="block text-[17px] font-bold">{p.nick}</span>
                    <span className="text-ink-3 block text-[13px]">{ROLE_NAME[p.role]}</span>
                  </span>
                  <span className="text-right">
                    <span className="block text-[15px] font-semibold">{AUFGABE_NAME[o.aufgabe]}</span>
                    <span className="text-ink-3 block text-[13px]">{WEG_NAME[o.weg]}</span>
                  </span>
                  <FitDot f={f} />
                </button>
                {isOpen && (
                  <div className="border-line border-t p-[12px]">
                    <div className="label">Wartet auf dem Weg</div>
                    <div className="mt-2 grid grid-cols-2 gap-1">
                      {WEGE.map((w) => (
                        <button
                          key={w}
                          onClick={() => setOrder(p, { weg: w })}
                          className={`min-h-10 rounded-[9px] px-2 text-[14px] font-semibold ${o.weg === w ? 'bg-ink text-bg' : 'border-line text-ink-2 border'}`}
                        >
                          {WEG_NAME[w]}
                        </button>
                      ))}
                    </div>
                    <div className="label mt-4">Aufgabe</div>
                    <div className="mt-2 flex flex-col gap-1">
                      {AUFGABEN.map((a) => (
                        <button
                          key={a}
                          onClick={() => setOrder(p, { aufgabe: a })}
                          className={`flex items-center gap-3 rounded-[9px] px-3 py-2 text-left ${o.aufgabe === a ? 'bg-ink text-bg' : 'border-line border'}`}
                        >
                          <span className="flex-1">
                            <span className="block text-[15px] font-semibold">{AUFGABE_NAME[a]}</span>
                            <span className={`block text-[12px] leading-snug ${o.aufgabe === a ? 'opacity-70' : 'text-ink-3'}`}>{AUFGABE_TEXT[a]}</span>
                          </span>
                          <FitDot f={gain(p, a)} />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
        <p className="text-ink-3 mt-3 text-[13px] leading-snug">
          Der Punkt zeigt, wie gut die Aufgabe zum Spieler passt, verglichen mit dem, was er sonst in seiner Rolle macht: grün spielt er hier besser, gelb wie
          gewohnt, rot schlechter.
        </p>

        {onDelete && (
          <button onClick={onDelete} className="mt-6 h-11 rounded-[10px] border border-[#FF4D4D55] text-[15px] font-semibold text-[#FF6B6B]">
            Setup löschen
          </button>
        )}
      </div>
    </div>
  )
}

/** Wie viel besser oder schlechter er mit dieser Aufgabe spielt als mit der üblichen seiner Rolle */
const gain = (p: Player, a: Aufgabe) => fit(p, a) - fit(p, ROLE_TASK[p.role])

function FitDot({ f }: { f: number }) {
  const color = f >= 0.3 ? '#3DDC84' : f >= -0.3 ? '#FFB020' : '#FF4D4D'
  const text = f >= 0.3 ? 'spielt hier besser' : f >= -0.3 ? 'wie gewohnt' : 'spielt hier schlechter'
  return <span aria-label={text} title={text} className="h-3 w-3 flex-none rounded-full" style={{ background: color }} />
}

/** Kleine Karte: Wo wartet wer, und wohin geht es */
function MiniMap({ setup, players }: { setup: AttackSetup; players: Player[] }) {
  const k = 300 / MAP_SIZE
  const groups: Record<string, Player[]> = {}
  for (const p of players) {
    const w = setup.orders[p.id]?.weg ?? 'B_unten'
    ;(groups[w] ??= []).push(p)
  }
  const site = (id: 'A' | 'B') => {
    const n = NODES[id]
    const hit = setup.ziel === id
    return (
      <g key={id}>
        <circle cx={n.x * k} cy={n.y * k} r={24} fill={hit ? 'rgba(255,107,26,0.18)' : 'rgba(255,255,255,0.04)'} stroke={hit ? '#FF6B1A' : '#2A2A2E'} />
        <text
          x={n.x * k}
          y={n.y * k + 7}
          textAnchor="middle"
          fill={hit ? '#FF6B1A' : '#9A9AA2'}
          fontSize="20"
          fontWeight="800"
          fontFamily="Barlow Condensed, sans-serif"
        >
          {id}
        </text>
      </g>
    )
  }
  return (
    <svg
      viewBox="0 0 300 300"
      className="border-line mt-4 w-full rounded-[14px] border bg-[#111113]"
      role="img"
      aria-label="Karte mit den Wartepunkten der Spieler"
    >
      {EDGES.map(([a, b]) => (
        <line
          key={a + b}
          x1={NODES[a].x * k}
          y1={NODES[a].y * k}
          x2={NODES[b].x * k}
          y2={NODES[b].y * k}
          stroke="#2A2A2E"
          strokeWidth="10"
          strokeLinecap="round"
        />
      ))}
      {site('A')}
      {site('B')}
      {(Object.keys(groups) as Weg[]).map((w) => {
        const n = NODES[WAIT[w]]
        return groups[w].map((p, i) => {
          const x = n.x * k + (i - (groups[w].length - 1) / 2) * 22
          const y = n.y * k
          const task = setup.orders[p.id]?.aufgabe
          return (
            <g key={p.id}>
              <circle cx={x} cy={y} r={9} fill={task === 'laerm' ? '#FFB020' : task === 'lurk' ? '#9A9AA2' : '#FF6B1A'} stroke="#0A0A0B" strokeWidth="2" />
              <text x={x} y={y + (i % 2 ? 22 : -14)} textAnchor="middle" fill="#F2F2F2" fontSize="11" fontWeight="600">
                {p.nick}
              </text>
            </g>
          )
        })
      })}
    </svg>
  )
}

function Segment({ label, options, value, onPick }: { label: string; options: string[]; value: number; onPick: (i: number) => void }) {
  return (
    <div className="mt-4">
      <div className="mb-2 text-[16px] font-semibold">{label}</div>
      <div className="border-line bg-surface grid grid-cols-3 gap-1 rounded-[12px] border p-1">
        {options.map((o, i) => (
          <button key={o} onClick={() => onPick(i)} className={`h-10 rounded-[9px] text-[15px] font-semibold ${i === value ? 'bg-ink text-bg' : 'text-ink-2'}`}>
            {o}
          </button>
        ))}
      </div>
    </div>
  )
}
