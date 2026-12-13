/**
 * Messungen: Wie stark wirken Entscheidungen? Läuft nur mit MESSUNG=1, weil es dauert:
 *   MESSUNG=1 npx vitest run src/sim/messung.test.ts --disableConsoleIntercept
 * Ergebnisse stehen in docs/MESSUNG.md.
 */
import { describe, it } from 'vitest'
import { SLIDERS_DEFAULT, aiEinstudiert, aiPlanner, type OpponentMemory } from './ai'
import { DEFAULT_RULES, Match, mix, type MatchConfig, type Planner } from './match'
import { createRng } from './rng'
import { simulateRound } from './round'
import { finished, fixtures, matchSeed, memoryFor, newSeason, recordDay, teamById } from './season'
import { NORDWIND, makeTestTeam } from './teams'
import { analyzeTimeout } from './timeout'
import type { AttackTactic, BuyRules, RoundLog, SidePlan, Site, Target, TacticId, Team } from './types'

const ENV = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {}
const N_SEASONS = Number(ENV.SAISONS ?? 100)
const N_MATCHES = Number(ENV.MATCHES ?? 150)
const EINST: Record<TacticId, number> = {
  rush: 90,
  default: 75,
  split: 40,
  fake: 20,
  standard: 75,
  stack: 60,
}
const OPPS = ['kraken', 'ostwall', 'rotfuchs'] as const

const pct = (x: number) => `${Math.round(x * 100)} %`
const pp = (x: number) => `${x >= 0 ? '+' : ''}${Math.round(x * 100)}`
const out = (s = '') => console.log(s)
const row = (cells: (string | number)[]) => out(`| ${cells.join(' | ')} |`)
const head = (cells: string[]) => {
  row(cells)
  row(cells.map(() => '---'))
}

// ---------- Angriff und Verteidigung als Bausteine ----------
const ATTACKS: { key: string; tactic: AttackTactic; ziel: Target }[] = []
for (const tactic of ['rush', 'default', 'split', 'fake'] as const)
  for (const ziel of ['offen', 'A', 'B'] as const) ATTACKS.push({ key: `${tactic} ${ziel}`, tactic, ziel })
const attackPlan = (a: { tactic: AttackTactic; ziel: Target }): SidePlan => ({
  tactic: a.tactic,
  sliders: {
    ...SLIDERS_DEFAULT,
    ziel: a.ziel,
    tempo: a.tactic === 'rush' ? 2 : 1,
  },
})
const DEFENSES: { key: string; plan: SidePlan }[] = [
  { key: 'Standard', plan: { tactic: 'standard', sliders: SLIDERS_DEFAULT } },
  {
    key: 'Stack A',
    plan: { tactic: 'stack', sliders: { ...SLIDERS_DEFAULT, ziel: 'A' } },
  },
  {
    key: 'Stack B',
    plan: { tactic: 'stack', sliders: { ...SLIDERS_DEFAULT, ziel: 'B' } },
  },
  {
    key: 'Aggressiv',
    plan: {
      tactic: 'standard',
      sliders: { ...SLIDERS_DEFAULT, aggressivitaet: 2 },
    },
  },
]
const DEF_STD = DEFENSES[0].plan
const defenseKey = (p: SidePlan) =>
  p.tactic === 'stack'
    ? p.sliders.ziel === 'A'
      ? 'Stack A'
      : p.sliders.ziel === 'B'
        ? 'Stack B'
        : 'Standard'
    : p.sliders.aggressivitaet === 2
      ? 'Aggressiv'
      : 'Standard'
const attackKey = (p: SidePlan) => `${p.tactic} ${p.sliders.ziel}`

type Matrix = Record<string, Record<string, number>>

/** Siegquote der Angreifer pro Runde, gleich starke Teams, alle voll gekauft */
function measureMatrix(rounds: number, einst: (t: TacticId) => number): Matrix {
  const a = makeTestTeam('a', 10)
  const b = makeTestTeam('b', 10)
  const full = (t: Team) => Object.fromEntries(t.players.map((p) => [p.id, 'full'])) as Record<string, 'full'>
  const m: Matrix = {}
  for (const att of ATTACKS) {
    m[att.key] = {}
    for (const def of DEFENSES) {
      let w = 0
      for (let s = 1; s <= rounds; s++) {
        const res = simulateRound({
          rng: createRng(s),
          tIdx: 0,
          teams: [
            {
              team: a,
              plan: attackPlan(att),
              equip: full(a),
              form: {},
              einstudiert: einst(att.tactic),
            },
            {
              team: b,
              plan: def.plan,
              equip: full(b),
              form: {},
              einstudiert: einst(def.plan.tactic),
            },
          ],
        })
        if (res.winner === 0) w++
      }
      m[att.key][def.key] = w / rounds
    }
  }
  return m
}

