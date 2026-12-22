// Eine Figur auf der Lagekarte: Körper, laufende Beine, Waffe und ein Umriss, der durch Wände scheint.

import {
  AdditiveBlending,
  CylinderGeometry,
  GreaterDepth,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  type BufferGeometry,
  type Scene,
  type Texture,
} from 'three'
import { Bau } from './bau'

export const FIGUR_HOEHE = 13

function koerper(eigen: boolean): BufferGeometry {
  const weste = eigen ? 0xff6b1a : 0x3d8fe8
  const hose = eigen ? 0x3a3027 : 0x2a3340
  const b = new Bau().bei(0, 0)
  b.box(hose, 0, 5, 0, 2.6, 1.4, 4)
  b.box(weste, 0, 6.2, 0, 2.8, 4, 4.4)
  b.box(0x1c1e22, 1.5, 6.8, 0, 0.5, 2.2, 3.4)
  b.box(0x22252b, -2, 6.6, 0, 1.4, 3.6, 3.2)
  b.form(new SphereGeometry(1.45, 10, 8), 0xd9a47e, 0.2, 11.4, 0)
  b.form(new SphereGeometry(1.75, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), weste, 0, 11.6, 0)
  b.box(0x0d0e10, 1.3, 11.1, 0, 0.6, 0.7, 2.2)
  // Arme an der Waffe
  b.strebe(weste, [0, 9.4, 2.4], [2.6, 7.8, 1.9], 1.2).strebe(weste, [2.6, 7.8, 1.9], [4.2, 8.2, 0.7], 1)
  b.strebe(weste, [0, 9.4, -2.4], [2, 7.7, -1.4], 1.2).strebe(weste, [2, 7.7, -1.4], [2.8, 8.1, 0.2], 1)
  return b.fertig()
}

function waffe(len: number): BufferGeometry {
  const b = new Bau().bei(0, 0)
  b.box(0x15161a, 2.4 + len * 0.3, 7.9, 0.5, len * 0.62, 1, 0.7)
  b.box(0x2c2e34, 2.4 + len * 0.75, 8.3, 0.5, len * 0.5, 0.45, 0.45)
  b.box(0x15161a, 3.4, 6.6, 0.5, 0.8, 1.6, 0.6)
  if (len > 8) b.box(0x15161a, 4.4, 9, 0.5, 2.6, 0.7, 0.7)
  return b.fertig()
}

export class Figuren {
  private bein: BufferGeometry[]
  private rumpf: [BufferGeometry, BufferGeometry]
  private waffen: BufferGeometry[]
  private mat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.7, transparent: true })
  // Reihenfolge: erst der Umriss hinter Wänden, dann der Körper, sonst leuchtet der Umriss durch die eigene Figur
  private rand: [MeshBasicMaterial, MeshBasicMaterial]
  private ringGeo = new CylinderGeometry(6.4, 6.4, 0.5, 28, 1, true)
  private scheinTex: Texture

  constructor(scheinTex: Texture) {
    this.scheinTex = scheinTex
    this.rumpf = [koerper(true), koerper(false)]
    this.waffen = [5.5, 8, 10.5].map(waffe)
    this.bein = [0x3a3027, 0x2a3340].map((f) => new Bau().bei(0, 0).box(f, 0, -5, 0, 1.7, 5, 1.6).box(0x101114, 0.4, -5.4, 0, 2.5, 1, 1.7).fertig())
    const x = (color: number) => new MeshBasicMaterial({ color, transparent: true, opacity: 0.4, depthFunc: GreaterDepth, depthWrite: false })
    this.rand = [x(0xff7a2a), x(0x5fb0ff)]
  }

  neu(scene: Scene, eigen: boolean): Figur {
    return new Figur(scene, eigen, this.rumpf[eigen ? 0 : 1], this.bein[eigen ? 0 : 1], this.waffen, this.mat, this.rand[eigen ? 0 : 1], this.ringGeo, this.scheinTex)
  }

  dispose() {
    for (const g of [...this.bein, ...this.rumpf, ...this.waffen, this.ringGeo]) g.dispose()
    for (const m of [this.mat, ...this.rand]) m.dispose()
  }
}

