// Taktikvorschau: der echte Hafen, darauf Laufwege, Granaten und Blickfelder.
// Die Abläufe kommen aus der Trockenübung in der Simulation, hier wird nur gezeichnet.

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { FLASH_RADIUS, SMOKE_RADIUS, snapToFloor } from '../sim/command'
import { MAP_SIZE, NODES, OUTER, SITE_RADIUS } from '../sim/map'
import { defenseLayout, rehearse, type DryRun } from '../sim/rehearse'
import type { AttackSetup } from '../sim/setup'
import type { Site, Team } from '../sim/types'
import { paintHarbour } from '../viewer/harbour'
import { visionPoly } from '../viewer/vision'

const OWN = '#FF6B1A'
/** Ausschnitt: das Gelände mit etwas Kaimauer */
const VIEW = { x: 28, y: 28, w: 644, h: 584 }
/** Der Hafen ist groß: Figuren, Linien und Schrift wachsen mit, damit man sie auf dem Handy erkennt */
const S = 1.9
/** Spiel-Sekunden pro echter Sekunde */
const RATE = 9
const VIEW_LEN = 185
const HALF = 0.8

let picture: Promise<string> | null = null
/** Der gemalte Hafen, einmal erzeugt */
function harbourPicture(): Promise<string> {
  picture ??= document.fonts
    .load('800 27px "Barlow Condensed"')
    .catch(() => [])
    .then(() => paintHarbour(1.8).toDataURL('image/jpeg', 0.86))
  return picture
}

const points = (p: number[]) => {
  const out: string[] = []
  for (let i = 0; i < p.length; i += 2) out.push(`${p[i].toFixed(1)},${p[i + 1].toFixed(1)}`)
  return out.join(' ')
}

