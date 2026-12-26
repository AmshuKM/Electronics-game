// Works out circuits that change: parts in, time is let pass, and out come voltages, currents and what happened on the way. It knows nothing about gadgets or drawing.
// Each step solves for the push at every join a moment later. Steps are short while something is happening fast, and long while nothing is.
import { LED_OHMS, LED_VOLTS, PACK_OHMS, WIRE_OHMS, type PostId } from './solve';

export type LivePart = { id: string; legs: PostId[] } & (
  | { kind: 'pack'; volts: number; most?: number } // legs: plus, minus
  | { kind: 'resistance'; ohms: number; most?: number } // most: the amps it can take for a hundredth of a second
  | { kind: 'led'; most?: number } | { kind: 'diode' } // current can only go from the first leg to the second
  | { kind: 'capacitor'; farads: number; leak?: number; plus?: true } // leak: ohms across it. plus: it's a kind that mustn't be backwards
  | { kind: 'transistor'; stuck?: true } // legs: load side, middle, the third
  | { kind: 'motor'; ohms: number; henries: number; push: number; inertia: number; drag: [number, number, number] } // push: volts for each radian a second. drag: steady, with speed, with speed squared
  | { kind: 'timer' | 'comparator' | 'op-amp' } // eight legs, in order
  | { kind: 'open' });
type Of<K extends LivePart['kind']> = Extract<LivePart, { kind: K }>;

export interface Reading {
  /** The push at one post, measured from another. Posts with no path between them read 0, as on a real meter. */
  volts(post: PostId, from?: PostId): number;
  /** Into the first leg, or out of a pack's plus side. With a leg, into that one. */
  amps(id: string, leg?: number): number;
  /** How fast a motor turns, in radians a second. */
  speed(id: string): number;
}
/** Blew: too much current for too long. Burst: a capacitor that was backwards. Over...: a transistor died, stuck on. High, low, started: a chip's output, or a chip waking up. Rose, fell: a watched line was crossed. */
export type Happening = { at: number; id: string; what: 'blew' | 'burst' | 'overvolts' | 'overheated' | 'high' | 'low' | 'started' | 'rose' | 'fell' };
export interface Line { id: string; post: PostId; from?: PostId; volts: number }

export interface Live {
  readonly seconds: number;
  readonly steps: number;
  /** As things are at this moment. It doesn't move afterwards. */
  readonly now: Reading; // its volts are what a meter that draws nothing would show. Where that isn't good enough, put a real one's 10 million ohms in the circuit
  /** True once the circuit couldn't be worked out. It stays quiet until it's changed. */
  readonly failed: boolean;
  /** Runs on, and says what happened on the way. each is told how long every step was. enough can stop it early. */
  go(seconds: number, each?: (passed: number) => void, enough?: () => boolean): Happening[];
  /** A part was moved, pressed or swapped. Those still on the same legs keep what they had. */
  change(parts: LivePart[]): void;
  watch(lines: Line[]): void;
  /** A quick way to read one pair of posts at every step. It doesn't check that there's a path between them. */
  probe(post: PostId, from: PostId): () => number;
  /** The same for the current through one part, its way in at the first leg. It has to be asked for again after a change. */
  through(id: string): () => number;
}

const LEAK = 1e-12; // a trickle from every join to ground, a thousand times smaller than room 1's, or it would show on the scale
const LED_SOFT = 0.001; // how round the corner at 2.9 V is. Room 1's is square
const GAIN = 200, BACKWARDS = 5, LOAD_OHMS = 0.7, MOST_VOLTS = 45, MOST_WATTS = 0.6, HEATING = 1, SPARK = 200; // SPARK: where a coil with nowhere to go jumps the gap
type Bend = readonly [knee: number, ohms: number, soft: number, still: number]; // still: what the round corner alone would pass with no push at all. It's taken off, or a part would make a push out of nothing
const bent = (knee: number, ohms: number, soft: number): Bend => [knee, ohms, soft, (soft / ohms) * Math.log1p(Math.exp(-knee / soft))];
const DIODE = bent(0.65, 0.5, 0.03), GATE = bent(0.8, 20, 0.026), INPUT = bent(0.65, 50, 0.03), LED = bent(LED_VOLTS, LED_OHMS, LED_SOFT), JUMP = bent(SPARK, 5, 0.05), GIVES = bent(MOST_VOLTS, 5, 0.05); // volts, ohms and roundness. JUMP: a spark. GIVES: a transistor with too many volts across it
const METER_TAKES = 2.5e-7; // amps. What a real meter takes when it reads half a battery
const LONG = 0.01, BURST = 1, BACK_VOLTS = 1; // how long too much lasts before something blows, and before a backwards capacitor bursts
const CAP_OHMS = 0.05, CHIP_FARADS = 1e-7, CHIP_OHMS = 1, GATE_FARADS = 1e-9;
const WAKES = 2, SLEEPS = 1.5, WAIT = 0.1, RESET = 1; // the timer's supply volts, seconds, and leg 4's volts
const THIRD = 1e5, HIGH_OHMS = 200, LOW_OHMS = 25, EMPTY_OHMS = 15, PULL_OHMS = 60, OP_OHMS = 100, OP_GAIN = 1e5, OP_LAG = OP_GAIN / (2 * Math.PI * 1e6), OP_SHY = 0.02;
const TAKES = { timer: 35000, comparator: 12000, 'op-amp': 45000 }, BLINK = 2e-6; // ohms across the battery, and a chip's shortest rest between flips
const FIRST = 1e-6, NEAR = 3e-3, TOL_VOLTS = 5e-4, TOL_CHIP = 0.02, TOL_AMPS = 1e-4, TOL_SPEED = 0.1; // the first step after a jump, how close to land on a chip's line, and the error allowed in a step

// Pulses that repeat: how long, or how many, between looks at how things are drifting, and the longest it goes without looking again. Then the slowest pulse worth it, and how far each kind of thing may drift meanwhile
const LOOK = 0.01, FEW = 8, MANY = 200, AGAIN = 0.5, SLOWEST = 0.02, SLIDE_VOLTS = 0.02, SLIDE_AMPS = 1e-3, SLIDE_SPEED = 0.5, SWINGS = 25; // and how many times that it swings within a pulse, if each pulse sets it afresh

// one rounded corner: no current below the knee, and a plain resistance above it
let bentAmps = 0, bentSlope = 0;
function bend(volts: number, knee: number, ohms: number, soft: number, still: number) {
  const x = (volts - knee) / soft;
  if (x < -45) { bentAmps = -still; bentSlope = 0; return; }
  if (x > 35) { bentAmps = (volts - knee) / ohms; bentSlope = 1 / ohms; return; }
  const e = Math.exp(x);
  bentAmps = (soft / ohms) * Math.log1p(e) - still;
  bentSlope = e / (1 + e) / ohms;
}

