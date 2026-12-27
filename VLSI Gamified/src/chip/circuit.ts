// Reads a circuit out of a drawing, and works out what every wire in it carries. It knows nothing about lamps or lessons.
import { BLUE, GREEN, JOINT, read, RED, YELLOW, type Spot } from './drawing';

export interface Pad {
  name: string;
  is: 'power' | 'ground' | 'input' | 'output';
  at: Spot;
  drains?: true; // it works a lamp straight from the chip, so its charge runs away when nothing pulls it
}
/** What a wire carries. A kept level is a charge left over from before, with nothing pulling it. */
export type Level = '1' | '0' | 'weak 1' | 'weak 0' | 'fight' | 'kept 1' | 'kept 0' | 'adrift';
export interface Switch { kind: 'green' | 'yellow'; gate: number; ends: [number, number]; spots: Spot[] }
export interface Circuit {
  nets: Spot[][]; // the squares of everything that's joined together
  switches: Switch[];
  pads: { pad: Pad; net: number }[];
  matters: Set<number>; // the nets that have a say in the output
  /** The net that a layer of a square belongs to, or -1. A strip under red is a switch, so it belongs to none. */
  net(spot: Spot, layer: number): number;
}
/** What the factory does to a drawing: pieces that run into each other, switches whose red falls short, and a well. */
export interface Made { bridges: [Spot, Spot, floor: number][]; short: Spot[]; well?: number }
export interface Settled { levels: Level[]; charge: (0 | 1 | null)[]; hot: boolean }

/** 1 or 0 for a wire that says something, whether or not it's being pulled. */
export const valueOf = (level: Level): 0 | 1 | null => (level === 'fight' || level === 'adrift' ? null : level.endsWith('1') ? 1 : 0);
export const isLoose = (level: Level) => level === 'adrift' || level.startsWith('kept');
export const isWeak = (level: Level) => level.startsWith('weak');

const BESIDE = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;
const FLOORS = [GREEN | YELLOW, RED, BLUE]; // what can carry something, from the bottom up

