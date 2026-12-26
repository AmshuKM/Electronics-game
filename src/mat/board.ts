// What sits where on the mat, what fits, the fuse, and bulbs and LEDs that die. Every function returns a new board.
import type { Reading as LiveReading } from '../sim/live';
import { solve, WIRE_OHMS, type PostId, type SimPart } from '../sim/solve';

export type { PostId };
/** What can be read off a mat. Only one with rails knows how fast its motors turn. */
export type Reading = Pick<LiveReading, 'volts' | 'amps'> & Partial<Pick<LiveReading, 'speed'>>;
export const ROWS = 4, COLS = 5, FUSE_AMPS = 2;
export const BLOWS_AT = 1.5; // times the voltage a bulb is made for
export const LED_LIMIT = 0.03; // amps
export const TRIMMER_MOST = 5000, TRIMMER_STEP = 100, GAUGE_OHMS = 1e6; // the slider in index.html has the same end and steps
export const TRICKLE = 3e-7, FLOWING = 0.0005; // amps. Under the first it's only the simulator's leaks, and too little to move a gauge. Under the second the meter would say 0 mA
export const post = (row: number, col: number): PostId => `r${row}c${col}`;
export const PLUS = '+', MINUS = '-'; // the rails on a newer mat: a long bar along the top and one along the bottom. A part reaches one from the row beside it
export const isRail = (p: PostId): boolean => p === PLUS || p === MINUS;
/** A rail has a row, just off the grid, but no column. */
export const rowCol = (p: PostId): [row: number, col: number] => (p === PLUS ? [-1, NaN] : p === MINUS ? [ROWS, NaN] : (p.match(/\d+/g) ?? []).map(Number) as [number, number]);

/** open: nothing gets through. bridged: current goes straight past it. */
export type Part = { id: string; name: string; fault?: 'open' | 'bridged' } & (
  | { kind: 'pack'; volts: number; mah?: number; off?: true } // mah: how much it holds, where that matters. off: its box is switched off, on a mat with rails
  | { kind: 'wire' }
  | { kind: 'switch'; on: boolean; corroded?: number } // corroded: the ohms between its contacts, when they should have none
  | { kind: 'bulb'; ohms: number; volts: number } // volts is what it's made for
  | { kind: 'resistor'; ohms: number }
  | { kind: 'led' } // current can only go from its a post to its b post
  | { kind: 'motor'; ohms: number; size?: 'small' | 'big' } // current from a to b turns it forwards
  | { kind: 'trimmer'; ohms: number; most?: number } // as it's turned now, 0 to TRIMMER_MOST or most
  | { kind: 'gauge'; full?: number } // a is its plus side. full: the volts at full, if it isn't the train's
  // these only go on a mat with rails, where the bench works them out
  | { kind: 'capacitor'; farads: number; holds?: number; leak?: number } // a is its plus side. holds: what it can still hold, if that isn't what it says. leak: ohms across it
  | { kind: 'transistor' } // a is its middle leg, b the one that faces the lamp or motor, and the third goes opposite b
  | { kind: 'diode' } // current can only go from its a post to its b post
  | { kind: 'chip'; type: 'timer' | 'comparator' | 'op-amp' } // a is leg 1, b leg 8 above it
  | { kind: 'button'; down: boolean } // joined while it's held down
  | { kind: 'door'; open: boolean } // a switch worked by a magnet on a door: joined while the door is shut
  | { kind: 'sounder'; ohms: number; sound: 'buzzer' | 'chime' }
  | { kind: 'sensor'; of: keyof typeof SENSES; level: number }); // what it's sensing now
/** What each sensor can be given: lux, degrees and kilograms. */
export const SENSES = { light: { least: 0.05, most: 1000 }, warmth: { least: 0, most: 100 }, weight: { least: 0, most: 5 } };
export interface Placed { part: Part; a: PostId; b: PostId }
export interface Board { placed: Placed[]; fuse: 'ok' | 'popped' }
export type Fit = 'ok' | 'same-post' | 'too-far' | 'no-room' | 'taken'; // no-room: one of its other legs would have nowhere to go

