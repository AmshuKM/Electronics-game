// What more than one gadget's story needs to know about the mat, and remarks that are true of any of them.
import type { Action, Game, Spare } from '../game/game';
import { between, canPlace, isBlown, lift, place, resetFuse, settle, swap, withSwitches, type Board, type Part, type Placed, type PostId } from '../mat/board';

export const PICK = "Pick an answer below when you're ready.";

export const onMat = (g: Game, id: string): boolean => g.board.placed.some(p => p.part.id === id);
export const switchOn = (g: Game): boolean => g.board.placed.some(p => p.part.kind === 'switch' && p.part.on);
export const anyBlown = (g: Game): boolean => g.board.placed.some(p => isBlown(p.part));
/** Every part where it was at the start and nothing added, blown or cured. Only the switch may have changed. */
export const asFound = (board: Board, start: Placed[]): boolean => board.placed.length === start.length
  && start.every(s => board.placed.some(p => p.part.id === s.part.id && p.part.fault === s.part.fault && p.part.name === s.part.name && p.a === s.a && p.b === s.b));

export const lower = (name: string): string => name[0]!.toLowerCase() + name.slice(1);

// Not crypto.randomUUID(): browsers hide it when a phone opens the dev server over the home network.
type Fresh = Part extends infer P ? (P extends Part ? Omit<P, 'id'> : never) : never;
export const spare = (id: string, label: string, part: Fresh): Spare =>
  ({ id, label, make: () => ({ ...part, id: `${id}-${Math.random().toString(36).slice(2, 8)}` }) as Part });

/** A card's words for the way the mat is now. */
export interface Words { title: string; body: string; hint: string }

/** A popped fuse comes before anything else, since nothing can light until it's reset. */
export function fuseWords({ board }: Game): Words | null {
  if (board.fuse === 'ok') return null;
  const title = 'The fuse has popped';
  const ready = resetFuse(board);
  return settle(ready).popped || settle(withSwitches(ready, true)).popped
    ? { title, body: "Something lets the battery's push straight round. Take that away, then press the fuse.", hint: 'Look for a wire that lets the push get round without going through a bulb. Lift it off, then tap Press the fuse.' }
    : { title, body: 'The fuse has popped, so nothing can light until you press it.', hint: 'Tap Press the fuse.' };
}

/** Light that the switch doesn't control. */
export function switchWords({ board }: Game, glows: (board: Board) => boolean): Omit<Words, 'title'> | null {
  if (!glows(withSwitches(board, false))) return null;
  return board.placed.some(p => p.part.kind === 'switch')
    ? { body: "The push has found a way round the switch, so it can't turn everything off. Take that way round off the mat.", hint: 'Look for what joins one side of the switch to the other, and lift it off.' }
    : { body: "There's a light on, but no switch to turn it off. Put one back where it was.", hint: 'Tap New switch, then tap the two posts where it was.' };
}

type Mend = Omit<Words, 'title'>;
/** What to do next at the mending step, so the instructions always fit the mat. It never claims that one new part isn't enough. */
export function mending(g: Game, broken: string, good: Part, glows: (board: Board) => boolean,
  say: { swap(part: Part): Mend; join(a: PostId, b: PostId): Mend; unbridge?: Mend; blown: Mend; other: Mend }): Mend {
  const { board } = g, { start, fixed } = g.gadget;
  const fuse = fuseWords(g);
  if (fuse) return fuse;

  const brokenFirst = (p: Placed, q: Placed) => +(q.part.id === broken) - +(p.part.id === broken);
  const swapped = board.placed.filter(p => p.part.kind === good.kind).sort(brokenFirst).find(p => fixed(swap(board, p.part.id, good)));
  if (swapped) return say.swap(swapped.part);

  const places = start.filter(p => p.part.kind === good.kind).sort(brokenFirst);
  const fits = (on: Board, { a, b }: Placed) => canPlace(on, good, a, b) === 'ok' && fixed(place(on, good, a, b));
  const gap = places.find(p => fits(board, p));
  if (gap) return say.join(gap.a, gap.b);
  const bridged = (p: Placed) => { const wire = board.placed.find(q => q.part.kind === 'wire' && between(q, p.a, p.b)); return !!wire && fits(lift(board, wire.part.id), p); };
  if (say.unbridge && places.some(bridged)) return say.unbridge;

  const loose = switchWords(g, glows);
  if (loose) return loose;
  if (anyBlown(g)) return say.blown;
  const missing = start.filter(s => s.part.id !== broken && !onMat(g, s.part.id) && !board.placed.some(p => p.part.kind === s.part.kind && between(p, s.a, s.b)));
  const hint = 'Press Reset to put everything back where it was.';
  if (missing.length === 1) return { body: `${sentence(called(missing[0]!.part))} is off the mat as well. Put it back where it was, or press Reset.`, hint };
  if (missing.length) return { body: `${missing.length} parts are off the mat as well. Put them back where they were, or press Reset.`, hint };
  return say.other;
}

export const sentence = (words: string): string => words[0]!.toUpperCase() + words.slice(1);
/** "bulb 6", or "the lamp bulb" for one without a number. */
export const called = (part: Part): string => (/\d$/.test(part.name) ? lower(part.name) : `the ${lower(part.name)}`);

/** Why the meter reads nothing anywhere, if that's how it is. */
export const deadMat = (g: Game): string | null =>
  g.board.fuse === 'popped' ? 'Nothing anywhere: the fuse has popped.'
    : g.board.placed.some(p => p.part.kind === 'pack') ? null : "Nothing anywhere: there's no battery.";

/** Remarks about light that the switch doesn't control, and about working on something while it's lit. */
export function aboutSwitch(g: Game, action: Action, glows: (board: Board) => boolean, say: { round: string; none: string }): string | null {
  const alwaysOn = (board: Board) => glows(withSwitches(board, false));
  if (alwaysOn(g.board)) return g.board.placed.some(p => p.part.kind === 'switch') ? say.round : say.none;
  const was = g.before?.board;
  return ['lift', 'swap', 'turn'].includes(action.type) && was && glows(was) && !alwaysOn(was)
    ? "That works, but switch off first next time. It's a good habit for any repair." : null;
}

/** What a lifted part's reading on the meter means. */
export function aboutTest(part: Part, text: string): string {
  const it = /\d$/.test(part.name) ? lower(part.name) : `this ${part.kind}`;
  if (part.fault) return `No path. Current can't get through ${it}, so it's broken.`;
  if (text === 'no path') return "No path, because it's switched off. That's how a switch stops the current.";
  return `${text}. Current can get through, so this one's fine.`;
}
