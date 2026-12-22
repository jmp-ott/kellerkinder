// Eine Runde auf der Karte: planen, selbst führen oder durchrechnen lassen.

import { useCallback, useEffect, useRef, useState } from 'react'
import { describeRound } from '../sim/debrief'
import { reaction, snapToFloor, type LiveControl, type Request } from '../sim/command'
import { coverNear } from '../sim/map'
import type { Match, OpenRound } from '../sim/match'
import { BOMB_TIME, DT, type Agent, type Point } from '../sim/round'
import { BUY_NAME, REASON_TEXT, TACTIC_NAME, WEAPON_NAME, clock } from '../sim/texts'
import type { RoundLog, Site, Team } from '../sim/types'
import type { RoundView } from '../viewer/view'
import { play, setSound, soundOn, wakeSound } from '../viewer/sound'
import Crest from './Crest'

/** Spiel-Sekunden pro echter Sekunde */
const RATE = { 1: 2.6, 2: 5.2 } as const
/** So lange steht das Ergebnis einer simulierten Runde */
const SIM_MS = 1500

type Phase = 'plan' | 'live' | 'end'
type Aim = 'rauch' | 'blend' | null

interface Hud {
  t: number
  own: { id: string; nick: string; hp: number; alive: boolean; status: string; awp: boolean }[]
  foes: number
  rauch: number
  blend: number
  request: (Request & { left: number }) | null
  planted: number | null
  slow: string | null
}

interface Finger {
  x: number
  y: number
  w: number
  h: number
  touch: boolean
}
/** Beim Finger liegt das Ziel etwas darüber, sonst sieht man es nicht */
const zielUnter = (v: RoundView, f: Finger): Point => {
  const p = v.toMap(f.x / f.w, (f.y - (f.touch ? 34 : 0)) / f.h)
  return snapToFloor(p.x, p.y)
}

const FOLGEN_KEY = 'kellerkinder-folgen'
const willFolgen = () => {
  try {
    return localStorage.getItem(FOLGEN_KEY) !== 'aus'
  } catch {
    return true
  }
}

const EMPTY: Hud = { t: 0, own: [], foes: 5, rauch: 0, blend: 0, request: null, planted: null, slow: null }

interface Props {
  match: Match
  open: OpenRound
  teams: [Team, Team]
  timeoutReq: boolean
  onTimeout: () => void
  /** Runde gewertet und angesehen */
  onNext: () => void
  /** Ganzes Match durchrechnen */
  onSkip: () => void
}

function statusOf(a: Agent, c: LiveControl, t: number): string {
  if (!a.alive) return 'raus'
  if (c.live.done) return 'überlebt'
  if (t < a.blindUntil) return 'geblendet'
  if (a.inContact && t > 0) return 'im Kampf'
  if (c.orders.has(a.p.id)) return 'hört dich'
  if (a.way.length) return a.manual ? 'unterwegs' : 'nach Plan'
  if (t > 0 && coverNear(a.x, a.y)) return 'in Deckung'
  return a.manual ? 'hält' : 'nach Plan'
}

function readHud(o: OpenRound, c: LiveControl, slow: string | null): Hud {
  const t = o.live.t
  return {
    t,
    own: c.own.map((a) => ({ id: a.p.id, nick: a.p.nick, hp: a.hp, alive: a.alive, status: statusOf(a, c, t), awp: a.equip === 'awp' })),
    foes: c.enemies.filter((e) => e.alive).length,
    rauch: c.rauch,
    blend: c.blend,
    request: c.request ? { ...c.request, left: (c.request.until - t) / 9 } : null,
    planted: o.live.planted ? o.live.plantedAt : null,
    slow,
  }
}

