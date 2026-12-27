// What the Foundry's jobs have in common: the card for mending a recipe, and a few words that they all use.
import type { Step } from '../game/story';
import type { Run } from '../wafer/job';
import type { Do } from '../wafer/wafer';

export const TRY = 'Try anything you like. Undo takes it back, and Reset brings the old recipe back.';
export const UNFOUND = 'go along the recipe a card at a time, until one leaves the wafer in a way you didn\'t expect';
export const EARLY = 'put the old recipe back, and go along it a card at a time';
const isUnchanged = (g: Run) => g.drawing === g.chip.drawing;
/** Whether the card that's picked is this one, and the recipe is still the one that was found. */
export const sees = (g: Run, does: Do) => isUnchanged(g) && g.cards[g.at - 1]?.does === does;

/** The card for mending it. Once the recipe has been changed, it says what the change did. */
export const mendRecipe = (title: string, body: string, nudge: string, exact: string): Step<Run> => ({
  id: 'mend',
  title: g => (isUnchanged(g) ? title : 'Not quite'),
  body: g => (isUnchanged(g) ? body : `${g.chip.instead(g.word)} If you're part of the way there, carry on.`),
  hints: [
    g => (isUnchanged(g) ? nudge : 'Go along the recipe a card at a time, and stop at the first one that does something you didn\'t want, or nothing at all.'),
    g => (isUnchanged(g) ? exact : `Press Reset to bring the old recipe back. ${exact}`),
  ],
  done: g => g.word === 'works',
});