/** The moment one pulse ended and the next began, and what was stored then. */
interface Beat { at: number; y: Float64Array }
/** One pulse, written down step by step. count: how many steps. chips: what each chip did at the end of a step, if any did. */
interface Pulse { count: number; h: number[]; x: Float64Array[]; y: Float64Array[]; flow: Float64Array[]; chips: ({ at: Memory; is: Memory; id: string; what: 'high' | 'low' }[] | undefined)[]; rate: Float64Array; cycle: number; lasts: number }
/** What a chip remembers. One of these belongs to each chip for as long as it stays where it is. */
interface Memory { up: boolean; q: boolean; on: [boolean, boolean]; at: [number, number]; lost: number }
/** How long a part has had too much, or how hot it is. */
interface Strain { for: number; heat: number }
interface Cap { a: number; b: number; farads: number; ohms: number; leak: number; k: number; part: Of<'capacitor'> | null; fresh: boolean } // one with no part of its own is inside a chip or a transistor. fresh: it has only just come
interface Coil { a: number; b: number; k: number; part: Of<'motor'>; perAmp: number; besides: number } // what its wheel will be doing after this step, for each amp and besides
interface Corner { a: number; b: number; by: Bend }
/** Something with a limit: the fuse, a bulb or an LED. */
interface Limit { id: string; a: number; b: number; volts: number; ohms: number; led: boolean; most: number; strain: Strain }
interface Gate { load: number; inner: number; mid: number; third: number; part: Of<'transistor'>; strain: Strain }
interface Chip { legs: number[]; part: LivePart; slot: number; timer: boolean; m: Memory }
/** A circuit ready to be solved: joins numbered, with wires gone. */
type Made = ReturnType<typeof make>;

function make(parts: LivePart[], memoryOf: (p: LivePart) => Memory, strainOf: (p: LivePart) => Strain) {
  const up = new Map<PostId, PostId>(), find = (p: PostId): PostId => { let at = p, next; while ((next = up.get(at)) !== undefined) at = next; return at; };
  const isWire = (p: LivePart) => p.kind === 'resistance' && p.ohms <= WIRE_OHMS || (p.kind === 'transistor' && !!p.stuck);
  const wires = parts.filter(isWire).map(p => ({ id: p.id, a: p.legs[0]!, b: p.legs[p.kind === 'transistor' ? 2 : 1]! }));
  for (const { a, b } of wires) if (find(a) !== find(b)) up.set(find(a), find(b));
  const groundPost = (parts.find(p => p.kind === 'pack') ?? parts[0])?.legs.at(1) ?? '', ground = find(groundPost);
  const touching = new Map<PostId, number>();
  for (const p of parts) for (const leg of p.legs) touching.set(find(leg), (touching.get(find(leg)) ?? 0) + 1);
  const names = [...touching.keys()].filter(p => p !== ground).sort((a, b) => touching.get(a)! - touching.get(b)!), gates = parts.filter(p => p.kind === 'transistor' && !p.stuck) as Of<'transistor'>[]; // the joins with least on them come first, which keeps the sums short
  const n = names.length + gates.length, row = new Map(names.map((p, i) => [p, i])).set(ground, n), at = (p: PostId | undefined) => row.get(find(p ?? groundPost)) ?? -1;
  const caps: Cap[] = [], coils: Coil[] = [], corners: Corner[] = [], sides: Gate[] = [], chips: Chip[] = [], ops: Chip[] = [], limits: Limit[] = [], plain: { a: number; b: number; i: number }[] = [], keys: string[] = []; // keys: whose each stored number is
  const key = (name: string) => keys.push(name) - 1, corner = (a: number, b: number, by: Bend) => corners.push({ a, b, by });
  parts.forEach((p, i) => {
    const legs = p.legs.map(at), [a = n, b = n, c = n] = legs, on = p.legs.join();
    if (p.kind === 'pack' || (p.kind === 'resistance' && p.ohms > WIRE_OHMS)) plain.push({ a, b, i });
    if (p.kind === 'capacitor') caps.push({ a, b, farads: p.farads, ohms: CAP_OHMS, leak: p.leak ? 1 / p.leak : 0, k: key(`${p.id} ${on}`), part: p, fresh: false });
    else if (p.kind === 'led') corner(a, b, LED);
    else if (p.kind === 'diode') corner(a, b, DIODE);
    else if (p.kind === 'motor') { coils.push({ a, b, k: key(`${p.id} ${on}`), part: p, perAmp: 0, besides: 0 }); key(`${p.id} ${on} turning`); corner(a, b, JUMP); corner(b, a, JUMP); }
    else if (p.kind === 'transistor' && p.stuck) corner(b, c, GATE);
    else if (p.kind === 'transistor') sides.push({ load: a, inner: names.length + sides.length, mid: b, third: c, part: p, strain: strainOf(p) });
    else if (p.kind === 'timer' || p.kind === 'comparator' || p.kind === 'op-amp') {
      const [plus, minus] = [legs[7]!, legs[p.kind === 'timer' ? 0 : 3]!];
      if (plus !== minus) caps.push({ a: plus, b: minus, farads: CHIP_FARADS, ohms: CHIP_OHMS, leak: 0, k: key(`${p.id} ${on} power`), part: null, fresh: false });
      if (p.kind === 'timer') for (const leg of new Set([legs[1]!, legs[5]!])) corner(leg, plus, INPUT);
      (p.kind === 'op-amp' ? ops : chips).push({ legs, part: p, slot: 0, timer: p.kind === 'timer', m: memoryOf(p) });
    }
    if ('most' in p && p.most) limits.push({ id: p.id, a, b, volts: p.kind === 'pack' ? p.volts : 0, ohms: p.kind === 'pack' ? PACK_OHMS : p.kind === 'resistance' ? p.ohms : LED_OHMS, led: p.kind === 'led', most: p.most, strain: strainOf(p) });
  });
  for (const g of sides) { caps.push({ a: g.mid, b: g.third, farads: GATE_FARADS, ohms: 0, leak: 0, k: key(`${g.part.id} ${g.part.legs.join()} gate`), part: null, fresh: false }); corner(g.inner, g.third, GIVES); }
  for (const o of ops) { o.slot = key(`${o.part.id} ${o.part.legs.join()} one`); key(`${o.part.id} ${o.part.legs.join()} two`); }
  return { parts, byId: new Map(parts.map(p => [p.id, p])), wires, n, wide: n + 2, at, names, groundPost, caps, coils, corners, gates: sides, chips, ops, limits, plain, keys, posts: new Set(parts.flatMap(p => p.legs)) };
}

