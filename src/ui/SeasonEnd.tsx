import { table, type Season } from '../sim/season'
import type { Team } from '../sim/types'
import { Standings } from './League'

interface Props {
  season: Season
  own: Team
  onNew: () => void
}

const PLACE_TEXT = ['Meister der Kellerliga!', 'Zweiter Platz.', 'Dritter Platz.', 'Letzter Platz.']

export default function SeasonEnd({ season, own, onNew }: Props) {
  const rows = table(season)
  const place = rows.findIndex((r) => r.id === own.id)
  const me = rows[place]
  return (
    <>
      <div className="text-own text-[11px] font-bold tracking-[0.16em] uppercase">Saison {season.number} beendet</div>
      <h1 className="font-cond mt-1 text-[44px] leading-none font-extrabold">{PLACE_TEXT[place]}</h1>
      <p className="text-ink-2 mt-2 text-[15px]">
        {me.points} Punkte · {me.won} Siege, {me.drawn} Unentschieden, {me.lost} Niederlagen
      </p>

      <div className="mt-5">
        <Standings season={season} own={own} />
      </div>

      <section className="border-line bg-surface mt-6 rounded-[14px] border p-[14px]">
        <div className="label">Zwei ehrliche Fragen</div>
        <ol className="mt-2 flex list-decimal flex-col gap-2 pl-5 text-[16px] leading-snug">
          <li>Wolltest du nach einer Niederlage sofort das Rückspiel?</li>
          <li>Konntest du erklären, warum du verloren hast?</li>
        </ol>
        <p className="text-ink-3 mt-3 text-[13px]">Schreib die Antworten auf. Erst wenn beide „ja“ sind, geht es mit Version 1 weiter.</p>
      </section>

      <button
        onClick={() => {
          if (confirm('Neue Saison starten? Tabelle, Training und Taktik beginnen von vorn.')) onNew()
        }}
        className="bg-own font-cond mt-6 h-[52px] w-full rounded-[10px] text-[21px] font-extrabold tracking-wide text-[#0A0A0B] uppercase"
      >
        Neue Saison
      </button>
    </>
  )
}
