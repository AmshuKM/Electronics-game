// The rules every gadget shares: two free leads, testing a lifted part, bulbs that blow, and choices that add parts.
import { expect, test } from 'vitest';
import { lamp } from '../gadgets/lamp';
import { rails } from '../gadgets/mats';
import { place, post, type Board, type Part, type Placed } from '../mat/board';
import { tryOut } from '../gadgets/tryout';
import { FLAPS, isFixed, meterShows, play, start, stepOf, tooMany, type Action, type Gadget, type Game } from './game';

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

const amped = { ...lamp, amps: true };
const lit = () => run(start(amped), { type: 'swap', id: 'old-wire', part: spare('wire') }, { type: 'press', id: 'switch' });

test('reading current through a wire', () => {
  const before = lit(), g = play(before, { type: 'current', id: 'wire-a' });
  expect(meterShows(g)).toEqual({ text: '100', unit: 'mA' }); expect(g.board).toBe(before.board); expect(g.event).toBe('probe');
  expect(play(g, { type: 'press', id: 'switch' }).through).toBeNull();
  expect(play(g, { type: 'measure', post: A }).through).toBeNull();
});

test('no current is a plain 0, and only wires can be read, only where the meter does that', () => {
  expect(meterShows(run(start(amped), { type: 'current', id: 'wire-back' })).text).toBe('0');
  expect(play(lit(), { type: 'current', id: 'bulb' }).through).toBeNull();
  expect(run(start(lamp), { type: 'current', id: 'wire-a' }).through).toBeNull();
});

test('reading current takes everything else off the meter, and never shows a minus', () => {
  const g = run({ ...lit(), gadget: { ...two, amps: true } }, at(PLUS), at(MINUS), { type: 'current', id: 'wire-a' });
  expect(g).toMatchObject({ leads: { red: null, black: null }, across: {}, tested: null });
  expect(play(g, { type: 'test', part: spare('wire') }).through).toBeNull();
  expect(meterShows(run(g, { type: 'turn', id: 'wire-a' }, { type: 'current', id: 'wire-a' })).text).toBe('100');
});

test('the meter stands in for a wire, so a snapped one is no obstacle', () => {
  const g = run(start(amped), { type: 'press', id: 'switch' }, { type: 'current', id: 'old-wire' });
  expect(meterShows(g)).toEqual({ text: '100', unit: 'mA' }); expect(g.reading!.amps('old-wire')).toBeCloseTo(0, 6);
});

test('testing a resistor or an LED off the mat', () => {
  const said = (part: Part) => play(start(amped), { type: 'test', part }).tested!.text;
  const r = { id: 'r', name: '68 ohm resistor', kind: 'resistor', ohms: 68 } as const, led = { id: 'l', name: 'LED', kind: 'led' } as const;
  expect([said(r), said({ ...r, fault: 'bridged' }), said(led), said({ ...led, fault: 'open' })]).toEqual(['68 ohms', '0 ohms', 'one way', 'no path']);
  expect(meterShows(play(start(amped), { type: 'test', part: led }))).toEqual({ text: 'one way', unit: '' });
  expect(meterShows(play(start(amped), { type: 'test', part: { ...r, ohms: 1000 } }))).toEqual({ text: '1000', unit: 'ohm' }); // four digits fill the screen
});

test('an LED that dies says why, and so does each other thing that dies with it', () => {
  const led = (id: string): Part => ({ id, name: 'LED', kind: 'led' });
  // the lamp's good loop, with something laid over its switched-off bulb, which is what the pack then feeds
  const over = (...parts: Placed[]) => run({ ...start(lamp), board: { placed: [...lamp.start.filter(p => p.part.kind === 'pack'), ...parts], fuse: 'ok' } },
    { type: 'place', part: spare('wire'), a: PLUS, b: post(1, 1) });
  const one = over({ part: led('x'), a: post(1, 1), b: post(2, 1) }, { part: spare('wire'), a: post(2, 1), b: MINUS });
  expect(one.event).toBe('blown'); expect(one.say).toBe('The LED died in a flash. It can take 30 mA, and more than that went through it.');
  const small: Part = { id: 'small', name: 'Bulb', kind: 'bulb', ohms: 100, volts: 1.5 };
  const both = over({ part: led('x'), a: post(1, 1), b: post(2, 1) }, { part: small, a: post(1, 1), b: post(1, 2) }, { part: spare('wire'), a: post(2, 1), b: MINUS }, { part: spare('wire'), a: post(1, 2), b: MINUS });
  expect(both.say).toContain('too much push for a bulb'); expect(both.say).toContain('The LED died in a flash');
  const pair = over({ part: led('x'), a: post(1, 1), b: post(2, 1) }, { part: led('y'), a: post(1, 1), b: post(1, 2) }, { part: spare('wire'), a: post(2, 1), b: MINUS }, { part: spare('wire'), a: post(1, 2), b: MINUS });
  expect(pair.say).toBe('2 LEDs died in a flash. Each can take 30 mA, and more than that went through them.');
});

