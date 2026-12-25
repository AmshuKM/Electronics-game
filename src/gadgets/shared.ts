// What more than one gadget's story needs to know about the mat, and remarks that are true of any of them.
import type { Action, Game, Spare } from '../game/game';
import { between, canPlace, isBlown, lift, place, swap, withSwitches, type Board, type Part, type Placed } from '../mat/board';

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

/** What would finish the repair from here, so the instructions always fit the mat. */
export type Repair = { how: 'swap'; part: Part } | { how: 'join' | 'unbridge' | 'muddled' };
export function repair(g: Game, broken: string, good: Part): Repair {
  const { a, b } = g.gadget.start.find(p => p.part.id === broken)!, { fixed } = g.gadget;
  const fits = (board: Board) => canPlace(board, good, a, b) === 'ok' && fixed(place(board, good, a, b));
  const there = g.board.placed.filter(p => between(p, a, b)).map(p => p.part), same = there.find(p => p.kind === good.kind);
  if (same && fixed(swap(g.board, same.id, good))) return { how: 'swap', part: same };
  if (fits(g.board)) return { how: 'join' };
  const wire = there.find(p => p.kind === 'wire');
  return { how: wire && fits(lift(g.board, wire.id)) ? 'unbridge' : 'muddled' };
}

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
