// What every chip's story is made of, whichever bench it's on, and how it moves on.
import type { GameEvent } from './game';

/** As much of a game as its story needs to know. */
export interface Told { did: ReadonlySet<string>; stepId: string; word: string; drawing: string }
export type Text<G> = string | ((g: G) => string);
export const say = <G>(text: Text<G>, g: G): string => (typeof text === 'function' ? text(g) : text);
export interface Choice {
  label: string; did?: string; reply?: string; again?: true;
  draws?: string; // a whole drawing or recipe that this puts on the mat
  leave?: true; // back to the city; the app handles it
}
export interface Step<G> { id: string; title: Text<G>; body: Text<G>; hints: [Text<G>, Text<G>]; choices?: Choice[]; done(g: G): boolean }
export interface Check { says: string; done: boolean }
export interface Story<G> {
  drawing: string; // as it's found
  steps: Step<G>[]; // must include "works", and "mend" if something is broken
  early?: Step<G>; // shown when it's mended before the fault was found
  /** For a design brief, where nothing is broken: which card fits, and a list of how it does so far. */
  brief?: { step(g: G): string; checks(g: G): Check[] };
}

export const isMended = (g: Pick<Told, 'word'>) => g.word === 'works';
export const stepIn = <G extends Told>({ steps, early }: Story<G>, g: G): Step<G> => steps.find(s => s.id === g.stepId) ?? early ?? steps[0]!;

/**
 * Until the chip has been mended, the card follows the drawing, so it may step back.
 * From "works" onwards it only moves forwards.
 */
export function follow<G extends Told>({ steps, early, brief, drawing }: Story<G>, g: G): string {
  const works = steps.findIndex(s => s.id === 'works');
  let i = steps.findIndex(s => s.id === g.stepId);
  if (i < works) {
    if (isMended(g)) {
      if (early && !g.did.has('found') && !(g.stepId === early.id && early.done(g))) return early.id;
      i = works;
    } else if (brief) return brief.step(g);
    else if (g.drawing !== drawing) return 'mend';
    else {
      i = 0;
      while (i < works - 1 && steps[i]!.done(g)) i++;
    }
  }
  while (i >= works && i < steps.length - 1 && steps[i]!.done(g)) i++;
  return steps[i]!.id;
}

/** One line of a job's table: what was tried or measured, what it should be, and what it is. */
export interface Outcome { name: string; want: string; is: string; right: boolean | null } // null: neither, only worth knowing
/** A job on a bench of cards, at the Foundry or the Power House. Its drawing is text of some other kind. */
export interface Tale<G> extends Story<G> {
  name: string;
  note: string; // from whoever works here
  heads: [tried: string, want: string, is: string];
  instead(word: string): string;
  whatIf: string[]; // the words that the prediction at the end leads to, so they aren't given away
  notice(g: G): string[];
}
export interface Playing<G> extends Told { chip: Tale<G>; rows: Outcome[]; past: string[]; say: string; hint: 0 | 1 | 2; event: GameEvent | null }
export type TellAction = { type: 'undo' } | { type: 'choose'; index: number } | { type: 'stuck' } | { type: 'again' };

const LONGEST_PAST = 60;
/** Notes what has just been seen, and moves the story on. */
export function finish<G extends Playing<G>>(g: G): G {
  const did = new Set(g.did);
  for (const fact of g.chip.notice(g)) did.add(fact);
  const next = { ...g, did: did.size === g.did.size ? g.did : did }, stepId = follow(g.chip, next);
  return stepId === g.stepId ? next : { ...next, stepId, hint: 0 };
}
/** What follows from a change: one step back is kept, and something is said if it has broken what the story is done with. */
export function changed<G extends Playing<G>>(was: G, to: G, remember = true): G {
  const next = finish({ ...to, past: remember ? [...was.past, was.drawing].slice(-LONGEST_PAST) : to.past }), { steps, brief, whatIf, instead } = was.chip;
  const isPast = steps.findIndex(s => s.id === next.stepId) >= steps.findIndex(s => s.id === 'works');
  return { ...next, event: isMended(next) && !isMended(was) ? 'lit' : next.event, say: isPast && !brief && !isMended(next) && !whatIf.includes(next.word) ? instead(next.word) : '' };
}
/** What every such bench does alike. g is the game with nothing said yet, and "put" swaps in another drawing. */
export function tell<G extends Playing<G>>(was: G, g: G, action: TellAction, start: () => G, put: (g: G, drawing: string, event: GameEvent) => G): G {
  const step = stepIn(was.chip, was), choice = action.type === 'choose' ? step.choices?.[action.index] : undefined;
  if (action.type === 'again' || choice?.again) return start();
  switch (action.type) {
    case 'undo': {
      const last = g.past.at(-1);
      return last === undefined ? { ...g, say: "There's nothing to undo." } : changed(g, put({ ...g, past: g.past.slice(0, -1) }, last, 'lift'), false);
    }
    case 'choose':
      if (!choice || choice.leave) return was;
      if (choice.draws) return changed(g, put(g, choice.draws, 'place'));
      return finish(choice.did ? { ...g, did: new Set(g.did).add(choice.did) } : { ...g, say: choice.reply ?? '', event: 'wrong' as const });
    case 'stuck': {
      const hint = g.hint === 0 ? 1 : 2;
      return { ...g, hint, say: say(step.hints[hint - 1]!, g) };
    }
  }
}