/** finer divides every error it allows. Without reuse, it works out every pulse, even ones that repeat. Tests use both. */
export function createLive(first: LivePart[], { finer = 1, reuse = true }: { finer?: number; reuse?: boolean } = {}): Live {
  let memory = new Map<string, Memory>(), strain = new Map<string, Strain>();
  const memoryOf = (p: LivePart) => { let m = memory.get(p.id); if (!m) memory.set(p.id, (m = { up: false, q: false, on: [false, false], at: [-1, -1], lost: -1 })); return m; }, strainOf = (p: LivePart) => { let s = strain.get(p.id); if (!s) strain.set(p.id, (s = { for: 0, heat: 0 })); return s; };
  let made = make([], memoryOf, strainOf), seconds = 0, steps = 0, failed = false;
  // pushes at every join: now, a step ago, the last guess, and the step being tried. Then what's stored: now, one and two steps ago, and in the step being tried. The spare place at the end of each push list is the ground
  let x = new Float64Array(1), older = x, was = x, tried = x, y = new Float64Array(0), y1 = y, y2 = y, next = y, flow = y, nextFlow = y;
  let fixed = new Float64Array(0), based = fixed, sums = fixed; // the equations: what never changes, what's the same all step, and with the bent parts as well
  let bentI = new Float64Array(0), bentG = bentI, bentV = bentI, modes = new Int8Array(0); // each corner's and gate's current, slope and volts where it was last looked at
  let step = FIRST, before = 0, before2 = 0, age = 0; // the step to try, the last two taken, and how many since a jump
  let lines: (Line & { a: number; b: number; above: boolean })[] = [], news: Happening[] = [];

  let high = y, low = y; // how far each stored thing has swung in this pulse
  let beat: { whose: string; last: Beat; from: Beat; count: number; trend: { rate: Float64Array; cycle: number } | null } | null = null, taking: Pulse | null = null, loop: (Pulse & { i: number; into: number; since: number }) | null = null;

  // ---- the equations: one row for each join, saying that what flows out of it adds up to nothing
  function join(m: Float64Array, a: number, b: number, g: number) { const w = made.wide; m[a * w + a]! += g; m[b * w + b]! += g; m[a * w + b]! -= g; m[b * w + a]! -= g; }
  function push(m: Float64Array, a: number, b: number, amps: number) { const w = made.wide; m[a * w + w - 1]! -= amps; m[b * w + w - 1]! += amps; }
  /** Amps from a to b for each volt between c and d. */
  function steer(m: Float64Array, a: number, b: number, c: number, d: number, g: number) { const w = made.wide; m[a * w + c]! += g; m[a * w + d]! -= g; m[b * w + c]! -= g; m[b * w + d]! += g; }

  /** Everything that only changes when a part or a chip's output does. */
  function fix() {
    fixed.fill(0);
    for (let i = 0; i < made.n; i++) fixed[i * made.wide + i] = LEAK;
    for (const { a, b, i } of made.plain) {
      const p = made.parts[i]!;
      if (p.kind === 'pack') { join(fixed, a, b, 1 / PACK_OHMS); push(fixed, a, b, -p.volts / PACK_OHMS); }
      else if (p.kind === 'resistance') join(fixed, a, b, 1 / p.ohms);
    }
    for (const g of made.gates) join(fixed, g.load, g.inner, 1 / LOAD_OHMS);
    for (const { legs, part, m } of [...made.chips, ...made.ops]) for (const [a, b, g] of within(legs, part, m)) join(fixed, a, b, g);
  }

  /** The plain resistances inside a chip, for the way its outputs are now. */
  function within(l: number[], part: LivePart, m: Memory): [a: number, b: number, g: number][] {
    const plus = l[7]!, minus = l[part.kind === 'timer' ? 0 : 3]!, takes: [number, number, number] = [plus, minus, 1 / TAKES[part.kind as keyof typeof TAKES]];
    if (part.kind === 'timer') return [takes, [plus, l[4]!, 1 / THIRD], [l[4]!, minus, 0.5 / THIRD], ...(!m.up ? [[l[2]!, minus, 1 / THIRD]] : m.q ? [[plus, l[2]!, 1 / HIGH_OHMS]] : [[l[2]!, minus, 1 / LOW_OHMS], [l[6]!, minus, 1 / EMPTY_OHMS]]) as [number, number, number][]];
    return part.kind === 'comparator' ? [takes, ...[0, 6].filter((_, half) => m.on[half as 0 | 1]).map((leg): [number, number, number] => [l[leg]!, minus, 1 / PULL_OHMS])] : [takes];
  }

  /** Looks at every bent part where the pushes are v. True if each is where its straight line said it would be, so there's nothing left to correct. */
  function look(v: Float64Array): boolean {
    let ok = true, j = 0;
    for (const { a, b, by } of made.corners) if (!lookAt(j++, v[a]! - v[b]!, by)) ok = false;
    for (const { inner, mid, third } of made.gates) {
      if (!lookAt(j++, v[mid]! - v[third]!, GATE)) ok = false;
      if (!lookAt(j++, v[mid]! - v[inner]!, GATE)) ok = false;
    }
    return ok;
  }
  function lookAt(j: number, volts: number, [knee, ohms, soft, still]: Bend): boolean {
    const said = bentI[j]! + bentG[j]! * (volts - bentV[j]!);
    bend(volts, knee, ohms, soft, still);
    const ok = Math.abs(bentAmps - said) <= 1e-3 * Math.abs(bentAmps) + 1e-14;
    // when it's wrong but has been told a current it could carry, the next guess is the volts that carry it. Creeping there by volts could take dozens of passes
    if (!ok && said > 1e-15) { const all = (said + still) * ohms, part = -Math.expm1(-all / soft); bentI[j] = said; bentG[j] = part / ohms; bentV[j] = knee + all + soft * Math.log(part); return false; }
    bentI[j] = bentAmps; bentG[j] = bentSlope; bentV[j] = volts;
    return ok;
  }

  // ---- one step
  let c0 = 0, h1 = 0, h2 = 0; // how fast something stored is changing: c0 x (what it will be) + h1 x (what it is) + h2 x (what it was)
  let one = 0; // the same for the small stores inside chips and transistors, which only ever look one step back. Nobody checks their error, and looking two back can overshoot after a jump
  const rest = (k: number) => h1 * y[k]! + h2 * y1[k]!;
  function pace(h: number) {
    one = 1 / h;
    if (age < 2) { c0 = 1 / h; h1 = -1 / h; h2 = 0; return; }
    const r = h / before;
    c0 = (1 + 2 * r) / (1 + r) / h; h1 = -(1 + r) / h; h2 = (r * r) / (1 + r) / h;
  }
  function wheel(coil: Coil) {
    const { k, part: { push, inertia, drag } } = coil, w = y[k + 1]!, pull = push * y[k]!;
    if (!w && Math.abs(pull) <= drag[0]) { coil.perAmp = coil.besides = 0; return; } // standing still, and not pushed hard enough to start
    const under = inertia * c0 + drag[1] + drag[2] * Math.abs(w);
    coil.perAmp = push / under; coil.besides = (-drag[0] * (Math.sign(w) || Math.sign(pull)) - inertia * rest(k + 1)) / under;
  }
  /** Solves for the pushes one step on, into tried. With no step, it's the moment just after a change: whatever is stored holds still. */
  function solve(still: boolean): boolean {
    based.set(fixed);
    for (const { a, b, farads, ohms, leak, k, fresh, part } of made.caps) {
      // at the very start transistors are still off. Later on, one that's put in has settled before anyone could look
      if (still) { if (!ohms && !steps) join(based, a, b, 1 / CAP_OHMS); else if (ohms && !fresh) { join(based, a, b, 1 / ohms); push(based, a, b, -y[k]! / ohms); } }
      else { const g = farads * (part ? c0 : one), i = farads * (part ? rest(k) : -one * y[k]!), under = 1 + g * ohms; join(based, a, b, g / under); push(based, a, b, i / under); }
      if (leak) join(based, a, b, leak);
    }
    for (const coil of made.coils) {
      const { a, b, k, part: { ohms, henries, push: turns } } = coil;
      if (still) { push(based, a, b, y[k]!); continue; }
      wheel(coil);
      const z = ohms + henries * c0 + turns * coil.perAmp;
      join(based, a, b, 1 / z); push(based, a, b, -(henries * rest(k) + turns * coil.besides) / z);
    }
    const n = made.n, w = made.wide;
    for (let pass = 0; pass < 60; pass++) {
      sums.set(based);
      let j = 0;
      for (const { a, b } of made.corners) { if (bentI[j] || bentG[j]) { join(sums, a, b, bentG[j]!); push(sums, a, b, bentI[j]! - bentG[j]! * bentV[j]!); } j++; }
      for (const { inner, mid, third } of made.gates) {
        const i1 = bentI[j]! - bentG[j]! * bentV[j]!, g1 = bentG[j++]!, i2 = bentI[j]! - bentG[j]! * bentV[j]!, g2 = bentG[j++]!, more = GAIN / BACKWARDS;
        join(sums, mid, third, g1); push(sums, mid, third, i1);
        join(sums, mid, inner, g2 * more); push(sums, mid, inner, i2 * more);
        steer(sums, inner, third, mid, third, GAIN * g1); steer(sums, inner, third, mid, inner, -GAIN * g2); push(sums, inner, third, GAIN * (i1 - i2));
      }
      for (let o = 0; o < made.ops.length; o++) for (const half of [0, 1] as const) amplify(made.ops[o]!, half, modes[o * 2 + half]!, still);
      if (!eliminate(sums, n, w, tried)) return false;
      tried[n] = 0;
      const settled = look(tried), same = modesAt(tried, still);
      if (settled && same) return true;
      if (pass > 20) { for (let i = 0; i < n; i++) tried[i] = was[i]! + (pass > 40 ? 0.2 : 0.5) * (tried[i]! - was[i]!); look(tried); modesAt(tried, still); } // it's going back and forth, so go only part of the way, which is never an answer in itself
      was.set(tried);
    }
    return false;
  }
  /** An op-amp's output: far from its rails it follows its two inputs, and near one it stops there. */
  function amplify({ legs, slot }: Chip, half: 0 | 1, mode: number, still: boolean) {
    const [out, less, more] = half ? [legs[6]!, legs[5]!, legs[4]!] : [legs[0]!, legs[1]!, legs[2]!], plus = legs[7]!, minus = legs[3]!, n = made.n, k = slot + half;
    if (mode === 9) { join(sums, out, minus, 1 / THIRD); return; } // no power
    if (still) { join(sums, out, n, 1 / OP_OHMS); push(sums, out, n, -y[k]! / OP_OHMS); return; }
    join(sums, out, n, 1 / OP_OHMS);
    if (mode) { const rail = mode > 0 ? plus : minus; steer(sums, out, n, rail, n, -1 / OP_OHMS); push(sums, out, n, (mode * OP_SHY) / OP_OHMS); return; }
    const under = 1 + OP_LAG * one;
    steer(sums, out, n, more, less, -OP_GAIN / under / OP_OHMS); push(sums, out, n, (-OP_LAG * one * y[k]!) / under / OP_OHMS);
  }
  const opWants = ({ legs, slot }: Chip, half: 0 | 1, v: Float64Array) => (OP_GAIN * (v[legs[half ? 4 : 2]!]! - v[legs[half ? 5 : 1]!]!) + OP_LAG * one * y[slot + half]!) / (1 + OP_LAG * one);
  function modesAt(v: Float64Array, still: boolean): boolean {
    let same = true;
    for (let o = 0; o < made.ops.length; o++) for (const half of [0, 1] as const) {
      const chip = made.ops[o]!, plus = v[chip.legs[7]!]!, minus = v[chip.legs[3]!]!, wants = still ? 0 : opWants(chip, half, v);
      const mode = !chip.m.up ? 9 : still ? 0 : wants > plus - OP_SHY ? 1 : wants < minus + OP_SHY ? -1 : 0;
      if (mode !== modes[o * 2 + half]) { modes[o * 2 + half] = mode; same = false; }
    }
    return same;
  }
  /** What will be stored if the step just tried is taken. */
  function settle() {
    for (const { a, b, farads, ohms, k, part } of made.caps) { const v = tried[a]! - tried[b]!, g = farads * (part ? c0 : one), i = (v * g + farads * (part ? rest(k) : -one * y[k]!)) / (1 + g * ohms); nextFlow[k] = i; next[k] = v - i * ohms; }
    for (const coil of made.coils) {
      const { a, b, k, perAmp, besides, part: { ohms, henries, push: turns, drag } } = coil, z = ohms + henries * c0 + turns * perAmp;
      const i = (tried[a]! - tried[b]! - henries * rest(k) - turns * besides) / z, w = y[k + 1]!, to = perAmp * i + besides;
      next[k] = i; next[k + 1] = w && Math.sign(to) !== Math.sign(w) && Math.abs(turns * i) <= drag[0] ? 0 : to;
    }
    for (let o = 0; o < made.ops.length; o++) for (const half of [0, 1] as const) { const chip = made.ops[o]!, m = modes[o * 2 + half]!; next[chip.slot + half] = m === 9 ? 0 : m > 0 ? tried[chip.legs[7]!]! - OP_SHY : m < 0 ? tried[chip.legs[3]!]! + OP_SHY : opWants(chip, half, tried); }
  }
  /** How far out this step might be, as a share of what's allowed. */
  function wrong(h: number): number {
    if (!age) return 0;
    let worst = 0;
    for (const { k, part, ohms } of made.caps) if (part) worst = Math.max(worst, off(k, h) / TOL_VOLTS); else if (ohms) worst = Math.max(worst, ((h * h) / (h + before)) * Math.abs((next[k]! - y[k]!) / h - (y[k]! - y1[k]!) / before) / TOL_CHIP);
    for (const { k } of made.coils) worst = Math.max(worst, off(k, h) / TOL_AMPS, off(k + 1, h) / TOL_SPEED);
    return worst * finer;
  }
  /** Compares one stored number with where a smooth curve through its last few would have put it. */
  function off(k: number, h: number): number {
    const a = (y[k]! - y1[k]!) / before;
    if (age < 2) return ((h * h) / (h + before)) * Math.abs((next[k]! - y[k]!) / h - a);
    const b = (y1[k]! - y2[k]!) / before2, guess = y[k]! + h * (a + ((h + before) * (a - b)) / (before + before2));
    return (Math.abs(next[k]! - guess) * h * (h + before)) / ((2 * h + before) * (h + before + before2));
  }

  // ---- chips: what each one wants to do, and landing on the moment it does it
  let back = 1; // how much of the step to give back, to land on the first line crossed
  const past = (now: number, then: number) => { if (Math.abs(now) > NEAR / finer && now * then < 0) back = Math.min(back, then / (then - now)); };
  /** What every chip would do with the pushes in to, where from were the ones before. With flip, it does it. */
  function wants(t: number, to: Float64Array, from: Float64Array, flip: boolean) {
    back = 1;
    for (const { legs: l, part: { id }, timer, m } of made.chips) {
      const v1 = to[l[0]!]!, v2 = to[l[1]!]!, v3 = to[l[2]!]!, v4 = to[l[3]!]!, v5 = to[l[4]!]!, v6 = to[l[5]!]!, v8 = to[l[7]!]!;
      if (timer) {
        const supply = v8 - v1, up = m.up ? supply > SLEEPS : supply > WAKES && t - m.lost >= WAIT - 1e-9, level = v5 - v1, low = v2 - v1 - level / 2, high = v6 - v1 - level;
        const q = up && v4 - v1 > RESET && (low < 0 || (high <= 0 && m.q));
        if (up === m.up && (q === m.q || t - m.at[0] < BLINK)) continue;
        if (!flip) {
          if (up !== m.up) { wakes(supply, from[l[7]!]! - from[l[0]!]!, up); continue; }
          const o1 = from[l[0]!]!, was = from[l[4]!]! - o1;
          if (q) past(low, from[l[1]!]! - o1 - was / 2); else if (high > 0) past(high, from[l[5]!]! - o1 - was);
          continue;
        }
        if (up && !m.up) news.push({ at: t, id, what: 'started' }); else if (!up && m.up) m.lost = t;
        const turned = q !== m.q, first = from[l[0]!]!, was = from[l[4]!]! - first;
        m.up = up; m.q = q; jump();
        if (turned) { m.at[0] = t; news.push({ at: t, id, what: q ? 'high' : 'low' }); note(id, m, q ? 'high' : 'low', id, q ? from[l[1]!]! - first - was / 2 : 0, q ? low : 0); }
        continue;
      }
      const up = v8 - v4 > (m.up ? SLEEPS : WAKES);
      if (!flip && up !== m.up) wakes(v8 - v4, from[l[7]!]! - from[l[3]!]!, up);
      for (const half of [0, 1] as const) {
        const over = half ? v6 - v5 : v2 - v3, on = up && over > 0;
        if (on === m.on[half] || t - m.at[half] < BLINK) continue;
        if (!flip) { past(over, half ? from[l[5]!]! - from[l[4]!]! : from[l[1]!]! - from[l[2]!]!); continue; }
        m.on[half] = on; m.at[half] = t; news.push({ at: t, id, what: on ? 'low' : 'high' }); jump();
        note(id, m, on ? 'low' : 'high', `${id} ${half}`, half ? from[l[5]!]! - from[l[4]!]! : from[l[1]!]! - from[l[2]!]!, over);
      }
      if (flip && up !== m.up) { m.up = up; if (up) news.push({ at: t, id, what: 'started' }); jump(); }
    }
    if (flip) for (const { legs, part: { id }, m } of made.ops) {
      const up = to[legs[7]!]! - to[legs[3]!]! > (m.up ? SLEEPS : WAKES);
      if (up !== m.up) { m.up = up; if (up) news.push({ at: t, id, what: 'started' }); jump(); }
    }
  }
  /** Lands on the moment a chip's supply is enough, or no longer is. What its legs are doing just then decides how it starts. */
  function wakes(now: number, was: number, up: boolean) { const line = up ? WAKES : SLEEPS; if (was > line !== up) past(now - line, was - line); }
  function jump() { age = 0; step = FIRST / finer; fix(); }

  // ---- pulses that repeat
  /** A chip's output has just turned. Its going high marks the start of a pulse. then and now: how far its input was from the line before the step and after it. */
  function note(id: string, m: Memory, what: 'high' | 'low', whose: string, then: number, now: number) {
    if (!reuse) return;
    if (taking) (taking.chips[taking.count] ??= []).push({ at: m, is: { ...m, on: [...m.on], at: [...m.at] }, id, what });
    if (what === 'low') return;
    const part = then === now ? 1 : Math.min(1, Math.max(0, then / (then - now))), here: Beat = { at: seconds - before * (1 - part), y: y.map((v, k) => y1[k]! + part * (v - y1[k]!)) }; // the moment it crossed the line, and not the end of the step that did
    if (beat && beat.whose !== whose && here.at - beat.last.at < 4 * SLOWEST) return;
    const cycle = beat?.whose === whose ? here.at - beat.last.at : Infinity;
    if (!beat || cycle > SLOWEST) { beat = { whose, last: here, from: here, count: 0, trend: null }; taking = null; return; }
    const before1 = beat.last, swing = high.map((v, k) => v - low[k]!), span = here.at - beat.from.at;
    beat.last = here; beat.count++; high.set(y); low.set(y);
    if (taking) { taking.lasts = Math.max(taking.lasts, cycle); return; } // written down in full at the end of this step
    if (beat.count < FEW || (span < LOOK && beat.count < MANY)) return;
    const rate = here.y.map((v, k) => (v - beat!.from.y[k]!) / span), mean = span / beat.count, lasts = beat.trend ? trusted(rate, mean, span, swing, before1, here, beat.trend) : 0;
    beat.trend = { rate, cycle: mean }; beat.from = here; beat.count = 0;
    if (lasts > span / 2) taking = { count: -1, h: [], x: [], y: [], flow: [], chips: [], rate, cycle: mean, lasts };
  }
  /** How long the last pulse can stand in for the next ones, going by how things drifted between the last two looks. */
  function trusted(rate: Float64Array, mean: number, span: number, swing: Float64Array, last: Beat, here: Beat, trend: { rate: Float64Array; cycle: number }): number {
    if (Math.abs(mean / trend.cycle - 1) > 2e-3) return 0;
    let far = AGAIN;
    const check = (k: number, most: number) => {
      if (swing[k]! > SWINGS * most) rate[k] = 0; // something that swings this far settles within a few pulses, so what looks like drift is only jitter
      const r = rate[k]!, bends = r ? Math.abs(r - trend.rate[k]!) : 0;
      if (Math.abs(here.y[k]! - last.y[k]! - r * (here.at - last.at)) > most) far = 0; // this pulse wasn't like the others
      far = Math.min(far, most / (Math.abs(r) + 1e-12), Math.sqrt((2 * most * span) / (bends + 1e-12)));
    };
    for (const { k, part } of made.caps) if (part) check(k, SLIDE_VOLTS); else rate[k] = 0;
    for (const { k } of made.coils) { check(k, SLIDE_AMPS); check(k + 1, SLIDE_SPEED); }
    for (const { slot } of made.ops) rate[slot] = rate[slot + 1] = 0;
    return far;
  }
  /** Writes a step of the pulse down. Once it's come round to the start of the next, that one is used from here on. */
  function take(h: number) {
    const p = taking!;
    if (p.count >= 0) { p.h.push(h); p.x.push(x.slice()); p.y.push(y.slice()); p.flow.push(flow.slice()); }
    if (++p.count > 5000) { taking = null; return; }
    if (p.count < 1 || beat?.count !== 1) return;
    const long = p.h.reduce((a, b) => a + b, 0);
    p.h = p.h.map(step => (step * p.cycle) / long); // so that what's left over at the end of a step doesn't add up
    loop = { ...p, i: 0, into: 0, since: seconds };
    taking = null;
  }
  /** Moves on through the written pulse, no further than its next step. */
  function replay(limit: number): number {
    const l = loop!, i = l.i, whole = l.h[i]! - l.into, h = Math.min(limit, whole), from = (i || l.count) - 1, part = (l.into + h) / l.h[i]!, gone = seconds + h - l.since;
    older.set(x);
    for (let n = 0; n < x.length; n++) x[n] = l.x[from]![n]! + part * (l.x[i]![n]! - l.x[from]![n]!);
    for (let k = 0; k < y.length; k++) { y[k] = l.y[from]![k]! + part * (l.y[i]![k]! - l.y[from]![k]!) + l.rate[k]! * gone; flow[k] = l.flow[i]![k]!; }
    seconds += h; l.into += h;
    if (h === whole) {
      l.into = 0; l.i++;
      for (const { at, is, id, what } of l.chips[i] ?? []) { Object.assign(at, is, { on: [...is.on], at: is.at.map(() => seconds) }); news.push({ at: seconds, id, what }); }
      if (l.i === l.count) { l.i = 0; if (gone >= l.lasts) { loop = null; beat!.last = beat!.from = { at: seconds, y: y.slice() }; beat!.count = 0; jump(); } }
    }
    cross(h);
    wear(h);
    return h;
  }
  /** Something has changed, so nothing seen so far says anything about what comes next. */
  function forget() { if (loop) jump(); loop = taking = beat = null; }

  // ---- parts that have had too much
  const over = ({ a, b, volts, ohms, led, most }: Limit) => { const across = x[a]! - x[b]!; if (led) bend(across, ...LED); return Math.abs(led ? bentAmps : (volts - across) / ohms) > most; };
  /** What a transistor is turning into heat. */
  const watts = ({ load, inner, mid, third }: Gate) => { const gate = x[mid]! - x[third]!; bend(gate, ...GATE); return Math.abs(((x[load]! - x[third]!) * (x[load]! - x[inner]!)) / LOAD_OHMS) + Math.abs(gate * bentAmps); };
  /** The longest step that doesn't run past the moment something gives out, or a chip may move again. */
  function due(): number {
    let soon = Infinity;
    for (const l of made.limits) if (over(l)) soon = Math.min(soon, LONG - l.strain.for);
    for (const { k, part } of made.caps) if (part?.plus && y[k]! < -BACK_VOLTS) soon = Math.min(soon, BURST - strainOf(part).for);
    for (const g of made.gates) { const now = watts(g); if (now > MOST_WATTS) soon = Math.min(soon, -HEATING * Math.log((now - MOST_WATTS) / (now - g.strain.heat))); }
    for (const { timer, m } of made.chips) {
      if (timer && !m.up && seconds - m.lost < WAIT) soon = Math.min(soon, WAIT - (seconds - m.lost));
      for (const at of m.at) if (seconds - at < BLINK) soon = Math.min(soon, BLINK - (seconds - at));
    }
    return Math.max(soon, 1e-9);
  }
  let dying: { id: string; what: Happening['what'] }[] | null = null; // what gave out in the last step
  /** What a step did to everything with a limit. */
  function wear(h: number) {
    let gone: { id: string; what: Happening['what'] }[] | null = null;
    const goes = (id: string, what: Happening['what']) => (gone ??= []).push({ id, what }), lasts = (s: Strain, tooMuch: boolean, most: number) => (s.for = tooMuch ? s.for + h : 0) >= most - 1e-9;
    for (const l of made.limits) if (lasts(l.strain, over(l), LONG)) goes(l.id, 'blew');
    for (const { k, part } of made.caps) if (part?.plus && lasts(strainOf(part), y[k]! < -BACK_VOLTS, BURST)) goes(part.id, 'burst');
    for (const g of made.gates) {
      const now = watts(g);
      g.strain.heat = now + (g.strain.heat - now) * Math.exp(-h / HEATING);
      if (x[g.inner]! - x[g.third]! > MOST_VOLTS) goes(g.part.id, 'overvolts'); else if (g.strain.heat >= MOST_WATTS * (1 - 1e-9)) goes(g.part.id, 'overheated');
    }
    dying = gone; // go() lets whoever's watching see how things were at the very moment, and only then are they broken
  }
  function fail(all: { id: string; what: Happening['what'] }[]) {
    const fuse = all.filter(({ id }) => made.byId.get(id)!.kind === 'pack'), now = fuse.length ? fuse : all, dead = new Set(now.map(({ id }) => id)); // once the fuse has gone, nothing else gets too much
    for (const { id, what } of now) { news.push({ at: seconds, id, what }); strain.delete(id); }
    change(made.parts.map((p): LivePart => (!dead.has(p.id) ? p : p.kind === 'transistor' ? { ...p, stuck: true } : { id: p.id, legs: p.legs, kind: 'open' })));
  }

  /** Takes one step, no longer than this, and says how long it was. */
  function advance(limit: number): number {
    const most = Math.min(limit, due());
    let h = step >= most ? most : step > most / 2 ? most / 2 : step, whole = h; // never leaves a sliver for next time
    for (let tries = 0; ; tries++) {
      pace(h);
      if (age > 1) { const far = Math.min(3, h / before); for (let i = 0; i < made.n; i++) was[i] = x[i]! + far * (x[i]! - older[i]!); } else was.set(x); // starts from where the last two steps point
      look(was);
      if (!solve(false)) {
        if (h >= 4e-14) { h /= 4; continue; }
        was.fill(0); look(was); // legs that nothing holds can send it round in circles, so once more from rest
        if (!solve(false)) { failed = true; return 0; }
      }
      settle();
      const err = wrong(h);
      if (err > 1.5 && h > 1e-9) { h *= Math.max(0.1, 0.8 * err ** (age < 2 ? -1 / 2 : -1 / 3)); if (tries > 4) age = 0; continue; }
      wants(seconds + h, tried, x, false);
      if (back < 1 && h > 1e-9 && tries < 12) { h *= Math.max(0.02, Math.min(0.999, back + 1e-5)); continue; }
      const grown = h * Math.min(3, 0.9 * Math.max(err, 0.02) ** (age < 2 ? -1 / 2 : -1 / 3));
      step = h === whole ? Math.max(grown, step > h ? step : 0) : grown;
      let spare = older; older = x; x = tried; tried = spare;
      spare = y2; y2 = y1; y1 = y; y = next; next = spare;
      spare = flow; flow = nextFlow; nextFlow = spare;
      before2 = before; before = h; age++; steps++; seconds += h;
      wants(seconds, x, older, true);
      if (beat) for (let k = 0; k < y.length; k++) { if (y[k]! > high[k]!) high[k] = y[k]!; if (y[k]! < low[k]!) low[k] = y[k]!; }
      if (taking) take(h);
      cross(h);
      wear(h);
      return h;
    }
  }
  /** Which watched lines were crossed in the last step, and when. */
  function cross(h: number) {
    for (const l of lines) {
      const now = x[l.a]! - x[l.b]! - l.volts, then = older[l.a]! - older[l.b]! - l.volts, above = l.above ? now > -1e-6 : now > 0;
      if (above === l.above) continue;
      l.above = above;
      news.push({ at: seconds - (now === then ? 0 : (h * now) / (now - then)), id: l.id, what: above ? 'rose' : 'fell' });
    }
  }

  // ---- changing parts
  function change(parts: LivePart[]) {
    const old = made;
    forget();
    if (!failed && parts.length === old.parts.length && parts.every((p, i) => onlyOhms(p, old.parts[i]!))) { // a sensor or a dial has moved, and nothing else has. This happens a lot, so it's quick
      const now = parts.map((p, i) => (p.kind === 'resistance' ? p : old.parts[i]!)); // the rest stay the very same objects, since that's how they're looked up
      const jumped = made.chips.length > 0 && now.some((p, i) => { const o = old.parts[i]!; return p.kind === 'resistance' && o.kind === 'resistance' && Math.max(p.ohms / o.ohms, o.ohms / p.ohms) > 1.2; });
      made = { ...old, parts: now, byId: new Map(now.map(p => [p.id, p])) }; // readings already taken keep the old one
      fix(); instant();
      if (jumped) step = Math.min(step, 0.01); // a chip only finds out at the end of a step, and after a long calm the next one could be seconds long
      return;
    }
    const alike = old.parts.length === parts.length && parts.every((p, i) => sameJoins(p, old.parts[i]!)); // the same joins, with other values
    failed = false;
    if (!alike) {
      const there = new Map(old.parts.map(p => [p.id, p])), stays = parts.filter(p => { const o = there.get(p.id); return o?.kind === p.kind && o.legs.join() === p.legs.join(); }).map(p => p.id);
      memory = new Map(stays.flatMap(id => (memory.has(id) ? [[id, memory.get(id)!]] : [])));
      strain = new Map(stays.flatMap(id => (strain.has(id) ? [[id, strain.get(id)!]] : [])));
    }
    made = make(parts, memoryOf, strainOf);
    if (!alike) {
      const kept = new Map(old.keys.map((key, k) => [key, [y[k]!, flow[k]!]])), pushes = new Map(old.names.map((name, i) => [name, x[i]!]));
      const { n, wide, keys } = made, held = keys.map(key => kept.get(key) ?? [0, 0]);
      [x, older, was, tried] = [0, 1, 2, 3].map(() => new Float64Array(n + 1)) as [typeof y, typeof y, typeof y, typeof y];
      made.names.forEach((name, i) => { x[i] = pushes.get(name) ?? 0; });
      [y, y1, y2, next, flow, nextFlow, high, low] = [0, 1, 2, 3, 4, 5, 6, 7].map(() => new Float64Array(keys.length)) as [typeof y, typeof y, typeof y, typeof y, typeof y, typeof y, typeof y, typeof y];
      held.forEach(([is], k) => { y[k] = is!; });
      [fixed, based, sums] = [0, 1, 2].map(() => new Float64Array((n + 1) * wide)) as [typeof y, typeof y, typeof y];
      const bents = made.corners.length + made.gates.length * 2;
      [bentI, bentG, bentV] = [0, 1, 2].map(() => new Float64Array(bents)) as [typeof y, typeof y, typeof y];
      modes = new Int8Array(made.ops.length * 2);
      for (const c of made.caps) c.fresh = !c.part && !kept.has(keys[c.k]!);
      jump();
      instant();
      for (const c of made.caps) if (c.fresh) { if (c.ohms) y[c.k] = x[c.a]! - x[c.b]!; c.fresh = false; } // a chip's own small one starts full. A transistor's starts empty, so it begins switched off
    } else { fix(); instant(); }
    watch(lines);
  }
  /** The pushes at this very moment, before anything stored has moved. */
  function instant(woken = false) {
    if (!made.n) return;
    const reset = () => { was.set(x); look(x); modesAt(x, true); };
    reset();
    let ok = solve(true);
    if (!ok) { pace(FIRST); reset(); ok = solve(false); } // a millionth of a second on is as good, and easier
    if (ok) { const spare = x; x = tried; tried = spare; } else look(x); // if neither can be worked out, the first step tries again in its own way
    for (const { a, b, ohms, k, fresh } of made.caps) flow[k] = ohms && !fresh ? (x[a]! - x[b]! - y[k]!) / ohms : 0; // a transistor's own small one lets go at once
    const asleep = ({ legs: l, timer, m }: Chip) => !m.up && x[l[7]!]! - x[l[timer ? 0 : 3]!]! > WAKES && seconds - m.lost >= WAIT;
    if (woken || ![...made.chips, ...made.ops].some(asleep)) return;
    wants(seconds, x, x, true); // one that already has its power wakes now, and how it starts depends on what its legs are doing now, and not a step later
    instant(true);
  }
  function watch(to: Line[]) {
    lines = to.map(l => { const a = made.at(l.post), b = made.at(l.from ?? made.groundPost), place = (i: number) => (i < 0 ? made.n : i); return { ...l, a: place(a), b: place(b), above: (x[place(a)] ?? 0) - (x[place(b)] ?? 0) > l.volts }; });
  }

  change(first);
  return {
    get seconds() { return seconds; }, get steps() { return steps; }, get failed() { return failed; },
    get now() { return snapshot(made, x.slice(), y.slice(), flow.slice(), new Map([...memory].map(([id, m]) => [id, { ...m, on: [...m.on] as [boolean, boolean] }])), within); },
    go(length, tell, enough) {
      const end = seconds + length;
      for (let n = 1; !failed && end - seconds > 1e-12 * Math.max(1, end); n++) {
        const h = !made.n && !made.limits.length ? ((seconds = end), length) : loop ? replay(end - seconds) : advance(end - seconds);
        tell?.(h);
        if (dying) { const all = dying; dying = null; fail(all); }
        if (enough && n % 4 === 0 && enough()) break;
      }
      const all = news;
      news = []; // after, and not before, since a chip can wake the moment something is changed
      return all;
    },
    change, watch,
    through(id) {
      let on = made, share = sharesOf(made, id); // a part that gives out leaves everything joined in another way
      const look = () => snapshot(made, x, y, flow, memory, within); // not a copy, so it's quick, and only good for this moment
      return () => { if (on !== made) { on = made; share = sharesOf(made, id); } const r = look(); return share ? share.reduce((sum, [part, leg, of]) => sum + of * r.amps(part, leg), 0) : r.amps(id); };
    },
    probe(post, from) { let on = made, a = made.at(post), b = made.at(from); return () => { if (on !== made) { on = made; a = made.at(post); b = made.at(from); } return a < 0 || b < 0 ? 0 : x[a]! - x[b]!; }; },
  };
}