// ---------- Planer ----------
const fixed =
  (a: SidePlan, d: SidePlan = DEF_STD): Planner =>
  (ctx) =>
    ctx.side === 'T' ? a : d
const randomMix: Planner = (ctx) => {
  if (ctx.side === 'CT') return DEFENSES[ctx.rng.int(0, 3)].plan
  const t = (['rush', 'default', 'split', 'fake'] as const)[ctx.rng.int(0, 3)]
  return attackPlan({ tactic: t, ziel: 'offen' })
}

/**
 * Wie ein Mensch: sieht nur, was im Spiel sichtbar ist (Stacks, Ziele und Taktik des Gegners, Ergebnisse,
 * Gegnerbericht), reagiert erst nach zwei Beobachtungen und lässt in 15 % der Runden alles beim Alten.
 */
function reactive(memory?: OpponentMemory, error = 0.15): Planner {
  // Nach zwei verlorenen Runden wechseln, aber nicht auf Rush: der ist gegen wache Verteidiger zu riskant
  const tactics: AttackTactic[] = ['default', 'split']
  let idx = 0
  let lastT: SidePlan | null = null
  let lastCT: SidePlan | null = null
  return (ctx) => {
    const me = ctx.self
    if (ctx.side === 'T') {
      if (lastT && ctx.rng.chance(error)) return lastT
      const mine = ctx.history.filter((h) => h.tIdx === me)
      const recent = mine.slice(-3)
      let ziel: Target = 'offen'
      // Vor dem Match: Der Gegnerbericht sagt, wo sie stapeln werden
      if (memory && mine.length < 3) {
        const total = memory.A + memory.B
        if (total >= 2 && Math.max(memory.A, memory.B) / total >= 0.6) ziel = memory.A >= memory.B ? 'B' : 'A'
      }
      // Teams bleiben bei ihrer Aufstellung: Hat der Gegner letzte Runde gestapelt, geht es auf den anderen Platz
      const lastStack = recent.slice(-1).flatMap((h) => h.events.filter((e) => e.type === 'stack' && e.team !== me)) as { site: Site }[]
      if (lastStack.length) ziel = lastStack[0].site === 'A' ? 'B' : 'A'
      const last2 = recent.slice(-2)
      if (!lastStack.length && last2.length === 2 && last2.every((h) => h.winner !== me)) idx = (idx + 1) % tactics.length
      lastT = attackPlan({ tactic: tactics[idx], ziel })
      return lastT
    }
    if (lastCT && ctx.rng.chance(error)) return lastCT
    const theirs = ctx.history.filter((h) => h.tIdx !== me).slice(-4)
    const rushes = theirs.slice(-2).filter((h) => h.events.some((e) => e.type === 'execute' && e.tactic === 'rush')).length
    let plan: SidePlan = DEF_STD
    // Zweimal hintereinander derselbe Platz: dort stapeln
    const l2 = theirs.slice(-2)
    if (l2.length === 2 && l2[0].tTarget === l2[1].tTarget)
      plan = {
        tactic: 'stack',
        sliders: { ...SLIDERS_DEFAULT, ziel: l2[1].tTarget },
      }
    if (rushes >= 2) plan = { ...plan, sliders: { ...plan.sliders, aggressivitaet: 2 } }
    lastCT = plan
    return plan
  }
}

/** Nutzt nur, was der Gegnerbericht über die Gewohnheiten sagt, und bleibt dabei. Keine Reaktion im Match. */
function prepared(oppId: string): Planner {
  const plans: Record<string, { t: SidePlan; ct: SidePlan }> = {
    rotfuchs: { t: attackPlan({ tactic: 'split', ziel: 'A' }), ct: { tactic: 'stack', sliders: { ...SLIDERS_DEFAULT, ziel: 'B' } } },
    ostwall: { t: attackPlan({ tactic: 'rush', ziel: 'B' }), ct: DEF_STD },
    kraken: { t: attackPlan({ tactic: 'default', ziel: 'offen' }), ct: DEF_STD },
  }
  const p = plans[oppId]
  return (ctx) => (ctx.side === 'T' ? p.t : p.ct)
}

