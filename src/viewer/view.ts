// Was jede Ansicht einer geführten Runde können muss, egal ob 2D oder 3D.

import type { Point } from '../sim/round'
import type { ViewState } from './LiveView'

export type Cue = 'schuss' | 'kill' | 'verlust' | 'blend' | 'rauch' | 'bombe' | 'explosion'

/** Kamera der 3D-Karte. Alle Angaben in Bildpunkten */
export interface Kamera {
  schieben(dx: number, dy: number): void
  zoomen(faktor: number, x: number, y: number): void
  drehen(winkel: number): void
  neigen(dy: number): void
  ueberblick(): void
}

export interface RoundView {
  onCue: ((cue: Cue) => void) | null
  render(s: ViewState): void
  /** Welcher dieser Spieler liegt unter dem Finger? x und y von 0 bis 1 */
  pickAt(ids: string[], x: number, y: number): string | null
  /** Von der Stelle im Rahmen (0 bis 1) zum Punkt auf der Karte */
  toMap(x: number, y: number): Point
  /** So weit über dem Finger liegt das Ziel, damit man es sieht. In Karteneinheiten */
  readonly fingerAbstand: number
  readonly kamera: Kamera | null
  destroy(): void
}