/** Whether a part joins the same posts in the same way, whatever its values. */
const sameJoins = (p: LivePart, o: LivePart): boolean => p === o || (p.id === o.id && p.kind === o.kind && p.legs.length === o.legs.length && p.legs.every((leg, i) => leg === o.legs[i])
  && (p.kind !== 'transistor' || p.stuck === (o as typeof p).stuck) && (p.kind !== 'resistance' || p.ohms <= WIRE_OHMS === (o as typeof p).ohms <= WIRE_OHMS));
/** Whether nothing about a part is new but its plain resistance. */
const onlyOhms = (p: LivePart, o: LivePart): boolean => sameJoins(p, o) && (p === o || (p.kind === 'resistance' ? p.most === (o as typeof p).most && (!p.most || p.ohms === (o as typeof p).ohms) : JSON.stringify(p) === JSON.stringify(o)));

/** Gaussian elimination in place, always dividing by the largest value available. The answers go into to. */
function eliminate(m: Float64Array, n: number, w: number, to: Float64Array): boolean {
  for (let i = 0; i < n; i++) {
    let best = i, most = Math.abs(m[i * w + i]!);
    for (let r = i + 1; r < n; r++) { const size = Math.abs(m[r * w + i]!); if (size > most) { most = size; best = r; } }
    if (!(most > 1e-30)) return false;
    if (best !== i) for (let c = i; c < w; c++) { const t = m[i * w + c]!; m[i * w + c] = m[best * w + c]!; m[best * w + c] = t; }
    const under = 1 / m[i * w + i]!;
    for (let r = i + 1; r < n; r++) {
      const f = m[r * w + i]! * under;
      if (f !== 0) for (let c = i + 1; c < w; c++) m[r * w + c]! -= f * m[i * w + c]!;
    }
  }
  for (let i = n - 1; i >= 0; i--) {
    let sum = m[i * w + w - 1]!;
    for (let c = i + 1; c < n; c++) sum -= m[i * w + c]! * to[c]!;
    to[i] = sum / m[i * w + i]!;
    if (!Number.isFinite(to[i])) return false;
  }
  return true;
}

