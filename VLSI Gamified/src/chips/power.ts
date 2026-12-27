// What the Power House's jobs have in common: the card for mending one, the rows of the table, and a few words that they all use.
import type { Outcome, Step } from '../game/story';
import type { Timing } from '../power/line';
import type { Plan } from '../power/plan';

export const PLAY = 'Try anything you like. Undo takes it back, and Reset brings back what you started with.';
export const SLOWEST = 'look at how long each gate takes, and start with the slowest';
export const PUT_BACK = 'put it back as it was, and see where the time goes';
const isUnchanged = (g: Plan) => g.drawing === g.chip.drawing;
/** Whether it's still as it was found, and has been set going. */
export const watched = (g: Plan) => isUnchanged(g) && g.sent > 0;

/** The card for mending it. Once something has changed, it says what that did. */
export const mendPlan = (title: string, body: string, nudge: string, exact: string, then = 'Look for the gate that takes longest, and ask what it has to fill.'): Step<Plan> => ({
  id: 'mend',
  title: g => (isUnchanged(g) ? title : 'Not quite'),
  body: g => (isUnchanged(g) ? body : `${g.chip.instead(g.word)} If you're part of the way there, carry on.`),
  hints: [g => (isUnchanged(g) ? nudge : then), g => (isUnchanged(g) ? exact : `Press Reset to put it back as it was. ${exact}`)],
  done: g => g.word === 'works',
});

const ticks = (n: number) => `${Math.round(n)} ticks`;
export const inTime = (name: string, { ticks: takes }: Timing, within: number): Outcome => ({ name, want: `within ${within}`, is: ticks(takes), right: takes <= within });
/** The gate that holds everything up. */
export function slowest({ stages }: Timing): Outcome {
  const most = Math.max(...stages.map(s => s.ticks));
  return { name: 'The slowest gate', want: '', is: `gate ${stages.findIndex(s => s.ticks === most) + 1}: ${Math.round(most)}`, right: null };
}