/** Obergrenze: kennt den Plan des Gegners für diese Runde und wählt die beste Antwort laut Matrix */
function oracle(opp: Planner, seed: number, table: Matrix): Planner {
  return (ctx) => {
    const o = (1 - ctx.self) as 0 | 1
    const theirs = opp({
      ...ctx,
      self: o,
      side: ctx.side === 'T' ? 'CT' : 'T',
      rng: createRng(mix(seed, ctx.round * 31 + o)),
    })
    if (ctx.side === 'T') {
      const col = defenseKey(theirs)
      const best = ATTACKS.reduce((b, a) => (table[a.key][col] > table[b.key][col] ? a : b))
      return attackPlan(best)
    }
    const r = table[attackKey(theirs)] ?? table['default offen']
    return DEFENSES.reduce((b, d) => (r[d.key] < r[b.key] ? d : b)).plan
  }
}

// ---------- Matches und Saisons ----------
function config(seed: number, oppId: string, own: Planner, opp: Planner, rules: BuyRules = DEFAULT_RULES): MatchConfig {
  const o = teamById(oppId, NORDWIND)
  return {
    seed,
    teams: [NORDWIND, o],
    planners: [own, opp],
    buyRules: [rules, DEFAULT_RULES],
    einstudiert: [EINST, aiEinstudiert(o.style!)],
    autoTimeout: [false, true],
  }
}

interface Stats {
  matches: number
  wins: number
  draws: number
  rounds: number
  roundWins: number
  tRounds: number
  tWins: number
  ctRounds: number
  ctWins: number
  close: number
  comebacks: number
  comebackChances: number
  byOpp: Record<string, { m: number; w: number; d: number; r: number; rw: number }>
  krakenT: { r: number; w: number }[]
}
const emptyStats = (): Stats => ({
  matches: 0,
  wins: 0,
  draws: 0,
  rounds: 0,
  roundWins: 0,
  tRounds: 0,
  tWins: 0,
  ctRounds: 0,
  ctWins: 0,
  close: 0,
  comebacks: 0,
  comebackChances: 0,
  byOpp: Object.fromEntries(OPPS.map((o) => [o, { m: 0, w: 0, d: 0, r: 0, rw: 0 }])),
  krakenT: [0, 1, 2, 3].map(() => ({ r: 0, w: 0 })),
})

function addMatch(st: Stats, m: Match, oppId: string, krakenNo: number) {
  st.matches++
  if (m.winner === 0) st.wins++
  if (m.winner === null) st.draws++
  const [a, b] = m.score
  if (Math.min(a, b) >= 11) st.close++
  // Rückstand von 6 Runden oder mehr, zum Beispiel 3:9: wer dreht oder rettet noch ein Unentschieden?
  let sa = 0
  let sb = 0
  const behind = [false, false]
  for (const r of m.rounds) {
    if (r.winner === 0) sa++
    else sb++
    if (sb - sa >= 6) behind[0] = true
    if (sa - sb >= 6) behind[1] = true
    st.rounds++
    const won = r.winner === 0
    if (won) st.roundWins++
    if (r.tIdx === 0) {
      st.tRounds++
      if (won) st.tWins++
      if (oppId === 'kraken') {
        st.krakenT[krakenNo].r++
        if (won) st.krakenT[krakenNo].w++
      }
    } else {
      st.ctRounds++
      if (won) st.ctWins++
    }
  }
  for (const i of [0, 1] as const)
    if (behind[i]) {
      st.comebackChances++
      if (m.winner !== 1 - i) st.comebacks++
    }
  const o = st.byOpp[oppId]
  o.m++
  if (m.winner === 0) o.w++
  if (m.winner === null) o.d++
  o.r += m.rounds.length
  o.rw += m.rounds.filter((r) => r.winner === 0).length
}

type MakePlanner = (ctx: { memory: OpponentMemory; opp: Planner; seed: number; oppId: string }) => Planner

function runSeasons(make: MakePlanner): Stats {
  const st = emptyStats()
  for (let k = 1; k <= N_SEASONS; k++) {
    let s = newSeason(k)
    let krakenNo = 0
    while (!finished(s)) {
      const day = s.day + 1
      const oppId = fixtures(day)[0].away
      const o = teamById(oppId, NORDWIND)
      const memory = memoryFor(s, oppId)
      const opp = aiPlanner(o.style!, memory)
      const seed = matchSeed(s, day, 0)
      const m = new Match(config(seed, oppId, make({ memory, opp, seed, oppId }), opp)).playAll()
      addMatch(st, m, oppId, krakenNo)
      if (oppId === 'kraken') krakenNo++
      s = recordDay(s, NORDWIND, m)
    }
  }
  return st
}