/** How much of what goes into each leg nearby comes through this plain wire. Null for anything else. It only depends on how things are joined. */
function sharesOf(made: Made, id: string): [id: string, leg: number, share: number][] | null {
  const wire = made.wires.find(w => w.id === id);
  if (!wire) return null;
  const { row, n, w, m } = joins(made), out = new Float64Array(n);
  m[row.get(wire.a)! * w + n] = 1; m[row.get(wire.b)! * w + n] = -1;
  if (wire.a === wire.b || !eliminate(m, n, w, out)) return [];
  return made.parts.flatMap(p => intoWires(p).flatMap(([leg, as, way]) => { const i = row.get(p.legs[leg]!), share = i === undefined ? 0 : -way * out[i]!; return Math.abs(share) > 1e-7 ? [[p.id, as, share] as [string, number, number]] : []; }));
}
/** The plain wires' own sums, with nothing going in anywhere yet. */
function joins(made: Made) {
  const posts = [...new Set(made.wires.flatMap(w => [w.a, w.b]))], row = new Map(posts.map((p, i) => [p, i])), n = posts.length, w = n + 1, m = new Float64Array(n * w);
  for (let i = 0; i < n; i++) m[i * w + i] = 1e-9;
  for (const { a, b } of made.wires) { const i = row.get(a)!, j = row.get(b)!; m[i * w + i]!++; m[j * w + j]!++; m[i * w + j]!--; m[j * w + i]!--; }
  return { row, n, w, m };
}
/** Which legs of a part take current from the wires on their posts: the leg, the leg to read it at, and which way. A plain wire is none of them, and of a transistor stuck on only its middle leg's is its own. */
const intoWires = (p: LivePart): [leg: number, as: number, way: number][] => (p.kind === 'resistance' && p.ohms <= WIRE_OHMS ? [] : p.kind === 'transistor' && p.stuck ? [[1, 1, 1], [2, 1, -1]] : p.legs.map((_, leg) => [leg, leg, 1]));

