import { useState, type ReactNode } from 'react'
import { TACTIC_NAME } from '../sim/texts'
import type { AttackTactic, DefenseTactic, Level, Sliders, Target, Team } from '../sim/types'
import { analystNote, predictability, type History, type TacticSettings } from '../state/tactics'

const ATTACK: { id: AttackTactic; text: string }[] = [
  { id: 'rush', text: 'Alle schnell auf einen Bombenplatz' },
  { id: 'default', text: 'Verteilt Infos sammeln, spät entscheiden' },
  { id: 'split', text: 'Aus zwei Richtungen auf einen Platz' },
  { id: 'fake', text: 'Druck auf den einen Platz, Angriff auf den anderen' },
]

const DEFENSE: { id: DefenseTactic; text: string }[] = [
  { id: 'standard', text: 'Ausgewogen auf beide Plätze verteilt' },
  { id: 'stack', text: 'Drei Spieler auf einen Platz' },
]

const MAPS = ['Hafen', 'Zeche', 'Altstadt', 'Werft']

interface Props {
  settings: TacticSettings
  onChange: (s: TacticSettings) => void
  opponent: Team
  /** Kompakte Form zur Halbzeit: ohne Map-Wahl und Analyst */
  halftime?: boolean
  history?: History
  /** Was der Gegner über eure Angriffe weiß */
  memory?: { A: number; B: number; rush?: number }
}

export default function TacticsScreen({ settings, onChange, opponent, halftime, history, memory }: Props) {
  const [side, setSide] = useState<'attack' | 'defense'>('attack')
  const plan = settings[side]
  const setSliders = (patch: Partial<Sliders>) => onChange({ ...settings, [side]: { ...plan, sliders: { ...plan.sliders, ...patch } } })
  const pred = predictability(settings, history)

  return (
    <div className="flex flex-col">
      {!halftime && (
        <>
          <h1 className="font-cond text-[40px] leading-none font-extrabold">Taktik</h1>
          <p className="text-ink-2 mt-2 text-[15px]">Für das Match gegen {opponent.name}</p>

          <div className="label mt-6">Map</div>
          <div className="mt-2 grid grid-cols-4 gap-2">
            {MAPS.map((m, i) => (
              <button
                key={m}
                disabled={i > 0}
                className={`relative h-11 rounded-[10px] text-[15px] font-semibold ${
                  i === 0 ? 'bg-ink text-bg' : 'border-line-strong text-ink-3 border'
                }`}
              >
                {m}
                {i > 0 && <span className="text-ink-3 absolute -top-2 right-1 rounded-full bg-[#0A0A0B] px-1 text-[9px] tracking-wider uppercase">bald</span>}
              </button>
            ))}
          </div>
        </>
      )}

      <div className={`border-line bg-surface grid grid-cols-2 gap-1 rounded-[12px] border p-1 ${halftime ? '' : 'mt-3'}`}>
        {(['attack', 'defense'] as const).map((s) => (
          <button
            key={s}
            onClick={() => setSide(s)}
            className={`h-11 rounded-[9px] text-[16px] font-bold ${side === s ? 'bg-own text-[#0A0A0B]' : 'text-ink-2'}`}
          >
            {s === 'attack' ? 'Angriff' : 'Verteidigung'}
          </button>
        ))}
      </div>

      <div className="label mt-6">Grundtaktik</div>
      <div className="mt-2 grid grid-cols-2 gap-[10px]">
        {(side === 'attack' ? ATTACK : DEFENSE).map((t) => {
          const sel = plan.tactic === t.id
          const pct = settings.einstudiert[t.id]
          return (
            <button
              key={t.id}
              onClick={() => onChange({ ...settings, [side]: { ...plan, tactic: t.id } })}
              className="bg-surface flex flex-col rounded-[14px] p-[14px] text-left"
              style={{ border: sel ? '2px solid #FF6B1A' : '1px solid #2A2A2E', margin: sel ? 0 : 1 }}
            >
              <span className="font-cond text-[26px] leading-none font-bold">{TACTIC_NAME[t.id]}</span>
              <span className="text-ink-3 mt-2 min-h-[38px] text-[14px] leading-snug">{t.text}</span>
              <span className="label mt-3 flex justify-between">
                <span>Einstudiert</span>
                <span style={{ color: 'var(--color-ink)' }}>{pct} %</span>
              </span>
              <span className="bg-line mt-2 h-1 rounded-[2px]">
                <span className="block h-1 rounded-[2px]" style={{ width: `${pct}%`, background: pct >= 60 ? '#3DDC84' : '#FFB020' }} />
              </span>
            </button>
          )
        })}
      </div>

      <div className="label mt-6">Feineinstellung</div>
      {side === 'attack' && (
        <Segment label="Tempo" options={['Langsam', 'Normal', 'Schnell']} value={plan.sliders.tempo} onPick={(i) => setSliders({ tempo: i as Level })} />
      )}
      {(side === 'attack' || plan.tactic === 'stack') && (
        <Segment
          label={side === 'attack' ? 'Ziel' : 'Stack auf'}
          options={['A', 'Offen', 'B']}
          value={(['A', 'offen', 'B'] as Target[]).indexOf(plan.sliders.ziel)}
          onPick={(i) => setSliders({ ziel: (['A', 'offen', 'B'] as Target[])[i] })}
        />
      )}
      <Segment
        label="Aggressivität"
        options={['Defensiv', 'Ausgewogen', 'Aggressiv']}
        value={plan.sliders.aggressivitaet}
        onPick={(i) => setSliders({ aggressivitaet: i as Level })}
      />
      <Segment
        label="Granaten und Rauch"
        options={['Sparsam', 'Normal', 'Viel']}
        value={plan.sliders.granaten}
        onPick={(i) => setSliders({ granaten: i as Level })}
      />

      <section className="border-line bg-surface mt-6 rounded-[14px] border px-[14px] pt-[14px]">
        <div className="label pb-2">Kaufregeln</div>
        <Toggle
          label="Unter 2.000 $ sparen"
          on={settings.buyRules.sparenUnter2000}
          onFlip={(v) => onChange({ ...settings, buyRules: { ...settings.buyRules, sparenUnter2000: v } })}
        />
        <Toggle
          label="Nach verlorener Pistolenrunde: Force-Buy"
          on={settings.buyRules.forceNachPistole}
          onFlip={(v) => onChange({ ...settings, buyRules: { ...settings.buyRules, forceNachPistole: v } })}
        />
        <Toggle
          label="AWP nur bei voller Kasse"
          on={settings.buyRules.awpNurVoll}
          onFlip={(v) => onChange({ ...settings, buyRules: { ...settings.buyRules, awpNurVoll: v } })}
        />
      </section>

      <section className="border-line bg-surface mt-4 rounded-[14px] border p-[14px]">
        <div className="flex items-center justify-between">
          <span className="label">Ausrechenbarkeit</span>
          <span
            className="font-cond text-[20px] font-bold"
            style={{ color: pred.level === 'Hoch' ? '#FFB020' : pred.level === 'Mittel' ? '#C9C9CF' : '#3DDC84' }}
          >
            {pred.level}
          </span>
        </div>
        <div className="bg-line mt-3 h-[6px] rounded-[3px]">
          <div className="h-[6px] rounded-[3px]" style={{ width: `${pred.value}%`, background: pred.level === 'Hoch' ? '#FFB020' : '#9A9AA2' }} />
        </div>
        <p className="text-ink-2 mt-3 text-[14px] leading-snug">{pred.text}</p>
      </section>

      {!halftime && (
        <Analyst>
          <p className="text-[15px] leading-snug">{analystNote(opponent.style, opponent.name.split(' ')[0], memory)}</p>
        </Analyst>
      )}
    </div>
  )
}