const empty: Board = { placed: [], fuse: 'ok' };
const wire = (id: string): Part => ({ id, name: 'Wire', kind: 'wire' });
/** A battery's push shared out by two resistors and a trimmer, with a gauge on the point between them. */
const divider = (ohms: number): Board => ([
  [{ id: 'pack', name: '6 V pack', kind: 'pack', volts: 6 }, post(0, 0), post(1, 0)],
  [{ id: 'upper', name: '10,000 ohm resistor', kind: 'resistor', ohms: 10_000 }, post(0, 0), post(0, 1)],
  [{ id: 'lower', name: '6800 ohm resistor', kind: 'resistor', ohms: 6800 }, post(0, 1), post(0, 2)],
  [{ id: 'trimmer', name: 'Trimmer', kind: 'trimmer', ohms }, post(0, 2), post(1, 2)],
  [{ id: 'gauge', name: 'Gauge', kind: 'gauge' }, post(0, 1), post(1, 1)],
  [wire('g'), post(1, 1), post(1, 0)], [wire('home'), post(1, 2), post(1, 1)],
] as [Part, string, string][]).reduce((b, [part, a, z]) => place(b, part, a, z), empty);
const shares: Gadget = { ...lamp, meter: 'two leads', amps: true, oldMeter: () => true, start: divider(3300).placed }, M = post(0, 1), G = post(1, 1);

test('the leads stay on while the trimmer turns, and the meter follows', () => {
  const g = run(start(shares), at(M), at(G)), held = play(g, { type: 'set', id: 'trimmer', ohms: 0, held: true });
  expect(meterShows(g).text).toBe('3.0'); expect(meterShows(held).text).toBe('2.4');
  expect(held).toMatchObject({ leads: g.leads, stepId: g.stepId, say: g.say, event: null });
});
test("Grandad's meter changes what it measures, but only while it's touching", () => {
  const before = start(shares), old = run(before, { type: 'meter' }, at(M), at(G));
  expect(meterShows(old)).toEqual({ text: '2.0', unit: 'V' }); expect(old.reading!.volts(M, G)).toBeCloseTo(2, 1); expect(old.board).toBe(before.board);
  expect(play(old, at(post(0, 0))).reading!.volts(M, G)).toBeCloseTo(3, 1); // one lead lifted
  expect(play(old, { type: 'meter' })).toMatchObject({ meter: 'modern', leads: { red: null, black: null } });
});
test('ohms and current are read on the modern meter, and not every gadget has an old one', () => {
  const old = run(start(shares), { type: 'meter' }, at(M), at(G));
  for (const action of [{ type: 'test', part: wire('w') }, { type: 'current', id: 'home' }] as Action[]) { const g = play(old, action); expect(g.meter).toBe('modern'); expect(g.reading!.volts(M, G)).toBeCloseTo(3, 1); }
  const plain = start(lamp); expect(play(plain, { type: 'meter' })).toBe(plain);
});
test('testing the new parts off the mat', () => {
  const shown = (part: Part) => { const g = play(start(shares), { type: 'test', part }); return [g.tested!.text, meterShows(g).text, meterShows(g).unit]; };
  expect(shown({ id: 'r', name: 'r', kind: 'resistor', ohms: 10_000 })).toEqual(['10,000 ohms', '10000', 'ohm']);
  expect(shown({ id: 'r', name: 'r', kind: 'resistor', ohms: 6800, fault: 'open' })).toEqual(['no path', 'no path', '']);
  expect(shown({ id: 't', name: 't', kind: 'trimmer', ohms: 1000 })).toEqual(['1000 ohms', '1000', 'ohm']);
  expect(shown({ id: 'other', name: 'Gauge', kind: 'gauge' })).toEqual(['1 million ohms', '1 million', 'ohm']);
});
test("Grandad's meter can only show what its needle can reach", () => {
  const old = play(start(shares), { type: 'meter' });
  expect(meterShows(run(old, at(G), at(M)))).toEqual({ text: 'below 0', unit: '' });
  const extra = { id: 'extra', name: '6 V pack', kind: 'pack', volts: 6 } as const, two = run(old, { type: 'place', part: extra, a: post(3, 0), b: post(2, 0) }, { type: 'place', part: wire('up'), a: post(2, 0), b: post(0, 0) });
  expect(meterShows(run(two, at(post(3, 0)), at(post(1, 0))))).toEqual({ text: 'past 10', unit: '' });
  expect(meterShows(run(old, at(post(3, 0)), at(post(3, 1)))).text).toBe('0.0');
});
test('a current being read follows the trimmer too', () => {
  const g = play(start({ ...shares, start: divider(5000).placed.map(p => (p.part.kind === 'resistor' ? { ...p, part: { ...p.part, ohms: 10 } } : p)) }), { type: 'current', id: 'home' });
  expect(meterShows(g).text).toBe('1'); expect(meterShows(play(g, { type: 'set', id: 'trimmer', ohms: 100, held: true })).text).toBe('50');
});

