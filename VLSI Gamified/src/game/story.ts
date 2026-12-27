// What every chip's story is made of, whichever bench it's on, and how it moves on.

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
