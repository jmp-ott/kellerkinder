// Kleine Geräusche aus dem Synthesizer, keine Dateien. Startet erst nach einem Fingertipp.

const KEY = 'kellerkinder.ton'
let ctx: AudioContext | null = null
let on = localStorage.getItem(KEY) !== 'aus'
let lastShot = 0

export const soundOn = () => on
export function setSound(v: boolean) {
  on = v
  localStorage.setItem(KEY, v ? 'an' : 'aus')
}

/** Muss in einem Fingertipp aufgerufen werden, sonst bleibt der Browser stumm */
export function wakeSound() {
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
  } catch {
    // Kein Ton möglich
  }
}

function noise(len: number, freq: number, gain: number, q = 0.8) {
  if (!ctx) return
  const n = Math.floor(ctx.sampleRate * len)
  const buf = ctx.createBuffer(1, n, ctx.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2.5
  const src = ctx.createBufferSource()
  src.buffer = buf
  const f = ctx.createBiquadFilter()
  f.type = 'bandpass'
  f.frequency.value = freq
  f.Q.value = q
  const g = ctx.createGain()
  g.gain.value = gain
  src.connect(f).connect(g).connect(ctx.destination)
  src.start()
}

function tone(from: number, to: number, len: number, gain: number, type: OscillatorType = 'sine', delay = 0) {
  if (!ctx) return
  const t = ctx.currentTime + delay
  const o = ctx.createOscillator()
  const g = ctx.createGain()
  o.type = type
  o.frequency.setValueAtTime(from, t)
  o.frequency.exponentialRampToValueAtTime(to, t + len)
  g.gain.setValueAtTime(gain, t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + len)
  o.connect(g).connect(ctx.destination)
  o.start(t)
  o.stop(t + len)
}

export type Cue = 'schuss' | 'kill' | 'verlust' | 'blend' | 'rauch' | 'bombe' | 'explosion' | 'befehl' | 'frage' | 'sieg' | 'niederlage'

export function play(cue: Cue) {
  if (!on || !ctx || ctx.state !== 'running') return
  switch (cue) {
    case 'schuss': {
      const now = performance.now()
      if (now - lastShot < 55) return
      lastShot = now
      noise(0.09, 900 + Math.random() * 700, 0.16)
      return
    }
    case 'kill':
      noise(0.16, 700, 0.35)
      tone(740, 1180, 0.11, 0.1, 'triangle', 0.05)
      return
    case 'verlust':
      noise(0.2, 420, 0.4)
      tone(260, 90, 0.3, 0.14, 'triangle', 0.03)
      return
    case 'blend':
      noise(0.3, 2600, 0.45, 0.5)
      tone(3200, 2900, 0.7, 0.03)
      return
    case 'rauch':
      noise(0.8, 1500, 0.12, 0.4)
      return
    case 'bombe':
      for (const d of [0, 0.16, 0.32]) tone(1320, 1300, 0.08, 0.09, 'square', d)
      return
    case 'explosion':
      noise(1.6, 130, 1.1, 0.4)
      tone(110, 28, 1.3, 0.5)
      return
    case 'befehl':
      tone(520, 780, 0.07, 0.06, 'triangle')
      return
    case 'frage':
      tone(660, 660, 0.08, 0.06, 'triangle')
      tone(880, 880, 0.1, 0.06, 'triangle', 0.1)
      return
    case 'sieg':
      ;[523, 659, 784].forEach((f, i) => tone(f, f, 0.22, 0.09, 'triangle', i * 0.1))
      return
    case 'niederlage':
      ;[392, 330, 262].forEach((f, i) => tone(f, f, 0.26, 0.08, 'triangle', i * 0.12))
  }
}
