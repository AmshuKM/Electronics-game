// Imagined copies of a mat, for finding out what would happen. Nothing done to one touches the real mat.
import { fail, hold, press, sense, set, swap, type Board, type Part, type PostId } from '../mat/board';
import { circuitOf } from '../mat/rails';
import { createLive, type Happening, type Line } from '../sim/live';
import { finish } from './slices';

export { finish };

export type Imagined = ReturnType<typeof imagine>;
/** What to do to an imagined copy, and what was found out. It hands back control now and then, so it can be done in slices between frames. */
export type Trial = (mat: Imagined) => Generator<void, unknown>;

const SLICE = 40; // steps between chances to stop
const TOO_MANY = 100, TOO_SOON = 0.02; // a chip that flips on this often, in this many seconds, isn't doing anything useful
/** A happening that leaves something broken. */
export const broke = (h: Happening): h is Happening & { what: 'blew' | 'burst' | 'overvolts' | 'overheated' } => ['blew', 'burst', 'overvolts', 'overheated'].includes(h.what);

/** The copy starts as if its battery had just been switched on, with everything empty. */
export function imagine(from: Board, options?: { finer?: number; reuse?: boolean }) {
  let board = from, live = createLive(circuitOf(board), options), lines: Line[] = [], ons: number[] = [], flapping = false;
  const change = (to: Board) => { board = to; live.change(circuitOf(board)); };
  const mat = {
    get board() { return board; }, get seconds() { return live.seconds; }, get steps() { return live.steps; }, get failed() { return live.failed; },
    /** Whether a chip has flapped at any time so far. */
    get flapping() { return flapping; },
    press(id: string) { change(press(board, id)); },
    hold(id: string, down: boolean) { change(hold(board, id, down)); },
    set(id: string, ohms: number) { change(set(board, id, ohms)); },
    sense(id: string, level: number) { change(sense(board, id, level)); },
    swap(id: string, part: Part) { change(swap(board, id, part)); },
    /** Off empties everything and forgets everything. */
    battery(on: boolean) {
      board = { ...board, placed: board.placed.map(p => { if (p.part.kind !== 'pack') return p; const { off: _, ...part } = p.part; return { ...p, part: on ? part : { ...part, off: true as const } }; }) };
      live = createLive(circuitOf(board), options);
      ons = []; // its clock starts again
      live.watch(lines);
    },
    /** Lines to say when they're crossed, to the moment. */
    watch(to: Line[]) { live.watch((lines = to)); },
    volts: (post: PostId, from?: PostId) => live.now.volts(post, from ?? '-'),
    amps: (id: string, leg?: number) => live.now.amps(id, leg),
    speed: (id: string) => live.now.speed(id),
    /** Lets time pass, a slice at a go. each runs after every step, and is told how long it was. */
    *wait(seconds: number, each?: (passed: number) => void): Generator<void, Happening[]> {
      const all: Happening[] = [];
      for (let left = seconds; left > 0 && !live.failed;) {
        const from = live.seconds;
        let steps = 0;
        const news = live.go(left, each, () => (steps += 4) >= SLICE);
        for (const h of news) if (h.what === 'high') { ons.push(h.at); if (ons.length > TOO_MANY) flapping ||= h.at - ons.shift()! < TOO_SOON; }
        all.push(...news);
        left = left - (live.seconds - from) > 1e-12 * Math.max(1, live.seconds) ? left - (live.seconds - from) : 0;
        if (left) yield;
      }
      if (live.failed) yield; // no time passes on this mat any more, so whoever is waiting for something has to be stopped from outside
      for (const h of all) if (broke(h)) board = fail(board, h.id, h.what);
      return all;
    },
    go: (seconds: number, each?: (passed: number) => void): Happening[] => finish(mat.wait(seconds, each)),
  };
  return mat;
}
