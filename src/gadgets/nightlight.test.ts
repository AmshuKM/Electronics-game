import { describe, expect, test } from 'vitest';
import { post as p } from '../mat/board';
import { nightLight } from './nightlight';
import { open } from './playing';

const A = p(3, 1), B = p(2, 2), DAY = 720, DARK = 0.14;
const upTo = { middle: () => open(nightLight).sense(DARK), blame: () => upTo.middle().measure(A, '-').sense(DAY), across: () => upTo.blame().choose("The transistor isn't opening"), mend: () => upTo.across().measure(B, '-'), works: () => upTo.mend().swap('transistor', 'transistor'), guess: () => upTo.works().choose('What if the sensor and the resistor swap places?') };

test('every card, in order, from the note to the end', () => {
  const g = open(nightLight), seen: string[] = [], look = () => { if (seen.at(-1) !== g.step) seen.push(g.step); return g; };
  look().sense(DARK); expect(g.amps('led')).toBeGreaterThan(0.015); look().measure(A, '-').sense(DAY); look().choose("The transistor isn't opening"); look().measure(B, '-'); look().swap('transistor', 'transistor'); look();
  expect(g.amps('led')).toBeLessThan(5e-4); g.choose('What if the sensor and the resistor swap places?'); look().choose('It comes on by day, and goes off at night'); look().choose('Swap them for me'); look().sense(DARK).sense(DAY); look(); expect(g.title).toMatch(/You called it/); g.wait(); expect(g.amps('led')).toBeGreaterThan(0.015);
  g.choose('Put them back'); look(); expect(seen).toEqual(['try', 'middle', 'blame', 'across', 'mend', 'works', 'guess', 'swap', 'answer', 'end']); expect(g.title).toBe('The night light works again');
});
test('what it reads is explained only when it is so, and as something that has happened', () => {
  const g = upTo.middle().measure(A, '-'); expect(g.say).toBe("A read 0.8 V, with the sensor in the dark. That's enough push to close a transistor."); g.sense(DAY); expect(g.say).toBe("A read 0.2 V, with the sensor in the light. That's hardly any push."); g.choose("The transistor isn't opening").measure(B, '-'); expect(g.say).toMatch(/^There was no push across the transistor, with the sensor in the light\. A switch with no push across it is a closed switch/);
  const h = open(nightLight).lift('top').measure(A, '-'); expect(h.say).not.toMatch(/^A read/);
});
test('testing the old transistor off the mat finds the fault as well', () => { const g = open(nightLight).lift('transistor').test('transistor'); expect(g.g.did.has('found')).toBe(true); expect(g.step).toBe('mend'); expect(g.say).toMatch(/^Stuck on/); expect(g.body).toMatch(/where the old one was/); });
test('mended before the fault is found, it asks how they knew', () => { const g = open(nightLight).swap('transistor', 'transistor'); expect(g.step).toBe('early'); g.choose('Carry on'); expect(g.step).toBe('works'); expect(open(nightLight).swap('transistor', 'transistor').choose('Let me see').step).toBe('try'); });
describe('out of the usual order, the card says what is different and no more', () => {
  const states: [string, (g: ReturnType<typeof open>) => unknown, RegExp][] = [
    ['a part off', g => g.lift('for-led'), /Something has changed \| The 68 ohm resistor is off the mat/], ['two parts off', g => g.lift('for-led', 'led'), /2 parts are off the mat/], ['an extra wire', g => g.put('wire', p(0, 2), p(1, 2)), /There's an extra wire on the mat, across the LED/],
    ['the LED turned', g => g.do({ type: 'turn', id: 'led' }), /The LED lies the other way round/], ['the box off', g => g.press('pack'), /The battery box is switched off/], ['a short', g => g.put('wire', '+', '-').wait(0.1), /The fuse has popped \| The extra wire lets the battery's push straight round/],
  ];
  for (const from of ['try', 'middle', 'across', 'mend'] as const) for (const [what, act, says] of states) test(`${what}, at "${from}"`, () => { const g = from === 'try' ? open(nightLight) : upTo[from](); act(g); expect(g.card).toMatch(says); });
  test('a new transistor the wrong way round', () => { const g = upTo.mend().swap('transistor', 'transistor'), id = g.g.board.placed.find(q => q.part.kind === 'transistor')!.part.id, h = upTo.mend().lift('transistor'); h.do({ type: 'place', part: h.make('transistor'), a: p(3, 2), b: '-' }); expect(h.card).toMatch(/other way round/); expect(g.step).toBe('works'); expect(id).not.toBe('transistor'); });
  test('taken apart after it was mended, no card says that it works', () => { const g = upTo.works().lift('led'); expect(g.step).toBe('changed'); });
});
test('wired in another way, the card does not speak of posts that have nothing to do with it', () => {
  const g = open(nightLight).swap('transistor', 'transistor').choose('Carry on').lift('top', 'wire-1'); g.put('r10000', '+', p(0, 3)); g.put('wire', p(0, 3), p(3, 2)); expect(g.step).toBe('works'); expect(g.body).not.toMatch(/\bA (has|rises)/); expect(upTo.works().body).toMatch(/\bA rises/);
});
test('the what-if by hand, and a reload in the middle of it', () => {
  const g = upTo.guess().choose('It works just the same').lift('top', 'sensor'), [top, sensor] = ['top', 'sensor'].map(id => g.g.aside.find(q => q.id === id)!); g.do({ type: 'place', part: sensor!, a: '+', b: p(0, 1) }).reload(); expect(g.step).toBe('swap');
  g.do({ type: 'place', part: top!, a: A, b: '-' }).sense(DARK).sense(DAY); expect(g.step).toBe('answer'); expect(g.title).not.toMatch(/You called it/); g.reload(); expect(g.step).toBe('answer'); g.choose('Put them back'); expect(g.step).toBe('end'); expect(g.g.wiped).toBe(true); g.do({ type: 'undo' }); expect(g.step).toBe('changed');
});
test('a transistor put back with its middle leg on the wrong post has moved, and turning it round is no help', () => {
  const g = open(nightLight).lift('transistor'); g.do({ type: 'place', part: g.g.aside[0]!, a: 'r2c2', b: 'r3c2' }); expect(g.card).toMatch(/^Something has changed \| The transistor isn't where it was\./); expect(g.hints[1]).toMatch(/^Lift it off\. Then tap row 4, column 3 for its middle leg, then B\./);
});
test('having them swapped is not the answer. Seeing it in the light and in the dark is', () => {
  const g = open(nightLight).swap('transistor', 'transistor').choose('Carry on').choose('What if the sensor and the resistor swap places?').choose('It comes on by day, and goes off at night').choose('Swap them for me'); expect(g.step).toBe('swap'); expect(g.body).toMatch(/^Slide the light up and down, and watch what the LED does\./); g.sense(700); expect(g.step).toBe('swap'); g.sense(0.1); expect(g.step).toBe('answer');
});