/** Most parts reach one post along a row or column, or the rail beside them. A wire reaches anywhere. */
export function canPlace(board: Board, part: Part, a: PostId, b: PostId): Fit {
  if (a === b) return 'same-post';
  const isWire = part.kind === 'wire', inBox = part.kind === 'pack' && a === PLUS && b === MINUS;
  if (!isWire && !inBox && !beside(a, b)) return 'too-far';
  if ((part.kind === 'transistor' && !opposite(a, b)) || (part.kind === 'chip' && !(chipAt(a) === a && rowCol(b)[0] < rowCol(a)[0]))) return 'no-room';
  const mine = gaps({ part, a, b }), taken = board.placed.some(p => (p.part.kind === 'wire') === isWire && gaps(p).some(([c, d]) => mine.some(([e, f]) => (c === e && d === f) || (c === f && d === e))));
  return taken ? 'taken' : 'ok';
}
function beside(a: PostId, b: PostId): boolean {
  const [ar, ac] = rowCol(a), [br, bc] = rowCol(b);
  return Math.abs(ar - br) + (isRail(a) || isRail(b) ? 0 : Math.abs(ac - bc)) === 1;
}
/** The post straight across from one, over the middle, or null if that's off the mat. */
function opposite(middle: PostId, from: PostId): PostId | null {
  const [r, c] = rowCol(middle), [fr, fc] = rowCol(from), row = 2 * r - fr, col = isRail(from) ? c : 2 * c - fc;
  return isRail(middle) || col < 0 || col >= COLS ? null : row < 0 ? PLUS : row >= ROWS ? MINUS : post(row, col);
}
const LEGS = 4; // on each side of a chip
/** Where a chip's leg 1 goes for a tap here. It only fits across the two middle rows, starting from either of the first two posts. */
export function chipAt(tapped: PostId): PostId | null {
  const [row, col] = rowCol(tapped), first = col === 0 ? 0 : col === COLS - 1 || (row === ROWS / 2 && col === 1) ? 1 : null;
  return first === null ? null : post(ROWS / 2, first);
}
/** Every post a part touches, in order. Only two of them are placed, and the rest follow. A transistor's go load side, middle, third. A chip's are legs 1 to 8. */
export function legsOf({ part, a, b }: Placed): PostId[] {
  if (part.kind === 'transistor') return [b, a, opposite(a, b)!];
  if (part.kind !== 'chip') return [a, b];
  const [row, col] = rowCol(a), along = Array.from({ length: LEGS }, (_, i) => i);
  return [...along.map(i => post(row, col + i)), ...along.reverse().map(i => post(row - 1, col + i))];
}
/** The gaps between posts that a part lies over. */
function gaps(p: Placed): [PostId, PostId][] {
  const legs = legsOf(p);
  if (p.part.kind === 'chip') return legs.slice(0, LEGS).map((leg, i) => [leg, legs[2 * LEGS - 1 - i]!]);
  return legs.slice(1).map((leg, i) => [legs[i]!, leg]);
}
/** Whether a part joins these two posts, either way round. */
export const between = (p: Placed, a: PostId, b: PostId): boolean => (p.a === a && p.b === b) || (p.a === b && p.b === a);

export function place(board: Board, part: Part, a: PostId, b: PostId): Board {
  const fit = canPlace(board, part, a, b);
  if (fit !== 'ok') throw new Error(`Can't place ${part.name} from ${a} to ${b}: ${fit}`);
  return { ...board, placed: [...board.placed, { part, a, b }] };
}

export const lift = (board: Board, id: string): Board => ({ ...board, placed: board.placed.filter(p => p.part.id !== id) });
export const turn = (board: Board, id: string): Board => change(board, id, p => (p.part.kind === 'chip' ? p : { part: p.part, a: p.part.kind === 'transistor' ? p.a : p.b, b: p.part.kind === 'transistor' ? legsOf(p)[2]! : p.a })); // a chip only goes in one way round
export const swap = (board: Board, id: string, part: Part): Board => change(board, id, p => ({ ...p, part: part.kind === 'pack' && p.part.kind === 'pack' ? boxed(part, p.part.off) : part }));
/** The switch belongs to the battery box, so it stays as it is whichever pack goes in. */
const boxed = ({ off: _, ...pack }: Part & { kind: 'pack' }, off?: true): Part => (off ? { ...pack, off } : pack);
/** Works a switch, a door or a battery box. */
export const press = (board: Board, id: string): Board => change(board, id, p => {
  const { part } = p;
  if (part.kind === 'switch') return { ...p, part: { ...part, on: !part.on } };
  if (part.kind === 'door') return { ...p, part: { ...part, open: !part.open } };
  if (part.kind !== 'pack') return p;
  const { off, ...rest } = part;
  return { ...p, part: off ? rest : { ...rest, off: true } };
});
export const hold = (board: Board, id: string, down: boolean): Board => change(board, id, p => (p.part.kind === 'button' ? { ...p, part: { ...p.part, down } } : p));
/** Turns a trimmer, which stops at its ends. Nothing else can be set. */
export const set = (board: Board, id: string, ohms: number): Board =>
  change(board, id, p => (p.part.kind === 'trimmer' ? { ...p, part: { ...p.part, ohms: Math.min(mostOf(p.part), Math.max(0, ohms)) } } : p));
