// Baukasten für die 3D-Karte: viele kleine Quader werden zu einem einzigen Netz verschmolzen, das spart Rechenzeit.

import { BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, Euler, Matrix4, Quaternion, Vector3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const c = new Color()

export class Bau {
  private teile: BufferGeometry[] = []
  private basis = new Matrix4()

  /** Alles Folgende steht relativ zu diesem Punkt, gedreht um die Hochachse */
  bei(x: number, z: number, dreh = 0, y = 0): this {
    this.basis.compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(0, dreh, 0)), new Vector3(1, 1, 1))
    return this
  }

  form(g: BufferGeometry, farbe: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): this {
    const geo = g.index ? g.toNonIndexed() : g
    geo.applyMatrix4(new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(rx, ry, rz)), new Vector3(1, 1, 1)))
    geo.applyMatrix4(this.basis)
    geo.deleteAttribute('uv')
    const n = geo.attributes.position.count
    const col = new Float32Array(n * 3)
    c.set(farbe)
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3)
    geo.setAttribute('color', new BufferAttribute(col, 3))
    this.teile.push(geo)
    return this
  }

  /** Quader: Mitte in x und z, y ist die Unterkante */
  box(farbe: number, x: number, y: number, z: number, w: number, h: number, d: number, rx = 0, ry = 0, rz = 0): this {
    return this.form(new BoxGeometry(w, h, d), farbe, x, y + h / 2, z, rx, ry, rz)
  }

  rohr(farbe: number, x: number, y: number, z: number, r: number, h: number, seiten = 8, rx = 0, rz = 0): this {
    return this.form(new CylinderGeometry(r, r, h, seiten), farbe, x, y + h / 2, z, rx, 0, rz)
  }

  /** Strebe zwischen zwei Punkten */
  strebe(farbe: number, a: [number, number, number], b: [number, number, number], dicke: number): this {
    const p = new Vector3(...a)
    const q = new Vector3(...b)
    const len = p.distanceTo(q)
    const g = new BoxGeometry(dicke, len, dicke)
    const dir = q.clone().sub(p).normalize()
    g.applyMatrix4(new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir)))
    const m = p.add(q).multiplyScalar(0.5)
    return this.form(g, farbe, m.x, m.y, m.z)
  }

  fertig(): BufferGeometry {
    const g = mergeGeometries(this.teile)!
    for (const t of this.teile) t.dispose()
    this.teile = []
    return g
  }
}
