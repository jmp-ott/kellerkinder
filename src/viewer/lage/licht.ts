// Das Licht der Lagekarte: Was das eigene Team sieht, ist hell und farbig, der Rest liegt kühl im Dunkeln.
// Jedes Material im Hafen bekommt diesen Zusatz, dadurch passt alles ohne teure Lichtquellen zusammen.

import { CanvasTexture, Color, NoColorSpace, SRGBColorSpace, Vector4, type Material, type Texture } from 'three'
import { MAP_SIZE, OUTER } from '../../sim/map'

/** Kurze Lichter: Mündungsfeuer, Blend, Explosion, Bombe */
const BLITZE = 6
/** Ausschnitt der Welt, für den die Lampen gemalt sind */
export const WELT = { x: -190, z: -330, size: 860 }

export type Lampe = [x: number, z: number, farbe: string, radius: number, kraft: number]

export interface Licht {
  uniforms: {
    uVis: { value: Texture }
    uLampe: { value: Texture }
    uZeit: { value: number }
    uScan: { value: number }
    uBlitz: { value: Vector4[] }
    uBlitzF: { value: Color[] }
  }
  vis: CanvasRenderingContext2D
  visTex: CanvasTexture
  patch<T extends Material>(m: T): T
  blitz(x: number, y: number, z: number, radius: number, farbe: number, kraft: number): void
  /** Vor jedem Bild aufrufen */
  leeren(): void
  dispose(): void
}

export const VIS_SIZE = 384