export const mostOf = (part: Part & { kind: 'trimmer' }): number => part.most ?? TRIMMER_MOST;
/** Gives a sensor something else to sense, as far as it goes. */
export const sense = (board: Board, id: string, level: number): Board =>
  change(board, id, p => (p.part.kind === 'sensor' ? { ...p, part: { ...p.part, level: Math.min(SENSES[p.part.of].most, Math.max(SENSES[p.part.of].least, level)) } } : p));
export const withSwitches = (board: Board, on: boolean): Board =>
  ({ ...board, placed: board.placed.map(p => (p.part.kind === 'switch' ? { ...p, part: { ...p.part, on } } : p)) });
export const resetFuse = (board: Board): Board => ({ ...board, fuse: 'ok' });

const change = (board: Board, id: string, fn: (p: Placed) => Placed): Board =>
  ({ ...board, placed: board.placed.map(p => (p.part.id === id ? fn(p) : p)) });

/** How many cells a pack holds. One that isn't a whole number of 1.5 V cells is a tired pack of four. */
export const cellsIn = (volts: number): number => (volts % 1.5 === 0 ? volts / 1.5 : 4);

/** The smaller of two packs with as many cells: AAA, not AA. Packs that don't say how much they hold are full size. */
export const isSmallPack = (part: Part & { kind: 'pack' }): boolean => (part.mah ?? 2000) < 2000;

/** Which posts are joined through parts like these. Two posts are if they give the same answer. */
export function joined({ placed }: Pick<Board, 'placed'>, by: (part: Part) => boolean): (at: PostId) => PostId {
  const next = new Map<PostId, PostId>();
  const find = (at: PostId): PostId => { const to = next.get(at); return to === undefined ? at : find(to); };
  for (const p of placed) {
    if (!by(p.part)) continue;
    const [a, , c] = legsOf(p), to = p.part.kind === 'transistor' ? c! : p.b; // one that's stuck on joins its outer legs
    if (find(a!) !== find(to)) next.set(find(a!), find(to));
  }
  return find;
}
/** Nothing in it to slow current down. */
export const isWire = (part: Part): boolean => part.fault === 'bridged' || (!part.fault && (part.kind === 'wire' || (part.kind === 'switch' && part.on && !part.corroded) || (part.kind === 'button' && part.down) || (part.kind === 'door' && !part.open) || (part.kind === 'trimmer' && part.ohms < 1)));
/** Whether the push can get straight round a battery. */
export const isShorted = (board: Board): boolean => { const find = joined(board, isWire); return board.placed.some(p => p.part.kind === 'pack' && find(p.a) === find(p.b)); };
/** The parts that the push goes straight through on its way round the battery, counting a diode that lies along the way as well as what's stuck on. Null if there's no such way. */
export function straightThrough({ placed }: Pick<Board, 'placed'>): Placed[] | null {
  const pack = placed.find(p => p.part.kind === 'pack' && !p.part.off), came = new Map<PostId, Placed[]>(pack ? [[pack.a, []]] : []), next = pack ? [pack.a] : [];
  for (let at = next.shift(); at !== undefined; at = next.shift()) for (const p of placed) {
    const both = isWire(p.part), [a, , c] = legsOf(p), to = p.part.kind === 'transistor' ? c! : p.b, on = (both || (p.part.kind === 'diode' && !p.part.fault)) && a === at ? to : both && to === at ? a! : null;
    if (on !== null && !came.has(on)) { came.set(on, [...came.get(at)!, ...(p.part.kind === 'wire' ? [] : [p])]); next.push(on); }
  }
  return pack ? came.get(pack.b) ?? null : null;
}

/** Whether current crosses the part from its a post to its b post. Inside a pack it runs from minus to plus. */
export const crossesFromA = (part: Part, amps: number): boolean => amps > 0 !== (part.kind === 'pack');

