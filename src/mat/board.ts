// What sits where on the mat, what fits, the fuse, and bulbs that blow. Every function returns a new board.
import { solve, WIRE_OHMS, type PostId, type Reading, type SimPart } from '../sim/solve';

export type { PostId, Reading };
export const ROWS = 4, COLS = 5, FUSE_AMPS = 2;
export const BLOWS_AT = 1.5; // times the voltage a bulb is made for
export const post = (row: number, col: number): PostId => `r${row}c${col}`;

export type Part = { id: string; name: string; fault?: 'open' } & (
  | { kind: 'pack'; volts: number }
  | { kind: 'wire' }
  | { kind: 'switch'; on: boolean }
  | { kind: 'bulb'; ohms: number; volts: number }); // volts is what it's made for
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
export const withSwitches = (board: Board, on: boolean): Board =>
  ({ ...board, placed: board.placed.map(p => (p.part.kind === 'switch' ? { ...p, part: { ...p.part, on } } : p)) });
export const resetFuse = (board: Board): Board => ({ ...board, fuse: 'ok' });

const change = (board: Board, id: string, fn: (p: Placed) => Placed): Board =>
  ({ ...board, placed: board.placed.map(p => (p.part.id === id ? fn(p) : p)) });

/** Whether current crosses the part from its a post to its b post. Inside a pack it runs from minus to plus. */
export const crossesFromA = (part: Part, amps: number): boolean => amps > 0 !== (part.kind === 'pack');

/** A bulb that blew on the mat, which shows. A bulb that was already broken when it was found looks like any other. */
export const isBlown = (part: Part): boolean => part.kind === 'bulb' && !!part.fault && part.name.startsWith('Blown ');
const blow = (part: Part): Part => ({ ...part, fault: 'open', name: `Blown ${part.name[0]!.toLowerCase()}${part.name.slice(1)}` });

/** Works out the readings. Too much through any pack, either way, pops the fuse. Too much across a bulb blows it, which can overload the next. */
export function settle(board: Board, solver: typeof solve = solve): { board: Board; reading: Reading | null; popped: boolean; blown: string[] } {
  const reading = solver(circuit(board));
  const amps = (p: Placed) => Math.abs(reading?.amps(p.part.id) ?? 0);
  if (board.placed.some(p => p.part.kind === 'pack' && amps(p) > FUSE_AMPS)) {
    const popped: Board = { ...board, fuse: 'popped' };
    return { board: popped, reading: solver(circuit(popped)), popped: true, blown: [] };
  }
  const over = board.placed.filter(p => p.part.kind === 'bulb' && amps(p) * p.part.ohms > BLOWS_AT * p.part.volts).map(p => p.part.id);
  if (!over.length) return { board, reading, popped: false, blown: [] };
  const next = settle(over.reduce((b, id) => change(b, id, p => ({ ...p, part: blow(p.part) })), board), solver);
  return { ...next, blown: [...over, ...next.blown] };
}

function circuit(board: Board): SimPart[] {
  return board.placed.map(({ part, a, b }): SimPart => {
    const at = { id: part.id, a, b };
    if (part.fault) return { ...at, kind: 'open' };
    switch (part.kind) {
      case 'pack': return board.fuse === 'ok' ? { ...at, kind: 'pack', volts: part.volts } : { ...at, kind: 'open' };
      case 'wire': return { ...at, kind: 'resistance', ohms: WIRE_OHMS };
      case 'switch': return part.on ? { ...at, kind: 'resistance', ohms: WIRE_OHMS } : { ...at, kind: 'open' };
      case 'bulb': return { ...at, kind: 'resistance', ohms: part.ohms };
    }
  });
}