export class Figur {
  readonly gruppe = new Group()
  private innen = new Group()
  private beine: Mesh[] = []
  private waffe: Mesh
  private waffenX: Mesh
  private waffen: BufferGeometry[]
  private ring: Mesh<CylinderGeometry, MeshBasicMaterial>
  private schein: Sprite
  private schritt = 0
  private fall = 0
  private vor: [number, number] | null = null

  constructor(
    scene: Scene,
    eigen: boolean,
    rumpf: BufferGeometry,
    bein: BufferGeometry,
    waffen: BufferGeometry[],
    mat: MeshStandardMaterial,
    rand: MeshBasicMaterial,
    ringGeo: CylinderGeometry,
    scheinTex: Texture,
  ) {
    this.waffen = waffen
    const doppelt = (g: BufferGeometry) => {
      const m = new Mesh(g, mat)
      const r = new Mesh(g, rand)
      r.renderOrder = 1
      m.renderOrder = 2
      this.innen.add(m, r)
      return [m, r]
    }
    doppelt(rumpf)
    ;[this.waffe, this.waffenX] = doppelt(waffen[0])
    for (const s of [-1.1, 1.1])
      for (const m of doppelt(bein)) {
        m.position.set(0, 5.4, s)
        this.beine.push(m)
      }
    const farbe = eigen ? 0xff6b1a : 0x4da3ff
    this.ring = new Mesh(ringGeo, new MeshBasicMaterial({ color: farbe, transparent: true, opacity: 0.9, depthWrite: false, side: 2 }))
    this.ring.position.y = 0.5
    this.schein = new Sprite(new SpriteMaterial({ map: scheinTex, color: farbe, blending: AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.35 }))
    this.schein.position.y = 5
    this.schein.scale.setScalar(34)
    this.gruppe.add(this.innen, this.ring, this.schein)
    this.innen.scale.setScalar(FIGUR_HOEHE / 13)
    scene.add(this.gruppe)
  }

  setze(x: number, z: number, blick: number, dt: number, o: { lebt: boolean; waffe: 0 | 1 | 2; gewaehlt: boolean; blind: boolean; feuer: boolean }) {
    const weg = this.vor && dt > 0 ? Math.hypot(x - this.vor[0], z - this.vor[1]) : 0
    this.vor = [x, z]
    this.gruppe.position.set(x, 0, z)
    this.innen.rotation.y = -blick
    this.waffe.geometry = this.waffenX.geometry = this.waffen[o.waffe]
    this.fall = o.lebt ? 0 : Math.min(1, this.fall + dt * 3.4)
    this.innen.rotation.z = (this.fall * Math.PI) / 2.1
    this.innen.position.y = this.fall * 1.4
    this.ring.visible = this.schein.visible = o.lebt
    this.ring.material.color.set(o.blind ? 0xffffff : o.gewaehlt ? 0xffffff : this.schein.material.color)
    this.ring.scale.setScalar(o.gewaehlt ? 1.25 : 1)
    this.schein.material.opacity = o.gewaehlt ? 0.42 : 0.2
    this.schritt += weg * 0.42
    const a = Math.min(1, weg * 6) * 0.75
    this.beine.forEach((b, i) => {
      const ziel = o.lebt ? Math.sin(this.schritt + (i > 1 ? Math.PI : 0)) * a : 0
      b.rotation.z += (ziel - b.rotation.z) * 0.5
    })
    if (o.lebt) {
      this.innen.position.y = Math.abs(Math.sin(this.schritt)) * a * 0.7
      this.innen.position.x = o.feuer ? (Math.random() - 0.5) * 0.5 : 0
    }
  }

  dispose() {
    this.gruppe.removeFromParent()
    this.ring.material.dispose()
    this.schein.material.dispose()
  }
}
