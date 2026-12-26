// What sits where on the mat, what fits, the fuse, and bulbs and LEDs that die. Every function returns a new board.
import { solve, WIRE_OHMS, type PostId, type Reading, type SimPart } from '../sim/solve';

export type { PostId, Reading };
export const ROWS = 4, COLS = 5, FUSE_AMPS = 2;
export const BLOWS_AT = 1.5; // times the voltage a bulb is made for
export const LED_LIMIT = 0.03; // amps
export const TRIMMER_MOST = 5000, TRIMMER_STEP = 100, GAUGE_OHMS = 1e6; // the slider in index.html has the same end and steps
export const TRICKLE = 3e-7, FLOWING = 0.0005; // amps. Under the first it's only the simulator's leaks, and too little to move a gauge. Under the second the meter would say 0 mA
export const post = (row: number, col: number): PostId => `r${row}c${col}`;

/** open: nothing gets through. bridged: current goes straight past it. */
export type Part = { id: string; name: string; fault?: 'open' | 'bridged' } & (
  | { kind: 'pack'; volts: number; mah?: number } // mah: how much it holds, where that matters
  | { kind: 'wire' }
  | { kind: 'switch'; on: boolean }
  | { kind: 'bulb'; ohms: number; volts: number } // volts is what it's made for
  | { kind: 'resistor'; ohms: number }
  | { kind: 'led' } // current can only go from its a post to its b post
  | { kind: 'motor'; ohms: number } // current from a to b turns it forwards
  | { kind: 'trimmer'; ohms: number } // as it's turned now, 0 to TRIMMER_MOST
  | { kind: 'gauge' }); // a is its plus side
export interface Placed { part: Part; a: PostId; b: PostId }
export interface Board { placed: Placed[]; fuse: 'ok' | 'popped' }
export type Fit = 'ok' | 'same-post' | 'too-far' | 'taken';

/** Most parts reach one post along a row or column. A wire reaches anywhere. */
export function canPlace(board: Board, part: Part, a: PostId, b: PostId): Fit {
  if (a === b) return 'same-post';
  const [ar = 0, ac = 0] = rowCol(a), [br = 0, bc = 0] = rowCol(b);
  const isWire = part.kind === 'wire';
  if (!isWire && Math.abs(ar - br) + Math.abs(ac - bc) !== 1) return 'too-far';
  const taken = board.placed.some(p => (p.part.kind === 'wire') === isWire && between(p, a, b));
  return taken ? 'taken' : 'ok';
}
/** Whether a part joins these two posts, either way round. */
export const between = (p: Placed, a: PostId, b: PostId): boolean => (p.a === a && p.b === b) || (p.a === b && p.b === a);
const rowCol = (p: PostId) => (p.match(/\d+/g) ?? []).map(Number);

export function place(board: Board, part: Part, a: PostId, b: PostId): Board {
  const fit = canPlace(board, part, a, b);
  if (fit !== 'ok') throw new Error(`Can't place ${part.name} from ${a} to ${b}: ${fit}`);
  return { ...board, placed: [...board.placed, { part, a, b }] };
}

export const lift = (board: Board, id: string): Board => ({ ...board, placed: board.placed.filter(p => p.part.id !== id) });
export const turn = (board: Board, id: string): Board => change(board, id, p => ({ part: p.part, a: p.b, b: p.a }));
export const swap = (board: Board, id: string, part: Part): Board => change(board, id, p => ({ ...p, part }));
export const press = (board: Board, id: string): Board =>
  change(board, id, p => (p.part.kind === 'switch' ? { ...p, part: { ...p.part, on: !p.part.on } } : p));
/** Turns a trimmer, which stops at its ends. Nothing else can be set. */
export const set = (board: Board, id: string, ohms: number): Board =>
  change(board, id, p => (p.part.kind === 'trimmer' ? { ...p, part: { ...p.part, ohms: Math.min(TRIMMER_MOST, Math.max(0, ohms)) } } : p));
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
  for (const { part, a, b } of placed) if (by(part) && find(a) !== find(b)) next.set(find(a), find(b));
  return find;
}
/** Nothing in it to slow current down. */
export const isWire = (part: Part): boolean => part.fault === 'bridged' || (!part.fault && (part.kind === 'wire' || (part.kind === 'switch' && part.on) || (part.kind === 'trimmer' && part.ohms < 1)));
/** Whether the push can get straight round a battery. */
export const isShorted = (board: Board): boolean => { const find = joined(board, isWire); return board.placed.some(p => p.part.kind === 'pack' && find(p.a) === find(p.b)); };

/** Whether current crosses the part from its a post to its b post. Inside a pack it runs from minus to plus. */
export const crossesFromA = (part: Part, amps: number): boolean => amps > 0 !== (part.kind === 'pack');

const DEAD_LED = 'Dead LED';
/** A bulb or an LED that died on the mat, which shows. One that was already broken when it was found looks like any other. */
export const isBlown = (part: Part): boolean => !!part.fault && ((part.kind === 'bulb' && part.name.startsWith('Blown ')) || (part.kind === 'led' && part.name.startsWith(DEAD_LED)));
const blow = (part: Part): Part => ({ ...part, fault: 'open', name: part.kind === 'led' ? part.name.replace(/^LED/, DEAD_LED) : `Blown ${part.name[0]!.toLowerCase()}${part.name.slice(1)}` });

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

function circuit(board: Board): SimPart[] {
  return board.placed.map(({ part, a, b }): SimPart => {
    const at = { id: part.id, a, b };
    if (part.fault) return part.fault === 'bridged' ? { ...at, kind: 'resistance', ohms: WIRE_OHMS } : { ...at, kind: 'open' };
    switch (part.kind) {
      case 'pack': return board.fuse === 'ok' ? { ...at, kind: 'pack', volts: part.volts } : { ...at, kind: 'open' };
      case 'wire': return { ...at, kind: 'resistance', ohms: WIRE_OHMS };
      case 'switch': return part.on ? { ...at, kind: 'resistance', ohms: WIRE_OHMS } : { ...at, kind: 'open' };
      case 'bulb': case 'resistor': case 'motor': return { ...at, kind: 'resistance', ohms: part.ohms };
      case 'trimmer': return { ...at, kind: 'resistance', ohms: Math.max(WIRE_OHMS, part.ohms) }; // 0 ohms couldn't be solved
      case 'gauge': return { ...at, kind: 'resistance', ohms: GAUGE_OHMS };
      case 'led': return { ...at, kind: 'led' };
    }
  });
}