function Segment({ label, options, value, onPick }: { label: string; options: string[]; value: number; onPick: (i: number) => void }) {
  return (
    <div className="mt-3">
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

function Toggle({ label, on, onFlip }: { label: string; on: boolean; onFlip: (v: boolean) => void }) {
  return (
    <button onClick={() => onFlip(!on)} role="switch" aria-checked={on} className="border-line flex min-h-[54px] w-full items-center justify-between gap-3 border-t text-left">
      <span className="text-[15px]">{label}</span>
      <span className={`flex h-7 w-12 flex-none items-center rounded-full p-[3px] ${on ? 'bg-own justify-end' : 'bg-line-strong justify-start'}`}>
        <span className="h-[22px] w-[22px] rounded-full bg-[#F2F2F2]" />
      </span>
    </button>
  )
}

function Analyst({ children }: { children: ReactNode }) {
  return (
    <section className="mt-4 flex gap-3 rounded-[14px] border p-[14px]" style={{ borderColor: 'rgba(255,107,26,0.35)', background: 'rgba(255,107,26,0.06)' }}>
      <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full" style={{ background: 'rgba(255,107,26,0.14)' }}>
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
          <circle cx="7.5" cy="7.5" r="5" fill="none" stroke="#FF6B1A" strokeWidth="2" />
          <path d="M11.5 11.5L16 16" stroke="#FF6B1A" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </span>
      <div>
        <div className="text-own text-[15px] font-bold">Analyst · Jonas Weber</div>
        <div className="mt-1">{children}</div>
      </div>
    </section>
  )
}
