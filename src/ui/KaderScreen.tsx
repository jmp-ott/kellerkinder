// Kader: die fünf Spieler mit Form und Sternen, dazu das Profil jedes Spielers mit Werten und Statistiken.

import { useState } from 'react'
import { ATTR_NAME } from '../sim/debrief'
import { AUFGABE_NAME } from '../sim/setup'
import { bestTask, formOf, rating, type FormLevel, type PlayerStats, type StatsBook } from '../sim/stats'
import { AI_TEAMS } from '../sim/teams'
import type { Attributes, Player, Role, Team } from '../sim/types'

export const ROLE_NAME: Record<Role, string> = { igl: 'Ingame-Leader', awp: 'AWP', entry: 'Entry', support: 'Support', lurker: 'Lurker' }
const FORM_COLOR: Record<FormLevel, string> = { gut: '#3DDC84', mittel: '#C9C9CF', schwach: '#FF5C5C' }
const ATTRS = Object.keys(ATTR_NAME) as (keyof Attributes)[]

const avg = (p: Player) => ATTRS.reduce((s, a) => s + p.attrs[a], 0) / ATTRS.length
/** Sterne als schneller Überblick: Schnitt aller Werte, grob auf 1 bis 5 */
export const starsOf = (p: Player) => Math.max(1, Math.min(5, Math.round((avg(p) - 6.5) / 2)))

/** Schnitt der Liga für jeden Wert */
function leagueAvg(own: Team): Record<keyof Attributes, number> {
  const all = [own, ...AI_TEAMS].flatMap((t) => t.players)
  return Object.fromEntries(ATTRS.map((a) => [a, all.reduce((s, p) => s + p.attrs[a], 0) / all.length])) as Record<keyof Attributes, number>
}

const fmt = (n: number, d = 2) => n.toFixed(d).replace('.', ',')

export function Stars({ n }: { n: number }) {
  return (
    <span className="inline-flex gap-[2px]" aria-label={`${n} von 5 Sternen`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <svg key={i} width="11" height="11" viewBox="0 0 12 12" aria-hidden="true">
          <path d="M6 .8l1.6 3.4 3.7.4-2.8 2.5.8 3.7L6 8.9 2.7 10.8l.8-3.7L.7 4.6l3.7-.4z" fill={i <= n ? '#FFC53D' : '#3A3A40'} />
        </svg>
      ))}
    </span>
  )
}

function FormTag({ s }: { s?: PlayerStats }) {
  const f = formOf(s)
  if (!f) return <span className="text-ink-3 text-[12px]">noch keine Form</span>
  return (
    <span className="text-[12px] font-semibold" style={{ color: FORM_COLOR[f.level] }}>
      Form {f.level}
    </span>
  )
}

interface Props {
  own: Team
  base: Team
  stats: StatsBook
}