export default function RoundStage({ match, open, teams, timeoutReq, onTimeout, onNext, onSkip }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const view = useRef<RoundView | null>(null)
  const [laedt, setLaedt] = useState<'ja' | 'nein' | 'kaputt'>('ja')
  const [folgt, setFolgt] = useState(willFolgen)
  const [control, setControl] = useState<LiveControl | null>(null)
  const [phase, setPhase] = useState<Phase>('plan')
  const [log, setLog] = useState<RoundLog | null>(null)
  const [led, setLed] = useState(false)
  const [hud, setHud] = useState<Hud>(EMPTY)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [aim, setAim] = useState<Aim>(null)
  const [paused, setPaused] = useState(false)
  const [speed, setSpeed] = useState<1 | 2>(1)
  const [tone, setTone] = useState(soundOn)
  const [note, setNote] = useState<string | null>(null)
  const [showLog, setShowLog] = useState(false)
  const drag = useRef<{ ids: string[]; to: Point } | null>(null)
  /** Wo der Finger beim Ziehen eines Befehls gerade ist */
  const rand = useRef<Finger | null>(null)
  const down = useRef<{ x: number; y: number; hit: string | null; touch: boolean; pan: boolean } | null>(null)
  /** Alle Finger auf der Karte, für Zoomen und Drehen */
  const finger = useRef(new Map<number, { x: number; y: number }>())
  const onNextRef = useRef(onNext)
  /** Für welche Runde schon weitergeschaltet wurde: Tippen und Automatik dürfen sich nicht überholen */
  const advanced = useRef<OpenRound | null>(null)
  const g = useRef({ open, control, phase, selected, aim, paused, speed, acc: 0, prev: new Map<string, [number, number]>(), lastReq: 0 })

  useEffect(() => {
    onNextRef.current = onNext
    g.current = { ...g.current, phase, selected, aim, paused, speed }
  }, [onNext, phase, selected, aim, paused, speed])

  // Neue Runde: übernehmen und in die Planung
  const [seenRound, setSeenRound] = useState<OpenRound | null>(null)
  if (seenRound !== open) {
    setSeenRound(open)
    setPhase('plan')
    setLog(null)
    setLed(false)
    setSelected(new Set())
    setAim(null)
    setPaused(false)
    setNote(null)
  }
  useEffect(() => {
    const c = open.live.takeOver(0)
    g.current = { ...g.current, open, control: c, acc: 0, prev: new Map(), lastReq: 0 }
    // eslint-disable-next-line react/set-state-in-effect
    setControl(c)
    setHud(readHud(open, c, null))
  }, [open])

  const advance = useCallback(() => {
    if (advanced.current === open) return
    advanced.current = open
    onNextRef.current()
  }, [open])

  const finish = useCallback((o: OpenRound, wasLed: boolean) => {
    const l = o.close()
    g.current.phase = 'end'
    drag.current = null
    setLog(l)
    setLed(wasLed)
    setSelected(new Set())
    setAim(null)
    setPhase('end')
    if (g.current.control) setHud(readHud(o, g.current.control, null))
    play(l.winner === 0 ? 'sieg' : 'niederlage')
  }, [])

  // Zeichnen und rechnen
  useEffect(() => {
    const el = box.current!
    let v: RoundView | null = null
    let weg = false
    // Erst laden, wenn man sie braucht: Die Karte ist groß
    Promise.all([import('../viewer/lage/Lage3D'), document.fonts.load('800 20px "Barlow Condensed"'), document.fonts.load('700 10px Barlow')])
      .then(([m]) => {
        if (weg) return
        v = view.current = new m.Lage3D(el)
        v.onCue = play
        v.kamera.folgen(willFolgen())
        setLaedt('nein')
      })
      .catch((e) => {
        console.error(e)
        if (!weg) setLaedt('kaputt')
      })
    if (import.meta.env.DEV) Object.assign(window, { kk: g, kkView: view })
    let raf = 0
    let last = performance.now()
    let ui = 0
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const s = g.current
      const c = s.control
      if (!c) return
      const { live } = s.open
      let slow: string | null = null
      if (s.phase === 'live' && !live.done) {
        const mine = c.own.filter((a) => a.alive)
        const foes = c.enemies.filter((a) => a.alive).length
        let f = 1
        if (s.selected.size || drag.current || s.aim) {
          f = 0.16
          slow = 'Zeitlupe'
        } else if (mine.length === 1 && foes >= 2) {
          f = 0.45
          slow = `${mine[0].p.nick} allein gegen ${foes}`
        } else if (mine.some((a) => a.inContact)) f = 0.5
        else if (!c.seen.size && !c.steps.length && !c.request && !live.planted) f = 1.5
        if (!s.paused) s.acc += dt * RATE[s.speed] * f
        while (s.acc >= DT && !live.done) {
          s.acc -= DT
          s.prev = new Map(live.agents.map((a) => [a.p.id, [a.x, a.y]]))
          live.step()
        }
        if (c.request && c.request.id !== s.lastReq) {
          s.lastReq = c.request.id
          play('frage')
        }
        // Wer gefallen ist, ist nicht mehr ausgewählt
        if ([...s.selected].some((id) => !mine.some((a) => a.p.id === id)))
          setSelected(new Set([...s.selected].filter((id) => mine.some((a) => a.p.id === id))))
        if (live.done) finish(s.open, true)
      }
      // Befehl bis an den Rand gezogen: Die Karte rückt nach
      const f = rand.current
      if (v && drag.current && f) {
        const [vx, vy] = [f.x < 34 ? 1 : f.x > f.w - 34 ? -1 : 0, f.y < 46 ? 1 : f.y > f.h - 22 ? -1 : 0]
        if (vx || vy) {
          v.kamera.schieben(vx * 210 * dt, vy * 210 * dt)
          drag.current.to = zielUnter(v, f)
        }
      }
      const k = s.phase === 'live' ? Math.min(1, s.acc / DT) : 1
      v?.render({
        live,
        control: c,
        prev: s.prev,
        k,
        t: live.t - DT * (1 - k),
        dt: s.paused ? 0 : dt,
        selected: s.selected,
        drag: drag.current,
        aim: s.aim,
        reveal: s.phase === 'end',
      })
      if (now - ui > 90) {
        ui = now
        if (v) setFolgt(v.kamera.folgt())
        if (s.phase !== 'end') setHud(readHud(s.open, c, slow))
      }
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      weg = true
      v?.destroy()
      view.current = null
      el.innerHTML = ''
    }
  }, [finish])

  // Simulierte Runden laufen von selbst weiter
  useEffect(() => {
    if (phase !== 'end' || led) return
    const id = setTimeout(advance, SIM_MS)
    return () => clearTimeout(id)
  }, [phase, led, advance])

  useEffect(() => {
    if (!note) return
    const id = setTimeout(() => setNote(null), 2200)
    return () => clearTimeout(id)
  }, [note])

  // ---------- Befehle ----------
  const ids = () => (selected.size ? [...selected] : (control?.own.filter((a) => a.alive).map((a) => a.p.id) ?? []))
  const who = (list: string[]) => {
    const names = list.map((id) => id.split(':')[1])
    return names.length >= (control?.own.filter((a) => a.alive).length ?? 5) && names.length > 1 ? 'Alle' : names.join(', ')
  }
  const send = (list: string[], to: Point) => {
    if (!control || !list.length) return
    control.send(list, to)
    play('befehl')
    const slowest = control.own.filter((a) => list.includes(a.p.id)).sort((a, b) => reaction(b) - reaction(a))[0]
    setNote(phase === 'live' && slowest && reaction(slowest) > 1.7 ? `${slowest.p.nick} braucht einen Moment` : `${who(list)}: verstanden`)
    setSelected(new Set())
  }
  const site = (s: Site) => {
    if (!control) return
    control.sendSite(ids(), s)
    play('befehl')
    setNote(`${who(ids())} auf ${s}`)
    setSelected(new Set())
  }
  const holdAll = () => {
    control?.hold(ids())
    play('befehl')
    setNote(`${who(ids())}: Position halten`)
    setSelected(new Set())
  }
  const toggle = (id: string) => {
    setAim(null)
    setSelected((s) => {
      const n = new Set(s)
      if (!n.delete(id)) n.add(id)
      return n
    })
  }

  const mapPoint = (e: React.PointerEvent): Point => {
    const r = box.current!.getBoundingClientRect()
    return view.current!.toMap((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height)
  }
  const imRahmen = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height }
  }
  const onDown = (e: React.PointerEvent) => {
    wakeSound()
    if (!control || !view.current) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const f = imRahmen(e)
    finger.current.set(e.pointerId, f)
    if (finger.current.size > 1) {
      // Zweiter Finger: ab jetzt bewegt sich die Kamera, kein Befehl
      down.current = null
      drag.current = null
      return
    }
    const hit = phase === 'end' ? null : view.current.pickAt(control.own.filter((a) => a.alive).map((a) => a.p.id), f.x / f.w, f.y / f.h)
    down.current = { x: f.x, y: f.y, hit: aim ? null : hit, touch: e.pointerType !== 'mouse', pan: false }
  }
  const onMove = (e: React.PointerEvent) => {
    const kam = view.current?.kamera
    const alt = finger.current.get(e.pointerId)
    const f = imRahmen(e)
    if (kam && alt && finger.current.size > 1) {
      const [id2] = [...finger.current.keys()].filter((k) => k !== e.pointerId)
      const q = finger.current.get(id2)!
      const v0 = [alt.x - q.x, alt.y - q.y]
      const v1 = [f.x - q.x, f.y - q.y]
      kam.zoomen(Math.hypot(v1[0], v1[1]) / Math.max(20, Math.hypot(v0[0], v0[1])), (f.x + q.x) / 2, (f.y + q.y) / 2)
      const w = Math.atan2(v1[1], v1[0]) - Math.atan2(v0[1], v0[0])
      kam.drehen(Math.atan2(Math.sin(w), Math.cos(w)))
      kam.schieben((f.x - alt.x) / 2, (f.y - alt.y) / 2)
      finger.current.set(e.pointerId, f)
      return
    }
    if (alt) finger.current.set(e.pointerId, f)
    const d = down.current
    if (!d || !alt) return
    if (!drag.current && !d.pan && Math.hypot(d.x - f.x, d.y - f.y) < 11) return
    // Ein Finger auf freier Fläche schiebt die Karte
    if (kam && !d.hit) {
      d.pan = true
      kam.schieben(f.x - alt.x, f.y - alt.y)
      return
    }
    if (aim) return
    const list = d.hit ? (selected.has(d.hit) ? [...selected] : [d.hit]) : [...selected]
    if (!list.length) return
    rand.current = { ...f, touch: d.touch }
    drag.current = { ids: list, to: zielUnter(view.current!, rand.current) }
  }
  const onEnd = (e: React.PointerEvent) => {
    finger.current.delete(e.pointerId)
  }
  const onUp = (e: React.PointerEvent) => {
    onEnd(e)
    const d = down.current
    down.current = null
    if (!d || !control || d.pan || phase === 'end') return
    if (drag.current) {
      const { ids: list, to } = drag.current
      drag.current = null
      send(list, to)
      return
    }
    const p = mapPoint(e)
    if (aim) {
      if (control.throwAt(aim, p, [...selected])) {
        if (aim === 'rauch') play('rauch')
        setNote(aim === 'rauch' ? 'Rauch ist unterwegs' : 'Blend ist unterwegs')
        setSelected(new Set())
      } else setNote('Zu weit weg, da kommt keiner hin')
      setAim(null)
    } else if (d.hit) toggle(d.hit)
    else if (selected.size) send([...selected], snapToFloor(p.x, p.y))
  }
  const folgenUmschalten = () => {
    const kam = view.current?.kamera
    if (!kam) return
    const an = !kam.folgt()
    kam.folgen(an)
    setFolgt(an)
    try {
      localStorage.setItem(FOLGEN_KEY, an ? 'an' : 'aus')
    } catch {
      // Ohne Speicher gilt die Wahl nur für jetzt
    }
  }
  // Mausrad am Rechner: zoomen, mit Umschalttaste drehen
  useEffect(() => {
    const el = box.current!
    const rad = (e: WheelEvent) => {
      const kam = view.current?.kamera
      if (!kam) return
      e.preventDefault()
      const r = el.getBoundingClientRect()
      if (e.shiftKey) kam.drehen((e.deltaY || e.deltaX) * 0.004)
      else kam.zoomen(Math.exp(-e.deltaY * 0.0016), e.clientX - r.left, e.clientY - r.top)
    }
    el.addEventListener('wheel', rad, { passive: false })
    return () => el.removeEventListener('wheel', rad)
  }, [])

  const simulate = () => {
    open.live.release()
    while (!open.live.done) open.live.step()
    finish(open, false)
  }
  /** Mitten in der Runde abgeben */
  const handOver = () => {
    open.live.release()
    while (!open.live.done) open.live.step()
    finish(open, true)
  }

  // ---------- Anzeige ----------
  const attack = open.tIdx === 0
  const plan = open.plans[0]
  const planName = attack
    ? (plan.setup?.name ?? TACTIC_NAME[plan.tactic])
    : plan.tactic === 'stack'
      ? `Stack${plan.sliders.ziel === 'offen' ? '' : ` auf ${plan.sliders.ziel}`}`
      : 'Standard'
  const opp = teams[1].name.split(' ')[0]
  const score = match.score
  const bombLeft = hud.planted !== null ? Math.max(0, Math.ceil(BOMB_TIME - (hud.t - hud.planted))) : null
  const kills = open.live.events.filter((e) => e.type === 'kill').slice(-3)
  const nick = (id: string) => id.split(':')[1]
  const mine = (id: string) => teams[0].players.some((p) => p.id === id)
  const target = selected.size ? who([...selected]) : 'Alle'

  return (
    <main
      className="mx-auto flex min-h-full max-w-[430px] flex-col gap-[10px] select-none"
      style={{
        paddingTop: 'max(env(safe-area-inset-top), 10px)',
        paddingBottom: 'max(env(safe-area-inset-bottom), 14px)',
        WebkitUserSelect: 'none',
        WebkitTouchCallout: 'none',
      }}
    >
      {/* Spielstand */}
      <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-4">
        <div>
          <div className="flex items-center gap-2">
            <Crest team={teams[0].id} size={22} />
            <span className="font-cond text-[17px] leading-none font-extrabold">{teams[0].short}</span>
          </div>
          <Pips n={hud.own.filter((a) => a.alive).length} color="#FF6B1A" />
        </div>
        <div className="text-center">
          <div className="font-cond flex items-center justify-center gap-2 text-[34px] leading-none font-extrabold tabular-nums">
            <span className="text-own">{score[0]}</span>
            <span className="text-ink-3">:</span>
            <span className="text-enemy">{score[1]}</span>
          </div>
          <div className={`mt-1 text-[13px] font-bold tabular-nums ${bombLeft !== null ? 'text-bad' : 'text-ink-2'}`}>
            {bombLeft !== null && phase !== 'end' ? `Bombe ${bombLeft}` : phase === 'plan' ? `Runde ${open.number}` : `R${open.number} · ${clock(hud.t + 15)}`}
          </div>
        </div>
        <div className="flex flex-col items-end">
          <div className="flex items-center gap-2">
            <span className="font-cond text-[17px] leading-none font-extrabold">{teams[1].short}</span>
            <Crest team={teams[1].id} size={22} />
          </div>
          <Pips n={hud.foes} color="#4DA3FF" right />
        </div>
      </header>

      {/* Karte */}
      <section
        className="relative mx-auto w-full"
        style={{ height: 'max(280px, calc(100dvh - 424px - env(safe-area-inset-top) - env(safe-area-inset-bottom)))' }}
      >
        <div
          ref={box}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={(e) => {
            onEnd(e)
            down.current = null
            drag.current = null
          }}
          className="relative h-full w-full overflow-hidden bg-[#0B1622]"
          style={{ touchAction: 'none' }}
        />
        {laedt !== 'nein' && (
          <div className="text-ink-2 pointer-events-none absolute inset-0 grid place-items-center px-8 text-center text-[14px]">
            {laedt === 'ja' ? 'Lagebild wird aufgebaut' : 'Die Karte lässt sich auf diesem Gerät nicht anzeigen. Du kannst die Runde trotzdem simulieren.'}
          </div>
        )}
        <div className="absolute bottom-2 left-2 z-10 flex gap-[6px]">
          <Karte onClick={folgenUmschalten} an={folgt}>
            {folgt ? 'Folgen an' : 'Folgen aus'}
          </Karte>
          <Karte onClick={() => view.current?.kamera.ueberblick()}>Überblick</Karte>
        </div>
        <div className="pointer-events-none absolute top-2 right-2 flex flex-col items-end gap-1">
          {phase !== 'plan' &&
            kills.map((e) =>
              e.type === 'kill' ? (
                <div key={e.victim} className="rounded-[5px] bg-[#0A0A0B]/80 px-2 py-[3px] text-[12px] font-bold">
                  <span className={mine(e.killer) ? 'text-own' : 'text-enemy'}>{nick(e.killer)}</span>
                  <span className="text-ink-3 mx-[6px] text-[11px] font-semibold">{WEAPON_NAME[e.weapon]}</span>
                  <span className={mine(e.victim) ? 'text-own' : 'text-enemy'}>{nick(e.victim)}</span>
                </div>
              ) : null,
            )}
        </div>
        {phase === 'live' && (hud.slow || paused) && (
          <div className="pointer-events-none absolute top-2 left-2 rounded-[5px] bg-[#0A0A0B]/80 px-2 py-[3px] text-[12px] font-bold text-[#FFC53D]">
            {paused ? 'Pause' : hud.slow}
          </div>
        )}
        {phase === 'end' && log && (
          <div
            className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 bg-[#0A0A0B]/85 py-4 text-center"
            // Erst den letzten Treffer oder die Explosion wirken lassen
            style={led ? { animation: 'ergebnis 260ms ease-out 900ms both' } : undefined}
          >
            <div className={`font-cond text-[40px] leading-none font-extrabold ${log.winner === 0 ? 'text-own' : 'text-enemy'}`}>
              {log.winner === 0 ? 'Runde gewonnen' : `Runde an ${opp}`}
            </div>
            <div className="text-ink-2 mt-1 text-[14px]">
              {log.reason === 'eliminiert' && log.winner !== 0 ? 'Dein Team ist ausgeschaltet' : REASON_TEXT[log.reason].replace(/^./, (x) => x.toUpperCase())}
            </div>
          </div>
        )}
      </section>

      <div className="flex flex-1 flex-col justify-end gap-[10px] px-4">
        {/* Funk: Anfragen, Rückmeldungen, Hinweise */}
        <div className="flex min-h-[58px] flex-1 items-center">
          {phase === 'live' && hud.request ? (
            <div className="relative flex w-full items-center gap-2 overflow-hidden rounded-[12px] border border-[#FFC53D] bg-[#1A160C] py-2 pr-2 pl-3">
              <div className="min-w-0 flex-1 text-[14px] leading-tight">
                <b className="text-[#FFC53D]">{hud.request.by}</b> {hud.request.text}
              </div>
              <button onClick={() => control?.answer(false)} className="border-line-strong h-11 rounded-[8px] border px-3 text-[13px] font-bold">
                {hud.request.no}
              </button>
              <button
                onClick={() => {
                  control?.answer(true)
                  play('befehl')
                }}
                className="h-11 rounded-[8px] bg-[#FFC53D] px-3 text-[13px] font-bold text-[#0A0A0B]"
              >
                {hud.request.yes}
              </button>
              <div className="absolute bottom-0 left-0 h-[3px] bg-[#FFC53D]" style={{ width: `${Math.max(0, hud.request.left) * 100}%` }} />
            </div>
          ) : phase === 'end' && log ? (
            <p className="text-ink-2 text-[14px] leading-snug">
              <b className="text-ink">{describeRound(log, match.rounds, teams).tag}.</b> {describeRound(log, match.rounds, teams).text}
            </p>
          ) : phase === 'plan' && !note ? (
            <div className="w-full text-[14px] leading-snug">
              <div className="flex justify-between gap-3">
                <span>
                  <b className="text-own">{attack ? 'Angriff' : 'Verteidigung'}</b> · {planName}
                </span>
                <span className="text-ink-3">
                  {BUY_NAME[open.buys[0]]} gegen {BUY_NAME[open.buys[1]]}
                </span>
              </div>
              <div className="text-ink-3 mt-1 text-[13px]">Spieler ziehen gibt Befehle. Ein Finger schiebt die Karte, zwei zoomen und drehen.</div>
            </div>
          ) : (
            <p className={`w-full text-center text-[14px] ${note ? 'text-ink font-semibold' : 'text-ink-3'}`}>
              {note ??
                (aim
                  ? `Tipp auf die Karte: Wohin mit ${aim === 'rauch' ? 'dem Rauch' : 'der Blend'}?`
                  : selected.size
                    ? `${target}: Tipp auf das Ziel`
                    : 'Spieler ziehen oder antippen. Ohne Befehl gilt dein Plan.')}
            </p>
          )}
        </div>

        {/* Spieler */}
        <div className="grid grid-cols-5 gap-[6px]">
          {hud.own.map((a) => {
            const sel = selected.has(a.id)
            return (
              <button
                key={a.id}
                disabled={!a.alive || phase === 'end'}
                aria-pressed={sel}
                onClick={() => {
                  wakeSound()
                  const m = control?.own.find((x) => x.p.id === a.id)
                  if (m && !sel) view.current?.kamera.zeigen(m)
                  toggle(a.id)
                }}
                className={`flex min-w-0 flex-col items-center rounded-[10px] border px-1 pt-[11px] pb-[10px] ${sel ? 'border-ink bg-ink text-bg' : 'border-line bg-surface'} ${a.alive ? '' : 'opacity-35'}`}
              >
                <span className="text-[14px] leading-none font-bold">{a.nick}</span>
                <span
                  className={`mt-[4px] w-full truncate text-center text-[11px] leading-[13px] ${sel ? 'opacity-70' : a.status === 'im Kampf' ? 'text-bad font-bold' : 'text-ink-3'}`}
                >
                  {a.awp && a.alive && phase === 'plan' ? 'AWP' : a.status}
                </span>
                <span className="mt-[7px] block h-[3px] w-full rounded-full bg-[#2A2A2E]">
                  <span
                    className="block h-full rounded-full"
                    style={{ width: `${a.hp}%`, background: a.hp > 60 ? '#3DDC84' : a.hp > 30 ? '#FFB020' : '#FF5C5C' }}
                  />
                </span>
              </button>
            )
          })}
        </div>

        {phase === 'end' ? (
          <div className="flex gap-2">
            <button
              onClick={onTimeout}
              disabled={match.timeoutsLeft[0] <= 0 || match.finished}
              aria-pressed={timeoutReq}
              className={`h-[56px] rounded-[12px] border px-4 text-[15px] font-bold disabled:opacity-35 ${timeoutReq ? 'border-own text-own' : 'border-line-strong'}`}
            >
              {timeoutReq ? 'Timeout kommt' : `Timeout · ${match.timeoutsLeft[0]}`}
            </button>
            <button onClick={advance} className="bg-own font-cond h-[56px] flex-1 rounded-[12px] text-[22px] font-extrabold text-[#0A0A0B]">
              {match.finished ? 'Zum Ergebnis' : 'Weiter'}
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-5 gap-[6px]">
              <Cmd onClick={() => site('A')} top="Auf A" sub={target} />
              <Cmd onClick={() => site('B')} top="Auf B" sub={target} />
              <Cmd onClick={holdAll} top="Halten" sub={target} />
              <Cmd
                onClick={() => setAim(aim === 'rauch' ? null : 'rauch')}
                on={aim === 'rauch'}
                off={hud.rauch < 1 || phase === 'plan'}
                top="Rauch"
                sub={`noch ${hud.rauch}`}
              />
              <Cmd
                onClick={() => setAim(aim === 'blend' ? null : 'blend')}
                on={aim === 'blend'}
                off={hud.blend < 1 || phase === 'plan'}
                top="Blend"
                sub={`noch ${hud.blend}`}
              />
            </div>
            {phase === 'plan' ? (
              <>
                <button
                  onClick={() => {
                    wakeSound()
                    setNote(null)
                    setSelected(new Set())
                    setPhase('live')
                  }}
                  className="bg-own font-cond h-[56px] rounded-[12px] text-[23px] font-extrabold text-[#0A0A0B]"
                >
                  Runde selbst führen
                </button>
                <div className="grid grid-cols-3 gap-[6px]">
                  <Small
                    onClick={() => {
                      wakeSound()
                      simulate()
                    }}
                  >
                    Runde simulieren
                  </Small>
                  <Small onClick={onSkip}>Match simulieren</Small>
                  <Small onClick={() => setShowLog(true)} disabled={!match.rounds.length}>
                    Verlauf
                  </Small>
                </div>
              </>
            ) : (
              <div className="grid grid-cols-[1fr_1fr_1fr_1.6fr] gap-[6px]">
                <Small onClick={() => setPaused(!paused)}>{paused ? 'Weiter' : 'Pause'}</Small>
                <Small onClick={() => setSpeed(speed === 1 ? 2 : 1)}>Tempo {speed}x</Small>
                <Small
                  onClick={() => {
                    setSound(!tone)
                    setTone(!tone)
                  }}
                >
                  {tone ? 'Ton an' : 'Ton aus'}
                </Small>
                <Small onClick={handOver}>Rest simulieren</Small>
              </div>
            )}
          </>
        )}
      </div>
      {showLog && <History match={match} teams={teams} onClose={() => setShowLog(false)} />}
    </main>
  )
}

