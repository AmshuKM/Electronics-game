import { expect, test } from 'vitest';
import { play, start, type Game } from '../game/game';
import { book } from '../gadgets/book';
import { bulb, flick, led, mat, ohms, pack, rails, wire } from '../gadgets/mats';
import { post as p, type Board } from '../mat/board';
import { barsFor } from './bars';

const build = (b: Board): Game => b.placed.reduce((g, { part, a, b }) => play(g, { type: 'place', part, a, b }), start(book));
const bars = (b: Board) => barsFor(build(b)), read = (b: Board) => bars(b).map(x => `${x.is} ${x.says}`), said = (b: Board) => bars(b).map(x => x.full);
const press = (g: Game) => play(g, { type: 'press', id: g.board.placed.find(q => q.part.kind === 'switch')!.part.id });

test('nothing to judge yet: the bars wait, and say what they need', () => {
  expect(read(mat())).toEqual(['waiting –', 'waiting –', 'waiting –', 'waiting none yet']);
  expect(said(mat())).toEqual(['Light on the page: nothing to judge without a battery. It needs 40 milliamps.', 'Nights it lasts: nothing to judge without a battery. It needs 30.', 'Nothing cooking: nothing to judge without a battery. 30 milliamps is the most an LED can take.', "Switch: there isn't one yet."]);
  expect(bars(mat()).map(x => x.fill)).toEqual([0, 0, 0, 0]);
});
test('switched off, they say so and give no number', () => {
  const off = rails(1000, [100, 100, 100], false); expect(read(off)).toEqual(['waiting off', 'waiting off', 'waiting off', 'pass works']);
  expect(said(off)[0]).toBe("Light on the page: nothing to judge while it's switched off. It needs 40 milliamps."); expect(said(off)[3]).toBe('Switch: it turns everything off.');
});
test('a switch on a loop that is not finished has nothing to turn off', () => {
  for (const isOn of [true, false]) { const b = mat(pack(1000), flick(p(1, 0), p(1, 1), isOn), led(p(1, 1), p(2, 1))); expect(read(b)[3]).toBe('waiting –'); expect(said(b)[3]).toBe("Switch: there's nothing for it to turn off yet."); expect(read(b)[0]).toBe(isOn ? 'waiting –' : 'waiting off'); }
});
test('lit: each number, against its line', () => {
  expect(read(rails(2000, [68]))).toEqual(['fail 20', 'pass 130', 'pass 20', 'pass works']);
  expect(said(rails(2000, [68]))).toEqual(['Light on the page: 20 milliamps. It needs 40.', 'Nights it lasts: 130. It needs 30.', 'Nothing cooking: the hottest LED gets 20 milliamps, and 30 is the most.', 'Switch: it turns everything off.']);
  expect(read(rails(1000, [100, 100, 100, 1000]))).toEqual(['pass 45', 'fail 29.6', 'pass 14', 'pass works']);
  const [light, nights, cool] = bars(rails(1000, [100, 100, 100])); expect(light!.fill).toBeGreaterThan(0.5); expect(nights!.fill).toBeGreaterThan(0.5); expect(cool!.fill).toBeCloseTo(14.5 / 60, 1);
  for (const x of bars(rails(2000, [1000]))) expect(x.fill).toBeLessThanOrEqual(1); // over 1600 nights
});
test('lit only by the bulb, or by nothing', () => {
  expect(read(mat(pack(2000), flick(p(1, 0), p(1, 1)), bulb(p(1, 1), p(2, 1)), wire(p(2, 1), p(2, 0))))).toEqual(['fail 7', 'pass 35', 'waiting –', 'pass works']);
  const heater = mat(pack(2000), ohms(10, p(1, 0), p(1, 1)), wire(p(1, 1), p(2, 0))); expect(read(heater)).toEqual(['fail 0', 'fail 6', 'waiting –', 'waiting none yet']); expect(said(heater)[2]).toBe('Nothing cooking: no LED is lit. 30 milliamps is the most one can take.');
});
test('a dead LED shows whatever else is so, even switched off or with the fuse popped', () => {
  const g = build(rails(2000, [10])); expect(barsFor(g).map(x => `${x.is} ${x.says}`)).toEqual(['waiting –', 'waiting –', 'fail 1 dead', 'waiting –']); expect(barsFor(press(g))[2]!.full).toBe('Nothing cooking: an LED has died.');
  const popped = play(g, { type: 'place', part: { id: 'short', name: 'Wire', kind: 'wire' }, a: p(1, 0), b: p(2, 0) }); expect(popped.board.fuse).toBe('popped');
  expect(barsFor(popped).map(x => x.is)).toEqual(['waiting', 'waiting', 'fail', 'waiting']); expect(barsFor(popped)[0]!.full).toContain('nothing to judge until the fuse is pressed');
});
test('with several switches, it says what is so of all of them together', () => {
  const beside = mat(...rails(1000, [68, 68]).placed, wire(p(0, 0), p(3, 0)), flick(p(3, 0), p(3, 1)), wire(p(3, 1), p(0, 1))); expect(said(beside)[3]).toBe('Switch: with every switch off, nothing leaves the battery.');
  expect(said(mat(...rails(1000, [68, 68]).placed, wire(p(0, 0), p(0, 1)), flick(p(3, 3), p(3, 4))))[3]).toBe('Switch: with every switch off, 41 milliamps still leaves the battery.');
});
test('nights are rounded down once they pass, as the card and the printed page say them', () => { expect(read(rails(1000, [68, 68]))[1]).toBe('pass 32'); expect(read(rails(1000, [100, 100, 100]))[1]).toBe('pass 30'); });
test('current that gets past the switch', () => {
  const b = mat(...rails(1000, [68, 68]).placed, wire(p(0, 0), p(0, 1))); expect(read(b)[3]).toBe('fail leaks'); expect(said(b)[3]).toBe('Switch: 41 milliamps still leaves the battery with it off.');
});