const DEAD_LED = 'Dead LED';
/** Something that died on the mat, which shows. One that was already broken when it was found looks like any other. */
export const isBlown = (part: Part): boolean => !!part.fault && ((part.kind === 'bulb' && part.name.startsWith('Blown ')) || (part.kind === 'led' && part.name.startsWith(DEAD_LED)) || (part.kind === 'transistor' && part.name.startsWith('Dead ')) || (part.kind === 'capacitor' && part.name.startsWith('Burst ')));
const blow = (part: Part): Part => ({ ...part, fault: part.kind === 'transistor' ? 'bridged' : 'open', name: part.kind === 'led' ? part.name.replace(/^LED/, DEAD_LED) : `${part.kind === 'transistor' ? 'Dead' : part.kind === 'capacitor' ? 'Burst' : 'Blown'} ${part.name[0]!.toLowerCase()}${part.name.slice(1)}` });
/** What's left once something has given out: a popped fuse, or a part that has blown, burst, or died stuck on. */
export const fail = (board: Board, id: string, what: 'blew' | 'burst' | 'overvolts' | 'overheated'): Board =>
  (what === 'blew' && board.placed.some(p => p.part.id === id && p.part.kind === 'pack') ? { ...board, fuse: 'popped' } : change(board, id, p => ({ ...p, part: blow(p.part) })));

/** Works out the readings. Too much through any pack, either way, pops the fuse. Too much for a bulb or an LED kills it, which can overload the next. */
export function settle(board: Board, solver: typeof solve = solve): { board: Board; reading: Reading | null; popped: boolean; blown: string[] } {
  const reading = solver(circuit(board));
  const amps = (p: Placed) => Math.abs(reading?.amps(p.part.id) ?? 0);
  if (board.placed.some(p => p.part.kind === 'pack' && amps(p) > FUSE_AMPS)) {
    const popped: Board = { ...board, fuse: 'popped' };
    return { board: popped, reading: solver(circuit(popped)), popped: true, blown: [] };
  }
  const tooMuch = (p: Placed) => (p.part.kind === 'bulb' ? amps(p) * p.part.ohms > BLOWS_AT * p.part.volts : p.part.kind === 'led' && amps(p) > LED_LIMIT);
  const over = board.placed.filter(tooMuch).map(p => p.part.id);
  if (!over.length) return { board, reading, popped: false, blown: [] };
  const next = settle(over.reduce((b, id) => change(b, id, p => ({ ...p, part: blow(p.part) })), board), solver);
  return { ...next, blown: [...over, ...next.blown] };
}

/** The reading if no LED could die, with the dead ones whole again. */
export const unharmed = (board: Board): Reading | null =>
  solve(circuit({ ...board, placed: board.placed.map(p => (p.part.kind === 'led' && isBlown(p.part) ? { ...p, part: { ...p.part, fault: undefined } } : p)) }));

/** Whether a part only works on a mat with rails. */
export const needsBench = (part: Part): boolean => !['pack', 'wire', 'switch', 'bulb', 'resistor', 'motor', 'trimmer', 'gauge', 'led'].includes(part.kind);
function circuit(board: Board): SimPart[] {
  return board.placed.map(({ part, a, b }): SimPart => {
    const at = { id: part.id, a, b };
    if (part.fault) return part.fault === 'bridged' ? { ...at, kind: 'resistance', ohms: WIRE_OHMS } : { ...at, kind: 'open' };
    switch (part.kind) {
      case 'pack': return board.fuse === 'ok' ? { ...at, kind: 'pack', volts: part.volts } : { ...at, kind: 'open' };
      case 'wire': return { ...at, kind: 'resistance', ohms: WIRE_OHMS };
      case 'switch': return part.on ? { ...at, kind: 'resistance', ohms: part.corroded ?? WIRE_OHMS } : { ...at, kind: 'open' };
      case 'bulb': case 'resistor': case 'motor': return { ...at, kind: 'resistance', ohms: part.ohms };
      case 'trimmer': return { ...at, kind: 'resistance', ohms: Math.max(WIRE_OHMS, part.ohms) }; // 0 ohms couldn't be solved
      case 'gauge': return { ...at, kind: 'resistance', ohms: GAUGE_OHMS };
      case 'led': return { ...at, kind: 'led' };
      default: throw new Error(`A ${part.kind} needs the bench`); // see rails.ts, and needsBench
    }
  });
}
