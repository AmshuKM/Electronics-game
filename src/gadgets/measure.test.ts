import { expect, test } from 'vitest';
import { post as p, type Board, type Placed } from '../mat/board';
import { bulb, flick, led, mat, ohms, pack, rails, wire } from './mats';
import { meets, now, shown } from './measure';

const near = (board: Board, light: number, nights: number, hottest: number) => { const m = now(board); expect(m.light).toBeCloseTo(light, 0); expect(m.nights).toBeCloseTo(nights, 0); expect(m.hottest).toBeCloseTo(hottest, 0); return m; };
/** One LED behind 47 ohms, with this many 1000 ohm resistors beside that. */
const warm = (many: number) => mat(...rails(2000, [47]).placed, ...Array.from({ length: many }, (_, i): Placed[] => [ohms(1000, p(0, i + 2), p(1, i + 2)), wire(p(0, i + 1), p(0, i + 2)), wire(p(1, i + 1), p(1, i + 2))]).flat());

test("the design's five simple designs pass, and last the hours it says", () => {
  for (const [leds, each, mah, hours, light, nights, hottest] of [[2, 68, 1000, 24, 40.9, 32.6, 20.4], [3, 100, 1000, 23, 43.5, 30.7, 14.5], [2, 47, 2000, 36, 55.9, 47.7, 27.9], [3, 47, 2000, 24, 83.6, 31.9, 27.9], [3, 68, 2000, 33, 61.2, 43.6, 20.4]] as const) {
    const m = near(rails(mah, Array(leds).fill(each)), light, nights, hottest); expect(Math.round(m.hours)).toBe(hours); expect(meets(m)).toBe(true);
  }
  for (const [leds, each] of [[2, 68], [3, 100]] as const) expect(meets(now(rails(2000, Array(leds).fill(each))))).toBe(true);
});
test('just short of each line fails for that reason alone, and just over it passes', () => {
  const dim = near(rails(1000, [68, 100, 1000, 1000]), 38.1, 35, 20.4), short = near(rails(1000, [100, 100, 100, 1000]), 45, 29.6, 14.5), cooked = now(warm(2));
  expect([dim, short].map(m => [m.light >= 40, m.nights >= 30, m.dead, meets(m)])).toEqual([[false, true, 0, false], [true, false, 0, false]]);
  expect(cooked).toMatchObject({ dead: 1, light: 0 }); expect(cooked.would).toBeCloseTo(30.14, 1); expect(meets(cooked)).toBe(false);
  near(warm(1), 29.1, 91.7, 29.1); expect(now(warm(1)).dead).toBe(0);
  expect([rails(1000, [68, 68]), rails(1000, [68, 68, 1000, 1000])].map(b => meets(now(b)))).toEqual([true, true]); // 40.9 mA, and 30.3 nights
});
test('the switch has to stop everything, however it is wired', () => {
  const good = rails(1000, [68, 68]).placed, without = good.filter(q => q.part.kind !== 'switch'), top = wire(p(0, 0), p(0, 1));
  const see = (...placed: Placed[]) => { const m = now(mat(...placed)); return [m.switches, Math.round(m.leak), meets(m)]; };
  expect(see(...good)).toEqual([1, 0, true]);
  expect(see(...without, top)).toEqual([0, 41, false]); // none
  expect(see(...good, top)).toEqual([1, 41, false]); // a wire round it
  expect(see(...without, top, flick(p(3, 3), p(3, 4)))).toEqual([1, 41, false]); // one that's joined to nothing
  expect(see(...without.filter(q => !(q.a === p(2, 1) && q.b === p(2, 0))), top, flick(p(2, 0), p(2, 1)))).toEqual([1, 0, true]); // on the battery's minus side
  expect(see(...rails(1000, [68]).placed, wire(p(1, 0), p(0, 3)), ohms(68, p(0, 3), p(0, 2)), wire(p(0, 2), p(1, 2)), led(p(1, 2), p(2, 2)), wire(p(2, 2), p(2, 1)))).toEqual([1, 20, false]); // it stops one LED of two
});
test('sharing: one tray resistor between them never does it, and two pairs do', () => {
  const together = (mah: number, each: number, many: number) => mat(pack(mah, 'p+', 'p-'), flick('p+', 's'), ohms(each, 's', 'm'), ...Array.from({ length: many }, () => led('m', 'p-')));
  for (const mah of [1000, 2000]) for (const each of [10, 47, 68, 100, 220, 1000]) for (let many = 2; many <= 9; many++) expect(meets(now(together(mah, each, many))), `${many} on ${each}, ${mah}`).toBe(false);
  expect(now(together(2000, 47, 2)).light).toBeCloseTo(30.7, 0); expect(now(together(2000, 10, 5)).nights).toBeCloseTo(20.2, 0);
  const pairs = mat(pack(1000, 'p+', 'p-'), flick('p+', 's'), ...['m', 'n'].flatMap(x => [ohms(68, 's', x), led(x, 'p-'), led(x, 'p-')]));
  near(pairs, 43.7, 30.5, 10.9); expect(meets(now(pairs))).toBe(true);
});
test('two LEDs in a row stay dark, and come to no harm', () => {
  const m = now(mat(pack(2000), flick(p(1, 0), p(1, 1)), ohms(10, p(1, 1), p(1, 2)), led(p(1, 2), p(1, 3)), led(p(1, 3), p(2, 3)), wire(p(2, 3), p(2, 0))));
  expect(m).toMatchObject({ flows: false, dead: 0 }); expect(m.light).toBeCloseTo(0, 3); // the simulator's own tiny leaks
});
test('the old bulb counts for a tenth, and only when it is properly lit', () => {
  const alone = now(mat(pack(2000), bulb(p(1, 0), p(1, 1)), wire(p(1, 1), p(2, 0)))); expect(alone.light).toBeCloseTo(7.5, 1); expect(alone.nights).toBeCloseTo(35.6, 0); expect(alone.led).toBe(0);
  const chain = (x: string) => Array.from({ length: 6 }, (_, i) => bulb(i ? `${x}${i}` : 's', i === 5 ? 'p-' : `${x}${i + 1}`));
  const cheat = now(mat(pack(2000, 'p+', 'p-'), flick('p+', 's'), ohms(47, 's', 'm'), led('m', 'p-'), ...chain('c'), ...chain('d')));
  expect(cheat.light).toBeCloseTo(28, 0); expect(meets(cheat)).toBe(false); // twelve bulbs, all too dim to see
});
test('nothing to judge is not a pass, or a number', () => {
  for (const b of [mat(), mat(led(p(0, 0), p(0, 1))), rails(1000, [68, 68], false), { ...rails(1000, [68, 68]), fuse: 'popped' as const }]) { const m = now(b); expect(m).toMatchObject({ flows: false, light: 0, nights: 0 }); expect(meets(m)).toBe(false); }
  expect(now(mat(pack(2000), ohms(10, p(1, 0), p(2, 0)))).nights).toBeCloseTo(6, 0); // nearly a short, but too little to pop the fuse
  const died = now(rails(2000, [10])); expect(died.dead).toBe(1); expect(died.would).toBeCloseTo(79.5, 0);
});
test('a number on the wrong side of a line never reads as if it were on the right one', () => {
  expect([39.4, 39.7, 39.97, 40, 40.9].map(x => shown(x, 40))).toEqual(['39', '39.7', '39.9', '40', '41']);
  expect([29.6, 30, 30.14, 30.6].map(x => shown(x, 30, 'most'))).toEqual(['30', '30', '30.2', '31']);
});