/** Spielt ein Match bis vor Runde `upTo` (1-basiert) */
function replay(cfg: MatchConfig, upTo: number): Match {
  const m = new Match(cfg)
  while (m.nextRound < upTo && !m.finished) m.playRound()
  return m
}
const winsIn = (rs: RoundLog[], from: number, n: number) => rs.filter((r) => r.number >= from && r.number < from + n && r.winner === 0).length
const matchPoints = (m: Match) => (m.winner === 0 ? 1 : m.winner === null ? 0.5 : 0)

// ---------- Messungen ----------
const RUN = !!ENV.MESSUNG
/** Nur bestimmte Teile messen, etwa TEIL=2,3 */
const want = (n: number) => !ENV.TEIL || ENV.TEIL.split(',').includes(String(n))

describe.runIf(RUN)('Messung', () => {
  it('alles', () => {
    const t0 = Date.now()
    if (want(1)) {
      out('\n## 1. Taktik gegen Taktik (Siegquote der Angreifer pro Runde)\n')
      out('Gleich starke Teams (alle Werte 10), alle voll gekauft, alles zu 75 % einstudiert, 3.000 Runden pro Feld.\n')
      const pure = measureMatrix(3000, () => 75)
      head(['Angriff', ...DEFENSES.map((d) => d.key), 'Schnitt'])
      for (const a of ATTACKS) {
        const vals = DEFENSES.map((d) => pure[a.key][d.key])
        row([a.key, ...vals.map(pct), pct(vals.reduce((x, y) => x + y) / vals.length)])
      }
      out('\n**Angriff: Wie viel bringt der richtige Read gegen jede Verteidigung?** (Prozentpunkte pro Runde)\n')
      head(['Verteidigung', 'beste Antwort', 'Abstand zu „default offen“', 'Abstand zur zweitbesten'])
      for (const d of DEFENSES) {
        const sorted = ATTACKS.map((a) => ({
          k: a.key,
          v: pure[a.key][d.key],
        })).sort((x, y) => y.v - x.v)
        row([d.key, `${sorted[0].k} (${pct(sorted[0].v)})`, pp(sorted[0].v - pure['default offen'][d.key]), pp(sorted[0].v - sorted[1].v)])
      }
      out('\n**Verteidigung: Wie viel bringt der richtige Read gegen jeden Angriff?** (Prozentpunkte pro Runde, aus Sicht der Verteidiger)\n')
      head(['Angriff', 'beste Antwort', 'Abstand zu „Standard“', 'Abstand zur zweitbesten'])
      for (const a of ATTACKS) {
        const sorted = DEFENSES.map((d) => ({
          k: d.key,
          v: 1 - pure[a.key][d.key],
        })).sort((x, y) => y.v - x.v)
        row([a.key, `${sorted[0].k} (${pct(sorted[0].v)})`, pp(sorted[0].v - (1 - pure[a.key].Standard)), pp(sorted[0].v - sorted[1].v)])
      }
    }
    const def = fixed(attackPlan({ tactic: 'default', ziel: 'offen' }))
    const real = want(2) ? measureMatrix(1500, (t) => EINST[t]) : {}
    out(`\n_Dauer bis hier: ${Math.round((Date.now() - t0) / 1000)} s_`)

    if (want(2)) {
      out('\n## 2. Spielweisen über ganze Saisons\n')
      out(`${N_SEASONS} Saisons pro Spielweise, gleiche Seeds für alle Spielweisen.\n`)
      const ways: [string, MakePlanner][] = [
        ['Default offen, Standard (stur)', () => fixed(attackPlan({ tactic: 'default', ziel: 'offen' }))],
        ['Rush offen, Standard (stur)', () => fixed(attackPlan({ tactic: 'rush', ziel: 'offen' }))],
        ['Rush B, Standard (stur)', () => fixed(attackPlan({ tactic: 'rush', ziel: 'B' }))],
        ['Zufällig gemischt', () => randomMix],
        ['Vorbereitet (Gegnerbericht, stur)', ({ oppId }) => prepared(oppId)],
        ['Reagierend wie ein Mensch', ({ memory }) => reactive(memory)],
        ['Reagierend ohne Fehler', ({ memory }) => reactive(memory, 0)],
        ['Orakel (Obergrenze)', ({ opp, seed }) => oracle(opp, seed, real)],
      ]
      const results: [string, Stats][] = []
      for (const [name, make] of ways) results.push([name, runSeasons(make)])
      head(['Spielweise', 'Siege', 'Unentsch.', 'Runden', 'Angriff', 'Verteid.', 'Kraken', 'Ostwall', 'Rotfuchs'])
      for (const [name, s] of results) {
        const opp = (id: string) => pct(s.byOpp[id].w / s.byOpp[id].m)
        row([
          name,
          pct(s.wins / s.matches),
          pct(s.draws / s.matches),
          pct(s.roundWins / s.rounds),
          pct(s.tWins / s.tRounds),
          pct(s.ctWins / s.ctRounds),
          opp('kraken'),
          opp('ostwall'),
          opp('rotfuchs'),
        ])
      }
      out(`\nUnsicherheit bei ${N_SEASONS * 10} Matches: etwa ±${Math.round(100 / Math.sqrt(N_SEASONS * 10))} Prozentpunkte bei den Siegen (95 %).`)

      out('\n**Spannung** (aus Sicht aller Matches dieser Spielweise)\n')
      head(['Spielweise', 'eng (beide ≥ 11)', 'Rückstand von 6+ Runden', 'davon gedreht oder gerettet'])
      for (const [name, s] of results)
        row([name, pct(s.close / s.matches), pct(s.comebackChances / s.matches), s.comebackChances ? pct(s.comebacks / s.comebackChances) : '–'])

      out('\n**Gegner-Anpassung: Siegquote im Angriff gegen Kraken, 1. bis 4. Match der Saison**\n')
      head(['Spielweise', '1.', '2.', '3.', '4.'])
      for (const [name, s] of results) row([name, ...s.krakenT.map((k) => pct(k.w / k.r))])
      out(`\n_Dauer bis hier: ${Math.round((Date.now() - t0) / 1000)} s_`)
    }
    if (want(3)) {
      out('\n## 3. Timeout\n')
      out(
        `Erste Lage, in der Nordwind 4 Runden in Folge verloren hat. Gleiche Seeds, einmal ohne Timeout, einmal mit jedem Vorschlag. ${N_MATCHES} Matches pro Gegner, Nordwind spielt „Default offen“.\n`,
      )
      // Zwei Anlässe: nach 4 verlorenen Runden in Folge, und sobald ein Muster des Gegners sichtbar ist
      const half = (n: number) => (n <= 12 ? 0 : 1)
      const restFull = (rs: RoundLog[], at: number) => {
        const rest = rs.filter((r) => r.number >= at && half(r.number) === half(at) && r.buys[0] === 'full' && r.buys[1] === 'full')
        return [rest.filter((r) => r.winner === 0).length, rest.length]
      }
      type Agg = { n: number; next: number[]; fw: number[]; fn: number[]; pts: number[] }
      const tStats: Record<string, Agg> = {}
      const triggers: [string, (m: Match) => boolean][] = [
        ['nach Serie', (m) => m.streak(0) >= 4],
        [
          'bei Muster',
          (m) => {
            const k = analyzeTimeout(m, 0).kind
            return (k === 'stack' || k === 'sameSite') && m.nextRound % 12 >= 4
          },
        ],
      ]
      for (const [trig, when] of triggers)
        for (const oppId of OPPS)
          for (let seed = 1; seed <= N_MATCHES; seed++) {
            const o = teamById(oppId, NORDWIND)
            const cfg = config(seed * 7 + 1, oppId, def, aiPlanner(o.style!))
            const base = new Match(cfg)
            while (!base.finished && !when(base)) base.playRound()
            if (base.finished) continue
            const at = base.nextRound
            const sit = analyzeTimeout(base, 0)
            base.playAll()
            const runs = [base]
            for (const opt of sit.options) {
              const m = replay(cfg, at)
              m.takeTimeout(0, opt.effect, '')
              runs.push(m.playAll())
            }
            const k = `${trig}: ${sit.kind}${sit.kind === 'sameSite' ? ' (' + (sit.lage.split(' mit ')[1]?.split(' auf')[0] ?? '') + ')' : ''}`
            tStats[k] ??= { n: 0, next: runs.map(() => 0), fw: runs.map(() => 0), fn: runs.map(() => 0), pts: runs.map(() => 0) }
            const a = tStats[k]
            a.n++
            runs.forEach((m, i) => {
              a.next[i] += winsIn(m.rounds, at, 3) / 3
              const [w, n] = restFull(m.rounds, at)
              a.fw[i] += w
              a.fn[i] += n
              a.pts[i] += matchPoints(m)
            })
          }
      head(['Lage', 'Fälle', 'ohne Timeout', 'Vorschlag 1', 'Vorschlag 2', 'Vorschlag 3', 'Matchpunkte ohne → beste Wahl'])
      for (const [k, v] of Object.entries(tStats)) {
        const cells = v.next.map((x, i) => `${pct(x / v.n)} · ${v.fn[i] ? pct(v.fw[i] / v.fn[i]) : '–'}`)
        const pts = v.pts.map((x) => x / v.n)
        row([k, v.n, ...cells, ...Array(4 - cells.length).fill('–'), `${pct(pts[0])} → ${pct(Math.max(...pts.slice(1)))}`])
      }
      out(
        '\n(Erste Zahl: Rundenquote der nächsten 3 Runden. Zweite Zahl: Rest der Halbzeit, nur Runden, in denen beide Teams voll gekauft haben. Matchpunkte: Sieg 1, Unentschieden 0,5.)',
      )
    }
    if (want(4)) {
      out('\n## 4. Kaufentscheidung\n')
      out(
        `Erste Runde nach der Pistolrunde, in der Nordwind knapp bei Kasse ist. Einmal so, wie die Kaufregeln entscheiden, einmal erzwungen Eco, einmal erzwungen Force. ${N_MATCHES} Matches pro Gegner.\n`,
      )
      const buy: Record<string, { n: number; next: number[]; pts: number[] }> = {}
      for (const oppId of OPPS)
        for (let seed = 1; seed <= N_MATCHES; seed++) {
          const o = teamById(oppId, NORDWIND)
          const cfg = config(seed * 13 + 5, oppId, def, aiPlanner(o.style!))
          const base = new Match(cfg).playAll()
          const r = base.rounds.find((x) => x.number !== 1 && x.number !== 13 && (x.buys[0] === 'eco' || x.buys[0] === 'force'))
          if (!r) continue
          const res = [winsIn(base.rounds, r.number, 3) / 3]
          const pts = [matchPoints(base)]
          for (const force of ['eco', 'force'] as const) {
            const m = replay(cfg, r.number)
            m.takeTimeout(0, { buy: force }, '')
            m.playAll()
            res.push(winsIn(m.rounds, r.number, 3) / 3)
            pts.push(matchPoints(m))
          }
          const k = `Regel wählt ${r.buys[0]}`
          buy[k] ??= { n: 0, next: [0, 0, 0], pts: [0, 0, 0] }
          buy[k].n++
          res.forEach((v, i) => (buy[k].next[i] += v))
          pts.forEach((v, i) => (buy[k].pts[i] += v))
        }
      head(['Lage', 'Fälle', 'nach Regel', 'Eco erzwungen', 'Force erzwungen', 'Matchpunkte Regel / Eco / Force'])
      for (const [k, v] of Object.entries(buy)) row([k, v.n, ...v.next.map((x) => pct(x / v.n)), v.pts.map((x) => pct(x / v.n)).join(' / ')])
      out('\n**Kaufregeln über ganze Matches** (Matchpunkte gegen alle drei Gegner)\n')
      const variants: [string, BuyRules][] = [
        ['Standard (alle drei an außer AWP)', DEFAULT_RULES],
        ['nie unter 2.000 sparen', { ...DEFAULT_RULES, sparenUnter2000: false }],
        ['kein Force nach verlorener Pistole', { ...DEFAULT_RULES, forceNachPistole: false }],
        ['AWP nur bei Vollkauf', { ...DEFAULT_RULES, awpNurVoll: true }],
      ]
      head(['Kaufregeln', 'Matchpunkte'])
      for (const [name, rules] of variants) {
        let p = 0
        let n = 0
        for (const oppId of OPPS)
          for (let seed = 1; seed <= N_MATCHES; seed++) {
            const o = teamById(oppId, NORDWIND)
            p += matchPoints(new Match(config(seed * 17 + 3, oppId, def, aiPlanner(o.style!), rules)).playAll())
            n++
          }
        row([name, pct(p / n)])
      }
    }
    if (want(5)) {
      out('\n## 5. Was die Simulation an ehrlichen Ereignissen liefert\n')
      const m = new Match(config(42, 'kraken', def, aiPlanner('kraken'))).playAll()
      const types = new Map<string, number>()
      for (const r of m.rounds) for (const e of r.events) types.set(e.type, (types.get(e.type) ?? 0) + 1)
      out([...types.entries()].map(([k, v]) => `${k}: ${v}`).join(', '))
    }
    out(`\n_Gesamtdauer: ${Math.round((Date.now() - t0) / 1000)} s_`)
  }, 3_600_000)
})

