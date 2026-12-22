// Was die Karte einer geführten Runde können muss. Sie zeichnet nur.

import type { LiveControl } from '../sim/command'
import type { LiveRound, Point } from '../sim/round'

export type Cue = 'schuss' | 'kill' | 'verlust' | 'blend' | 'rauch' | 'bombe' | 'explosion'

/** Kamera der 3D-Karte. Alle Angaben in Bildpunkten */
export interface Kamera {
  schieben(dx: number, dy: number): void
  zoomen(faktor: number, x: number, y: number): void
  drehen(winkel: number): void
  neigen(dy: number): void
  ueberblick(): void
  /** Bleibt am eigenen Team, bis man die Karte selbst bewegt */
  folgen(an: boolean): void
  folgt(): boolean
  /** Holt diese Stelle ins Bild, falls sie draußen liegt */
  zeigen(p: Point): void
}

export interface ViewState {
  live: LiveRound
  control: LiveControl
  /** Positionen vor dem letzten Schritt */
  prev: Map<string, [number, number]>
  /** 0 bis 1 zwischen letztem und aktuellem Schritt */
  k: number
  /** Spielzeit, weich */
  t: number
  /** Echte Sekunden seit dem letzten Bild */
  dt: number
  selected: Set<string>
  drag: { ids: string[]; to: Point } | null
  aim: 'rauch' | 'blend' | null
  /** Runde vorbei: alle Gegner aufdecken */
  reveal: boolean
}

export interface RoundView {
  onCue: ((cue: Cue) => void) | null
  render(s: ViewState): void
  /** Welcher dieser Spieler liegt unter dem Finger? x und y von 0 bis 1 */
  pickAt(ids: string[], x: number, y: number): string | null
  /** Von der Stelle im Rahmen (0 bis 1) zum Punkt auf der Karte */
  toMap(x: number, y: number): Point
  readonly kamera: Kamera
  destroy(): void
}