export function createLicht(lampen: Lampe[]): Licht {
  const vc = document.createElement('canvas')
  vc.width = vc.height = VIS_SIZE
  // Wird jedes zweite Bild zur Grafikkarte geschickt, deshalb im Hauptspeicher halten
  const vis = vc.getContext('2d', { willReadFrequently: true })!
  const visTex = new CanvasTexture(vc)
  visTex.colorSpace = NoColorSpace
  visTex.flipY = false
  visTex.generateMipmaps = false
  visTex.minFilter = visTex.magFilter

  const lc = document.createElement('canvas')
  lc.width = lc.height = 1024
  const l = lc.getContext('2d')!
  l.fillStyle = '#000'
  l.fillRect(0, 0, 1024, 1024)
  l.globalCompositeOperation = 'lighter'
  const k = 1024 / WELT.size
  for (const [x, z, farbe, radius, kraft] of lampen) {
    const px = (x - WELT.x) * k
    const pz = (z - WELT.z) * k
    const r = radius * k
    const g = l.createRadialGradient(px, pz, 0, px, pz, r)
    g.addColorStop(0, farbe)
    g.addColorStop(1, '#000')
    l.globalAlpha = kraft
    l.fillStyle = g
    l.fillRect(px - r, pz - r, r * 2, r * 2)
  }
  const lampTex = new CanvasTexture(lc)
  lampTex.colorSpace = SRGBColorSpace
  lampTex.flipY = false

  const uniforms: Licht['uniforms'] = {
    uVis: { value: visTex },
    uLampe: { value: lampTex },
    uZeit: { value: 0 },
    uScan: { value: -1 },
    uBlitz: { value: Array.from({ length: BLITZE }, () => new Vector4(0, 0, 0, 1)) },
    uBlitzF: { value: Array.from({ length: BLITZE }, () => new Color(0)) },
  }
  let n = 0

  const [ox, oy, ow, oh] = OUTER
  const f = (v: number) => v.toFixed(1)
  const kopf = `
    varying vec3 vKK;
    uniform sampler2D uVis, uLampe;
    uniform float uZeit, uScan;
    uniform vec4 uBlitz[${BLITZE}];
    uniform vec3 uBlitzF[${BLITZE}];
  `
  const koerper = `
    {
      vec2 m = vKK.xz / ${f(MAP_SIZE)};
      float e = 1.6 / ${f(MAP_SIZE)};
      vec3 s = (texture2D(uVis, m + vec2(e, 0.)).rgb + texture2D(uVis, m - vec2(e, 0.)).rgb
        + texture2D(uVis, m + vec2(0., e)).rgb + texture2D(uVis, m - vec2(0., e)).rgb) * .25;
      vec2 q = abs(vKK.xz - vec2(${f(ox + ow / 2)}, ${f(oy + oh / 2)})) - vec2(${f(ow / 2)}, ${f(oh / 2)});
      float aussen = smoothstep(0., 26., max(q.x, q.y));
      s *= 1. - step(8., max(q.x, q.y));
      float seh = smoothstep(.02, .75, s.r);
      vec3 c = outgoingLight;
      float hell = dot(c, vec3(.3, .55, .15));
      // Ungesehen: entsättigt und kühl. Gesehen: volle Farbe
      vec3 kalt = mix(vec3(hell), c, .5) * vec3(.40, .57, .86) * mix(1., .6, aussen);
      vec3 warm = c * vec3(1.95, 1.78, 1.52);
      vec3 lampe = texture2D(uLampe, (vKK.xz - vec2(${f(WELT.x)}, ${f(WELT.z)})) / ${f(WELT.size)}).rgb;
      lampe *= diffuseColor.rgb * smoothstep(75., 0., vKK.y);
      c = mix(kalt, warm, seh) + lampe * mix(1.7, 3.2, seh);
      c += diffuseColor.rgb * s.g * vec3(1., .38, .08) * .8;
      c += vec3(1., .42, .1) * smoothstep(.2, .5, s.g) * .22;
      c += vec3(.75, .85, 1.) * s.b * .16;
      for (int i = 0; i < ${BLITZE}; i++) {
        float d = distance(vKK, uBlitz[i].xyz) / uBlitz[i].w;
        float a = max(0., 1. - d);
        c += (diffuseColor.rgb + .04) * uBlitzF[i] * a * a;
      }
      // Planquadrate wie auf einer Lagekarte
      vec2 r = abs(fract((vKK.xz - vec2(${f(ox)}, ${f(oy)})) / 37.75 + .5) - .5) * 37.75;
      vec2 w = fwidth(vKK.xz) * .8;
      float g = max(1. - smoothstep(0., w.x + .01, r.x), 1. - smoothstep(0., w.y + .01, r.y));
      c += vec3(.25, .55, .8) * g * .045 * (1. - seh) * step(vKK.y, .6);
      // Abtaststrahl beim Aufbau des Lagebilds
      if (uScan >= 0.) {
        float d = distance(vKK.xz, vec2(${f(ox + ow / 2)}, ${f(oy + oh / 2)})) - uScan;
        c += vec3(.35, .75, 1.) * (smoothstep(5., 0., abs(d)) * .5 + smoothstep(-90., 0., d) * step(d, 0.) * .14);
        c *= mix(1., .45, smoothstep(0., 12., d));
      }
      outgoingLight = c;
    }
  `
  return {
    uniforms,
    vis,
    visTex,
    patch(m) {
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, uniforms)
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vKK;').replace(
          '#include <project_vertex>',
          `#include <project_vertex>
          vec4 kk = vec4(transformed, 1.);
          #ifdef USE_INSTANCING
            kk = instanceMatrix * kk;
          #endif
          vKK = (modelMatrix * kk).xyz;`,
        )
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', `#include <common>\n${kopf}`)
          .replace('#include <opaque_fragment>', `${koerper}\n#include <opaque_fragment>`)
      }
      m.customProgramCacheKey = () => 'lage'
      return m
    },
    blitz(x, y, z, radius, farbe, kraft) {
      if (n >= BLITZE || kraft <= 0) return
      uniforms.uBlitz.value[n].set(x, y, z, radius)
      uniforms.uBlitzF.value[n].set(farbe).multiplyScalar(kraft)
      n++
    },
    leeren() {
      n = 0
      for (const c of uniforms.uBlitzF.value) c.setRGB(0, 0, 0)
    },
    dispose() {
      visTex.dispose()
      lampTex.dispose()
    },
  }
}
