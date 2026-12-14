import { useRef, useState } from 'react'
import { DAYS, table, teamById, type Season } from '../sim/season'
import type { Team } from '../sim/types'
import { exportSave, importSave } from '../state/save'
import Crest from './Crest'
import Leaders from './Leaders'

interface Props {
  season: Season
  own: Team
  /** Nach Import oder Neustart: alles neu laden */
  onReload: () => void
  onReset: () => void
  onTest: () => void
}

export function Standings({ season, own }: { season: Season; own: Team }) {
  const rows = table(season)
  return (
    <div className="border-line bg-surface overflow-hidden rounded-[14px] border">
      <div className="label border-line grid grid-cols-[24px_1fr_28px_70px_40px_36px] gap-2 border-b px-3 py-2">
        <span>#</span>
        <span>Team</span>
        <span className="text-right">Sp</span>
        <span className="text-right">S-U-N</span>
        <span className="text-right">+/−</span>
        <span className="text-right">Pkt</span>
      </div>
      {rows.map((r, i) => {
        const t = teamById(r.id, own)
        const diff = r.roundsFor - r.roundsAgainst
        const mine = r.id === own.id
        return (
          <div
            key={r.id}
            className="border-line grid grid-cols-[24px_1fr_28px_70px_40px_36px] items-center gap-2 border-b px-3 py-[10px] text-[15px] tabular-nums last:border-b-0"
            style={{ background: mine ? 'rgba(255,107,26,0.08)' : undefined }}
          >
            <span className="text-ink-3">{i + 1}</span>
            <span className={`flex items-center gap-2 font-semibold ${mine ? 'text-own' : ''}`}>
              <Crest team={t.id} size={20} /> {t.name.split(' ')[0]}
            </span>
            <span className="text-ink-2 text-right">{r.played}</span>
            <span className="text-ink-2 text-right">
              {r.won}-{r.drawn}-{r.lost}
            </span>
            <span className="text-ink-2 text-right">{diff > 0 ? `+${diff}` : diff}</span>
            <span className="text-right font-bold">{r.points}</span>
          </div>
        )
      })}
    </div>
  )
}

export default function League({ season, own, onReload, onReset, onTest }: Props) {
  const file = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const days = Array.from({ length: season.day }, (_, i) => season.day - i)
  const name = (id: string) => teamById(id, own).name.split(' ')[0]

  return (
    <>
      <h1 className="font-cond text-[40px] leading-none font-extrabold">Liga</h1>
      <p className="text-ink-2 mt-2 text-[15px]">
        Kellerliga · Saison {season.number} · {season.day} von {DAYS} Spieltagen · Sieg 2, Unentschieden 1 Punkt
      </p>

      <div className="mt-5">
        <Standings season={season} own={own} />
      </div>

      <Leaders stats={season.stats ?? {}} own={own} />

      {days.length > 0 && (
        <section className="mt-6">
          <div className="label">Ergebnisse</div>
          <div className="mt-2 flex flex-col gap-2">
            {days.map((d) => (
              <div key={d} className="border-line bg-surface rounded-[12px] border px-[14px] py-3">
                <div className="label">Spieltag {d}</div>
                {season.results
                  .filter((r) => r.day === d)
                  .map((r) => (
                    <div key={r.home} className="mt-2 flex justify-between text-[15px]">
                      <span className={r.home === own.id ? 'text-own font-semibold' : ''}>
                        {name(r.home)} – {name(r.away)}
                      </span>
                      <span className="font-bold tabular-nums">
                        {r.score[0]}:{r.score[1]}
                      </span>
                    </div>
                  ))}
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="border-line bg-surface mt-6 rounded-[14px] border p-[14px]">
        <div className="label">Spielstand</div>
        <p className="text-ink-2 mt-2 text-[14px] leading-snug">
          Wird nach jedem Match im Browser gespeichert. Als Datei sicherst du ihn zusätzlich, etwa vor einem Wechsel des Geräts.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button onClick={exportSave} className="border-line-strong h-11 rounded-[10px] border text-[14px] font-semibold">
            Exportieren
          </button>
          <button onClick={() => file.current?.click()} className="border-line-strong h-11 rounded-[10px] border text-[14px] font-semibold">
            Importieren
          </button>
        </div>
        <input
          ref={file}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            const err = importSave(await f.text())
            setMsg(err ?? 'Spielstand geladen.')
            if (!err) onReload()
          }}
        />
        {msg && <p className="text-ink-2 mt-2 text-[13px]">{msg}</p>}
        <button
          onClick={() => {
            if (confirm('Saison wirklich neu starten? Tabelle, Training und Taktik gehen verloren.')) onReset()
          }}
          className="text-bad mt-3 h-10 w-full text-[14px] font-semibold"
        >
          Saison neu starten
        </button>
      </section>

      <button onClick={onTest} className="text-ink-3 mt-3 h-11 w-full text-[13px]">
        Testmatch als Text ansehen
      </button>
    </>
  )
}
