// Baut den Hafen in 3D: das Spielfeld aus der Simulation und rundherum ein ganzes Terminal als Kulisse.

import {
  AdditiveBlending,
  BoxGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  SRGBColorSpace,
  Scene,
  ShaderMaterial,
  Sprite,
  SpriteMaterial,
  Vector3,
  type Texture,
} from 'three'
import { HALLE, MAP_SIZE, OBSTACLES, OUTER, type Rect } from '../../sim/map'
import { createRng } from '../../sim/rng'
import { paintHarbour } from '../harbour'
import { Bau } from './bau'
import { WELT, type Lampe, type Licht } from './licht'

export const NEBEL = 0x0b1622
/** Höhe eines Containers, eine Figur ist etwa 13 hoch */
const CH = 16

/** Lampen auf dem Spielfeld, vorn die in der Halle */
const FELD: Lampe[] = [
  [428, 238, '#ffe2b0', 62, 0.7],
  [420, 322, '#ffe2b0', 66, 0.7],
  [388, 376, '#ffe2b0', 46, 0.6],
  [470, 356, '#ffe2b0', 56, 0.65],
  // Kaimauer und Platz A
  [44, 440, '#ffae55', 74, 0.75],
  [44, 310, '#ffae55', 74, 0.75],
  [44, 196, '#ffae55', 60, 0.7],
  [146, 46, '#ffc27a', 88, 0.8],
  [50, 62, '#ffae55', 60, 0.65],
  // Gasse und Querwege
  [175, 336, '#ffb45e', 68, 0.75],
  [175, 500, '#ffb45e', 70, 0.75],
  [203, 190, '#9fd0ff', 64, 0.6],
  [254, 340, '#ffc27a', 62, 0.65],
  [254, 470, '#ffc27a', 56, 0.65],
  // Mitte
  [346, 184, '#ffb45e', 74, 0.75],
  [306, 330, '#ffb45e', 74, 0.75],
  [346, 452, '#ffb45e', 74, 0.75],
  [330, 594, '#ffae55', 74, 0.7],
  [340, 46, '#9fd0ff', 74, 0.6],
  // Norden und Gleise
  [500, 46, '#ffc27a', 80, 0.7],
  [650, 60, '#cfe3ff', 90, 0.65],
  [536, 176, '#ffb45e', 74, 0.75],
  [510, 330, '#9fd0ff', 58, 0.6],
  [650, 320, '#ffb45e', 78, 0.75],
  [540, 420, '#ffc27a', 66, 0.7],
  // Süden und Platz B
  [650, 440, '#ffb45e', 70, 0.75],
  [648, 592, '#ffae55', 84, 0.75],
  [540, 592, '#ffc27a', 80, 0.75],
  [420, 594, '#9fd0ff', 70, 0.6],
  [476, 452, '#ffb45e', 60, 0.7],
  [90, 592, '#ffae55', 80, 0.7],
  [220, 594, '#ffb45e', 70, 0.7],
]
const istHalle = (x: number, z: number) => x > HALLE[0] && x < HALLE[0] + HALLE[2] && z > HALLE[1] && z < HALLE[1] + HALLE[3]

/** Dazu die Lampen im Terminal dahinter */
export const LAMPEN: Lampe[] = [
  ...FELD,
  ...[100, 260, 420, 580, 740].map((x): Lampe => [x, -28, '#ffb45e', 100, 0.6]),
  ...[90, 250, 410, 570].map((z): Lampe => [694, z, '#ffb45e', 90, 0.6]),
  ...[180, 420, 660].map((x): Lampe => [x, -155, '#cfe3ff', 115, 0.5]),
  ...[130, 330, 530].map((z): Lampe => [866, z, '#cfe3ff', 115, 0.5]),
  ...[60, 220, 380, 520].map((z): Lampe => [-58, z, '#cfe3ff', 70, 0.4]),
]

const FARBEN = [0xb4512f, 0x3f7d95, 0x6d8553, 0xc09a48, 0x4d5f9a, 0x94495c, 0x8d99a6, 0xd9d4c8, 0x2f6b5d]
const REEDER = ['NORDWAL', 'TIDELINE', 'KELLERKIND', 'HALVORA']

function leinwand(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')!]
}

/** Weicher runder Schein für Lampen, Rauch und Funken */
export function scheinTextur(stops: [number, string][], size = 128): Texture {
  const [c, g] = leinwand(size, size)
  const r = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  for (const [p, col] of stops) r.addColorStop(p, col)
  g.fillStyle = r
  g.fillRect(0, 0, size, size)
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  return t
}