/** A moment, kept. Which posts are joined, and what each wire carries, are only worked out if someone asks. */
function snapshot(made: Made, x: Float64Array, y: Float64Array, flow: Float64Array, memory: Map<string, Memory>, within: (l: number[], p: LivePart, m: Memory) => [number, number, number][]): Reading {
  const volts = (a: PostId, b: PostId) => x[made.at(a)]! - x[made.at(b)]!;
  let groups: number[] | null = null, carried: Map<string, number> | null = null;

  /** Which joins current could get between. A meter reads nothing across a gap. */
  function group(i: number): number {
    if (!groups) {
      const g = (groups = Array.from({ length: made.n + 1 }, (_, n) => n)), root = (n: number): number => { while (g[n] !== n) n = g[n]!; return n; }, tie = (a: number, b: number) => { g[root(a)] = root(b); };
      for (const p of made.parts) {
        const [a, b, c] = p.legs.map(made.at) as [number, number, number];
        if (p.kind === 'pack' || p.kind === 'resistance' || p.kind === 'capacitor' || p.kind === 'motor') tie(a, b);
        else if (p.kind === 'led' || p.kind === 'diode') { if (legAmps(p, 0) > 1e-14) tie(a, b); }
        else if (p.kind === 'transistor') { // from its middle leg to one that it holds up, and right across if its middle leg lets it pass as much as a meter takes
          const most = Math.max(...[c, a].map(leg => { bend(x[b]! - x[leg]!, ...GATE); return bentAmps; }));
          for (const leg of [a, c]) { const under = x[b]! - x[leg]!; if (x[leg]! > 0.1 && under > -1e-6 && under < GATE[0]) tie(b, leg); } // going by the volts. On a leg with nothing else on it the current is too small to go by
          if (p.stuck || GAIN * most > METER_TAKES) tie(a, c);
        }
        else if (p.kind === 'timer' || p.kind === 'comparator') for (const [from, to] of within(p.legs.map(made.at), p, memory.get(p.id)!)) tie(from, to);
        else if (p.kind === 'op-amp') { const l = p.legs.map(made.at); for (const out of [0, 6, 7]) tie(l[out]!, l[3]!); }
      }
      groups = g.map((_, n) => root(n));
    }
    return groups[i]!;
  }

  /** Into one leg of a part that isn't a plain wire. */
  function legAmps(p: LivePart, leg: number): number {
    const l = p.legs, side = leg ? -1 : 1, v = () => volts(l[0]!, l[1]!), through = (n: number, corner: Bend) => { bend(n, ...corner); return bentAmps; };
    switch (p.kind) {
      case 'open': return 0;
      case 'pack': return (-side * (p.volts - v())) / PACK_OHMS;
      case 'resistance': return p.ohms <= WIRE_OHMS ? side * wire(p.id) : (side * v()) / p.ohms;
      case 'led': return side * through(v(), LED);
      case 'diode': return side * through(v(), DIODE);
      case 'capacitor': return side * (flow[made.caps.find(c => c.part === p)?.k ?? -1]! + (p.leak ? v() / p.leak : 0));
      case 'motor': return side * y[made.coils.find(c => c.part === p)?.k ?? -1]!;
      case 'transistor': {
        const gate = through(volts(l[1]!, l[2]!), GATE);
        if (p.stuck) return leg === 1 ? gate : leg ? -wire(p.id) - gate : wire(p.id);
        const { load, inner, mid } = made.gates.find(g => g.part === p)!, into = (x[load]! - x[inner]!) / LOAD_OHMS, middle = gate + (GAIN / BACKWARDS) * through(x[mid]! - x[inner]!, GATE);
        return leg === 0 ? into : leg === 1 ? middle : -into - middle;
      }
      default: return chipAmps(p, leg);
    }
  }
  function chipAmps(p: LivePart, leg: number): number {
    const l = p.legs.map(made.at), minus = p.kind === 'timer' ? 0 : 3, sum = new Array<number>(8).fill(0);
    // several legs can share a join, so each resistance is put against the legs it really sits between
    const m = memory.get(p.id)!, own = within([0, 1, 2, 3, 4, 5, 6, 7], p, m), add = (from: number, to: number, amps: number) => { sum[from]! += amps; sum[to]! -= amps; };
    for (const [from, to, g] of own) add(from, to, (x[l[from]!]! - x[l[to]!]!) * g);
    if (p.kind === 'op-amp' && m.up) { const { slot } = made.ops.find(o => o.part === p)!; [0, 6].forEach((out, half) => { const amps = (y[slot + half]! - x[l[out]!]!) / OP_OHMS; add(amps > 0 ? 7 : minus, out, amps); }); }
    return sum[leg]!;
  }

  /** What a wire carries, from its first post to its second. Wires that share a join share its current out between them, by how short each way round is. */
  function wire(id: string): number {
    if (!carried) {
      carried = new Map();
      const { row, n, w, m } = joins(made), out = new Float64Array(n);
      for (const p of made.parts) for (const [leg, as, way] of intoWires(p)) { const i = row.get(p.legs[leg]!); if (i !== undefined) m[i * w + n]! -= way * legAmps(p, as); }
      if (n && eliminate(m, n, w, out)) for (const e of made.wires) carried.set(e.id, out[row.get(e.a)!]! - out[row.get(e.b)!]!);
    }
    return carried.get(id) ?? 0;
  }

  return {
    volts(post, from = made.groundPost) {
      const a = made.at(post), b = made.at(from);
      return a < 0 || b < 0 || !made.posts.has(post) || !made.posts.has(from) || group(a) !== group(b) ? 0 : x[a]! - x[b]!;
    },
    amps(id, leg) { const p = made.byId.get(id); return !p ? 0 : leg === undefined ? (p.kind === 'pack' ? -1 : 1) * legAmps(p, 0) : legAmps(p, leg); },
    speed(id) { const coil = made.coils.find(c => c.part.id === id); return coil ? y[coil.k + 1]! : 0; },
  };
}