// ---------- Zusatzmessungen (MESSUNG2=1) ----------
import { MAX_ROUNDS, WIN_ROUNDS } from './match'
import { SPEED_RATE, frameAt, paceAt, type Speed } from '../viewer/playback'
import type { Role } from './types'

/** Match-Siegchance bei fester Runden-Siegchance p (bis 13, höchstens 24 Runden, 12:12 unentschieden) */
function matchOdds(p: number): { win: number; draw: number } {
  let win = 0
  let draw = 0
  const go = (a: number, b: number, prob: number) => {
    if (a === WIN_ROUNDS) return void (win += prob)
    if (b === WIN_ROUNDS) return
    if (a + b === MAX_ROUNDS) return void (draw += prob)
    go(a + 1, b, prob * p)
    go(a, b + 1, prob * (1 - p))
  }
  go(0, 0, 1)
  return { win, draw }
}

/** So lange dauert ein Match auf dem iPhone, in Sekunden (wie die Schleife im Match-Bildschirm) */
function wallTime(m: Match, speed: Speed): number {
  const banner: Record<Speed, number> = { 1: 2, 2: 1.4, 5: 0.7 }
  let total = 0
  const dt = 1 / 60
  for (const r of m.rounds) {
    let t = 0
    while (t < r.duration + 0.8) {
      const pace = paceAt(r, t, frameAt(r, t), m.cfg.teams)
      t += dt * SPEED_RATE[speed] * pace.factor
      total += dt
    }
    total += banner[speed]
  }
  return total
}

