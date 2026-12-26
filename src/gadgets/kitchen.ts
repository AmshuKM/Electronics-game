// What the kitchen's repairs share. They start with only a note and an open mat: what's found out is written down, three hints come when they're asked for, and anyone can be walked through the rest.
import { isFixed, WALKED, type Game, type Step } from '../game/game';
import { MINUS, type PostId } from '../mat/board';
import { blocked, changed, on } from './hall';
import { wired } from './parts';
import { once, type Card } from './shared';

export const walking = (g: Game): boolean => g.did.has(WALKED);

/** Something worth writing down. sees: what's there to be seen just now, as it should be quoted, or true if there's nothing to quote. says: how it's written, in the past tense and with its conditions, since it stays there whatever happens to the mat. */
export interface Note { id: string; sees(g: Game): string | boolean; says: string | ((seen: string) => string) }
const factOf = (id: string, seen: string | true) => `note:${id}=${seen === true ? '' : seen}`;
/** Whether this has been written down. */
export const noted = (g: Game, ...ids: string[]): boolean => ids.every(id => [...g.did].some(f => f.startsWith(factOf(id, true))));
/** What's to be seen now, as facts to keep. Seen again with another reading, the newer one takes its place. */
export const jot = (notes: Note[], g: Game): string[] => notes.flatMap(({ id, sees }) => {
  const seen = sees(g), fact = seen && factOf(id, seen);
  return fact ? [...[...g.did].filter(f => f.startsWith(factOf(id, true)) && f !== fact).map(f => `!${f}`), fact] : [];
});
/** The game once these facts are taken in, for working out what follows from them. */
export const taking = (g: Game, facts: string[]): Game => { const did = new Set(g.did); for (const f of facts) if (f[0] === '!') did.delete(f.slice(1)); else did.add(f); return { ...g, did }; };
/** The notebook, in the order things were found out. */
export const notebook = (notes: Note[]) => (g: Game): string[] => [...g.did].flatMap(fact => {
  const [, id, seen] = /^note:([\w-]+)=(.*)$/.exec(fact) ?? [], note = notes.find(n => n.id === id);
  return note ? [typeof note.says === 'string' ? note.says : note.says(seen!)] : [];
});

export type Hints = [half: string, measure: string, what: string];
/** A card's words as three hints. */
export const asHints = ({ nudge, body, hint }: Card): Hints => [nudge, body, hint];
/** The first step, under the gadget's own name, since a heading has to be true of whatever is on the mat: only the note, the notebook, and three hints that fit the mat as it is. besides: the parts that may be off or new. stops: what comes before anything else, if it isn't the usual. */
export function open({ besides, hints, stops = blocked }: { besides: string[]; hints(g: Game): Hints; stops?(g: Game): Card | null }): Step {
  const first = once(g => ({ card: stops(g) })), all = once((g): { three: Hints } => { const card = first(g).card ?? changed(g, besides); return { three: card ? asHints(card) : hints(g) }; });
  return {
    id: 'open', title: g => first(g).card?.title ?? `The ${g.gadget.name}`, body: g => first(g).card?.body ?? (g.gadget.notebook!(g).length ? '' : "That's all the note says. Measure what you like. What you find out gets written down here."),
    hints: [g => all(g).three[0], g => all(g).three[1], g => all(g).three[2]], open: g => !first(g).card, done: g => walking(g) || isFixed(g),
  };
}
/** Steps that are only there for whoever is being walked through. */
export const guided = (...steps: Step[]): Step[] => steps.map(step => ({ ...step, done: g => !walking(g) || step.done(g) }));

/** Whether either pen reads from this post to the minus rail, or to another. */
export function reads(g: Game, post: PostId, from: PostId = MINUS): boolean {
  const { black, blue } = g.leads, same = wired(g.board);
  return on(g, post, from) || (!!blue && !!black && same(blue) === same(post) && same(black) === same(from) && same(post) !== same(from));
}
/** Whether both pens are on these two, whichever is on which. */
export const both = (g: Game, a: PostId, b: PostId): boolean => { const { red, black, blue } = g.leads, same = wired(g.board), is = (lead: PostId | null | undefined, post: PostId) => !!lead && same(lead) === same(post); return is(black, MINUS) && ((is(red, a) && is(blue, b)) || (is(red, b) && is(blue, a))); };