function Pips({ n, color, right = false }: { n: number; color: string; right?: boolean }) {
  return (
    <div className={`mt-[7px] flex gap-[4px] ${right ? 'justify-end' : ''}`} aria-label={`${n} am Leben`}>
      {[0, 1, 2, 3, 4].map((i) => (
        <span key={i} className="h-[5px] w-[15px] rounded-full" style={{ background: (right ? 4 - i : i) < n ? color : '#2A2A2E' }} />
      ))}
    </div>
  )
}

/** Kleiner Knopf auf der Karte */
function Karte({ children, onClick, an }: { children: React.ReactNode; onClick: () => void; an?: boolean }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={an}
      className={`h-11 min-w-11 rounded-[8px] border bg-[#0A0A0B]/80 px-3 text-[13px] font-bold ${an ? 'border-own text-own' : 'border-[#3A3A40]'}`}
    >
      {children}
    </button>
  )
}

function Cmd({ top, sub, onClick, on = false, off = false }: { top: string; sub: string; onClick: () => void; on?: boolean; off?: boolean }) {
  return (
    <button
      onClick={onClick}
      disabled={off}
      aria-pressed={on}
      className={`flex h-[58px] min-w-0 flex-col items-center justify-center rounded-[10px] border px-1 disabled:opacity-35 ${on ? 'border-[#FFC53D] bg-[#FFC53D] text-[#0A0A0B]' : 'border-line-strong bg-surface-2'}`}
    >
      <span className="text-[14px] leading-none font-bold">{top}</span>
      <span className={`mt-[4px] w-full truncate text-center text-[11px] leading-[13px] ${on ? 'opacity-70' : 'text-ink-3'}`}>{sub}</span>
    </button>
  )
}