describe.runIf(!!ENV.MESSUNG2)('Zusatzmessung', () => {
  it('Band, Dauer, Spieler-Passung, Abklingen', () => {
    out('\n## 6. Runde gegen Match: Was bedeutet ein Vorteil pro Runde fürs ganze Match?\n')
    head(['Runden-Siegchance', 'Match gewonnen', 'unentschieden', 'Matchpunkte'])
    for (const p of [0.42, 0.46, 0.5, 0.52, 0.54, 0.56, 0.58, 0.62]) {
      const o = matchOdds(p)
      row([pct(p), pct(o.win), pct(o.draw), pct(o.win + o.draw / 2)])
    }

    out('\n## 7. Wie lange dauert ein Match auf dem iPhone?\n')
    const def = fixed(attackPlan({ tactic: 'default', ziel: 'offen' }))
    const ms: Match[] = []
    for (let seed = 1; seed <= 60; seed++) ms.push(new Match(config(seed * 3 + 2, 'kraken', def, aiPlanner('kraken'))).playAll())
    const close = ms.filter((m) => Math.min(...m.score) >= 11)
    const clear = ms.filter((m) => Math.min(...m.score) <= 6)
    head(['Tempo', 'alle Kraken-Matches', 'enge (beide ≥ 11)', 'klare (Verlierer ≤ 6)'])
    const avg = (xs: Match[], s: Speed) => (xs.length ? `${Math.round(xs.reduce((a, m) => a + wallTime(m, s), 0) / xs.length)} s` : '–')
    for (const s of [1, 2, 5] as const) row([`x${s}${s === 2 ? ' (Start)' : ''}`, avg(ms, s), avg(close, s), avg(clear, s)])
    out(`\n(${ms.length} Matches, davon ${close.length} eng und ${clear.length} klar. Ohne Halbzeit-Pause und Timeouts.)`)

    out('\n## 8. Wirkt Spieler-Passung?\n')
    out(
      'Angreifer mit allen Werten 10, ein Spieler bekommt +3 auf alle Werte. Gegner: alle 10, Standard. Siegquote im Angriff pro Runde, 3.000 Runden pro Feld.\n',
    )
    const roles: Role[] = ['entry', 'awp', 'lurker', 'support', 'igl']
    const ROLE_DE: Record<Role, string> = {
      entry: 'Entry',
      awp: 'AWP',
      lurker: 'Lurker',
      support: 'Support',
      igl: 'Ingame-Leader',
    }
    const tactics = ['rush', 'default', 'split', 'fake'] as const
    const boosted = (role: Role | null): Team => {
      const t = makeTestTeam('a', 10)
      return {
        ...t,
        players: t.players.map((p) =>
          p.role === role
            ? {
                ...p,
                attrs: Object.fromEntries(Object.entries(p.attrs).map(([k, v]) => [k, v + 3])) as typeof p.attrs,
              }
            : p,
        ),
      }
    }
    const b = makeTestTeam('b', 10)
    const full = (t: Team) => Object.fromEntries(t.players.map((p) => [p.id, 'full'])) as Record<string, 'full'>
    const N = 3000
    const cell = (team: Team, tac: AttackTactic, def: SidePlan) => {
      let w = 0
      const firstDeath: Record<string, { n: number; w: number }> = {}
      for (let s = 1; s <= N; s++) {
        const res = simulateRound({
          rng: createRng(s),
          tIdx: 0,
          teams: [
            {
              team,
              plan: attackPlan({ tactic: tac, ziel: 'offen' }),
              equip: full(team),
              form: {},
              einstudiert: 75,
            },
            { team: b, plan: def, equip: full(b), form: {}, einstudiert: 75 },
          ],
        })
        if (res.winner === 0) w++
        const first = res.events.find((e) => e.type === 'kill')
        if (first && first.type === 'kill') {
          const victim = team.players.find((p) => p.id === first.victim)
          if (victim) {
            firstDeath[victim.role] ??= { n: 0, w: 0 }
            firstDeath[victim.role].n++
            if (res.winner === 0) firstDeath[victim.role].w++
          }
        }
      }
      return { rate: w / N, firstDeath }
    }
    const base: Record<string, number> = {}
    const baseDeath: Record<string, Record<string, { n: number; w: number }>> = {}
    for (const tac of tactics) {
      const c = cell(boosted(null), tac, DEF_STD)
      base[tac] = c.rate
      baseDeath[tac] = c.firstDeath
    }
    head(['+3 für', ...tactics.map((t) => `${t} (Basis ${pct(base[t])})`), 'Spanne'])
    for (const role of roles) {
      const gains = tactics.map((tac) => cell(boosted(role), tac, DEF_STD).rate - base[tac])
      row([ROLE_DE[role], ...gains.map(pp), pp(Math.max(...gains) - Math.min(...gains))])
    }
    out('\n(Gewinn in Prozentpunkten pro Runde. „Spanne“: wie stark der Nutzen des Spielers von der Taktik abhängt.)')

    out('\n**Wette auf eine Person: Siegquote im Angriff, wenn dieser Spieler als Erster stirbt** (Basis-Team, gegen Standard)\n')
    head(['stirbt zuerst', ...tactics])
    for (const role of roles)
      row([
        ROLE_DE[role],
        ...tactics.map((tac) => (baseDeath[tac][role]?.n ? `${pct(baseDeath[tac][role].w / baseDeath[tac][role].n)} (${baseDeath[tac][role].n})` : '–')),
      ])
    out('\n(Erster Tod im Team der Angreifer. In Klammern: wie oft das vorkam.)')

    out('\n## 9. Abklingen: Wie lange hält ein Vorteil, wenn der Gegner sich anpasst?\n')
    out(
      'Nordwind greift in der Angriffshälfte erst 6 Runden B an, dann entweder weiter B oder plötzlich A. Siegquote pro Runde der Hälfte, 300 Matches pro Gegner.\n',
    )
    for (const oppId of ['kraken', 'ostwall'] as const) {
      const curves: Record<string, { n: number; w: number }[]> = {}
      for (const mode of ['bleibt B', 'wechselt auf A']) {
        curves[mode] = Array.from({ length: 12 }, () => ({ n: 0, w: 0 }))
        const plan: Planner = (ctx) => {
          if (ctx.side === 'CT') return DEF_STD
          const rih = ctx.round > 12 ? ctx.round - 12 : ctx.round
          const site: Target = mode === 'wechselt auf A' && rih > 6 ? 'A' : 'B'
          return attackPlan({ tactic: 'default', ziel: site })
        }
        for (let seed = 1; seed <= 300; seed++) {
          const m = new Match(config(seed * 11 + 7, oppId, plan, aiPlanner(oppId))).playAll()
          for (const r of m.rounds)
            if (r.tIdx === 0) {
              const rih = (r.number > 12 ? r.number - 12 : r.number) - 1
              curves[mode][rih].n++
              if (r.winner === 0) curves[mode][rih].w++
            }
        }
      }
      out(`**${oppId === 'kraken' ? 'Kraken (passt sich schnell an)' : 'Ostwall (passt sich mittel an)'}**\n`)
      head(['Runde der Hälfte', ...Array.from({ length: 12 }, (_, i) => String(i + 1))])
      for (const [mode, c] of Object.entries(curves)) row([mode, ...c.map((x) => (x.n ? pct(x.w / x.n) : '–'))])
      out('')
    }
  }, 3_600_000)
})