function Board({ children, label, onTap }: { children: ReactNode; label: string; onTap?: (x: number, y: number) => void }) {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    let on = true
    void harbourPicture().then((s) => on && setSrc(s))
    return () => {
      on = false
    }
  }, [])
  return (
    <svg
      viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`}
      className="block w-full bg-[#0a1a26]"
      role="img"
      aria-label={label}
      style={{ aspectRatio: `${VIEW.w} / ${VIEW.h}`, cursor: onTap ? 'crosshair' : undefined }}
      onClick={
        onTap &&
        ((e) => {
          const r = e.currentTarget.getBoundingClientRect()
          onTap(VIEW.x + ((e.clientX - r.left) / r.width) * VIEW.w, VIEW.y + ((e.clientY - r.top) / r.height) * VIEW.h)
        })
      }
    >
      {src && <image href={src} x="0" y="0" width={MAP_SIZE} height={MAP_SIZE} />}
      <rect x="0" y="0" width={MAP_SIZE} height={MAP_SIZE} fill="#060a16" opacity="0.4" />
      {children}
    </svg>
  )
}

function Token({ x, y, face, nick, dim = false, named = true }: { x: number; y: number; face: number; nick: string; dim?: boolean; named?: boolean }) {
  const [dx, dy] = [Math.cos(face) * 14, Math.sin(face) * 14]
  return (
    <g opacity={dim ? 0.45 : 1} transform={`translate(${x} ${y}) scale(${S})`}>
      <ellipse cx="1.6" cy="2.4" rx="8" ry="7.4" fill="#000" opacity="0.5" />
      <line x2={dx} y2={dy} stroke="#0A0A0B" strokeWidth="4.4" strokeLinecap="round" />
      <line x2={dx} y2={dy} stroke="#D8D8DE" strokeWidth="2" strokeLinecap="round" />
      <circle r="7.6" fill={OWN} stroke="#0A0A0B" strokeWidth="1.5" />
      <text y="3.3" textAnchor="middle" fontSize="9" fontWeight="800" fill="#0A0A0B">
        {nick[0].toUpperCase()}
      </text>
      {named && (
        <text y="17" textAnchor="middle" fontSize="8" fontWeight="700" fill="#fff" stroke="#0A0A0B" strokeWidth="2.6" paintOrder="stroke">
          {nick}
        </text>
      )}
    </g>
  )
}

function SiteRing({ id }: { id: Site }) {
  return <circle cx={NODES[id].x} cy={NODES[id].y} r={SITE_RADIUS} fill="rgba(255,107,26,0.12)" stroke={OWN} strokeWidth={1.8 * S} strokeDasharray="11 7" />
}

/** Zusammenfallende Figuren auseinanderschieben, damit man alle fünf sieht */
function spread(list: { x: number; y: number }[]): { x: number; y: number }[] {
  const p = list.map((q) => ({ ...q }))
  for (let pass = 0; pass < 6; pass++)
    for (let i = 0; i < p.length; i++)
      for (let j = i + 1; j < p.length; j++) {
        const dx = p[j].x - p[i].x || 0.01 * (j - i)
        const dy = p[j].y - p[i].y
        const d = Math.hypot(dx, dy) || 0.01
        if (d >= 19 * S) continue
        const k = (19 * S - d) / 2 / d
        p[i].x -= dx * k
        p[i].y -= dy * k
        p[j].x += dx * k
        p[j].y += dy * k
      }
  const [ox, oy, ow, oh] = OUTER
  const m = 8 * S
  return p.map((q) => ({ x: Math.max(ox + m, Math.min(ox + ow - m, q.x)), y: Math.max(oy + m, Math.min(oy + oh - m, q.y)) }))
}

/** Stand zur Zeit t, zwischen zwei Schritten weich */
function at(run: DryRun, t: number) {
  const i = Math.min(run.frames.length - 1, Math.floor(t * 2))
  const a = run.frames[i]
  const b = run.frames[Math.min(run.frames.length - 1, i + 1)]
  const k = Math.min(1, t * 2 - i)
  return a.p.map(([x, y, f], n) => {
    const [x2, y2, f2] = b.p[n]
    const df = Math.atan2(Math.sin(f2 - f), Math.cos(f2 - f))
    return { x: x + (x2 - x) * k, y: y + (y2 - y) * k, face: f + df * k }
  })
}

interface Props {
  setup: AttackSetup
  team: Team
  /** Mit Bedienung zum Setzen der Granaten */
  onSetup?: (s: AttackSetup) => void
}

export function AttackMap({ setup, team, onSetup }: Props) {
  const run = useMemo(() => rehearse(setup, team), [setup, team])
  const end = run.frames[run.frames.length - 1].t
  const [t, setT] = useState<number | null>(null)
  const [playing, setPlaying] = useState(false)
  const [who, setWho] = useState<number | null>(null)
  const [aim, setAim] = useState<'rauch' | 'blend' | null>(null)
  // Ohne Abspielen: kurz bevor es losgeht, beim Rush kurz nach dem Start
  const now = Math.min(end, t ?? Math.max(6, run.go))
  const clock = useRef(now)
  useEffect(() => {
    clock.current = now
  }, [now])

  useEffect(() => {
    if (!playing) return
    let raf = 0
    let last = performance.now()
    const loop = (ms: number) => {
      const next = clock.current + Math.min(0.1, (ms - last) / 1000) * RATE
      last = ms
      clock.current = next
      setT(Math.min(end, next))
      if (next >= end) setPlaying(false)
      else raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [playing, end])

  const pos = at(run, now)
  const shown = spread(pos)
  const phase = now >= run.plant ? 'Bombe liegt' : now >= run.go ? `Los auf ${run.target}` : now < 1 ? 'Start' : 'Aufstellen'
  const thrown = (kind: 'rauch' | 'blend') => run.nades.find((n) => n.kind === kind)
  const missing = (['rauch', 'blend'] as const).filter(
    (k) => setup[k] && !run.nades.some((n) => n.kind === k && Math.hypot(n.x - setup[k]!.x, n.y - setup[k]!.y) < 4),
  )

  return (
    <div className="border-line mt-4 overflow-hidden rounded-[14px] border bg-[#111113]">
      <div className="relative">
        <Board
          label={`Der Hafen mit den Laufwegen für ${setup.name}`}
          onTap={
            aim && onSetup
              ? (x, y) => {
                  onSetup({ ...setup, [aim]: snapToFloor(x, y) })
                  setAim(null)
                }
              : undefined
          }
        >
          <SiteRing id={run.target} />
          {/* Laufwege */}
          {team.players.map((p, i) => {
            const line = run.frames.map((f) => `${f.p[i][0].toFixed(1)},${f.p[i][1].toFixed(1)}`)
            const done = line.slice(0, Math.ceil(now * 2) + 1)
            const on = who === null || who === i
            return (
              <g key={p.id} opacity={on ? 1 : 0.15} fill="none" strokeLinejoin="round" strokeLinecap="round">
                <polyline points={line.join(' ')} stroke="#0A0A0B" strokeWidth={3.6 * S} opacity="0.45" />
                <polyline points={line.join(' ')} stroke="#fff" strokeWidth={1.4 * S} strokeDasharray="8 8" opacity="0.75" />
                <polyline points={done.join(' ')} stroke={OWN} strokeWidth={2.4 * S} />
              </g>
            )
          })}
          {/* Blickfelder */}
          {shown.map((_, i) =>
            who === null || who === i ? (
              <polygon
                key={i}
                points={points(visionPoly(pos[i].x, pos[i].y, pos[i].face, HALF, VIEW_LEN))}
                fill={who === i ? 'rgba(255,220,170,0.38)' : 'rgba(255,200,140,0.13)'}
              />
            ) : null,
          )}
          {/* Granaten */}
          {(['rauch', 'blend'] as const).map((kind) => {
            const n = thrown(kind)
            const p = n ?? setup[kind]
            if (!p) return null
            const live = !!n && now >= n.land
            const flying = !!n && now >= n.start && now < n.land
            const smoke = kind === 'rauch'
            const k = flying ? (now - n.start) / (n.land - n.start) : 0
            return (
              <g key={kind} pointerEvents="none">
                {smoke ? (
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={SMOKE_RADIUS}
                    fill="#c3cad6"
                    fillOpacity={live ? 0.75 : 0.16}
                    stroke="#e8ecf3"
                    strokeWidth={1.2 * S}
                    strokeDasharray={live ? undefined : '6 6'}
                  />
                ) : (
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={live && now < n.land + 3.5 ? FLASH_RADIUS * 0.6 : 11 * S}
                    fill="#fff6c8"
                    fillOpacity={live && now < n.land + 3.5 ? 0.45 : 0.2}
                    stroke="#fff2a8"
                    strokeWidth={1.2 * S}
                    strokeDasharray="6 6"
                  />
                )}
                <text
                  x={p.x}
                  y={p.y + 3 * S}
                  textAnchor="middle"
                  fontSize={8 * S}
                  fontWeight="800"
                  fill={smoke ? '#12151b' : '#fff2a8'}
                  stroke={smoke ? '#e8ecf3' : '#0A0A0B'}
                  strokeWidth={2 * S}
                  paintOrder="stroke"
                >
                  {smoke ? 'Rauch' : 'Blend'}
                </text>
                {flying && (
                  <circle
                    cx={n.from.x + (n.x - n.from.x) * k}
                    cy={n.from.y + (n.y - n.from.y) * k - Math.sin(k * Math.PI) * 26}
                    r={3 * S}
                    fill="#fff"
                    stroke="#0A0A0B"
                  />
                )}
              </g>
            )
          })}
          {shown.map((q, i) => (
            <Token
              key={i}
              x={q.x}
              y={q.y}
              face={pos[i].face}
              nick={team.players[i].nick}
              dim={who !== null && who !== i}
              // Im Pulk reichen die Buchstaben, sonst liegen die Namen übereinander
              named={who === i || (who === null && shown.every((o, k) => k === i || Math.abs(o.x - q.x) > 26 * S || o.y < q.y - 4 * S || o.y > q.y + 30 * S))}
            />
          ))}
        </Board>
        <div className="pointer-events-none absolute top-2 right-2 rounded-[6px] bg-[#0A0A0B]/80 px-2 py-1 text-[13px] font-bold">
          {aim ? `Tipp auf die Karte: Wohin mit ${aim === 'rauch' ? 'dem Rauch' : 'der Blend'}?` : phase}
        </div>
      </div>

      <div className="flex items-center gap-3 px-3 pt-3">
        <button
          onClick={() => {
            setAim(null)
            if (!playing && (t === null || now >= end)) {
              clock.current = 0
              setT(0)
            }
            setPlaying(!playing)
          }}
          className="bg-own h-11 flex-none rounded-[10px] px-4 text-[15px] font-bold text-[#0A0A0B]"
        >
          {playing ? 'Anhalten' : 'Trockenübung'}
        </button>
        <input
          type="range"
          min={0}
          max={end}
          step={0.5}
          value={now}
          onChange={(e) => {
            setPlaying(false)
            setT(Number(e.target.value))
          }}
          aria-label="Zeitpunkt in der Runde"
          className="h-11 min-w-0 flex-1 accent-[#FF6B1A]"
        />
        <span className="text-ink-2 w-[38px] text-right text-[13px] font-semibold tabular-nums">{Math.round(now)} s</span>
      </div>
      <div className="grid grid-cols-5 gap-1 px-3 pt-2 pb-3">
        {team.players.map((p, i) => (
          <button
            key={p.id}
            onClick={() => setWho(who === i ? null : i)}
            aria-pressed={who === i}
            className={`h-10 rounded-[9px] text-[13px] font-semibold ${who === i ? 'bg-ink text-bg' : 'border-line text-ink-2 border'}`}
          >
            {p.nick}
          </button>
        ))}
      </div>
      {onSetup && (
        <div className="border-line border-t px-3 py-3">
          <div className="grid grid-cols-2 gap-2">
            {(['rauch', 'blend'] as const).map((k) => (
              <button
                key={k}
                onClick={() => {
                  setPlaying(false)
                  setAim(aim === k ? null : k)
                }}
                aria-pressed={aim === k}
                className={`h-11 rounded-[10px] border text-[14px] font-semibold ${aim === k ? 'border-[#FFC53D] bg-[#FFC53D] text-[#0A0A0B]' : 'border-line-strong'}`}
              >
                {k === 'rauch' ? 'Rauch setzen' : 'Blend setzen'}
              </button>
            ))}
          </div>
          {missing.length > 0 && (
            <p className="mt-2 text-[13px] leading-snug text-[#FFB020]">
              {missing.map((k) => (k === 'rauch' ? 'Der Rauch' : 'Die Blend')).join(' und ')} liegt zu weit weg vom Ziel, da wirft sie keiner hin.
            </p>
          )}
          {(setup.rauch || setup.blend) && (
            <button
              onClick={() => onSetup({ ...setup, rauch: undefined, blend: undefined })}
              className="text-ink-2 mt-1 h-10 text-[13px] font-semibold underline"
            >
              Granaten wieder wie üblich
            </button>
          )}
          <p className="text-ink-3 mt-1 text-[13px] leading-snug">Rauch und Blend fliegen so in Runden, die du selbst führst.</p>
        </div>
      )}
    </div>
  )
}

/** Verteidigung: Wer steht wo und was sieht er? */
export function DefenseMap({ stack, open, aggressivitaet, team }: { stack: Site | null; open: boolean; aggressivitaet: number; team: Team }) {
  const men = defenseLayout(stack, aggressivitaet, team)
  return (
    <div className="border-line mt-2 overflow-hidden rounded-[14px] border bg-[#111113]">
      <Board label="Der Hafen mit den Plätzen deiner Verteidiger">
        {stack && <SiteRing id={stack} />}
        {men.map((m) => (
          <polygon key={m.nick} points={points(visionPoly(m.x, m.y, m.face, HALF, VIEW_LEN))} fill="rgba(255,200,140,0.22)" />
        ))}
        {men.map((m) => (
          <Token key={m.nick} {...m} />
        ))}
      </Board>
      <p className="text-ink-3 px-3 py-2 text-[13px] leading-snug">
        {open ? 'Beispiel mit Stack auf A. Bei „Offen“ wechselt der Platz von Runde zu Runde.' : 'Das Helle siehst du. Alles andere müssen deine Leute hören.'}
      </p>
    </div>
  )
}
