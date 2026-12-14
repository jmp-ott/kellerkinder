// Bestenliste der Liga: Wer trifft am meisten, wer eröffnet, wer dreht Runden allein?

import { useState } from 'react'
import { rating, type PlayerStats, type StatsBook } from '../sim/stats'
import { AI_TEAMS } from '../sim/teams'
import type { Player, Role, Team } from '../sim/types'
import { ROLE_NAME } from './KaderScreen'

type Key = 'rating' | 'kpr' | 'opening' | 'clutch'
const TITLE: Record<Key, string> = { rating: 'Bewertung', kpr: 'Kills pro Runde', opening: 'Erste Kills', clutch: 'Clutches' }
const VALUE: Record<Key, (s: PlayerStats) => number> = {
  rating: (s) => rating(s),
  kpr: (s) => s.kills / Math.max(1, s.rounds),
  opening: (s) => s.openingKills,
  clutch: (s) => s.clutches,
}
const SHOW: Record<Key, (n: number) => string> = {
  rating: (n) => n.toFixed(2).replace('.', ','),
  kpr: (n) => n.toFixed(2).replace('.', ','),
  opening: (n) => String(n),
  clutch: (n) => String(n),
}

export default function Leaders({ stats, own }: { stats: StatsBook; own: Team }) {
  const [key, setKey] = useState<Key>('rating')
  const teams = [own, ...AI_TEAMS]
  const all = teams.flatMap((t) => t.players.map((p) => ({ p, t, s: stats[p.id] }))).filter((x): x is { p: Player; t: Team; s: PlayerStats } => !!x.s?.matches)
  if (all.length === 0) return null
  const top = [...all].sort((a, b) => VALUE[key](b.s) - VALUE[key](a.s)).slice(0, 5)
  const roles: Role[] = ['igl', 'awp', 'entry', 'support', 'lurker']
  const best = roles.map((r) => all.filter((x) => x.p.role === r).sort((a, b) => rating(b.s) - rating(a.s))[0])

  return (
    <section className="mt-6">
      <div className="label">Bestenliste</div>
      <div className="border-line bg-surface mt-2 grid grid-cols-4 gap-[3px] rounded-[10px] border p-[3px]">
        {(Object.keys(TITLE) as Key[]).map((k) => (
          <button key={k} onClick={() => setKey(k)} className={`rounded-[7px] py-2 text-[12px] font-bold ${k === key ? 'bg-ink text-bg' : 'text-ink-2'}`}>
            {TITLE[k]}
          </button>
        ))}
      </div>
      <div className="border-line bg-surface mt-2 rounded-[12px] border px-[14px] py-2">
        {top.map((x, i) => (
          <div key={x.p.id} className="border-line flex items-center gap-3 border-b py-2 text-[15px] last:border-0">
            <span className="text-ink-3 w-4 tabular-nums">{i + 1}</span>
            <span className={`flex-1 font-semibold ${x.t.id === own.id ? 'text-own' : ''}`}>
              {x.p.nick} <span className="text-ink-3 text-[13px] font-normal">{x.t.name.split(' ')[0]}</span>
            </span>
            <span className="font-bold tabular-nums">{SHOW[key](VALUE[key](x.s))}</span>
          </div>
        ))}
      </div>
      <div className="label mt-4">Beste pro Rolle</div>
      <div className="border-line bg-surface mt-2 rounded-[12px] border px-[14px] py-2">
        {best.map(
          (x, i) =>
            x && (
              <div key={roles[i]} className="border-line flex items-center gap-3 border-b py-2 text-[15px] last:border-0">
                <span className="text-ink-3 w-[110px] text-[13px]">{ROLE_NAME[roles[i]]}</span>
                <span className={`flex-1 font-semibold ${x.t.id === own.id ? 'text-own' : ''}`}>
                  {x.p.nick} <span className="text-ink-3 text-[13px] font-normal">{x.t.name.split(' ')[0]}</span>
                </span>
                <span className="font-bold tabular-nums">{SHOW.rating(rating(x.s))}</span>
              </div>
            ),
        )}
      </div>
    </section>
  )
}
