// One game state and one function that changes it. No drawing, and nothing about any particular gadget.
import { lift, place, press, resetFuse, settle, swap, turn, type Board, type Part, type Placed, type PostId, type Reading } from '../mat/board';

export type Action =
  | { type: 'press'; id: string } | { type: 'lift'; id: string } | { type: 'turn'; id: string }
  | { type: 'place'; part: Part; a: PostId; b: PostId } | { type: 'swap'; id: string; part: Part }
  | { type: 'measure'; post: PostId } | { type: 'choose'; index: number }
  | { type: 'stuck' } | { type: 'reset-fuse' } | { type: 'undo' } | { type: 'again' };
export type GameEvent = 'press' | 'place' | 'lift' | 'probe' | 'fuse' | 'lit' | 'wrong';

type Text = string | ((g: Game) => string);
export interface Choice { label: string; did?: string; reply?: string; again?: true }
export interface Step { id: string; title: Text; body: Text; hints: [string, string]; choices?: Choice[]; done(g: Game): boolean }
export interface Spare { id: string; label: string; make(): Part }

/** A gadget is a description: its parts, its fault, its spares and its story. */
export interface Gadget {
  id: string;
  labels: Record<PostId, string>;
  start: Placed[];
  spares: Spare[];
  steps: Step[]; // must include one called "works", reached once the gadget is mended
  early: Step; // shown when it is mended before the fault was found
  fixed(board: Board): boolean;
  lit(board: Board): boolean;
  warmth(g: Game): number;
  remark(g: Game, action: Action): string | null;
}

export interface Game {
  gadget: Gadget;
  board: Board;
  aside: Part[];
  before: { board: Board; aside: Part[] } | null;
  reading: Reading | null;
  shown: Record<PostId, number>;
  did: ReadonlySet<string>;
  stepId: string;
  say: string;
  hint: 0 | 1 | 2;
  event: GameEvent | null;
}

const FUSE_POPPED = "The fuse popped. Something let the battery's push straight round with nothing to slow it down. Take that away, then press the fuse.";
const UNSOLVED = "The mat can't work this circuit out, so it's gone quiet. Undo your last change and try another way.";

export function start(gadget: Gadget): Game {
  const board: Board = { placed: gadget.start, fuse: 'ok' };
  return {
    gadget, board, aside: [], before: null, reading: settle(board).reading, shown: {},
    did: new Set(), stepId: gadget.steps[0]!.id, say: '', hint: 0, event: null,
  };
}

export const stepOf = (g: Game): Step => g.gadget.steps.find(s => s.id === g.stepId) ?? g.gadget.early;

export function play(game: Game, action: Action): Game {
  const choice = action.type === 'choose' ? stepOf(game).choices?.[action.index] : undefined;
  if (action.type === 'again' || choice?.again) return start(game.gadget);

  const g: Game = { ...game, say: '', event: null };
  switch (action.type) {
    case 'press': {
      const next = change(g, press(g.board, action.id), 'press');
      const on = next.board.placed.some(p => p.part.id === action.id && p.part.kind === 'switch' && p.part.on);
      return finish(on ? did(next, 'switched-on') : next, action);
    }
    case 'turn': return finish(change(g, turn(g.board, action.id), 'place'), action);
    case 'lift': return finish(change(g, lift(g.board, action.id), 'lift', withOff(g, action.id)), action);
    case 'place': return finish(change(g, place(g.board, action.part, action.a, action.b), 'place', without(g.aside, action.part)), action);
    case 'swap': return finish(change(g, swap(g.board, action.id, action.part), 'place', without(withOff(g, action.id), action.part)), action);
    case 'reset-fuse': return finish(change(g, resetFuse(g.board), 'press'), action);
    case 'undo': return g.before ? finish({ ...change(g, g.before.board, 'place', g.before.aside), before: null }, action) : game;
    case 'measure': return finish(measure(g, action.post), action);
    case 'choose':
      if (!choice) return game;
      return finish(choice.did ? did(g, choice.did) : { ...g, say: choice.reply ?? '', event: 'wrong' }, action);
    case 'stuck': {
      const hint = g.hint === 0 ? 1 : 2;
      return finish({ ...g, hint, say: stepOf(g).hints[hint - 1]! }, action);
    }
  }
}

const did = (g: Game, what: string): Game => ({ ...g, did: new Set(g.did).add(what) });

/** Original parts are kept to one side when they come off. Spares just go back to the tray. */
const withOff = (g: Game, id: string): Part[] => {
  const part = g.board.placed.find(p => p.part.id === id)?.part;
  return part && g.gadget.start.some(p => p.part.id === id) ? [...g.aside, part] : g.aside;
};
const without = (aside: Part[], part: Part): Part[] => aside.filter(p => p.id !== part.id);

/** Settles a changed board. Old meter readings no longer describe it, so they go. */
function change(g: Game, board: Board, event: GameEvent, aside = g.aside): Game {
  const settled = settle(board);
  const lights = !g.gadget.lit(g.board) && g.gadget.lit(settled.board);
  return {
    ...g, aside, board: settled.board, reading: settled.reading, shown: {},
    before: { board: g.board, aside: g.aside },
    event: settled.popped ? 'fuse' : lights ? 'lit' : event,
    say: settled.popped ? FUSE_POPPED : '',
  };
}

function measure(g: Game, at: PostId): Game {
  if (!g.reading) return g;
  const next: Game = { ...g, shown: { ...g.shown, [at]: g.reading.volts(at) }, event: 'probe' };
  const label = g.gadget.labels[at];
  const live = g.board.fuse === 'ok' && g.board.placed.some(p => p.part.kind === 'pack') && g.board.placed.some(p => p.part.kind === 'switch' && p.part.on);
  return label && live ? did(next, `measured:${label}`) : next;
}

/** Moves the story on, then decides what to say. */
function finish(g: Game, action: Action): Game {
  const next = advance(g);
  const say = !next.reading ? UNSOLVED : next.say || next.gadget.remark(next, action) || '';
  return { ...next, say, hint: next.stepId === g.stepId ? next.hint : 0 };
}

function advance(g: Game): Game {
  const { steps, early, lit, fixed } = g.gadget;
  const works = steps.findIndex(s => s.id === 'works');
  let i = steps.findIndex(s => s.id === g.stepId);
  if (i < 0) {
    if (!early.done(g)) return g;
    i = works;
  }
  while (i < steps.length - 1 && steps[i]!.done(g)) i++;
  const beforeFound = i < works && !g.did.has('blamed') && lit(g.board) && fixed(g.board);
  return { ...g, stepId: beforeFound ? early.id : steps[i]!.id };
}

/** One decimal place, and never "-0.0". */
export const showVolts = (volts: number): string => (Math.abs(volts) < 0.05 ? 0 : volts).toFixed(1);
export const showMilliamps = (amps: number): string => String(Math.round(Math.abs(amps) * 1000));