function Small({ children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button {...rest} className="border-line-strong text-ink-2 h-11 rounded-[10px] border px-1 text-[13px] leading-tight font-semibold disabled:opacity-35">
      {children}
    </button>
  )
}

/** Alle bisherigen Runden zum Nachlesen */
function History({ match, teams, onClose }: { match: Match; teams: [Team, Team]; onClose: () => void }) {
  return (
    <div className="bg-bg fixed inset-0 z-30 mx-auto flex max-w-[430px] flex-col" style={{ paddingTop: 'max(env(safe-area-inset-top), 16px)' }}>
      <div className="flex items-center justify-between px-4">
        <h2 className="font-cond text-[30px] leading-none font-extrabold">Verlauf</h2>
        <button onClick={onClose} className="text-own h-11 px-2 text-[15px] font-semibold">
          Schließen
        </button>
      </div>
      <div className="flex-1 overflow-y-auto px-4 pb-8">
        {[...match.rounds].reverse().map((r) => {
          const d = describeRound(r, match.rounds, teams)
          return (
            <article key={r.number} className="border-line border-b py-3">
              {r.timeouts?.map((n, i) => (
                <div key={i} className={`mb-1 text-[13px] font-semibold ${n.team === 0 ? 'text-own' : 'text-enemy'}`}>
                  {n.text}
                </div>
              ))}
              <div className="flex justify-between gap-3 text-[14px]">
                <span className="text-ink-3 font-semibold tabular-nums">
                  Runde {r.number} · {r.score[0]}:{r.score[1]}
                </span>
                <span className={`font-bold ${r.winner === 0 ? 'text-good' : 'text-bad'}`}>{d.tag}</span>
              </div>
              <p className="text-ink-2 mt-1 text-[14px] leading-snug">{d.text}</p>
            </article>
          )
        })}
      </div>
    </div>
  )
}
