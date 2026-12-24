import { expect, test } from 'vitest';
import { start } from '../game/game';
import { lamp } from '../gadgets/lamp';
import { post } from '../mat/board';
import { emptyHands, pickUp, tapPart, tapPost } from './hands';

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
