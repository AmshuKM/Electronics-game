// The rules every gadget shares: two free leads, testing a lifted part, bulbs that blow, and choices that add parts.
import { expect, test } from 'vitest';
import { lamp } from '../gadgets/lamp';
import { post, type Part, type Placed } from '../mat/board';
import { meterShows, play, start, type Action, type Gadget, type Game } from './game';

const two = { ...lamp, meter: 'two leads' as const };
const run = (g: Game, ...actions: Action[]) => actions.reduce(play, g);
const at = (p: string): Action => ({ type: 'measure', post: p });
const spare = (id: string) => lamp.spares.find(s => s.id === id)!.make();
const PLUS = post(1, 0), MINUS = post(2, 0), A = post(0, 1), B = post(0, 2);

test('two leads: red, then black, then red again', () => {
  let g = run(start(two), at(PLUS));
  expect(g.leads).toEqual({ red: PLUS, black: null }); expect(meterShows(g).text).toBe('--');
  g = play(g, at(MINUS)); expect(meterShows(g)).toEqual({ text: '6.0', unit: 'V' }); expect(g.across.pack).toBeCloseTo(6, 1);
  g = play(g, at(A)); expect(g.leads).toEqual({ red: A, black: null });
  expect(play(g, at(A)).leads).toEqual({ red: null, black: null });
  expect(meterShows(run(start(two), at(MINUS), at(PLUS))).text).toBe('-6.0');
});

test('changing the circuit takes the leads off', () => {
  expect(run(start(two), at(PLUS), at(MINUS), { type: 'press', id: 'switch' })).toMatchObject({ leads: { red: null, black: null }, across: {}, tested: null });
});

const lifted = (id: string) => { const g = play(start(two), { type: 'lift', id }); return play(g, { type: 'test', part: g.aside[0]! }); };

test('testing a lifted part', () => {
  expect(lifted('old-wire').tested).toEqual({ id: 'old-wire', text: 'no path' });
  expect(lifted('wire-a').tested!.text).toBe('0 ohms');
  expect(lifted('bulb').tested!.text).toBe('60 ohms'); expect(lifted('bulb').did.has('tested:bulb')).toBe(true);
  expect(lifted('pack').tested).toBeNull(); expect(lifted('pack').say).toContain('in volts');
});

test('the meter does one job at a time', () => {
  expect(meterShows(lifted('bulb'))).toEqual({ text: '60.0', unit: 'ohm' });
  expect(meterShows(lifted('switch'))).toEqual({ text: 'no path', unit: '' });
  const again = play(lifted('bulb'), at(PLUS));
  expect(again.tested).toBeNull(); expect(meterShows(again).text).toBe('--');
  expect(run(start(two), at(PLUS), { type: 'test', part: spare('wire') }).leads).toEqual({ red: null, black: null });
});

test('a part on the mat is never tested', () => {
  const g = start(two);
  expect(play(g, { type: 'test', part: g.board.placed.find(p => p.part.id === 'bulb')!.part }).tested).toBeNull();
});

test('a bulb that blows says why', () => {
  // a second 6 V pack in series puts 12 V across a 6 V bulb
  const g = run(start(lamp), { type: 'swap', id: 'old-wire', part: spare('wire') }, { type: 'lift', id: 'wire-a' }, { type: 'press', id: 'switch' },
    { type: 'place', part: spare('pack6'), a: post(0, 0), b: PLUS }, { type: 'place', part: spare('wire'), a: post(0, 0), b: A });
  expect(g.event).toBe('blown'); expect(g.say).toContain('too much push');
});

test('a choice that adds parts adds them all, or none', () => {
  const wire = (id: string): Part => ({ id, name: 'Wire', kind: 'wire' });
  const adds: Placed[] = [{ part: wire('x'), a: post(3, 0), b: post(3, 1) }, { part: wire('y'), a: post(3, 1), b: post(3, 2) }];
  const step = { id: 'works', title: '', body: '', hints: ['', ''] as [string, string], choices: [{ label: 'Add them', adds }], done: () => false };
  const gadget: Gadget = { ...lamp, steps: [step], fixed: () => true, remark: () => null }; // a gadget only reaches "works" once it's mended
  const add: Action = { type: 'choose', index: 0 };
  const g = play(start(gadget), add);
  expect(g.board.placed.slice(-2)).toEqual(adds); expect(g.event).toBe('place');
  const again = play(g, add);
  expect(again.board).toBe(g.board); expect(again.say).toContain('already');
  const blocked = play(start(gadget), { type: 'place', part: spare('wire'), a: post(3, 2), b: post(3, 1) });
  expect(play(blocked, add).board).toBe(blocked.board); expect(play(blocked, add).say).toContain("There isn't room for that yet");
  // one of them was moved somewhere else, so its name is already in use
  const moved = run(g, { type: 'lift', id: 'x' }, { type: 'lift', id: 'y' }, { type: 'place', part: wire('x'), a: A, b: B }, add);
  expect(new Set(moved.board.placed.map(p => p.part.id)).size).toBe(moved.board.placed.length); expect(moved.board.placed).toHaveLength(lamp.start.length + 3);
});

test('a choice that leaves changes nothing here', () => {
  const step = { id: 'works', title: '', body: '', hints: ['', ''] as [string, string], choices: [{ label: 'Back to the room', leave: true as const }], done: () => false };
  const g = start({ ...lamp, steps: [step] });
  expect(play(g, { type: 'choose', index: 0 })).toBe(g);
});