/** The circuit as it's drawn or, if it's told what the factory does, as it's made. */
export function circuitOf(text: string, pads: Pad[], made?: Made): Circuit {
  const squares = read(text)!, wide = squares[0]!.length, tall = squares.length, id = (x: number, y: number, floor: number) => (y * wide + x) * 3 + floor;
  const parent = Array.from({ length: wide * tall * 3 + 2 }, (_, i) => i), root = (i: number): number => { while (parent[i] !== i) i = parent[i] = parent[parent[i]!]!; return i; };
  const isGate = (s: number) => !!(s & RED && s & (GREEN | YELLOW)), square = (x: number, y: number) => squares[y]?.[x] ?? 0;
  /** What a floor of a square is made of: nothing, if it's a strip that's been cut by a red one. */
  const on = (s: number, floor: number) => (floor === 0 && isGate(s) ? 0 : s & FLOORS[floor]!);

  for (let y = 0; y < tall; y++) for (let x = 0; x < wide; x++) {
    const s = square(x, y);
    FLOORS.forEach((_, floor) => {
      const here = on(s, floor);
      if (here) for (const [dx, dy] of BESIDE.slice(0, 2)) if (on(square(x + dx, y + dy), floor) === here) parent[root(id(x, y, floor))] = root(id(x + dx, y + dy, floor));
    });
    if (s & JOINT) parent[root(id(x, y, 2))] = root(id(x, y, s & RED ? 1 : 0));
  }

  // a switch is a patch of squares where red crosses a strip, and it's touched by whatever strip is beside it
  const patches: { kind: number; spots: Spot[]; beside: Spot[] }[] = [], seen = new Set<number>();
  for (let y = 0; y < tall; y++) for (let x = 0; x < wide; x++) {
    if (!isGate(square(x, y)) || seen.has(id(x, y, 0))) continue;
    const kind = square(x, y) & (GREEN | YELLOW), spots: Spot[] = [], beside: Spot[] = [], left: Spot[] = [[x, y]];
    seen.add(id(x, y, 0));
    for (let spot = left.pop(); spot; spot = left.pop()) {
      spots.push(spot);
      for (const [dx, dy] of BESIDE) {
        const nx = spot[0] + dx, ny = spot[1] + dy, s = square(nx, ny);
        if (!(s & kind)) continue;
        if (!isGate(s)) beside.push([nx, ny]);
        else if (!seen.has(id(nx, ny, 0))) { seen.add(id(nx, ny, 0)); left.push([nx, ny]); }
      }
    }
    patches.push({ kind, spots, beside });
  }

  if (made) {
    const join = (a: number, b: number) => { parent[root(a)] = root(b); }, { bridges, short, well } = made;
    for (const [a, b, floor] of bridges) if (on(square(...a), floor) && on(square(...b), floor)) join(id(...a, floor), id(...b, floor));
    for (const { spots, beside } of patches) if (spots.some(s => short.some(t => t[0] === s[0] && t[1] === s[1]))) for (const b of beside) join(id(...b, 0), id(...beside[0]!, 0)); // round the end of the red
    if (well !== undefined) for (let y = 0; y < tall; y++) for (let x = 0; x < wide; x++) if (on(square(x, y), 0) === (y < well ? GREEN : YELLOW)) join(id(x, y, 0), wide * tall * 3 + +(y < well)); // the wrong colour joins the silicon it lies in
  }

  const nets: Spot[][] = [], numbers = new Map<number, number>();
  for (let y = 0; y < tall; y++) for (let x = 0; x < wide; x++) FLOORS.forEach((_, floor) => {
    if (!on(square(x, y), floor)) return;
    const r = root(id(x, y, floor));
    if (!numbers.has(r)) numbers.set(r, nets.push([]) - 1);
    nets[numbers.get(r)!]!.push([x, y]);
  });
  const net = ([x, y]: Spot, layer: number) => (on(square(x, y), layer === RED ? 1 : layer & (BLUE | JOINT) ? 2 : 0) ? numbers.get(root(id(x, y, layer === RED ? 1 : layer & (BLUE | JOINT) ? 2 : 0)))! : -1);

  const switches: Switch[] = [];
  for (const { kind, spots, beside } of patches) {
    const all = [...new Set(beside.map(b => net(b, kind)))], as = { kind: kind === GREEN ? 'green' as const : 'yellow' as const, gate: net(spots[0]!, RED), spots };
    all.forEach((a, i) => { for (const b of all.slice(i + 1)) switches.push({ ...as, ends: [a, b] }); });
    if (made && all.length === 1) switches.push({ ...as, ends: [all[0]!, all[0]!] }); // both of its ends have been joined, but it's still there
  }

  const landed = pads.map(pad => ({ pad, net: [BLUE, RED, GREEN | YELLOW].map(layer => net(pad.at, layer)).find(n => n >= 0) ?? -1 }));
  const matters = new Set(landed.filter(p => p.pad.is === 'output').map(p => p.net)), sources = new Set(landed.filter(p => p.pad.is !== 'output').map(p => p.net));
  for (const n of matters) { // a set can grow while it's gone through
    if (sources.has(n)) continue;
    for (const { ends, gate } of switches) if (ends.includes(n)) for (const m of [...ends, gate]) matters.add(m);
  }
  return { nets, switches, pads: landed, matters, net };
}

const ROUNDS = 60; // far more than any chain of gates that fits on a tile
/** Whether a switch lets current through. If nobody can say what its red strip carries, it might. */
const isOpen = (kind: Switch['kind'], gate: Level) => valueOf(gate) === null || valueOf(gate) === (kind === 'green' ? 1 : 0);