/** Rauch aus vielen kleinen Ballen, damit er nicht wie ein glatter Fleck aussieht */
export function rauchTextur(): Texture {
  const [c, g] = leinwand(128, 128)
  for (let i = 0; i < 30; i++) {
    const a = i * 2.4
    const d = 4 + (i % 8) * 4.6
    const x = 64 + Math.cos(a) * d
    const y = 64 + Math.sin(a) * d
    const l = 205 + (i % 5) * 12
    const r = g.createRadialGradient(x, y, 0, x, y, 25)
    r.addColorStop(0, `rgba(${l},${l},${l},0.3)`)
    r.addColorStop(1, `rgba(${l},${l},${l},0)`)
    g.fillStyle = r
    g.fillRect(0, 0, 128, 128)
  }
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  return t
}

/** Eine Textur für alle Container: vier Seitenwände, Dach und Tür. Die Farbe kommt später dazu */
function containerTextur(): Texture {
  const [c, g] = leinwand(1024, 1024)
  const rng = createRng(77)
  const ripp = (x: number, y: number, w: number, h: number, step: number, tief: number) => {
    g.fillStyle = '#a6a6a6'
    g.fillRect(x, y, w, h)
    for (let k = 0; k < w; k += step) {
      const l = g.createLinearGradient(x + k, 0, x + k + step, 0)
      l.addColorStop(0, `rgba(0,0,0,${tief})`)
      l.addColorStop(0.3, 'rgba(0,0,0,0.05)')
      l.addColorStop(0.55, `rgba(255,255,255,${tief * 0.6})`)
      l.addColorStop(1, `rgba(0,0,0,${tief})`)
      g.fillStyle = l
      g.fillRect(x + k, y, step, h)
    }
  }
  const rost = (x: number, y: number, w: number, h: number, n: number) => {
    for (let i = 0; i < n; i++) {
      const px = x + rng.range(0, w)
      const len = rng.range(8, h * 0.4)
      g.fillStyle = `rgba(74,40,20,${rng.range(0.08, 0.35)})`
      g.fillRect(px, y + rng.range(0, h * 0.5), rng.range(1.5, 5), len)
    }
  }
  const rahmen = (x: number, y: number, w: number, h: number) => {
    g.strokeStyle = '#6c6c6c'
    g.lineWidth = 12
    g.strokeRect(x + 6, y + 6, w - 12, h - 12)
    g.fillStyle = '#3a3a3a'
    for (const [a, b] of [
      [0, 0],
      [w - 18, 0],
      [0, h - 14],
      [w - 18, h - 14],
    ])
      g.fillRect(x + a, y + b, 18, 14)
  }
  REEDER.forEach((name, i) => {
    const x = (i % 2) * 512
    const y = Math.floor(i / 2) * 256
    ripp(x, y, 512, 256, 20, 0.42)
    g.fillStyle = 'rgba(255,255,255,0.92)'
    g.font = '800 92px "Barlow Condensed"'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(name, x + 256, y + 124)
    g.font = '700 20px Barlow'
    g.fillText(`KK${rng.int(100, 999)} ${rng.int(100000, 999999)}`, x + 420, y + 40)
    rost(x, y, 512, 256, 24)
    rahmen(x, y, 512, 256)
  })
  ripp(0, 512, 512, 256, 26, 0.3)
  rost(0, 512, 512, 256, 34)
  rahmen(0, 512, 512, 256)
  ripp(512, 512, 256, 256, 64, 0.2)
  g.fillStyle = '#5a5a5a'
  for (const k of [40, 90, 166, 216]) g.fillRect(512 + k - 3, 524, 6, 232)
  g.fillRect(512 + 126, 520, 4, 240)
  rahmen(512, 512, 256, 256)
  // Weiß für Teile ohne Muster
  g.fillStyle = '#fff'
  g.fillRect(768, 512, 256, 256)
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** Einheitswürfel, dessen Seiten auf die passenden Felder der Textur zeigen */
function containerForm(variante: number): BoxGeometry {
  const g = new BoxGeometry(1, 1, 1)
  g.translate(0, 0.5, 0)
  const uv = g.attributes.uv
  const seite = [(variante % 2) * 0.5, 0.75 - Math.floor(variante / 2) * 0.25, 0.5, 0.25]
  const dach = [0, 0.25, 0.5, 0.25]
  const tuer = [0.5, 0.25, 0.25, 0.25]
  // Reihenfolge der Flächen: +x, -x, +y, -y, +z, -z
  ;[tuer, tuer, dach, dach, seite, seite].forEach(([u, v, w, h], i) => {
    for (let k = i * 4; k < i * 4 + 4; k++) uv.setXY(k, u + uv.getX(k) * w, v + uv.getY(k) * h)
  })
  return g
}

interface Kiste {
  x: number
  y: number
  z: number
  l: number
  b: number
  quer: boolean
  farbe: number
  v: number
}

export interface Welt {
  scene: Scene
  licht: Licht
  dispose(): void
}

export function baueWelt(licht: Licht): Welt {
  const scene = new Scene()
  scene.background = new Color(NEBEL)
  const rng = createRng(2203)
  const stahl = licht.patch(new MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.15 }))
  const leuchtend = new MeshBasicMaterial({ vertexColors: true, toneMapped: false })
  const bau = new Bau()
  const glut = new Bau()
  const kisten: Kiste[] = []
  const muell: { dispose(): void }[] = [stahl, leuchtend]

  // ---------- Himmel und Mond ----------
  scene.add(new HemisphereLight(0x9cc4ee, 0x2a2a30, 1.25))
  const mond = new DirectionalLight(0xd2e4ff, 3.1)
  mond.position.set(140, 495, 65)
  mond.target.position.set(350, 0, 320)
  mond.castShadow = true
  mond.shadow.mapSize.set(3072, 3072)
  Object.assign(mond.shadow.camera, { left: -480, right: 480, top: 480, bottom: -480, near: 20, far: 1300 })
  mond.shadow.bias = -0.0006
  mond.shadow.normalBias = 0.9
  scene.add(mond, mond.target)

  // ---------- Boden ----------
  const [ox, oy, ow, oh] = OUTER
  const px = 3072 / MAP_SIZE
  const bild = paintHarbour(px, true)
  const bodenTex = new CanvasTexture(bild)
  bodenTex.colorSpace = SRGBColorSpace
  bodenTex.anisotropy = 8
  const bodenGeo = new PlaneGeometry(ow, oh)
  const uv = bodenGeo.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (ox + uv.getX(i) * ow) / MAP_SIZE, 1 - (oy + (1 - uv.getY(i)) * oh) / MAP_SIZE)
  bodenGeo.rotateX(-Math.PI / 2)
  const bodenMat = licht.patch(new MeshStandardMaterial({ map: bodenTex, roughness: 0.82, metalness: 0.05 }))
  const boden = new Mesh(bodenGeo, bodenMat)
  boden.position.set(ox + ow / 2, 0, oy + oh / 2)
  boden.receiveShadow = true
  scene.add(boden)
  muell.push(bodenTex, bodenGeo, bodenMat)

  // Kaianlage rundherum, Wasser im Westen und Süden
  const asphalt = 0x3b3f47
  bau.bei(0, 0)
  bau.box(asphalt, 447, -14, -150, 906, 13.7, 390) // Norden
  bau.box(asphalt, 777, -14, 342, 246, 13.7, 594) // Osten
  bau.box(asphalt, 20, -14, 342, 52, 13.7, 594) // Westkai
  bau.box(asphalt, 350, -14, 617, 620, 13.7, 44) // Südkai
  bau.box(0x6d6f76, -5.5, -14, 342, 2, 15.4, 594)
  bau.box(0x6d6f76, 447, -14, 639, 906, 15.4, 2)
  for (let z = -290; z < 620; z += 60) for (const x of [672, 780, 870]) bau.box(0xb9b38f, x, -0.3, z, 1.4, 0.4, 30)
  // Grenze des Spielfelds: niedriger Zaun
  const zaun = (x1: number, z1: number, x2: number, z2: number) => {
    const n = Math.round(Math.hypot(x2 - x1, z2 - z1) / 15)
    for (let k = 0; k <= n; k++) bau.rohr(0x9aa3ad, x1 + ((x2 - x1) * k) / n, 0, z1 + ((z2 - z1) * k) / n, 0.5, 7, 5)
    for (const y of [3.4, 6.6]) bau.strebe(0x7d8791, [x1, y, z1], [x2, y, z2], 0.45)
  }
  zaun(ox - 2, oy - 2, ox + ow + 2, oy - 2)
  zaun(ox + ow + 2, oy - 2, ox + ow + 2, oy + oh + 2)
  zaun(ox - 2, oy + oh + 2, ox + ow + 2, oy + oh + 2)
  zaun(ox - 2, oy - 2, ox - 2, oy + oh + 2)
  // Poller am Kai
  for (let k = 0; k < 25; k++) bau.rohr(0x17181b, -1, -0.3, 45 + k * 24, 1.7, 4, 8)
  for (let k = 0; k < 36; k++) bau.rohr(0x17181b, 10 + k * 24, -0.3, 635, 1.7, 4, 8)

  // ---------- Deckung und Wände aus der Simulation ----------
  const block = ([bx, by, bw, bh]: Rect, lagen: () => number, y = 0) => {
    const wide = bw > bh
    const cols = Math.max(1, Math.round(bw / (wide ? 40 : 17)))
    const rows = Math.max(1, Math.round(bh / (wide ? 15 : 38)))
    const w = bw / cols
    const h = bh / rows
    for (let r = 0; r < rows; r++)
      for (let k = 0; k < cols; k++) {
        const n = lagen()
        for (let i = 0; i < n; i++)
          kisten.push({
            x: bx + (k + 0.5) * w + (i ? rng.range(-0.5, 0.5) : 0),
            y: y + i * CH,
            z: by + (r + 0.5) * h,
            l: (wide ? w : h) - 1,
            b: (wide ? h : w) - 1,
            quer: !wide,
            farbe: FARBEN[rng.int(0, FARBEN.length - 1)],
            v: rng.int(0, 3),
          })
      }
  }
  const WAND = 21
  for (const { rect, art } of OBSTACLES) {
    const [x, y, w, h] = rect
    const mx = x + w / 2
    const mz = y + h / 2
    bau.bei(mx, mz)
    if (art === 'container') block(rect, () => (rng.chance(0.42) ? 2 : 1))
    else if (art === 'hallenwand') {
      bau.box(0x7b7f86, 0, 0, 0, w, WAND, h)
      bau.box(0x54585f, 0, 0, 0, w + 0.7, 4, h + 0.7)
      bau.box(0xb9bec6, 0, WAND, 0, w + 0.9, 1.1, h + 0.9)
      const n = Math.floor(Math.max(w, h) / 5)
      for (let k = 0; k < n; k++) {
        const d = -Math.max(w, h) / 2 + (k + 0.5) * (Math.max(w, h) / n)
        if (w > h) bau.box(0x8f949c, d, 4, 0, 1.3, WAND - 4, h + 0.8)
        else bau.box(0x8f949c, 0, 4, d, w + 0.8, WAND - 4, 1.3)
      }
    } else if (art === 'regal') {
      for (const sx of [-1, -0.33, 0.33, 1]) for (const sz of [-1, 1]) bau.box(0x2f5f9e, sx * (w / 2 - 0.6), 0, sz * (h / 2 - 0.6), 1.1, 19, 1.1)
      for (const ly of [0.8, 7, 13]) {
        bau.box(0xe07a2a, 0, ly, -h / 2 + 0.5, w, 0.9, 0.8)
        bau.box(0xe07a2a, 0, ly, h / 2 - 0.5, w, 0.9, 0.8)
        for (let k = 0; k < Math.floor((w - 1.4) / 7.1); k++) {
          const hh = rng.range(3.4, 5)
          bau.box([0xa98455, 0xc29a63, 0x74889a, 0x8f6d42][rng.int(0, 3)], -w / 2 + 4.2 + k * 7.1, ly + 0.9, rng.range(-0.6, 0.6), 5.9, hh, h - 2.6)
        }
      }
    } else if (art === 'stapel' || art === 'kisten') {
      const lagen = art === 'stapel' ? 3 : 1
      const s = art === 'stapel' ? 6 : 7.2
      for (let i = 0; i < lagen; i++)
        for (let k = 0; k < 4; k++) {
          if (i === 2 && k === 1) continue
          const cx = (k % 2 ? 1 : -1) * (w / 4)
          const cz = (k > 1 ? 1 : -1) * (h / 4)
          bau.box([0x9a7444, 0x85623a, 0xa9814e][rng.int(0, 2)], cx, i * s, cz, w / 2 - 0.8, s - 0.5, h / 2 - 0.8)
          bau.box(0x5d4427, cx, i * s + s - 0.7, cz, w / 2 - 0.5, 0.6, 1)
          bau.box(0x5d4427, cx, i * s + 0.6, cz, w / 2 - 0.5, 0.8, h / 2 - 0.5)
        }
    } else if (art === 'beton') {
      const lang = Math.max(w, h)
      const tief = Math.min(w, h)
      bau.bei(mx, mz, w > h ? 0 : Math.PI / 2)
      bau.box(0xa3a6ac, 0, 0, 0, lang, 2, tief)
      bau.box(0xb2b5bb, 0, 2, 0, lang, 5, tief * 0.5)
      for (let k = 0; k < 4; k++) bau.box(k % 2 ? 0xf1ece2 : 0xe0561f, -lang / 2 + ((k + 0.5) * lang) / 4, 4, 0, lang / 4, 1.9, tief * 0.5 + 0.3)
    } else if (art === 'waggon') {
      // Güterwagen: Fahrgestell, Kasten mit Rippen, Schiebetür und Laufsteg
      const n = Math.max(1, Math.round(h / 42))
      for (let i = 0; i < n; i++) {
        const lang = h / n - 3
        const z0 = -h / 2 + (i + 0.5) * (h / n)
        const farbe = [0x7d3a2c, 0x4a5f4b, 0x5b6675][rng.int(0, 2)]
        bau.box(0x1d1f23, 0, 1.6, z0, w - 5, 2.4, lang)
        for (const q of [-0.34, 0.34]) for (const s of [-1, 1]) for (const d of [-3, 3]) bau.rohr(0x0f1012, s * (w / 2 - 4.5), 0.2, z0 + q * lang + d, 2.1, 1.6, 10, 0, Math.PI / 2)
        bau.box(farbe, 0, 4, z0, w - 1.5, 17, lang)
        for (let k = 0; k < 9; k++) bau.box(new Color(farbe).multiplyScalar(0.72).getHex(), 0, 4.4, z0 - lang / 2 + (k + 0.5) * (lang / 9), w - 0.6, 16, 0.9)
        bau.box(new Color(farbe).multiplyScalar(1.35).getHex(), 0, 5, z0, w - 0.2, 14, lang * 0.24)
        bau.box(0x8d949d, 0, 21, z0, w - 3, 1, lang - 1).box(0xb4bac2, 0, 22, z0, 4, 0.6, lang - 2)
      }
    } else if (art === 'buero') {
      // Hafenverwaltung: flacher Bau mit Fensterbändern und Technik auf dem Dach
      const H = 25
      bau.box(0x8a8f98, 0, 0, 0, w, H, h).box(0x4d525b, 0, 0, 0, w + 0.8, 3, h + 0.8)
      for (const y0 of [6, 15.5]) {
        bau.box(0x1b222c, 0, y0, 0, w + 0.5, 5.2, h - 6).box(0x1b222c, 0, y0, 0, w - 6, 5.2, h + 0.5)
        for (const s of [-1, 1]) {
          for (let k = 0; k < Math.floor((w - 10) / 9); k++)
            if (rng.chance(0.45)) glut.bei(mx, mz).box(rng.chance(0.7) ? 0xffd890 : 0xbfe0ff, -w / 2 + 9.5 + k * 9, y0 + 0.7, s * (h / 2 + 0.3), 6.4, 3.8, 0.4)
          for (let k = 0; k < Math.floor((h - 10) / 9); k++)
            if (rng.chance(0.45)) glut.bei(mx, mz).box(rng.chance(0.7) ? 0xffd890 : 0xbfe0ff, s * (w / 2 + 0.3), y0 + 0.7, -h / 2 + 9.5 + k * 9, 0.4, 3.8, 6.4)
        }
      }
      bau.box(0x5a5f68, 0, H, 0, w - 3, 0.6, h - 3)
      for (const s of [-1, 1]) bau.box(0xa9aeb7, 0, H, s * (h / 2 - 0.8), w, 2.4, 1.6).box(0xa9aeb7, s * (w / 2 - 0.8), H, 0, 1.6, 2.4, h)
      for (const [a, b] of [
        [-0.3, -0.22],
        [-0.3, 0.12],
        [0.02, -0.22],
      ]) {
        bau.box(0x9aa1ab, a * w, H, b * h, 17, 6, 13).rohr(0x2a2d33, a * w, H + 6, b * h, 4.6, 0.8, 12)
      }
      bau.box(0xc4c9d0, w * 0.27, H, h * 0.14, 26, 9, 24).rohr(0x7d848e, w * 0.3, H + 9, h * 0.14, 0.6, 26, 5)
      glut.bei(mx, mz).box(0xff4a3a, w * 0.3, H + 35, h * 0.14, 1.8, 1.8, 1.8)
      glut.box(0xff7a2a, 0, H - 2.6, h / 2 + 0.6, 40, 1.5, 0.5)
    } else {
      bau.box(0xe8a51d, 0, 2, h * 0.14, w * 0.74, 5, h * 0.52)
      bau.box(0x26262a, 0, 2, h * 0.38, w * 0.7, 6.5, h * 0.16)
      for (const [a, b] of [
        [-1, -0.05],
        [1, -0.05],
        [-1, 0.33],
        [1, 0.33],
      ])
        bau.rohr(0x111113, a * w * 0.38, 0.2, b * h, 2.3, 2, 10, 0, Math.PI / 2)
      for (const a of [-1, 1]) {
        bau.box(0x2b2b2f, a * w * 0.3, 7, 0, 0.7, 7, 0.7).box(0x2b2b2f, a * w * 0.3, 7, h * 0.3, 0.7, 7, 0.7)
        bau.box(0x6a6e76, a * w * 0.2, 0, -h * 0.16, 0.9, 13, 0.9)
        bau.box(0xa7adb6, a * w * 0.2, 0.6, -h * 0.34, 1.2, 0.5, h * 0.34)
      }
      bau.box(0xe8a51d, 0, 13.6, h * 0.15, w * 0.7, 0.8, h * 0.36)
      glut.bei(mx, mz).box(0xffb52e, 0, 14.4, h * 0.2, 1.2, 1.1, 1.2)
    }
  }

  // Halle: Stahlträger statt Dach, damit man hineinsieht
  {
    const [hx, hy, hw, hh] = HALLE
    bau.bei(0, 0)
    for (const z of [hy + 4, hy + 62, hy + 124, hy + hh - 4]) {
      bau.box(0x59616b, hx + hw / 2, WAND + 7, z, hw, 1.2, 1.2).box(0x59616b, hx + hw / 2, WAND + 1.4, z, hw, 1, 1)
      for (let k = 0; k < 8; k++) {
        const a = hx + (k * hw) / 8
        bau.strebe(0x59616b, [a, WAND + 1.8, z], [a + hw / 16, WAND + 7.4, z], 0.7)
        bau.strebe(0x59616b, [a + hw / 16, WAND + 7.4, z], [a + hw / 8, WAND + 1.8, z], 0.7)
      }
    }
    // Torrahmen mit Sturz
    for (const [x, z, w, d] of [
      [355.5, 320, 7, 36],
      [496.5, 320, 7, 36],
      [428, 217.5, 36, 7],
      [458, 396.5, 36, 7],
    ]) {
      bau.box(0xe3a92b, x, WAND - 4, z, w > d ? w : w + 1.4, 5, w > d ? d + 1.4 : d)
      glut.bei(0, 0).box(0xffd9a0, x, WAND + 1.4, z, w > d ? 8 : 1.4, 0.9, w > d ? 1.4 : 8)
    }
  }

  // Lampenmasten
  LAMPEN.forEach(([x, z, farbe], i) => {
    const drin = istHalle(x, z)
    if (x < -20) return
    const y = drin ? WAND : i < FELD.length ? 40 : 58
    if (!drin) {
      bau.bei(x, z).rohr(0x5a626c, 0, 0, 0, i < FELD.length ? 0.8 : 1.4, y, 6)
      bau.box(0x3c424b, 0, y, 0, 7, 1.4, 2.4)
    }
    glut.bei(x, z).box(new Color(farbe).getHex(), 0, y - 0.7, 0, drin ? 9 : 6, 0.7, drin ? 1.6 : 2)
  })

  // ---------- Kulisse: Terminal im Norden und Osten ----------
  for (let r = 0; r < 5; r++)
    for (let k = 0; k < 8; k++) {
      const x = 14 + k * 111
      const z = -58 - r * 58
      if (rng.chance(0.12)) continue
      block([x, z, 84, 30], () => rng.int(1, r ? 4 : 2), -0.3)
    }
  for (let r = 0; r < 9; r++)
    for (let k = 0; k < 4; k++) {
      if (rng.chance(0.1)) continue
      block([706 + k * 46 + (k > 1 ? 14 : 0), 32 + r * 62, 34, 42], () => rng.int(1, k > 1 ? 4 : 2), -0.3)
    }
  // Portalkräne über den Feldern
  for (const [x, z] of [
    [167, -103],
    [500, -161],
    [722, -103],
  ]) {
    bau.bei(x, z)
    for (const sx of [-52, 52]) for (const sz of [-9, 9]) bau.box(0xd8a02c, sx, 0, sz, 4, 78, 4)
    for (const sz of [-9, 9]) bau.box(0xd8a02c, 0, 78, sz, 112, 6, 4)
    bau.box(0x2b2f36, 14, 72, 0, 16, 9, 22)
    glut.bei(x, z).box(0xff4a3a, -52, 84, 0, 2, 2, 2).box(0xff4a3a, 52, 84, 0, 2, 2, 2)
  }
  // Lastwagen und Hafenfahrzeuge
  for (const [x, z, dreh, farbe] of [
    [90, 8, 0, 0xc9ced6],
    [330, 4, Math.PI, 0xb4512f],
    [560, 10, 0, 0x3f7d95],
    [682, 150, Math.PI / 2, 0x3f7d95],
    [682, 360, -Math.PI / 2, 0xc9ced6],
    [682, 520, Math.PI / 2, 0xb4512f],
    [170, 619, 0, 0xd8a02c],
    [470, 619, Math.PI, 0xc9ced6],
  ] as [number, number, number, number][]) {
    bau.bei(x, z, dreh)
    bau.box(farbe, -27, 2, 0, 9, 12, 12).box(0x14161a, -31, 8, 0, 1.6, 4, 10.4).box(0x26282d, 2, 2.6, 0, 48, 1.8, 11)
    for (const wx of [-27, -10, 14, 21]) for (const wz of [-5, 5]) bau.rohr(0x0e0e10, wx, 0.2, wz, 2.5, 2, 10, Math.PI / 2)
    kisten.push({ x: x + 4 * Math.cos(dreh), y: 4.4, z: z - 4 * Math.sin(dreh), l: 40, b: 14, quer: Math.abs(Math.sin(dreh)) > 0.5, farbe: FARBEN[rng.int(0, 8)], v: rng.int(0, 3) })
    glut.bei(x, z, dreh).box(0xfff0cc, -32, 4, -4, 0.8, 1.4, 2).box(0xfff0cc, -32, 4, 4, 0.8, 1.4, 2)
  }

  // Containerbrücken am Westkai
  for (const z of [110, 300, 490]) {
    const rot = z !== 300 ? 0xe2602a : 0x3a78b5
    bau.bei(12, z)
    for (const x of [-10, 19]) {
      for (const s of [-19, 19]) bau.box(rot, x, 0, s, 3.6, 92, 3.6)
      bau.box(rot, x, 24, 0, 3, 3.4, 38).box(rot, x, 86, 0, 3.4, 5, 42)
      bau.strebe(rot, [x, 27, -19], [x, 86, 19], 1.8)
    }
    for (const s of [-8, 8]) {
      bau.box(rot, -46, 90, s, 146, 5, 2.6)
      bau.strebe(rot, [4, 128, 0], [-104, 94, s], 1.3).strebe(rot, [4, 128, 0], [24, 94, s], 1.6)
    }
    for (let k = 0; k < 10; k++) bau.box(rot, -114 + k * 15, 91, 0, 1.6, 2, 16)
    bau.box(rot, 4, 92, 0, 4, 38, 4).box(0xd7dbe0, 16, 95, 0, 14, 10, 13).box(0x23262b, -56, 82, 0, 9, 9, 12)
    for (const s of [-4, 4]) bau.strebe(0x1a1b1e, [-56, 82, s], [-56, 58, s], 0.5)
    bau.box(0xe6b32f, -56, 55, 0, 14, 2.4, 34)
    glut.bei(12, z).box(0xff4a3a, 4, 130, 0, 2.4, 2.4, 2.4).box(0xff4a3a, -118, 96, 0, 2.4, 2.4, 2.4)
    for (let k = 0; k < 4; k++) glut.box(0xfff2d0, -100 + k * 26, 89, 0, 5, 0.9, 1.6)
  }

  // Frachtschiff am Kai
  {
    const [rumpf, deck] = [0x7a2a22, 0x5b626b]
    bau.bei(-46, 0)
    bau.box(0x15181d, 0, -14, 270, 66, 22, 620).box(rumpf, 0, -14, 270, 66.6, 7, 620).box(deck, 0, 8, 270, 64, 1, 616)
    bau.box(0x15181d, 0, -14, -52, 47, 24, 47, 0, Math.PI / 4)
    bau.box(0xd9dde2, 0, 8, 552, 58, 46, 24).box(0xe9ecf0, 0, 54, 550, 76, 9, 18).box(0xe2602a, 0, 54, 566, 14, 18, 12)
    glut.bei(-46, 0)
    for (let r = 0; r < 4; r++) for (let k = 0; k < 9; k++) if (rng.chance(0.62)) glut.box(0xffdf9e, -24 + k * 6, 15 + r * 9, 539.6, 2.6, 2.6, 0.4)
    glut.box(0x9fd8ff, 0, 57, 540.7, 66, 3, 0.4)
    for (let k = 0; k < 12; k++) if (k !== 2 && k !== 7) block([-78, -34 + k * 47, 64, 40], () => rng.int(1, 3), 9)
  }
  // Schlepper im Süden
  bau.bei(330, 686, 0.18).box(0x1f3a52, 0, -13, 0, 50, 9, 17).box(0xe9ecf0, -6, -4, 0, 19, 10, 11).box(0xe2602a, 6, -4, 0, 5, 15, 5)
  glut.bei(330, 686, 0.18).box(0xffe2a8, -6, 1, 5.7, 14, 2.4, 0.4).box(0x59ff8a, -22, -3, 0, 1.6, 1.6, 1.6)

  // ---------- Container als Instanzen ----------
  const cTex = containerTextur()
  const cMat = licht.patch(new MeshStandardMaterial({ map: cTex, roughness: 0.62, metalness: 0.25 }))
  muell.push(cTex, cMat)
  const m4 = new Matrix4()
  const col = new Color()
  for (let v = 0; v < 4; v++) {
    const teil = kisten.filter((k) => k.v === v)
    const geo = containerForm(v)
    const mesh = new InstancedMesh(geo, cMat, teil.length)
    teil.forEach((k, i) => {
      m4.compose(
        new Vector3(k.x, k.y, k.z),
        new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), k.quer ? Math.PI / 2 : 0),
        new Vector3(k.l, CH - 0.4, k.b),
      )
      mesh.setMatrixAt(i, m4)
      mesh.setColorAt(i, col.set(v === 2 ? 0xe2602a : k.farbe).multiplyScalar(rng.range(1.15, 1.5)))
    })
    mesh.castShadow = mesh.receiveShadow = true
    mesh.frustumCulled = false
    scene.add(mesh)
    muell.push(geo, mesh)
  }

  const stahlMesh = new Mesh(bau.fertig(), stahl)
  stahlMesh.castShadow = stahlMesh.receiveShadow = true
  const glutMesh = new Mesh(glut.fertig(), leuchtend)
  scene.add(stahlMesh, glutMesh)
  muell.push(stahlMesh.geometry, glutMesh.geometry)

  // ---------- Schein um die Lampen ----------
  const schein = scheinTextur([
    [0, 'rgba(255,255,255,0.9)'],
    [0.12, 'rgba(255,255,255,0.35)'],
    [0.45, 'rgba(255,255,255,0.07)'],
    [1, 'rgba(255,255,255,0)'],
  ])
  muell.push(schein)
  const lichter = new Group()
  LAMPEN.forEach(([x, z, farbe], i) => {
    if (x < -20) return
    const drin = istHalle(x, z)
    const mat = new SpriteMaterial({ map: schein, color: farbe, blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.75 })
    const s = new Sprite(mat)
    s.position.set(x, drin ? WAND : i < FELD.length ? 39 : 57, z)
    s.scale.setScalar(drin ? 26 : 42)
    lichter.add(s)
    muell.push(mat)
  })
  scene.add(lichter)

  // ---------- Wasser ----------
  const wasserMat = new ShaderMaterial({
    uniforms: { ...licht.uniforms, uNebel: { value: new Color(NEBEL) } },
    vertexShader: `varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
      varying vec3 vW;
      uniform float uZeit;
      uniform sampler2D uLampe;
      uniform vec3 uNebel;
      float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
      float welle(vec2 p) { return n(p * .045 + uZeit * vec2(.10, .16)) * .6 + n(p * .13 - uZeit * vec2(.22, .1)) * .3 + n(p * .37 + uZeit * .4) * .1; }
      void main() {
        vec2 p = vW.xz;
        float a = welle(p);
        vec3 nn = normalize(vec3((a - welle(p + vec2(1.5, 0.))) * 2.6, 1., (a - welle(p + vec2(0., 1.5))) * 2.6));
        vec3 v = normalize(cameraPosition - vW);
        float fr = pow(1. - max(0., dot(v, nn)), 3.);
        vec3 c = mix(vec3(.006, .022, .034), vec3(.07, .15, .21), fr + a * .22);
        vec3 l = normalize(vec3(-.45, .8, -.5));
        c += vec3(.6, .78, 1.) * pow(max(0., dot(reflect(-l, nn), v)), 90.) * .4;
        vec2 q = (p + nn.xz * 60. - vec2(${WELT.x}., ${WELT.z}.)) / ${WELT.size}.;
        c += texture2D(uLampe, clamp(q, 0., 1.)).rgb * (.1 + .5 * smoothstep(.45, .8, a));
        gl_FragColor = vec4(mix(c, uNebel * .7, smoothstep(700., 1500., distance(p, vec2(350., 320.)))), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const wasser = new Mesh(new PlaneGeometry(3600, 3600).rotateX(-Math.PI / 2), wasserMat)
  wasser.position.set(350, -9, 320)
  scene.add(wasser)
  muell.push(wasser.geometry, wasserMat)

  return {
    scene,
    licht,
    dispose() {
      for (const x of muell) x.dispose()
      mond.shadow.map?.dispose()
    },
  }
}