export default function KaderScreen({ own, base, stats }: Props) {
  const [sel, setSel] = useState<string | null>(null)
  const player = own.players.find((p) => p.id === sel)
  if (player) return <Profile player={player} base={base.players.find((p) => p.id === player.id)!} s={stats[player.id]} own={own} onBack={() => setSel(null)} />

  const teamStars = own.players.reduce((s, p) => s + starsOf(p), 0) / own.players.length
  const team = own.players.map((p) => stats[p.id]).filter(Boolean)
  const wins = team[0]
    ? `${team[0].wins} ${team[0].wins === 1 ? 'Sieg' : 'Siege'} aus ${team[0].matches} ${team[0].matches === 1 ? 'Match' : 'Matches'}`
    : 'Noch kein Match gespielt'
  return (
    <div className="flex flex-col gap-4">
      <header>
        <h1 className="font-cond text-[34px] leading-none font-extrabold">Kader</h1>
        <p className="text-ink-3 mt-1 text-[14px]">5 Spieler · {wins}</p>
      </header>
      <section className="border-line bg-surface grid grid-cols-2 gap-3 rounded-[14px] border p-[14px]">
        <div>
          <div className="label">Teamstärke</div>
          <div className="font-cond mt-1 text-[26px] leading-none font-bold">{fmt(teamStars, 1)} / 5</div>
        </div>
        <div>
          <div className="label">Bester Spieler</div>
          <div className="font-cond mt-1 text-[26px] leading-none font-bold">{bestOf(own, stats) ?? '–'}</div>
        </div>
      </section>
      <section className="flex flex-col gap-2">
        {own.players.map((p) => {
          const s = stats[p.id]
          return (
            <button
              key={p.id}
              onClick={() => setSel(p.id)}
              className="border-line bg-surface flex items-center gap-3 rounded-[14px] border px-[14px] py-3 text-left"
            >
              <div className="bg-own/15 text-own font-cond flex h-11 w-11 flex-none items-center justify-center rounded-full text-[17px] font-bold">
                {p.nick.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-2">
                  <span className="text-[17px] font-bold">{p.nick}</span>
                  <span className="text-ink-3 text-[13px]">{ROLE_NAME[p.role]}</span>
                </div>
                <div className="mt-1 flex items-center gap-3">
                  <Stars n={starsOf(p)} />
                  <FormTag s={s} />
                </div>
              </div>
              <div className="text-right">
                <div className="font-cond text-[22px] leading-none font-bold tabular-nums">{s ? fmt(rating(s)) : '–'}</div>
                <div className="label mt-1">Bewertung</div>
              </div>
            </button>
          )
        })}
      </section>
      <p className="text-ink-3 text-[13px]">Die Bewertung misst Kills, Überleben, erste Kills und Clutches. 1,00 ist der Schnitt der Liga.</p>
    </div>
  )
}

function bestOf(team: Team, stats: StatsBook): string | null {
  const list = team.players.filter((p) => stats[p.id]?.matches).sort((a, b) => rating(stats[b.id]) - rating(stats[a.id]))
  return list[0]?.nick ?? null
}

function Profile({ player, base, s, own, onBack }: { player: Player; base: Player; s?: PlayerStats; own: Team; onBack: () => void }) {
  const league = leagueAvg(own)
  const form = formOf(s)
  const task = bestTask(s)
  const rows: [string, string][] = s
    ? [
        ['Matches', `${s.matches} (${s.wins} ${s.wins === 1 ? 'Sieg' : 'Siege'})`],
        ['Kills / Tode', `${s.kills} / ${s.deaths}`],
        ['Kills pro Runde', fmt(s.kills / Math.max(1, s.rounds))],
        ['Erste Kills', `${s.openingKills} (als Erster gefallen ${s.openingDeaths})`],
        ['Clutches', String(s.clutches)],
        ['Bomben gelegt / entschärft', `${s.plants} / ${s.defuses}`],
      ]
    : []
  return (
    <div className="flex flex-col gap-4">
      <button onClick={onBack} className="text-own self-start text-[15px] font-semibold">
        ‹ Kader
      </button>
      <header className="flex items-center gap-4">
        <div className="bg-own/15 text-own font-cond flex h-16 w-16 flex-none items-center justify-center rounded-full text-[24px] font-bold">
          {player.nick.slice(0, 2).toUpperCase()}
        </div>
        <div>
          <h1 className="font-cond text-[34px] leading-none font-extrabold">{player.nick}</h1>
          <div className="text-ink-2 mt-1 text-[14px]">{ROLE_NAME[player.role]}</div>
          <div className="mt-1 flex items-center gap-3">
            <Stars n={starsOf(player)} />
            <FormTag s={s} />
          </div>
        </div>
      </header>

      <section className="border-line bg-surface rounded-[14px] border p-[14px]">
        <div className="flex items-baseline justify-between">
          <span className="label">Form · letzte Matches</span>
          <span className="font-cond text-[22px] leading-none font-bold tabular-nums">{s ? fmt(rating(s)) : '–'}</span>
        </div>
        {s && s.ratings.length > 0 ? (
          <>
            <div className="mt-3 flex h-[64px] items-end gap-[6px]">
              {s.ratings.map((r, i) => (
                <div key={i} className="flex h-full w-[24px] flex-none flex-col items-center justify-end">
                  <div
                    className="w-full rounded-t-[3px]"
                    style={{ height: `${Math.min(100, (r / 2) * 100)}%`, background: r >= 1 ? '#FF6B1A' : '#3A3A40' }}
                    title={fmt(r)}
                  />
                </div>
              ))}
            </div>
            <p className="text-ink-3 mt-2 text-[13px]">
              Jeder Balken ist ein Match, orange heißt über dem Schnitt der Liga.
              {form && ` Schnitt der letzten fünf: ${fmt(form.value)}.`}
            </p>
          </>
        ) : (
          <p className="text-ink-3 mt-2 text-[13px]">Nach dem ersten Match steht hier, wie er spielt.</p>
        )}
      </section>

      {s && (
        <section className="border-line bg-surface rounded-[14px] border p-[14px]">
          <div className="label mb-2">Saison</div>
          {rows.map(([k, v]) => (
            <div key={k} className="border-line flex justify-between gap-3 border-b py-[7px] text-[14px] last:border-0">
              <span className="text-ink-2">{k}</span>
              <span className="font-semibold tabular-nums">{v}</span>
            </div>
          ))}
          {task && (
            <p className="text-ink-2 mt-2 text-[14px]">
              Trifft am meisten als <span className="text-own font-semibold">{AUFGABE_NAME[task.task]}</span> ({fmt(task.kpr)} Kills pro Runde im Angriff).
            </p>
          )}
        </section>
      )}

      <section className="border-line bg-surface rounded-[14px] border p-[14px]">
        <div className="label mb-3">Werte · 1 bis 20</div>
        <div className="flex flex-col gap-[10px]">
          {ATTRS.map((a) => {
            const v = player.attrs[a]
            const gain = Math.round((v - base.attrs[a]) * 10) / 10
            return (
              <div key={a}>
                <div className="flex justify-between text-[13px]">
                  <span className="text-ink-2">{ATTR_NAME[a]}</span>
                  <span className="font-semibold tabular-nums">
                    {fmt(v, Number.isInteger(v) ? 0 : 1)}
                    {gain > 0 && <span className="text-good ml-1">+{fmt(gain, 1)}</span>}
                  </span>
                </div>
                <div className="relative mt-1 h-[6px] rounded-full bg-[#2A2A2E]">
                  <div
                    className="absolute inset-y-0 left-0 rounded-full"
                    style={{ width: `${(v / 20) * 100}%`, background: v >= 13 ? '#FF6B1A' : v <= 7 ? '#6E6E76' : '#C9C9CF' }}
                  />
                  <div className="absolute -top-[3px] h-[12px] w-[2px] bg-[#F2F2F2]" style={{ left: `${(league[a] / 20) * 100}%` }} />
                </div>
              </div>
            )
          })}
        </div>
        <p className="text-ink-3 mt-3 text-[13px]">Der weiße Strich ist der Schnitt der Liga. Grün steht, was er seit Saisonstart dazugewonnen hat.</p>
      </section>
    </div>
  )
}
