import { expect, test } from 'vitest';
import { play, showMilliamps, showVolts, start, stepOf, type Action, type Game } from '../game/game';
import { post } from '../mat/board';
import { lamp } from './lamp';

const A = post(0, 1), B = post(0, 2), C = post(1, 4), D = post(2, 4);
const run = (g: Game, ...actions: Action[]) => actions.reduce(play, g);
const spare = (id: string) => lamp.spares.find(s => s.id === id)!.make();
const press: Action = { type: 'press', id: 'switch' };
const at = (p: string): Action => ({ type: 'measure', post: p });
const choose = (g: Game, label: string) => play(g, { type: 'choose', index: stepOf(g).choices!.findIndex(c => c.label === label) });
const newWire = (): Action => ({ type: 'swap', id: 'old-wire', part: spare('wire') });
const found = () => choose(run(start(lamp), press, at(A), at(B), at(C), at(D)), 'Wire from B to C');
const mended = () => run(found(), press, newWire(), press);

test('the whole story, start to finish', () => {
  let g = start(lamp);
  expect(g.stepId).toBe('try');
  g = play(g, press); expect(g.stepId).toBe('measure');
  g = run(g, at(A), at(B), at(C)); expect(g.stepId).toBe('measure');
  expect([A, B, C].map(p => showVolts(g.shown[p]!))).toEqual(['6.0', '6.0', '0.0']);
  g = play(g, at(D)); expect(g.stepId).toBe('blame');
  g = choose(g, 'Bulb'); expect(g.stepId).toBe('blame'); expect(g.say).toContain('C read 0 V'); expect(g.event).toBe('wrong');
  g = choose(g, 'Wire from B to C'); expect(g.stepId).toBe('off');
  g = play(g, press); expect(g.stepId).toBe('mend');
  g = play(g, newWire()); expect(g.stepId).toBe('power');
  g = play(g, press); expect(g.stepId).toBe('works'); expect(g.event).toBe('lit');
  expect(showMilliamps(g.reading!.amps('bulb'))).toBe('100'); expect(lamp.warmth(g)).toBeCloseTo(1, 1);
  g = choose(g, 'What if I change the battery?'); expect(g.stepId).toBe('guess');
  g = choose(g, 'Half as bright'); expect(g.stepId).toBe('swap-pack');
  g = run(g, press, { type: 'swap', id: 'pack', part: spare('pack3') }, press); expect(g.stepId).toBe('answer');
  expect(showMilliamps(g.reading!.amps('bulb'))).toBe('50'); expect(lamp.warmth(g)).toBeCloseTo(0.25, 2);
  g = choose(g, 'Finish'); expect(g.stepId).toBe('end');
  g = choose(g, 'Break it again'); expect(g.stepId).toBe('try'); expect(lamp.lit(g.board)).toBe(false);
});

test('fixing it before measuring counts, and the card catches up', () => {
  let g = run(start(lamp), newWire(), press);
  expect(lamp.fixed(g.board)).toBe(true); expect(g.stepId).toBe('early');
  g = choose(g, 'Carry on'); expect(g.stepId).toBe('works'); // so nobody misses what current is
  g = choose(g, 'What if I change the battery?'); expect(g.stepId).toBe('guess');
});

test('the old wire goes to one side and can go back, still broken', () => {
  let g = run(start(lamp), newWire());
  expect(g.aside.map(p => p.id)).toEqual(['old-wire']);
  const fitted = g.board.placed.find(p => p.a === B && p.b === C)!.part.id;
  g = play(g, { type: 'swap', id: fitted, part: g.aside[0]! });
  expect(g.aside).toEqual([]); expect(lamp.fixed(g.board)).toBe(false);
});

test('a wire that skips the switch lights the lamp but is not a repair', () => {
  const g = play(start(lamp), { type: 'place', part: spare('wire'), a: A, b: C });
  expect(lamp.lit(g.board)).toBe(true); expect(lamp.fixed(g.board)).toBe(false);
  expect(g.stepId).toBe('try'); expect(g.say).toContain("the switch can't turn it off");
});

test('rebuilt somewhere else on the grid, it still counts', () => {
  const put = (id: string, a: string, b: string): Action => ({ type: 'place', part: spare(id), a, b });
  const g = run(start(lamp), ...lamp.start.map((p): Action => ({ type: 'lift', id: p.part.id })),
    put('pack6', post(3, 0), post(3, 1)), put('switch', post(3, 0), post(2, 0)), put('bulb', post(2, 0), post(2, 1)), put('wire', post(2, 1), post(3, 1)));
  expect(lamp.fixed(g.board)).toBe(true);
});

test('measuring with no battery or a popped fuse reads 0.0 and is not progress', () => {
  const noPack = run(start(lamp), press, { type: 'lift', id: 'pack' }, at(A));
  expect(showVolts(noPack.shown[A]!)).toBe('0.0'); expect(noPack.say).toContain('no battery');
  expect(run(noPack, at(A), at(B), at(C), at(D)).stepId).toBe('measure');
  const shorted = play(start(lamp), { type: 'place', part: spare('wire'), a: post(1, 0), b: post(2, 0) });
  expect(shorted.event).toBe('fuse'); expect(shorted.say).toContain('The fuse popped');
  const after = play(shorted, at(A));
  expect(showVolts(after.shown[A]!)).toBe('0.0'); expect(after.say).toContain('the fuse has popped');
  expect(play(shorted, { type: 'reset-fuse' }).event).toBe('fuse');
  expect(showVolts(-0.0001)).toBe('0.0');
});

test('measuring with the switch off explains itself and does not count', () => {
  const g = run(start(lamp), press, press, at(B));
  expect(g.say).toContain('the switch is off'); expect(run(g, at(A), at(C), at(D)).stepId).toBe('measure');
});

test('changing the circuit clears old readings', () => {
  expect(run(start(lamp), press, at(A), press).shown).toEqual({});
});

test('swapping while lit is allowed, with a nudge', () => {
  const g = play(mended(), { type: 'swap', id: 'pack', part: spare('pack3') });
  expect(lamp.lit(g.board)).toBe(true); expect(g.say).toContain('switch off first');
});

test('hints go nudge, then answer, and start again on a new step', () => {
  let g = play(start(lamp), { type: 'stuck' }); expect(g.say).toBe('The switch is the red rocker at the top.');
  g = run(g, { type: 'stuck' }, { type: 'stuck' }); expect(g.say).toBe('Tap the label that says Switch: off.');
  expect(play(g, press).hint).toBe(0);
});

test('undo puts back the last change, including what was set aside', () => {
  const g = run(start(lamp), { type: 'lift', id: 'bulb' }, { type: 'undo' });
  expect(g.board.placed.map(p => p.part.id).sort()).toEqual(lamp.start.map(p => p.part.id).sort());
  expect(g.aside).toEqual([]);
});

test("a circuit that can't be worked out shows no numbers, and undo brings it back", () => {
  const odd = { id: 'odd', name: 'Odd bulb', kind: 'bulb', ohms: NaN, volts: 6 } as const;
  const g = play(start(lamp), { type: 'swap', id: 'bulb', part: odd });
  expect(g.reading).toBeNull(); expect(g.say).toContain("can't work this circuit out");
  const measured = play(g, at(A));
  expect(measured.shown).toEqual({}); expect(measured.say).toContain("can't work this circuit out");
  expect(play(measured, { type: 'undo' }).reading!.volts(A)).toBeCloseTo(6, 1);
});
