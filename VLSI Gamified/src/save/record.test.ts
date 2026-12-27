import { expect, test } from 'vitest';
import { lamp } from '../chips/lamp';
import { play, start } from '../game/game';
import { emptySave, merge, pack, parse, type Save, type SavedChip } from './record';

const broken: SavedChip = { changed: 5, drawing: lamp.drawing, did: ['night'], step: 'look' };
const mendedDrawing = lamp.drawing.replace('yyzyY', 'yyzy2'), mended: SavedChip = { ...broken, drawing: mendedDrawing, mended: mendedDrawing };
const save = (chips: Record<string, unknown>, more: object = {}) => JSON.stringify({ version: 1, run: 0, sound: true, chips, ...more });
const chipsIn = (text: string) => (parse(text) as Save).chips;

test('what is written can be read back', () => {
  expect(parse(save({ lamp: mended }, { sound: false, run: 9 }))).toEqual({ version: 1, run: 9, sound: false, chips: { lamp: mended } });
});
test('text that makes no sense starts afresh, and a newer record is left alone', () => {
  for (const text of [null, '', '{', '[]', '7', '{"version":0}', '{"version":1,"chips":[]}']) expect(parse(text)).toEqual(emptySave);
  expect(parse('{"version":2}')).toBe('newer');
});
test('a damaged chip is left out, and the others are kept', () => {
  const bad: Record<string, unknown>[] = [
    { ...broken, drawing: 'gg\ngg' }, { ...broken, drawing: lamp.drawing.replace('bbbbbbbbbbb', 'bbbb.bbbbbb') }, { ...broken, drawing: 7 },
    { ...broken, mended: 'nonsense' }, { ...broken, changed: -1 }, { ...broken, did: [1] }, { ...broken, step: '' },
  ];
  const sign = { ...broken, drawing: 'b' }; // the wrong size for it
  for (const lamp of bad) expect(chipsIn(save({ lamp, sign }))).toEqual({});
  expect(chipsIn(save({ lamp: broken, sign }))).toEqual({ lamp: broken });
});
test('a chip from a later version is kept, though this one has never heard of it', () => {
  const later = { ...broken, drawing: 'g.\n.b' };
  expect(chipsIn(save({ 'notice board': later }))).toEqual({ 'notice board': later }); expect(chipsIn(save({ 'notice board': { ...later, drawing: '??' } }))).toEqual({});
});
test('mended anywhere is mended, and the newest drawing wins', () => {
  const a: Save = { ...emptySave, chips: { lamp: mended } }, b: Save = { ...emptySave, chips: { lamp: { ...broken, changed: 8 } } };
  for (const both of [merge(a, b), merge(b, a)]) expect(both.chips.lamp).toEqual({ ...broken, changed: 8, mended: mendedDrawing });
  expect(merge(a, { ...emptySave, run: 3 }).chips).toEqual({}); // starting over beats what came before it
});
test('packing keeps the last drawing that worked', () => {
  const g = start(lamp), first = pack(g, 10); expect(first.mended).toBeUndefined();
  const fixed = play(play(g, { type: 'tool', tool: 'joint' }), { type: 'draw', spots: [[7, 3]], start: true }), then = pack(fixed, 10, first);
  expect(then).toMatchObject({ mended: mendedDrawing, changed: 11 });
  expect(pack(play(fixed, { type: 'again' }), 12, then)).toMatchObject({ mended: mendedDrawing, drawing: lamp.drawing });
});
