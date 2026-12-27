import { expect, test } from 'vitest';
import { settle, tryAll, type Pad } from './circuit';
import { inspect, REACH, roads, type Factory } from './factory';

/** An inverter, with a rail on each side of it. */
const PADS: Pad[] = [{ name: 'P', is: 'power', at: [0, 0] }, { name: 'In', is: 'input', at: [0, 5] }, { name: 'Out', is: 'output', at: [20, 5] }, { name: 'G', is: 'ground', at: [0, 10] }];
const GOOD = `
bbbbbbbbbbbbbbbbbbbbb
...b.r...1...........
...2yzyy.............
...yyzy2.............
.....r.b.............
bb3rrr.bbbbbbbbbbbbbb
.....r.b.............
...ggxg1.............
...1gxgg.............
...b.r...2...........
bbbbbbbbbbbbbbbbbbbbb`.trim();
/** The same drawing with some squares changed. */
const but = (...changes: [x: number, y: number, letter: string][]) => { const rows = GOOD.split('\n').map(r => [...r]); for (const [x, y, letter] of changes) rows[y]![x] = letter; return rows.map(r => r.join('')).join('\n'); };
const look = (text: string, factory: Factory = { well: 5 }) => { const got = inspect(text, PADS, factory); return { ...got, rules: [...got.broken.keys()], word: tryAll(got.made, ([on]) => !on).word }; };

test('a clean drawing breaks no rule, and is made just as it was drawn', () => {
  expect(look(GOOD)).toMatchObject({ rules: [], word: 'works', wide: 5, tied: { well: true, tile: true } });
});
test('things that only meet at a corner run together, whichever floor they are on', () => {
  const blue = look(but([8, 4, '.'], [8, 6, '.'], [6, 4, 'b'], [6, 3, 'y'])); expect(blue.rules).toEqual([]); // side by side is one piece, and says so on paper too
  const corner = look(but([9, 1, '.'], [9, 9, '.'], [12, 2, 'b'], [13, 3, 'b']), {}); expect(corner.broken.get('close')).toEqual([[12, 2], [13, 3]]);
  expect(corner.made.net([12, 2], 8)).toBe(corner.made.net([13, 3], 8));
  const red = look(but([12, 2, 'r'], [11, 3, 'r'])); expect(red.broken.get('close')).toEqual([[12, 2], [11, 3]]);
  expect(look(but([12, 2, 'r'], [11, 3, 'r'], [11, 2, 'r'])).rules).toEqual([]); // the corner is filled in, so it's one piece
});
test('green may not touch yellow, but may lie next to it with a square between', () => {
  expect(look(but([8, 2, 'g']), {}).rules).toEqual(['close']); expect(look(but([9, 2, 'g']), {}).rules).toEqual([]);
});
test('red that stops level with a strip leaves a way round its end', () => {
  const flush = look(but([5, 9, '.'])); expect(flush.broken.get('flush')).toEqual([[5, 8]]);
  expect(settle(flush.made, [false]).hot).toBe(true); expect(flush.word).toBe('fights');
  expect(new Set(flush.made.switches.map(s => s.spots)).size).toBe(2); // both switches are still there to be counted
});
test('a strip on the wrong side of the well is no switch', () => {
  const green = look(but([12, 1, 'r'], [11, 2, 'g'], [12, 2, 'x'], [13, 2, 'g'], [12, 3, 'r'])); expect(green.rules).toEqual(['side']);
  expect(green.made.net([11, 2], 1)).toBe(green.made.net([13, 2], 1));
  expect(look(but([12, 5, 'G'])).rules).toEqual(['edge']); expect(look(but([12, 4, 'y'])).rules).toEqual(['edge']); expect(look(but([12, 3, 'y'])).rules).toEqual([]);
});
test('a tap only counts if it leads to its rail, and is near enough', () => {
  expect(look(but([9, 1, '.']))).toMatchObject({ rules: ['far'], word: 'works', tied: { well: false, tile: true } });
  expect(look(but([9, 1, 'g'])).rules).toEqual(['far']); // no joint
  expect(look(but([9, 1, '.'], [9, 3, '1'])).rules).toEqual(['far']); // a joint that leads nowhere
  expect(look(but([9, 9, '.']))).toMatchObject({ rules: ['far'], tied: { tile: false } });
  expect(look(but([9, 1, '.'], [5 + REACH, 1, '1'])).rules).toEqual([]); expect(look(but([9, 1, '.'], [6 + REACH, 1, '1']))).toMatchObject({ rules: ['far'], tied: { well: true } });
});
test('taps take up none of the slot', () => { expect(look(but([14, 1, '1'], [14, 9, '2'])).wide).toBe(5); });
test('roads name the inputs that open them, and a tile full of switches does not hang', () => {
  const { made } = look(GOOD); expect(roads(made, 'green')).toEqual(['In']); expect(roads(made, 'yellow')).toEqual(['In']);
  const mesh = ['b'.repeat(21), ...Array.from({ length: 9 }, (_, y) => (y % 2 ? 'xg'.repeat(10) + 'x' : 'gx'.repeat(10) + 'g')), 'b'.repeat(21)].join('\n'), began = performance.now();
  roads(inspect(mesh, PADS, {}).made, 'green'); expect(performance.now() - began).toBeLessThan(2000);
});