/** Lets everything come to rest, starting from how it was. */
export function settle(c: Circuit, inputs: readonly boolean[], was?: Settled): Settled {
  const count = c.nets.length, given = inputs.values(), source = { up: Array<number>(count).fill(0), down: Array<number>(count).fill(0) }, drains = new Set(c.pads.filter(p => p.pad.drains).map(p => p.net));
  for (const { pad, net } of c.pads) {
    if (pad.is === 'output') continue;
    const high = pad.is === 'power' || (pad.is === 'input' && given.next().value === true);
    if (net >= 0) (high ? source.up : source.down)[net] = 2;
  }
  const isSource = (n: number) => source.up[n]! + source.down[n]! > 0;
  let levels: Level[] = was?.levels ?? Array<Level>(count).fill('adrift'), up: number[] = [], down: number[] = [], open: Switch[] = [];
  const charge = was ? [...was.charge] : Array<0 | 1 | null>(count).fill(null);

  /** How hard each wire is pulled up and down, through these switches. */
  function pull(through: Switch[]): { up: number[]; down: number[] } {
    const up = [...source.up], down = [...source.down];
    for (let moved = true; moved;) {
      moved = false;
      for (const { kind, ends: [a, b] } of through) for (const [from, to] of [[a, b], [b, a]] as const) {
        if (isSource(to)) continue;
        const high = Math.min(up[from]!, kind === 'green' ? 1 : 2), low = Math.min(down[from]!, kind === 'yellow' ? 1 : 2);
        if (high > up[to]!) { up[to] = high; moved = true; }
        if (low > down[to]!) { down[to] = low; moved = true; }
      }
    }
    return { up, down };
  }
  /** One round: every switch goes by what its red strip carried a moment ago. */
  function round(): Level[] {
    open = c.switches.filter(s => s.gate >= 0 && isOpen(s.kind, levels[s.gate]!));
    ({ up, down } = pull(open));
    const next = levels.map((_, n): Level => (up[n] && down[n] ? 'fight' : up[n] ? (up[n] === 2 ? '1' : 'weak 1') : down[n] ? (down[n] === 2 ? '0' : 'weak 0') : 'adrift'));
    const sure = pull(open.filter(s => valueOf(levels[s.gate]!) !== null)); // a switch that may be shut leaves no charge that anybody could count on
    next.forEach((level, n) => { if (level !== 'adrift') charge[n] = sure.up[n] || sure.down[n] ? valueOf(level) : null; });
    // wires that nothing pulls share what they have, and the biggest one wins
    const done = new Set<number>();
    next.forEach((level, n) => {
      if (level !== 'adrift' || done.has(n)) return;
      const group = new Set([n]);
      for (const m of group) for (const { ends } of open) if (ends.includes(m)) for (const e of ends) if (next[e] === 'adrift') group.add(e);
      const most = Math.max(...[...group].map(m => c.nets[m]!.length)), biggest = new Set([...group].filter(m => c.nets[m]!.length === most).map(m => charge[m]!));
      const drained = [...group].some(m => drains.has(m)), left = drained ? 0 : biggest.size === 1 ? [...biggest][0]! : null;
      for (const m of group) { done.add(m); charge[m] = left; }
      for (const m of group) next[m] = drained ? '0' : left === null ? 'adrift' : `kept ${left}`;
    });
    return next;
  }

  for (let i = 0; ; i++) {
    const next = round(), same = next.every((level, n) => level === levels[n]);
    if (!same && i > ROUNDS) { // a ring that chases its own tail
      levels = next.map((level, n) => (level === levels[n] ? level : 'fight'));
      break;
    }
    levels = next;
    if (same) break;
  }
  const hot = levels.some((level, n) => level === 'fight' && c.matters.has(n)) || open.some(({ ends: [a, b] }) => (c.matters.has(a) || c.matters.has(b)) && ((up[a]! && down[b]!) || (up[b]! && down[a]!)));
  return { levels, charge, hot };
}

export type Fault = 'short' | 'adrift' | 'fights' | 'weak' | 'wrong';
export interface Row { inputs: boolean[]; want: boolean; level: Level; ok: boolean }
export interface Trial {
  /** "works", or a word for the first thing that's the matter. */
  word: Exclude<Fault, 'wrong'> | 'backwards' | 'always on' | 'never on' | 'wrong' | 'works';
  faults: Set<Fault>;
  rows: Row[];
}

/** Tries every case, each from cold, so that nothing left over from the one before can make it look right. With nothing to want, whatever it says is right. */
export function tryAll(c: Circuit, want?: (inputs: boolean[]) => boolean): Trial {
  const many = c.pads.filter(p => p.pad.is === 'input').length, netOf = (is: Pad['is']) => c.pads.find(p => p.pad.is === is)?.net ?? -1, output = netOf('output'), faults = new Set<Fault>();
  if (netOf('power') >= 0 && netOf('power') === netOf('ground')) faults.add('short');
  const gates = new Set(c.switches.filter(s => s.ends.some(e => c.matters.has(e))).map(s => s.gate));
  const rows = Array.from({ length: 2 ** many }, (_, n): Row => {
    const inputs = Array.from({ length: many }, (_, i) => !!(n & (1 << (many - 1 - i)))), { levels, hot } = settle(c, inputs), level = levels[output] ?? 'adrift', right = want ? want(inputs) : valueOf(level) === 1;
    if (isLoose(level) || [...gates].some(g => isLoose(levels[g]!))) faults.add('adrift');
    if (hot) faults.add('fights');
    if (isWeak(level)) faults.add('weak');
    const agrees = valueOf(level) === +right;
    if (!agrees) faults.add('wrong');
    return { inputs, want: right, level, ok: agrees && !isLoose(level) && !isWeak(level) };
  });
  const values = rows.map(r => valueOf(r.level));
  const word = (['short', 'adrift', 'fights', 'weak'] as const).find(f => faults.has(f))
    ?? (!faults.has('wrong') ? 'works' : rows.every(r => !r.ok) ? 'backwards' : values.every(v => v === 1) ? 'always on' : values.every(v => v === 0) ? 'never on' : 'wrong');
  return { word, faults, rows };
}
