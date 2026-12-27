// What the chips have in common: the cards that every story has, and what to say about a drawing that isn't right yet.
import { roads } from '../chip/factory';
import type { Check, Game, Step } from '../game/game';
import type * as story from '../game/story';

/** A drawing between two rails: only what's in between needs writing out. */
export const railed = (wide: number, between: string) => ['b'.repeat(wide), between.trim(), 'b'.repeat(wide)].join('\n');
const isUnchanged = (g: Game) => g.drawing === g.chip.drawing;
export const PICK = 'Draw anything you like. Undo takes it back, and Reset starts the chip again.';
const EITHER_WAY = "Pick any answer. You'll find out either way.";

const INSTEAD: Record<string, string> = {
  short: 'Now power is joined straight to ground. The current goes round that way, and nothing else gets any.',
  adrift: "Now there's at least one case where nothing pulls a wire that matters, so nobody can say what it carries.",
  fights: "Now there's a case where power and ground are joined through open switches. The current pours through, and the chip gets hot.",
  weak: "Now there's a case where the output only gets a weak level.",
  backwards: 'Now it does exactly the opposite of what it should, in every case.',
  'always on': "Now it's always on.",
  'never on': 'Now it never comes on.',
  jams: "It gives the right answers, but there's no tap near enough to one of its switches. One jolt, and it can jam.",
  rules: "It gives the right answers, but it breaks one of the factory's rules, so nobody would make it. The frames show where.",
  wide: "It gives the right answers, but its strips are too wide for the slot.",
};
/** What a drawing does instead, for a chip that has nothing better to say about it. */
export const instead = (words: Record<string, string>) => (word: string): string => words[word] ?? INSTEAD[word] ?? "Now it isn't right in every case. The table shows which.";

/** The card for mending it. Once the drawing has been changed, it says what the change did. A near miss can have words of its own. */
export const mend = (title: string, body: string, nudge: string, exact: string, near: Record<string, [title: string, body: string, nudge: string, exact: string]> = {}): Step => ({
  id: 'mend',
  title: g => (isUnchanged(g) ? title : near[g.word]?.[0] ?? 'Not quite'),
  body: g => (isUnchanged(g) ? body : near[g.word]?.[1] ?? `${g.chip.instead(g.word)} If you're part of the way there, carry on.`),
  hints: [
    g => (isUnchanged(g) ? nudge : near[g.word]?.[2] ?? "Find a case in the table that's wrong, set the inputs to match it, then use Look to follow the wire back from the output."),
    g => (isUnchanged(g) ? exact : near[g.word]?.[3] ?? `Press Reset to put the old drawing back. ${exact}`),
  ],
  done: g => g.word === 'works',
});

export const switchesIn = (g: Pick<Game, 'circuit'>) => new Set(g.circuit.switches.map(s => s.spots)).size;
/** Whether every wire that matters is pulled properly, for the list on a design brief. */
export function pullChecks({ trial: { faults }, circuit }: Game): Check[] {
  const begun = circuit.switches.length > 0 && !faults.has('short');
  return [
    { says: 'Always pulled one way', done: begun && !faults.has('adrift') },
    { says: 'Never pulled both ways', done: begun && !faults.has('fights') },
    { says: 'Always a strong level', done: begun && !faults.has('adrift') && !faults.has('fights') && !faults.has('weak') },
  ];
}
/** The same list with every rule that's kept on one line, for a card that has a story to tell as well. */
export function shortChecks(g: Game): Check[] {
  const all = ruleChecks(g), rules = all.filter(c => !c.says.includes(':')), kept = rules.filter(c => c.done); // the ones with a colon say something about this drawing
  return kept.length > 1 ? [{ says: kept.length === rules.length ? "All the factory's rules are kept" : `${kept.length} of the factory's rules are kept`, done: true }, ...all.filter(c => !kept.includes(c))] : all;
}
/** What the checker says about a chip that gets made: the factory's rules, its slot, and its plan. */
export function ruleChecks(g: Game): Check[] {
  const { factory, chip, circuit } = g, { plan } = chip;
  if (!factory || !chip.factory) return [];
  const { broken, wide } = factory, { well, slot } = chip.factory, begun = circuit.switches.length > 0, list: Check[] = [
    { says: 'A clear square between neighbours', done: !broken.has('close') },
    { says: 'Red goes past every strip', done: !broken.has('flush') },
  ];
  if (well !== undefined) list.push({ says: "Strips on their own side of the well's edge", done: !broken.has('edge') && !broken.has('side') }, { says: 'A tap near every switch', done: !broken.has('far') });
  if (slot !== undefined) list.push({ says: `Fits a slot of ${slot} squares: it takes ${wide}`, done: wide <= slot });
  if (plan) for (const [kind, to] of [['green', 'ground'], ['yellow', 'power']] as const) {
    const has = roads(circuit, kind);
    list.push({ says: `${kind === 'green' ? 'Green' : 'Yellow'} to ${to}: ${has.join(', or ') || 'no road'}`, done: has.join() === plan[kind].join() });
  }
  return list.map(c => ({ ...c, done: begun && c.done }));
}

/** The three cards of a prediction: guess, find out, and the answer. */
export function whatIf<G extends story.Told = Game>({ body, hint, right, wrong, how, howHints, draws, seen, because }: {
  body: string; hint: string; right: string; wrong: [string, string]; how: string; howHints: [story.Text<G>, story.Text<G>];
  draws?: string; // the drawing to try, for when it's a lot of work, or the learner's own looks nothing like the one this describes
  seen(g: G): boolean; because: string;
}): story.Step<G>[] {
  const guesses: story.Choice[] = [{ label: wrong[0], did: 'guess:wrong' }, { label: right, did: 'guess:right' }, { label: wrong[1], did: 'guess:wrong' }];
  return [
    { id: 'guess', title: 'Guess before you look', body, hints: [hint, EITHER_WAY], choices: guesses, done: g => g.did.has('guess:right') || g.did.has('guess:wrong') || seen(g) },
    { id: 'try', title: 'Now find out', body: how, hints: howHints, choices: draws ? [{ label: 'Draw it for me', draws }] : [], done: seen },
    {
      id: 'answer', title: g => (g.did.has('guess:right') ? `${right}. You called it.` : right), body: because,
      hints: ['Undo puts it back, so you can compare the two.', PICK], choices: [{ label: 'Finish', did: 'finish' }], done: g => g.did.has('finish'),
    },
  ];
}

export const ending = <G extends story.Told = Game>(title: string, how: string, unfound = "follow the wire with Look until it carries something you didn't expect", keeps = 'drawing'): story.Step<G> => ({
  id: 'end', title,
  body: g => `${g.did.has('found') ? how
    : `You got it going again. Next time, try finding the fault first: ${unfound}.`} The city keeps your working ${keeps}, whatever is on the mat now.`,
  hints: ['Try building the same thing another way.', PICK],
  choices: [{ label: 'Back to the city', leave: true }, { label: 'Break it again', again: true }],
  done: () => false,
});

export const early = <G extends story.Told = Game>(what: string, how = 'put the old drawing back and follow the wire with Look'): story.Step<G> => ({
  id: 'early', title: 'That mended it. How did you know?',
  body: `${what}, and it counts. To see how you could have been sure, ${how}.`,
  hints: ['Try every case in the table.', PICK],
  choices: [{ label: 'Carry on', did: 'early-seen' }, { label: 'Let me see', again: true }],
  done: g => g.did.has('early-seen'),
});
