// What the machines have in common: trying a program out, and the cards that every story has.
import { createChip, share, type Chip } from '../chip/chip';
import type { Program } from '../chip/compile';
import type { Choice, Game, Step, Text } from '../game/game';

export const OUTPUT = 15, BUTTON = 14, LAMPS = [13, 12, 11, 10]; // the four lamps that show a number, biggest bit first
export const MS = 1000; // microseconds
export const TOO_MANY = 50_000; // changes: far more than any program that works would make

/** Runs a program on a chip of its own, with the button up and down in turn for so many milliseconds each. */
export function tryOut(program: Program, ...upDown: number[]): Chip {
  const chip = createChip(program);
  upDown.forEach((ms, i) => {
    chip.hold(BUTTON, i % 2 === 1);
    for (let left = ms; left > 0; left -= 100) if (chip.edges.length < TOO_MANY) chip.run(Math.min(100, left) * MS);
  });
  return chip;
}

export interface Stretch { level: number; from: number; lasts: number } // microseconds
/** How long a pin stayed at each level, once it had first changed. The last one is still going. */
export function stretches({ edges, now }: Chip, pin = OUTPUT): Stretch[] {
  const mine = edges.filter(e => e.pin === pin);
  return mine.map((e, i) => ({ level: e.level, from: e.at, lasts: (mine[i + 1]?.at ?? now) - e.at }));
}

/** The number that a row of lamps is showing. */
export const numberOn = (chip: Pick<Chip, 'level'>, pins = LAMPS) => pins.reduce((n, pin) => n * 2 + chip.level(pin), 0);
/** The same, once it has settled: a program may put the lamps out for a moment each time it draws them. */
export function settledOn(chip: Chip): number {
  const seen = Array.from({ length: 9 }, () => { chip.run(1.3 * MS); return numberOn(chip); });
  return seen.reduce((best, n) => (seen.filter(s => s === n).length > seen.filter(s => s === best).length ? n : best));
}

/** How much of the time a pin is on for, over the last little while: where a needle points, or how bright a lamp looks. */
export const levelOn = (chip: Chip, pin = OUTPUT, ms = 40) => share(chip, pin, ms * MS);

/** Where a clock's hand is, in seconds, when each pulse on its pin moves it on by one, and where it should be. Both start from its first pulse. */
export function handOf(chip: Pick<Chip, 'now' | 'rises' | 'began'>, pin: number): { hand: number; right: number } {
  const began = chip.began(pin);
  if (began === null) return { hand: 0, right: 0 };
  const hand = chip.rises(pin) - 1, passed = (chip.now - began) / 1e6, late = passed - hand;
  return { hand, right: late > -0.15 && late < 1.15 ? hand : Math.floor(passed) }; // a tick that's a moment early or late isn't wrong
}

const isUnchanged = (g: Game) => g.loaded === g.machine.program;
export const ran = (g: Game, ms: number) => g.running && g.chip.now >= ms * MS;
/** Whether the learner's evidence is about the program as it was found. */
export const asFound = (g: Game) => isUnchanged(g) && !g.chip.stopped;

export const PICK = 'Change anything you like and load it. Reset puts the old program back.';
const EITHER_WAY = "Pick any answer. You'll find out either way.";

/** The card for mending it. Once the program has been changed, it says what the change did. A near miss can have hints of its own. */
export const mend = (title: string, body: string, nudge: string, exact: string, near: Record<string, [nudge: string, exact: string, title?: string, body?: string]> = {}): Step => ({
  id: 'mend',
  title: g => (isUnchanged(g) ? title : near[g.trial]?.[2] ?? 'Not quite'),
  body: g => (isUnchanged(g) ? body : near[g.trial]?.[3] ?? g.machine.instead(g.trial)),
  hints: [
    g => (isUnchanged(g) ? nudge : near[g.trial]?.[0] ?? 'Go one line at a time, and look for the first line that does something you didn\'t expect.'),
    g => (isUnchanged(g) ? exact : near[g.trial]?.[1] ?? `Press Reset to put the old program back. ${exact}`),
  ],
  done: g => g.trial === 'works',
});

/** The three cards of a prediction: guess, find out, and the answer. */
export function whatIf({ body, hint, right, wrong, how, howHints, sheet, choices, seen, answer, because }: {
  body: string; hint: string; right: string; wrong: string[]; how: string; howHints: [Text, Text];
  sheet?: string; // the program to try, for anyone whose repair looks nothing like the one this describes
  choices?: Choice[]; // something else to do about it, such as breaking a part
  seen(g: Game): boolean; answer: string; because: string;
}): Step[] {
  const guesses: Choice[] = [...wrong.map(label => ({ label, did: 'guess:wrong' })), { label: right, did: 'guess:right' }];
  if (guesses.length > 2) [guesses[1], guesses[2]] = [guesses[2]!, guesses[1]!]; // the right one isn't always last
  return [
    { id: 'guess', title: 'Guess before you look', body, hints: [hint, EITHER_WAY], choices: guesses, done: g => g.did.has('guess:right') || g.did.has('guess:wrong') || seen(g) },
    { id: 'try', title: 'Now find out', body: how, hints: howHints, choices: [...(sheet ? [{ label: 'Write it for me', sheet }] : []), ...(choices ?? [])], done: seen },
    {
      id: 'answer', title: g => (g.did.has('guess:right') ? `${answer}. You called it.` : answer), body: because,
      hints: ['Put it back the way it was, and compare the two.', PICK], choices: [{ label: 'Finish', did: 'finish' }], done: g => g.did.has('finish'),
    },
  ];
}

export const ending = (title: string, how = "You found the fault by going one line at a time, not by guessing. That's how real programs get mended: look for the first line that doesn't do what you expected."): Step => ({
  id: 'end', title,
  body: g => `${g.did.has('found') ? how
    : 'You got it going again. Next time, try finding the fault first: go one line at a time until something doesn\'t do what you expected.'} The lighthouse keeps your working program, whatever is on the mat now.`,
  hints: ['Try changing some of the numbers.', PICK],
  choices: [{ label: 'Back to the lighthouse', leave: true }, { label: 'Break it again', again: true }],
  done: () => false,
});

export const early = (what: string): Step => ({
  id: 'early', title: 'That fixed it. How did you know?',
  body: `${what}, and it counts. To see how you could have been sure, put the old program back and go one line at a time.`,
  hints: ['Watch the strip under the mat for a while.', PICK],
  choices: [{ label: 'Carry on', did: 'early-seen' }, { label: 'Let me see', again: true }],
  done: g => g.did.has('early-seen'),
});