// a design brief: a gadget with no fault, so no early step, and a mat that starts empty

const brief: Gadget = {
  ...lamp, id: 'brief', start: [], early: undefined, notice: g => (g.board.placed.length > 7 ? ['big'] : []),
  spares: [
    ...[1000, 2000].map(mah => ({ id: `p${mah}`, label: '', make: (): Part => ({ id: `p${mah}`, name: `${mah} pack`, kind: 'pack', volts: 4.5, mah }) })),
    { id: 'led', label: '', make: (): Part => ({ id: `led-${made++}`, name: 'LED', kind: 'led' }) },
  ],
  steps: [{ id: 'first', done: (g: Game) => g.board.placed.some(p => p.part.kind === 'led' && (g.reading?.amps(p.part.id) ?? 0) > 0.0005) }, { id: 'last', done: () => true }].map(s => ({ title: s.id, body: '', hints: ['', ''], ...s })),
};
let made = 0;
const new_ = (id: string) => brief.spares.find(s => s.id === id)!.make();
const laid = (b: Board, from = start(brief)) => b.placed.reduce((g, { part, a, b }) => play(g, { type: 'place', part, a, b }), from);
const leds = (g: Game) => g.board.placed.filter(p => p.part.kind === 'led').map(p => p.part.name);

test('a design brief takes one pack at a time, which can be swapped', () => {
  const g = play(start(brief), { type: 'place', part: new_('p1000'), a: PLUS, b: MINUS }), second = play(g, { type: 'place', part: new_('p2000'), a: A, b: B });
  expect(second.board).toBe(g.board); expect(second.say).toBe('One set of batteries at a time. Tap the pack on the mat to swap them.');
  expect(tooMany(g, new_('p2000'))).toBe(true); expect(tooMany(g, new_('led'))).toBe(false); expect(tooMany(start(brief), new_('p2000'))).toBe(false);
  expect(tooMany(start(lamp), spare('pack3'))).toBe(false); // a gadget to mend takes as many as fit
  expect(play(g, { type: 'swap', id: 'p1000', part: new_('p2000') }).board.placed[0]!.part.name).toBe('2000 pack');
});
test('its LEDs are numbered as they go on, and the lowest number that is free comes next', () => {
  const g = laid(rails(1000, [100, 100, 100], false)); expect(leds(g)).toEqual(['LED 1', 'LED 2', 'LED 3']);
  const { id } = g.board.placed.find(p => p.part.name === 'LED 2')!.part; expect(leds(play(g, { type: 'swap', id, part: new_('led') }))).toEqual(['LED 1', 'LED 2', 'LED 3']);
  expect(leds(run(g, { type: 'lift', id }, { type: 'place', part: new_('led'), a: post(3, 0), b: post(3, 1) }))).toEqual(['LED 1', 'LED 3', 'LED 2']);
  const dead = laid(rails(2000, [10])); expect(leds(dead)).toEqual(['Dead LED 1']);
  expect(leds(play(dead, { type: 'swap', id: dead.board.placed.find(p => p.part.kind === 'led')!.part.id, part: new_('led') }))).toEqual(['Dead LED 1']); // the new one takes its number, and dies too
});
test('its card goes back as well as forwards', () => {
  const g = laid(rails(1000, [100])), { id } = g.board.placed.find(p => p.part.kind === 'switch')!.part;
  expect(g.stepId).toBe('last'); expect(play(g, { type: 'press', id }).stepId).toBe('first');
});
test('clearing its mat can be undone, even after clearing twice, and forgets nothing that has been done', () => {
  const g = laid(rails(1000, [100, 100])), cleared = play(g, { type: 'again' });
  expect(cleared.board.placed).toEqual([]); expect(cleared.stepId).toBe('first'); expect(cleared.did.has('big')).toBe(true);
  for (const from of [cleared, play(cleared, { type: 'again' })]) expect(play(from, { type: 'undo' })).toMatchObject({ board: { placed: g.board.placed }, stepId: 'last' });
  expect(play(play(start(lamp), { type: 'press', id: 'switch' }), { type: 'again' })).toMatchObject({ board: start(lamp).board, before: null, stepId: 'try', did: new Set() }); // a gadget to mend goes back to how it was found
});
test('opening the building page changes nothing in the game', () => {
  const g = start({ ...brief, steps: [{ ...brief.steps[0]!, choices: [{ label: 'Build it', guide: true }] }] }); expect(play(g, { type: 'choose', index: 0 })).toBe(g);
});
test('a fuse popped by many small currents is not blamed on a way straight round', () => {
  const tens = Array.from({ length: 5 }, (_, i): Placed => ({ part: { id: `r${i}`, name: '10 ohm resistor', kind: 'resistor', ohms: 10 }, a: `x${i}`, b: `y${i}` })), joins = tens.flatMap(({ a, b }, i): Placed[] => [{ part: { id: `a${i}`, name: 'Wire', kind: 'wire' }, a: PLUS, b: a }, { part: { id: `b${i}`, name: 'Wire', kind: 'wire' }, a: b, b: MINUS }]);
  const last = joins.pop()!, g = { ...start(brief), board: { placed: [{ part: new_('p2000'), a: PLUS, b: MINUS }, ...tens, ...joins], fuse: 'ok' } as Board }, popped = play(g, { type: 'place', part: last.part, a: last.a, b: last.b });
  expect(popped.event).toBe('fuse'); expect(popped.say).toBe('The fuse popped. Between them, the parts on the mat took too much from the battery. Take some away, then press the fuse.');
  expect(play(popped, { type: 'reset-fuse' }).say).toBe('It popped again. The parts on the mat still take too much between them. Take some away first.');
  expect(play(start(lamp), { type: 'place', part: spare('wire'), a: PLUS, b: MINUS }).say).toContain("push straight round with nothing to slow it down");
});

test('on a mat with rails, "mended" can be answered with everything the trial saw, and only "works" counts', () => {
  const g = start({ ...tryOut, trials: () => ({}) }, board => ({ board, reading: null, popped: false, blown: [] })), is = (mended: unknown) => isFixed({ ...g, found: { mended } }), last = (mended: unknown) => stepOf({ ...g, stepId: 'works', gadget: { ...tryOut, steps: [{ ...tryOut.steps[0]!, id: 'works' }] }, found: { mended } }).id;
  for (const yes of [true, { works: true, lasts: 11 }]) { expect(is(yes)).toBe(true); expect(last(yes)).toBe('works'); }
  for (const no of [false, FLAPS, { works: false }, {}, null]) { expect(is(no)).toBe(false); expect(last(no)).toBe('changed'); }
  expect(isFixed(g)).toBe(false); expect(stepOf({ ...g, stepId: 'works', gadget: { ...tryOut, steps: [{ ...tryOut.steps[0]!, id: 'works' }] } }).id).toBe('trying');
});
