import { describe, expect, test } from 'vitest';
import { post as p } from '../mat/board';
import { doorbell } from './doorbell';
import { open } from './playing';

const A = p(3, 1);
const upTo = { paper: () => open(doorbell).wait().tap('button').wait(), blame: () => upTo.paper().measure(A, '-').tap('button').wait(0.4), test: () => upTo.blame().choose("The capacitor isn't holding what it should"), mend: () => upTo.test().lift('capacitor').test('capacitor'), works: () => upTo.mend().put('c220', A, '-'), swap: () => upTo.works().choose('What if the capacitor is twice as big?').choose('It rings for about twice as long') };

test('every card, in order, from the note to the end', () => {
  const g = open(doorbell), seen: string[] = [], look = () => { if (seen.at(-1) !== g.step) seen.push(g.step); return g; };
  look().wait().tap('button').wait(0.4); expect(g.amps('chime')).toBeLessThan(0.001); look().measure(A, '-'); expect(g.step).toBe('paper'); g.tap('button').wait(0.4); look().choose("The capacitor isn't holding what it should"); look().lift('capacitor').test('capacitor'); expect(g.say).toMatch(/dried out/); look().put('c220', A, '-'); look();
  g.tap('button').wait(2); expect(g.amps('chime')).toBeGreaterThan(0.025); g.choose('What if the capacitor is twice as big?'); look().choose('It rings for about twice as long'); look(); const old = g.g.board.placed.find(q => q.part.kind === 'capacitor')!.part.id; g.swap(old, 'c470'); expect(g.body).toMatch(/^The big one is in/);
  g.wait(0.2).tap('button').wait(6); expect(g.step).toBe('swap'); g.wait(6); look(); expect(g.title).toMatch(/You called it/); g.choose('Finish'); look(); expect(seen).toEqual(['try', 'paper', 'blame', 'test', 'mend', 'works', 'guess', 'swap', 'answer', 'end']); expect(g.title).toBe('The doorbell works again');
});
test('slowed 10 times, the story still moves on', () => { const g = upTo.paper(); g.bench.speed = 0.1; g.measure(A, '-').tap('button').wait(3); expect(g.step).toBe('blame'); });
test('a capacitor that is too small is told how long it rang, and never rounded up to pass', () => { const g = upTo.mend().put('c47', A, '-'); expect(g.step).toBe('mend'); expect(g.card).toMatch(/It doesn't ring for long enough \| On an imagined copy, the chime was down to half in 0\.9 seconds/); });
test('one put in backwards bursts, and the card says to fit another the other way round', () => {
  const g = upTo.mend().put('c220', '-', A); expect(g.title).toBe('The capacitor is the other way round'); g.do({ type: 'hold', id: 'button', down: true }).wait(1.5).do({ type: 'hold', id: 'button', down: false }).wait(); expect(g.card).toMatch(/The capacitor has burst \|.*other way round/); expect(g.hints[1]).toMatch(/tap A, then the minus rail/);
});
test('testing it first, mending it first, and a reload with the new one in hand', () => {
  const g = open(doorbell).lift('capacitor').test('capacitor'); expect(g.step).toBe('mend'); g.reload(); expect(g.step).toBe('mend'); expect(g.body).toMatch(/where the old one was/); g.put('c220', A, '-'); expect(g.step).toBe('works'); const h = open(doorbell).swap('capacitor', 'c220'); expect(h.step).toBe('early'); expect(h.body).toMatch(/test the old capacitor/); expect(h.choose('Carry on').step).toBe('works');
});
describe('out of the usual order, the card says what is different and no more', () => {
  for (const from of ['try', 'paper', 'test', 'mend'] as const) for (const [what, act, says] of [
    ['a part off', g => g.lift('base'), /The 10,000 ohm resistor is off the mat/], ['an extra wire', g => g.put('wire', p(0, 1), p(1, 1)), /There's an extra wire on the mat, across the 100 ohm resistor/], ['the box off', g => g.press('pack'), /The battery box is switched off/],
  ] as [string, (g: ReturnType<typeof open>) => unknown, RegExp][]) test(`${what}, at "${from}"`, () => { const g = from === 'try' ? open(doorbell) : upTo[from](); act(g); expect(g.card).toMatch(says); });
});
test('the what-if asks for the big one again if it comes out', () => { const g = upTo.swap(); expect(g.body).toMatch(/^Swap the 470/); const id = g.g.board.placed.find(q => q.part.kind === 'capacitor')!.part.id; g.swap(id, 'c470').lift('c' in g ? '' : g.g.board.placed.find(q => q.part.kind === 'capacitor')!.part.id); expect(g.body).toMatch(/^Swap the 470|^Put the 470/); });
test('mended with the big one first, it still has to be heard again before anything is compared', () => {
  const g = open(doorbell).swap('capacitor', 'c470').tap('button').wait(8); g.choose('Carry on').choose('What if the capacitor is twice as big?'); expect(g.step).toBe('guess'); g.choose('It rings for about twice as long'); expect(g.step).toBe('swap'); g.tap('button').wait(12); expect(g.step).toBe('answer');
});
test('a capacitor that has burst is not one to put back', () => {
  const burst = () => { const g = open(doorbell).do({ type: 'turn', id: 'capacitor' }).do({ type: 'hold', id: 'button', down: true }); g.bench.speed = 60; g.wait(1); g.bench.speed = 1; g.do({ type: 'hold', id: 'button', down: false }); expect(g.title).toBe('The capacitor has burst'); return g; };
  const big = burst().swap('capacitor', 'c470'); expect(big.card).toBe("Something has changed | There's a 470 \u00b5F capacitor where the 220 \u00b5F capacitor was. Swap it for a new one like that, or press Reset."); expect(big.hints[1]).toBe('Tap 220 \u00b5F, then tap the 470 \u00b5F capacitor.');
  const off = burst().lift('capacitor'); expect(off.card).toBe("Something has changed | The 220 \u00b5F capacitor is off the mat, and it won't work again. Put a new one where it was, or press Reset."); expect(off.hints).toEqual(['The tray never runs out.', 'Tap 220 \u00b5F, then tap A, then the minus rail.']);
});
