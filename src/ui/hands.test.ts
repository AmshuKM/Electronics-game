import { expect, test } from 'vitest';
import { play, start } from '../game/game';
import { book } from '../gadgets/book';
import { lamp } from '../gadgets/lamp';
import { train } from '../gadgets/train';
import { post } from '../mat/board';
import { emptyHands, handsAfter, pickUp, tapPart, tapPost } from './hands';

const g = start(lamp), B = post(0, 2), C = post(1, 4);
const wire = lamp.spares.find(s => s.id === 'wire')!.make();
const bulb = lamp.spares.find(s => s.id === 'bulb')!.make();

test('empty hands: posts are measured, switches pressed, other parts selected', () => {
  expect(tapPost(g, emptyHands, B).action).toEqual({ type: 'measure', post: B });
  expect(tapPart(g, emptyHands, 'switch').action).toEqual({ type: 'press', id: 'switch' });
  const t = tapPart(g, emptyHands, 'bulb');
  expect(t.action).toBeNull(); expect(t.hands.selected).toBe('bulb');
  expect(tapPart(g, t.hands, 'bulb').hands.selected).toBeNull();
});

test('holding a part: two posts place it', () => {
  const one = tapPost(g, pickUp(emptyHands, wire), B);
  expect(one.action).toBeNull(); expect(one.hands.first).toBe(B);
  const two = tapPost(g, one.hands, post(3, 3));
  expect(two.action).toEqual({ type: 'place', part: wire, a: B, b: post(3, 3) }); expect(two.hands).toEqual(emptyHands);
});

test('holding a part: tapping the same kind swaps it', () => {
  const t = tapPart(g, pickUp(emptyHands, wire), 'old-wire');
  expect(t.action).toEqual({ type: 'swap', id: 'old-wire', part: wire }); expect(t.hands).toEqual(emptyHands);
});

test('a part that will not fit explains itself and stays in hand', () => {
  const far = tapPost(g, tapPost(g, pickUp(emptyHands, bulb), post(3, 0)).hands, post(3, 3));
  expect(far.action).toBeNull(); expect(far.hands.holding).toBe(bulb); expect(far.hands.first).toBeNull();
  expect(far.say).toBe('That part only reaches the next post along. A wire can go further.');
  const taken = tapPost(g, tapPost(g, pickUp(emptyHands, wire), B).hands, C);
  expect(taken.say).toBe("There's already one between those posts. Tap it to swap them.");
  const same = tapPost(g, tapPost(g, pickUp(emptyHands, wire), B).hands, B);
  expect(same.hands.first).toBeNull(); expect(same.hands.holding).toBe(wire); expect(same.say).toBeNull();
  expect(tapPart(g, pickUp(emptyHands, wire), 'bulb').say).toBe('Pick two posts for this, or tap a part of the same kind to swap them.');
});

test('a different part in the way has to be lifted off, not swapped', () => {
  const t = tapPost(g, tapPost(g, pickUp(emptyHands, bulb), post(0, 1)).hands, B);
  expect(t.say).toBe("There's already a part between those posts. Lift it off first.");
});

test('asking for help or answering keeps the part in hand; changing the mat empties it', () => {
  const holding = tapPost(g, pickUp(emptyHands, wire), B).hands;
  for (const action of [{ type: 'stuck' }, { type: 'choose', index: 0 }, { type: 'reset-fuse' }] as const) expect(handsAfter(holding, action, g)).toEqual(holding);
  for (const action of [{ type: 'again' }, { type: 'undo' }] as const) expect(handsAfter(holding, action, g)).toEqual(emptyHands);
  const old = g.board.placed.find(p => p.part.id === 'old-wire')!.part;
  expect(handsAfter(pickUp(emptyHands, old), { type: 'choose', index: 0 }, g)).toEqual(emptyHands); // it's back on the mat
});

test('a part that is lifted off stays in the hand', () => {
  expect(handsAfter(emptyHands, { type: 'lift', id: 'bulb' }, play(g, { type: 'lift', id: 'bulb' })).holding!.id).toBe('bulb');
});

test('the trimmer stays chosen while it is turned and measured, and no other part does', () => {
  const t = start(train), chosen = tapPart(t, emptyHands, 'trimmer').hands, set = { type: 'set', id: 'trimmer', ohms: 2000 } as const, measure = { type: 'measure', post: post(2, 4) } as const;
  expect(chosen.selected).toBe('trimmer'); expect(tapPart(t, chosen, 'trimmer').hands.selected).toBeNull();
  for (const action of [set, { ...set, held: true }, measure] as const) expect(handsAfter(chosen, action, play(t, action))).toEqual(chosen);
  for (const action of [{ type: 'press', id: 'switch' }, { type: 'stuck' }] as const) expect(handsAfter(chosen, action, play(t, action)).selected).toBeNull();
  expect(handsAfter({ ...emptyHands, selected: 'gauge' }, measure, play(t, measure)).selected).toBeNull();
});

test("a second pack on the book light's mat stays in hand, ready to swap", () => {
  const packs = ['small', 'big'].map(id => book.spares.find(s => s.id === id)!.make()), on = play(start(book), { type: 'place', part: packs[0]!, a: post(1, 0), b: post(2, 0) });
  const t = tapPost(on, pickUp(emptyHands, packs[1]!), post(0, 0)); expect(t.action).toBeNull(); expect(t.hands).toEqual(pickUp(emptyHands, packs[1]!)); expect(t.say).toBe('One set of batteries at a time. Tap the pack on the mat to swap them.');
  expect(tapPart(on, t.hands, packs[0]!.id).action).toMatchObject({ type: 'swap', id: packs[0]!.id });
});
