// What the Clock Tower's jobs have in common: the card for mending one, and a few words that they all use.
import type { Step } from '../game/story';
import type { Turn } from '../clock/turn';

export const GO_ON = 'Try anything you like. Undo takes it back, and Reset brings back what you started with.';
export const CHART = 'read the chart from left to right, and find the first moment that goes wrong';
export const AS_IT_WAS = 'put it back as it was, and read the chart from left to right';
const isUnchanged = (g: Turn) => g.drawing === g.chip.drawing;
/** Whether it's still as it was found, and has been set going. */
export const seen = (g: Turn) => (isUnchanged(g) && g.sent > 0 ? ['found'] : []);

/** The card for mending it. Once something has changed, it says what that did. */
export const mendTurn = (title: string, body: string, nudge: string, exact: string, then: string): Step<Turn> => ({
  id: 'mend',
  title: g => (isUnchanged(g) ? title : 'Not quite'),
  body: g => (isUnchanged(g) ? body : `${g.chip.instead(g.word)} If you're part of the way there, carry on.`),
  hints: [g => (isUnchanged(g) ? nudge : then), g => (isUnchanged(g) ? exact : `Press Reset to put it back as it was. ${exact}`)],
  done: g => g.word === 'works',
});
