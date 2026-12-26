import { describe, expect, test } from 'vitest';
import { post as p } from '../mat/board';
import { open } from './playing';
import { stairLight } from './stairlight';

const A = p(1, 2), C = p(3, 2);
const upTo = { paper: () => open(stairLight).wait().tap('button').wait(), blame: () => { const g = upTo.paper().measure(A, '-'); g.bench.speed = 60; g.wait(0.6); g.bench.speed = 1; return g; }, test: () => upTo.blame().choose('The capacitor leaks'), mend: () => upTo.test().lift('capacitor').test('capacitor'), works: () => upTo.mend().put('c100', C, '-'), tired: () => upTo.works().choose('What if the battery is tired?').choose('Just as long') };

test('every card, in order, from the note to the end', () => {
  const g = open(stairLight), seen: string[] = [], look = () => { if (seen.at(-1) !== g.step) seen.push(g.step); return g; };
  look().wait().tap('button').wait(); expect(g.amps('bulb')).toBeGreaterThan(0.09); look().measure(A, '-').wait(5); expect(g.step).toBe('paper'); g.bench.speed = 60; g.wait(0.5); look(); g.bench.speed = 1; g.choose('The capacitor leaks'); look().lift('capacitor').test('capacitor'); expect(g.say).toMatch(/it leaks/); look().put('c100', C, '-'); look(); expect(g.body).toMatch(/about 11 seconds/);
  g.choose('What if the battery is tired?'); look().choose('Just as long'); look().swap('pack', 'tired'); expect(g.body).toMatch(/^The tired pack is in/); g.wait().tap('button').wait(9); expect(g.step).toBe('tired'); g.wait(3); look(); expect(g.title).toMatch(/You called it/); g.choose('Finish'); look();
  expect(seen).toEqual(['try', 'paper', 'blame', 'test', 'mend', 'works', 'guess', 'tired', 'answer', 'end']); expect(g.title).toBe('The stair light works again');
});
test('leads put on once it has already stalled show that too, and the card says how to see it from the start', () => { const g = upTo.paper(); g.bench.speed = 60; g.wait(0.6); g.bench.speed = 1; expect(g.body).toMatch(/switch the battery box off and on/); g.measure(A, '-'); expect(g.step).toBe('blame'); });
test('pressing again while it is on is said not to start it over, and only then', () => { const g = upTo.works(); g.wait(12); g.tap('button'); expect(g.say).toBe(''); g.wait(3).tap('button'); expect(g.say).toMatch(/doesn't start it over/); g.wait(8.6); expect(g.amps('bulb')).toBeLessThan(0.001); g.tap('button'); expect(g.say).toBe(''); });
test('a capacitor of the wrong size is told what it does', () => { expect(upTo.mend().put('c10', C, '-').card).toMatch(/It goes out too soon \| On an imagined copy, the light was out again in 1\.\d seconds/); expect(upTo.mend().put('c1000', C, '-').card).toMatch(/It stays on too long \| On an imagined copy, the light was still on after a minute/); });
test('mended first, and wired another way', () => { const g = open(stairLight).swap('capacitor', 'c100'); expect(g.step).toBe('early'); g.choose('Carry on').lift('wire-6', 'capacitor'); expect(g.step).toBe('changed'); });
describe('out of the usual order, the card says what is different and no more', () => {
  for (const from of ['try', 'paper', 'test', 'mend'] as const) for (const [what, act, says] of [
    ['a part off', g => g.lift('pull-up'), /The 10,000 ohm resistor is off the mat/], ['the chip off', g => g.lift('chip'), /The timer chip is off the mat/], ['the box off', g => g.press('pack'), /The battery box is switched off/], ['a wire off', g => g.lift('wire-1'), /One of the wires is off the mat/],
  ] as [string, (g: ReturnType<typeof open>) => unknown, RegExp][]) test(`${what}, at "${from}"`, () => { const g = from === 'try' ? open(stairLight) : upTo[from](); act(g); expect(g.card).toMatch(says); });
});
test('taking the bulb out, or the battery away, is not going out by itself', () => { const g = upTo.tired().swap('pack', 'tired').wait().tap('button').wait(1).lift('bulb').wait(); expect(g.step).toBe('tired'); const h = upTo.tired().swap('pack', 'tired').wait().tap('button').wait(1).press('pack').wait(); expect(h.step).toBe('tired'); });
test('a bigger resistor only takes longer with a good capacitor, and what is said of it says so', async () => {
  const { imagine } = await import('../bench/trial'), { but, found, stairLight: good } = await import('../mat/circuits');
  const gets = (placed: typeof good) => { const m = imagine({ placed: but(placed, 'timing', { ohms: 220_000 }), fuse: 'ok' }); m.hold('button', true); m.go(0.1); m.hold('button', false); let most = 0; m.go(60, () => { most = Math.max(most, m.volts('r1c2')); }); return most; };
  expect(gets(good)).toBeGreaterThan(3.9); expect(gets(found.stairLight)).toBeLessThan(3); // on the mat as it's found, a bigger one leaves it further short
  const blame = stairLight.steps.find(s => s.id === 'blame')!; expect(blame.choices!.find(c => c.label === 'The resistor is too big')!.reply).toMatch(/^Not the resistor\. With a good capacitor, a bigger one only takes longer\.$/);
});
test('a press after the button was held until the capacitor was full does start it over, so nothing is said of the last one', () => {
  const g = open(stairLight).swap('capacitor', 'c100').wait(); g.do({ type: 'hold', id: 'button', down: true }); g.bench.speed = 60; g.wait(0.3); g.bench.speed = 1; expect(g.amps('bulb')).toBeGreaterThan(0.09); g.do({ type: 'hold', id: 'button', down: false }, { type: 'hold', id: 'button', down: true }); expect(g.say).not.toMatch(/doesn't start it over/);
  const h = open(stairLight).swap('capacitor', 'c100').wait().tap('button').wait(3).do({ type: 'hold', id: 'button', down: true }); expect(h.say).toMatch(/doesn't start it over/);
});
test('what is said of the chip is so with the battery off as well', () => {
  const g = upTo.blame(); expect(g.body).toMatch(/The chip was waiting for 4, so it went on waiting\./); g.press('pack').wait().choose('The chip is broken'); expect(g.say).toBe('Not the chip. It lets go when leg 6 gets to 4 V, and leg 6 never got there.');
});
test('the tired pack is only timed with a capacitor like the one it is compared with', () => {
  const g = upTo.works().choose('What if the battery is tired?').choose('Just as long').swap('pack', 'tired'), old = g.g.board.placed.find(q => q.part.kind === 'capacitor')!.part.id; g.swap(old, 'c10').tap('button').wait(3); expect(g.step).toBe('tired'); expect(g.card).toMatch(/^Something has changed \| There's a 10 \u00b5F capacitor on the mat, and this needs a 100/); expect(g.hints[1]).toMatch(/^Tap 100 \u00b5F, then tap the capacitor/);
  g.swap(g.g.board.placed.find(q => q.part.kind === 'capacitor')!.part.id, 'c100').tap('button').wait(13); expect(g.step).toBe('answer');
});
test('a chip goes back with one tap, and the hint says so', () => expect(open(stairLight).lift('chip').hints[1]).toMatch(/Then tap row 3, column 1 for its leg 1\./));
test('what is said of a second press is still so once the light has gone out', () => {
  const g = open(stairLight).swap('capacitor', 'c100').wait().tap('button').wait(3).tap('button'), said = "It was still on from the last press, and a press while it's on doesn't start it over."; expect(g.say).toBe(said); g.wait(10); expect(g.amps('bulb')).toBeLessThan(0.001); expect(g.say).toBe(said);
});
