import { useState, type ReactNode } from 'react'
import { NEW_EINST, classify, describe, einstAfterEdit, type AttackSetup } from '../sim/setup'
import { NORDWIND } from '../sim/teams'
import { TACTIC_NAME } from '../sim/texts'
import type { DefenseTactic, Level, Sliders, Target, Team } from '../sim/types'
import { MAX_PICKED, analystNote, applyMain, predictability, type History, type TacticSettings } from '../state/tactics'
import PlaybookEditor from './PlaybookEditor'
import { AttackMap, DefenseMap } from './TacticMap'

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
                className={`relative h-11 rounded-[10px] text-[15px] font-semibold ${i === 0 ? 'bg-ink text-bg' : 'border-line-strong text-ink-3 border'}`}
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

      {side === 'attack' && <Book settings={settings} onChange={onChange} />}

      {side === 'defense' && (
        <DefenseMap
          stack={plan.tactic === 'stack' ? (plan.sliders.ziel === 'offen' ? 'A' : plan.sliders.ziel) : null}
          open={plan.tactic === 'stack' && plan.sliders.ziel === 'offen'}
          aggressivitaet={plan.sliders.aggressivitaet}
          team={NORDWIND}
        />
      )}
      {side === 'defense' && <div className="label mt-6">Grundtaktik</div>}
      <div className="mt-2 grid grid-cols-2 gap-[10px]">
        {(side === 'attack' ? [] : DEFENSE).map((t) => {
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
      {side === 'defense' && plan.tactic === 'stack' && (
        <Segment
          label="Stack auf"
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
    <button
      onClick={() => onFlip(!on)}
      role="switch"
      aria-checked={on}
      className="border-line flex min-h-[54px] w-full items-center justify-between gap-3 border-t text-left"
    >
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

/** Das Taktikbuch: alle Angriffe, bis zu drei fürs Match, der erste ist der Hauptplan */
function Book({ settings, onChange }: { settings: TacticSettings; onChange: (s: TacticSettings) => void }) {
  const [editing, setEditing] = useState<{ setup: AttackSetup; isNew: boolean } | null>(null)
  const { book, picked } = settings
  const main = book.find((b) => b.id === picked[0])
  const update = (patch: Partial<TacticSettings>) => onChange(applyMain({ ...settings, ...patch }))
  const toggle = (id: string) => {
    if (picked.includes(id)) {
      if (picked.length > 1) update({ picked: picked.filter((p) => p !== id) })
    } else if (picked.length < MAX_PICKED) update({ picked: [...picked, id] })
  }
  const makeMain = (id: string) => update({ picked: [id, ...picked.filter((p) => p !== id)] })
  const save = (s: AttackSetup) => {
    const before = book.find((b) => b.id === s.id)
    const exists = !!before
    s = { ...s, einst: before ? einstAfterEdit(before, s) : NEW_EINST }
    const nextBook = exists ? book.map((b) => (b.id === s.id ? s : b)) : [...book, s]
    update({ book: nextBook, picked: exists || picked.length >= MAX_PICKED ? picked : [...picked, s.id] })
    setEditing(null)
  }
  const remove = (id: string) => {
    const nextBook = book.filter((b) => b.id !== id)
    const nextPicked = picked.filter((p) => p !== id)
    update({ book: nextBook, picked: nextPicked.length ? nextPicked : [nextBook[0].id] })
    setEditing(null)
  }
  const fresh = () => {
    const base = book.find((b) => b.id === picked[0]) ?? book[0]
    setEditing({ setup: { ...base, id: `eigen-${Date.now().toString(36)}`, name: 'Neues Setup' }, isNew: true })
  }

  return (
    <>
      <div className="mt-6 flex items-end justify-between">
        <span className="label">Taktikbuch</span>
        <span className="text-ink-3 text-[13px]">
          {picked.length} von {MAX_PICKED} fürs Match
        </span>
      </div>
      {main && <AttackMap key={main.id} setup={main} team={NORDWIND} />}
      <p className="text-ink-3 mt-3 text-[13px] leading-snug">
        Tippe ein Setup an, um es mitzunehmen. mrtz spielt den Hauptplan und wechselt, wenn es nicht läuft.
      </p>
      <div className="mt-2 flex flex-col gap-2">
        {book.map((b) => {
          const i = picked.indexOf(b.id)
          const pct = b.einst ?? settings.einstudiert[classify(b)]
          return (
            <div
              key={b.id}
              className="bg-surface flex items-stretch rounded-[14px]"
              style={{ border: i === 0 ? '2px solid #FF6B1A' : i > 0 ? '2px solid #C9C9CF' : '1px solid #2A2A2E', margin: i >= 0 ? 0 : 1 }}
            >
              <button onClick={() => toggle(b.id)} className="flex-1 p-[12px] text-left">
                <span className="flex items-center gap-2">
                  <span className="font-cond text-[22px] leading-none font-bold">{b.name}</span>
                  {i === 0 && (
                    <span className="bg-own rounded-full px-2 py-[1px] text-[11px] font-bold tracking-wider text-[#0A0A0B] uppercase">Hauptplan</span>
                  )}
                  {i > 0 && <span className="bg-ink text-bg rounded-full px-2 py-[1px] text-[11px] font-bold tracking-wider uppercase">Dabei</span>}
                </span>
                <span className="text-ink-3 mt-1 block text-[13px]">{describe(b)}</span>
                <span className="text-ink-3 mt-1 block text-[12px]">
                  {TACTIC_NAME[classify(b)]} · einstudiert {pct} %
                </span>
              </button>
              <div className="flex flex-col justify-center gap-1 pr-2">
                {i > 0 && (
                  <button onClick={() => makeMain(b.id)} className="text-own h-9 px-2 text-[13px] font-semibold">
                    Hauptplan
                  </button>
                )}
                <button onClick={() => setEditing({ setup: b, isNew: false })} className="text-ink-2 h-9 px-2 text-[13px] font-semibold">
                  Bearbeiten
                </button>
              </div>
            </div>
          )
        })}
        <button onClick={fresh} className="border-line-strong text-ink-2 h-12 rounded-[14px] border border-dashed text-[15px] font-semibold">
          + Neues Setup
        </button>
      </div>
      {editing && (
        <PlaybookEditor
          setup={editing.setup}
          team={NORDWIND}
          onSave={save}
          onDelete={!editing.isNew && book.length > 1 ? () => remove(editing.setup.id) : undefined}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  )
}
