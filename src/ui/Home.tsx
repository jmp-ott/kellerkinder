import { DAYS, fixtures, table, teamById, ticker, type Season } from '../sim/season'
import type { Team } from '../sim/types'
import { summary, type TacticSettings } from '../state/tactics'
import Crest from './Crest'

interface Props {
  season: Season
  own: Team
  settings: TacticSettings
  onStart: () => void
  onTactics: () => void
  onReport: () => void
}

export default function Home({ season, own, settings, onStart, onTactics, onReport }: Props) {
  const day = season.day + 1
  const opp = teamById(fixtures(day)[0].away, own)
  const rows = table(season)
  // Vor dem ersten Spieltag gibt es noch keinen Platz
  const place = (id: string) => (season.day ? String(rows.findIndex((r) => r.id === id) + 1) : '–')
  const me = rows.find((r) => r.id === own.id)!
  const news = ticker(season, own)

  return (
    <>
      <header className="border-line -mx-4 flex items-center gap-3 border-b px-4 pb-4">
        <Crest team={own.id} size={44} />
        <div>
          <div className="font-cond text-[28px] leading-none font-extrabold tracking-[0.02em] uppercase">{own.name}</div>
          <div className="text-ink-3 mt-1 text-[14px]">
            Saison {season.number} · Spieltag {day} von {DAYS}
          </div>
        </div>
      </header>

      <section className="border-line bg-surface mt-5 rounded-[16px] border p-5">
        <div className="flex items-baseline justify-between">
          <span className="text-own text-[11px] font-bold tracking-[0.16em] uppercase">Nächstes Match</span>
          <span className="text-ink-3 text-[13px]">Hafen</span>
        </div>
        <h2 className="font-cond mt-2 text-[30px] leading-none font-extrabold">Kellerliga · Spieltag {day}</h2>
        <div className="mt-5 grid grid-cols-[1fr_auto_1fr] items-center">
          <div className="flex flex-col items-center text-center">
            <Crest team={own.id} size={64} />
            <span className="mt-2 text-[17px] font-bold">{own.name}</span>
            <span className="text-ink-3 text-[13px]">Platz {place(own.id)}</span>
          </div>
          <span className="font-cond text-ink-3 text-[26px] font-extrabold">VS</span>
          <div className="flex flex-col items-center text-center">
            <Crest team={opp.id} size={64} />
            <span className="mt-2 text-[17px] leading-tight font-bold">{opp.name}</span>
            <span className="text-ink-3 text-[13px]">Platz {place(opp.id)}</span>
          </div>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-[10px]">
          <button onClick={onReport} className="border-line-strong h-12 rounded-[10px] border text-[15px] font-semibold">
            Gegnerbericht
          </button>
          <button onClick={onTactics} className="border-line-strong h-12 rounded-[10px] border text-[15px] font-semibold">
            Taktik festlegen
          </button>
        </div>
        <div className="text-ink-3 mt-3 text-center text-[13px]">Deine Taktik: {summary(settings)}</div>
      </section>

      <button
        onClick={onStart}
        className="bg-own font-cond mt-4 h-[52px] w-full rounded-[10px] text-[21px] font-extrabold tracking-wide text-[#0A0A0B] uppercase"
      >
        Match starten
      </button>

      <section className="mt-5 grid grid-cols-3 gap-[10px]">
        <Tile label="Platz" value={season.day ? `${place(own.id)}.` : '–'} />
        <Tile label="Punkte" value={String(me.points)} />
        <Tile label="Bilanz" value={`${me.won}-${me.drawn}-${me.lost}`} />
      </section>

      {news.length > 0 && (
        <section className="mt-6">
          <h2 className="font-cond text-[26px] font-extrabold">Szene-Ticker</h2>
          <div className="mt-2 flex flex-col">
            {news.map((n, i) => (
              <div key={i} className="border-line flex items-baseline justify-between gap-3 border-b py-3">
                <span className="text-[16px] leading-snug font-semibold">{n.text}</span>
                <span className="text-ink-3 flex-none text-[12px]">Spieltag {n.day}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  )
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-line bg-surface rounded-[12px] border px-3 py-3">
      <div className="label">{label}</div>
      <div className="font-cond mt-1 text-[28px] leading-none font-extrabold">{value}</div>
    </div>
  )
}
