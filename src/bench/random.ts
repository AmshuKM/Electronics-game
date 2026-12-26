// Mats laid out at random, for tests. Only tests use this.
import { canPlace, chipAt, COLS, lift, MINUS, place, PLUS, post, ROWS, sense, set, turn, type Board, type Part, type PostId } from '../mat/board';
import * as circuits from '../mat/circuits';

/** The same run of numbers for the same seed, from 0 up to 1. */
export function dice(seed: number) {
  let s = seed;
  const next = () => (s = (s * 48271) % 2147483647) / 2147483647;
  return { next, pick: <T>(all: readonly T[]): T => all[Math.floor(next() * all.length)]!, chance: (p: number) => next() < p };
}
export type Dice = ReturnType<typeof dice>;
type Fresh = Part extends infer P ? (P extends Part ? Omit<P, 'id'> : never) : never;
export const POSTS: PostId[] = [PLUS, ...Array.from({ length: ROWS * COLS }, (_, i) => post(Math.floor(i / COLS), i % COLS)), MINUS];
const OHMS = [47, 100, 470, 1000, 4700, 10_000, 47_000, 100_000, 1_000_000];

/** A part of any kind that goes on a mat with rails, but the battery. */
export function anyPart({ pick, next, chance }: Dice): Fresh {
  const kind = pick(['wire', 'wire', 'wire', 'resistor', 'resistor', 'resistor', 'capacitor', 'capacitor', 'transistor', 'transistor', 'led', 'diode', 'bulb', 'motor', 'chip', 'button', 'switch', 'door', 'sounder', 'sensor', 'trimmer', 'gauge'] as const);
  switch (kind) {
    case 'wire': return { name: 'Wire', kind };
    case 'resistor': return { name: 'Resistor', kind, ohms: pick(OHMS) };
    case 'capacitor': { const farads = pick([1e-7, 2.2e-7, 1e-6, 1e-5, 1e-4, 4.7e-4]); return { name: 'Capacitor', kind, farads, ...(chance(0.15) && { leak: 1e5 }) }; }
    case 'transistor': case 'diode': return { name: kind, kind };
    case 'led': return { name: 'LED', kind };
    case 'bulb': return { name: 'Bulb', kind, ohms: 60, volts: 6 };
    case 'motor': return { name: 'Motor', kind, ohms: 12, size: 'small' };
    case 'chip': return { name: 'Chip', kind, type: pick(['timer', 'timer', 'comparator', 'op-amp'] as const) };
    case 'button': return { name: 'Button', kind, down: false };
    case 'switch': return { name: 'Switch', kind, on: chance(0.5) };
    case 'door': return { name: 'Door switch', kind, open: chance(0.5) };
    case 'sounder': return { name: 'Buzzer', kind, ohms: 200, sound: 'buzzer' };
    case 'sensor': { const of = pick(['light', 'warmth', 'weight'] as const); return { name: 'Sensor', kind, of, level: of === 'light' ? 10 ** (next() * 4 - 1) : next() * 5 }; }
    case 'trimmer': return { name: 'Dial', kind, ohms: Math.round(next() * 50_000), most: 50_000 };
    case 'gauge': return { name: 'Gauge', kind, full: 2 };
  }
}
/** Somewhere this part would fit, or null after a few tries. */
export function anyPlace(board: Board, part: Part, { pick }: Dice): { a: PostId; b: PostId } | null {
  for (let i = 0; i < 40; i++) {
    const a = part.kind === 'chip' ? chipAt(pick([post(2, 0), post(2, 1)]))! : pick(POSTS), b = part.kind === 'chip' ? a.replace('r2', 'r1') : pick(POSTS);
    if (canPlace(board, part, a, b) === 'ok') return { a, b };
  }
  return null;
}
export function anyMat(d: Dice, parts: number): Board {
  let board: Board = { placed: [{ part: { id: 'pack', name: '6 V pack', kind: 'pack', volts: d.pick([4.5, 6]) }, a: PLUS, b: MINUS }], fuse: 'ok' };
  for (let i = 0; i < parts; i++) { const part = { ...anyPart(d), id: `p${i}` } as Part, at = anyPlace(board, part, d); if (at) board = { ...board, placed: [...board.placed, { part, ...at }] }; }
  return board;
}
const { nightLight, doorbell, stairLight, doorAlarm, porchLight, deskFan, handMixer, fridgeAlarm, kitchenScale, cookerFan, found } = circuits;
const CIRCUITS = [nightLight, doorbell, stairLight, doorAlarm, porchLight, deskFan, handMixer, fridgeAlarm, kitchenScale, cookerFan, ...Object.values(found)];
/** One of the ten circuits, mended or as found, after a few changes that a learner might make. */
export function muddled(d: Dice, changes: number): Board {
  let board: Board = { placed: d.pick(CIRCUITS), fuse: 'ok' };
  for (let i = 0; i < changes; i++) {
    const { part } = d.pick(board.placed), kind = d.pick(['lift', 'turn', 'move', 'add', 'add', 'slide'] as const);
    if (part.kind === 'pack') continue;
    if (kind === 'turn') board = turn(board, part.id);
    if (kind === 'slide') board = part.kind === 'sensor' ? sense(board, part.id, part.of === 'light' ? 10 ** (d.next() * 4 - 1) : d.next() * 60) : part.kind === 'trimmer' ? set(board, part.id, d.next() * 50_000) : board;
    if (kind === 'lift' || kind === 'move') board = lift(board, part.id);
    const more = kind === 'move' ? part : kind === 'add' ? ({ ...anyPart(d), id: `extra-${i}` } as Part) : null, at = more && anyPlace(board, more, d);
    if (at) board = place(board, more, at.a, at.b);
  }
  return board;
}
