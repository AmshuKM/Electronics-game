import { expect, test } from 'vitest';
import { canPlace, cellsIn, chipAt, crossesFromA, fail, hold, isBlown, isWire, legsOf, lift, place, post, press, resetFuse, rowCol, sense, SENSES, set, settle, swap, turn, withSwitches, type Board, type Part, type Placed } from './board';
import * as circuits from './circuits';
import { circuitOf } from './rails';
import { createLive } from '../sim/live';

const empty: Board = { placed: [], fuse: 'ok' };
const pack: Part = { id: 'pack', name: '6 V pack', kind: 'pack', volts: 6 };
const wire = (id: string, fault?: 'open'): Part => ({ id, name: 'Wire', kind: 'wire', ...(fault && { fault }) });
const bulb: Part = { id: 'bulb', name: 'Bulb', kind: 'bulb', ohms: 60, volts: 6 };
const sw: Part = { id: 'sw', name: 'Switch', kind: 'switch', on: false };
const P = post(1, 0), N = post(2, 0), X = post(1, 1), Y = post(2, 1);
// pack P-N, switch P-X, bulb X-Y, wire Y-N
const loop = place(place(place(place(empty, pack, P, N), sw, P, X), bulb, X, Y), wire('w'), Y, N);
const bulbAmps = (b: Board) => settle(b).reading!.amps('bulb');

test('placing rules', () => {
  expect(canPlace(empty, bulb, P, P)).toBe('same-post');
  expect(canPlace(empty, bulb, post(0, 0), post(0, 2))).toBe('too-far');
  expect(canPlace(empty, bulb, post(0, 0), post(1, 1))).toBe('too-far');
  expect(canPlace(empty, wire('w'), post(0, 0), post(3, 4))).toBe('ok');
  expect(canPlace(loop, { ...bulb, id: 'b2' }, Y, X)).toBe('taken');
  expect(canPlace(loop, wire('w2'), X, Y)).toBe('ok');       // a wire may bridge a part
  expect(canPlace(loop, wire('w2'), N, Y)).toBe('taken');    // but not lie on another wire
  expect(() => place(empty, bulb, P, P)).toThrow();
});

test('switch opens and closes the loop', () => {
  expect(bulbAmps(loop)).toBeCloseTo(0, 6);
  expect(bulbAmps(press(loop, 'sw'))).toBeCloseTo(0.0998, 3);
  expect(bulbAmps(withSwitches(loop, true))).toBeCloseTo(0.0998, 3);
});

test('a fault travels with its part, and swapping cures it', () => {
  const bad = swap(withSwitches(loop, true), 'w', wire('bad', 'open'));
  expect(bulbAmps(bad)).toBeCloseTo(0, 6);
  expect(bulbAmps(place(lift(bad, 'bad'), wire('bad', 'open'), N, Y))).toBeCloseTo(0, 6);
  expect(bulbAmps(swap(bad, 'bad', wire('new')))).toBeCloseTo(0.0998, 3);
});

test('turning the pack round moves its minus side', () => {
  const r = settle(turn(withSwitches(loop, true), 'pack')).reading!;
  expect(r.volts(P)).toBe(0);
  expect(r.volts(N)).toBeCloseTo(5.99, 2);
});

test('a short pops the fuse, even with the switch off, and again after a reset', () => {
  const first = settle(place(loop, wire('short'), P, N));
  expect(first.popped).toBe(true);
  expect(first.board.fuse).toBe('popped');
  expect(first.reading!.volts(P)).toBe(0);
  expect(settle(first.board).popped).toBe(false);            // already popped: nothing new happens
  expect(settle(resetFuse(first.board)).popped).toBe(true);
  expect(settle(resetFuse(lift(first.board, 'short'))).popped).toBe(false);
});

test('an unsolvable circuit is reported, not hidden', () => {
  expect(settle(loop, () => null).reading).toBeNull();
});

test('boards are never changed in place', () => {
  const before = JSON.stringify(loop);
  press(loop, 'sw'); lift(loop, 'bulb'); turn(loop, 'pack'); settle(place(loop, wire('short'), P, N));
  expect(JSON.stringify(loop)).toBe(before);
});

test('two mismatched packs side by side pop the fuse, whichever came first', () => {
  const small: Part = { id: 'small', name: '3 V pack', kind: 'pack', volts: 3 };
  const link = (b: Board) => place(place(b, wire('l1'), P, X), wire('l2'), N, Y);
  expect(settle(link(place(place(empty, pack, P, N), small, X, Y))).popped).toBe(true);
  expect(settle(link(place(place(empty, small, P, N), pack, X, Y))).popped).toBe(true);
});

test('current crosses a pack from minus to plus, unless it is being pushed backwards', () => {
  expect(crossesFromA(bulb, 0.1)).toBe(true);
  expect(crossesFromA(bulb, -0.1)).toBe(false);
  expect(crossesFromA(pack, 0.1)).toBe(false);
  expect(crossesFromA(pack, -0.1)).toBe(true);
});

const fairy = (id: string): Part => ({ id, name: `Bulb ${id}`, kind: 'bulb', ohms: 15, volts: 1.5 });
// four in a row along row 0, fed by a pack on row 1 and two wires
const string = (...parts: Part[]) => parts.reduce((b, p, i) => place(b, p, post(0, i), post(0, i + 1)),
  place(place(place(empty, pack, post(1, 0), post(1, 1)), wire('l'), post(1, 0), post(0, 0)), wire('r'), post(1, 1), post(0, 4)));

test('bulbs blow above one and a half times their normal voltage', () => {
  expect(settle(string(fairy('1'), fairy('2'), fairy('3'), fairy('4'))).blown).toEqual([]);
  expect(settle(string(fairy('1'), wire('x'), fairy('3'), fairy('4'))).blown).toEqual([]);      // 2 V each: too bright, but they last
  const two = settle(string(fairy('1'), wire('x'), wire('y'), fairy('4')));                       // 3 V each
  expect(two.blown).toEqual(['1', '4']);
  expect(two.board.placed.filter(p => p.part.fault === 'open').map(p => p.part.name)).toEqual(['Blown bulb 1', 'Blown bulb 4']);
  expect(two.reading!.amps('pack')).toBeCloseTo(0, 6);
  expect(settle(two.board).blown).toEqual([]);                                                    // already blown: nothing new
});

const led = (id = 'led'): Part => ({ id, name: 'LED', kind: 'led' });
const resistor = (ohms: number, fault?: 'bridged'): Part => ({ id: 'r', name: `${ohms} ohm resistor`, kind: 'resistor', ohms, ...(fault && { fault }) });
const pack45: Part = { id: 'pack', name: '4.5 V pack', kind: 'pack', volts: 4.5 };
// pack, resistor, LED and a wire home, round four neighbouring posts
const torch = (r: Part, light: Part = led()) => place(place(place(place(empty, pack45, post(1, 0), post(0, 0)), r, post(1, 0), post(1, 1)), light, post(1, 1), post(0, 1)), wire('home'), post(0, 1), post(0, 0));
const mA = (b: Board, id = 'pack') => Math.round(settle(b).reading!.amps(id) * 1000);

test('a resistor sets the current through an LED', () => {
  expect([68, 100, 1000].map(ohms => mA(torch(resistor(ohms))))).toEqual([20, 15, 2]);
  expect(settle(torch(resistor(68))).blown).toEqual([]);
});

test('too much current kills an LED, whatever let it through', () => {
  for (const r of [resistor(10), resistor(68, 'bridged'), wire('r')]) {
    const s = settle(torch(r));
    expect(s.blown).toEqual(['led']); expect(s.reading!.amps('pack')).toBeCloseTo(0, 6);
    expect(s.board.placed.find(p => p.part.id === 'led')!.part).toMatchObject({ name: 'Dead LED', fault: 'open' });
  }
});

test('a reversed LED is dark and unharmed, even with nothing to protect it', () => {
  const s = settle(turn(torch(wire('r')), 'led'));
  expect(s.blown).toEqual([]); expect(s.reading!.amps('pack')).toBeCloseTo(0, 6);
});

/** A battery's push shared out by two resistors and a trimmer, with a gauge on the point between them. */
const divider = (ohms: number): Board => ([
  [{ id: 'pack', name: '6 V pack', kind: 'pack', volts: 6 }, post(0, 0), post(1, 0)],
  [{ id: 'upper', name: '10,000 ohm resistor', kind: 'resistor', ohms: 10_000 }, post(0, 0), post(0, 1)],
  [{ id: 'lower', name: '6800 ohm resistor', kind: 'resistor', ohms: 6800 }, post(0, 1), post(0, 2)],
  [{ id: 'trimmer', name: 'Trimmer', kind: 'trimmer', ohms }, post(0, 2), post(1, 2)],
  [{ id: 'gauge', name: 'Gauge', kind: 'gauge' }, post(0, 1), post(1, 1)],
  [wire('g'), post(1, 1), post(1, 0)], [wire('home'), post(1, 2), post(1, 1)],
] as [Part, string, string][]).reduce((b, [part, a, z]) => place(b, part, a, z), empty);

test('a trimmer works all the way from one end to the other', () => {
  const volts = [0, 3300, 5000].map(ohms => settle(divider(ohms)).reading!.volts(post(0, 1), post(1, 1)));
  [2.4, 3.0, 3.2].forEach((v, i) => expect(Math.abs(volts[i]! - v)).toBeLessThan(0.05));
});
test('a trimmer stops at its ends, and nothing else can be turned', () => {
  const ohms = (b: Board, id = 'trimmer') => { const { part } = b.placed.find(p => p.part.id === id)!; return 'ohms' in part && part.ohms; };
  expect([9000, -5, 1200].map(n => ohms(set(divider(0), 'trimmer', n)))).toEqual([5000, 0, 1200]);
  expect(ohms(set(divider(0), 'upper', 5), 'upper')).toBe(10_000);
});
test('a motor takes its share, and a gauge takes almost nothing', () => {
  const b = place(divider(3300), { id: 'motor', name: 'Motor', kind: 'motor', ohms: 30 }, post(1, 0), post(2, 0)), { reading } = settle(place(b, wire('up'), post(2, 0), post(0, 0)));
  expect(Math.round(Math.abs(reading!.amps('motor')) * 1000)).toBe(199); expect(reading!.amps('gauge')).toBeLessThan(0.00001);
});
test('a tired pack has as many cells as a fresh one', () => {
  expect([6, 4.5, 3, 4.4].map(cellsIn)).toEqual([4, 3, 2, 4]);
});

test('a dead LED keeps its number, and one that was dead when it was found still looks like any other', () => {
  const start = (name: string, fault?: 'open'): Board => ({ placed: [{ part: { ...pack, kind: 'pack', volts: 4.5 }, a: P, b: N }, { part: { id: 'led', name, kind: 'led', ...(fault && { fault }) }, a: P, b: N }], fuse: 'ok' });
  const after = (name: string, fault?: 'open') => { const { part } = settle(start(name, fault)).board.placed[1]!; return [part.name, isBlown(part)]; };
  expect([after('LED'), after('LED 2'), after('LED', 'open')]).toEqual([['Dead LED', true], ['Dead LED 2', true], ['LED', false]]);
});

// the newer mat, with a rail along the top and one along the bottom

const on = (placed: Placed[]): Board => placed.reduce((b, q) => place(b, q.part, q.a, q.b), empty);
const npn: Part = { id: 'q', name: 'Transistor', kind: 'transistor' }, timer: Part = { id: 'u', name: 'Timer chip', kind: 'chip', type: 'timer' };
const legs = (part: Part, a: string, b: string) => legsOf({ part, a, b });

test('all ten circuits fit the grid, with as many parts and wires as the design counted', () => {
  const counts = { nightLight: [6, 3], doorbell: [7, 3], stairLight: [9, 11], doorAlarm: [8, 7], porchLight: [12, 10], deskFan: [6, 3], handMixer: [10, 10], fridgeAlarm: [11, 10], kitchenScale: [9, 6], cookerFan: [10, 10] };
  for (const [name, [parts, wires]] of Object.entries(counts)) {
    const { placed } = on(circuits[name as keyof typeof counts]), wired = placed.filter(q => q.part.kind === 'wire').length;
    expect([placed.length - wired, wired], name).toEqual([parts, wires]);
  }
  for (const [name, placed] of Object.entries(circuits.found)) expect(() => on(placed), name).not.toThrow();
});
test('a part reaches a rail from the row beside it, and a wire from anywhere', () => {
  for (const [a, b, fit] of [['+', post(0, 3), 'ok'], [post(3, 0), '-', 'ok'], ['+', post(1, 3), 'too-far'], ['-', post(0, 0), 'too-far'], ['+', '-', 'too-far']] as const) expect(canPlace(empty, bulb, a, b), `${a} ${b}`).toBe(fit);
  for (const [a, b] of [['+', post(3, 4)], [post(2, 2), '-'], ['+', '-']] as const) expect(canPlace(empty, wire('w'), a, b)).toBe('ok');
  expect(canPlace(empty, pack, '+', '-')).toBe('ok'); expect(canPlace(on(circuits.stairLight), { ...pack, id: 'two' }, '+', '-')).toBe('taken');
  expect(canPlace(place(empty, bulb, '+', post(0, 3)), { ...bulb, id: 'b2' }, post(0, 3), '+')).toBe('taken'); expect(canPlace(place(empty, bulb, '+', post(0, 3)), { ...bulb, id: 'b2' }, post(0, 2), '+')).toBe('ok');
});
test('a rail is never mistaken for the top left post', () => {
  expect(rowCol('+')).toEqual([-1, NaN]); expect(rowCol('-')).toEqual([4, NaN]); expect(rowCol(post(2, 3))).toEqual([2, 3]);
});
test("a transistor's third leg goes opposite, onto a rail if that's what is there", () => {
  expect(legs(npn, post(1, 2), post(0, 2))).toEqual([post(0, 2), post(1, 2), post(2, 2)]); expect(legs(npn, post(2, 2), post(2, 1))).toEqual([post(2, 1), post(2, 2), post(2, 3)]);
  expect(legs(npn, post(3, 2), post(2, 2))[2]).toBe('-'); expect(legs(npn, post(0, 1), '+')[2]).toBe(post(1, 1)); expect(legs(npn, post(0, 1), post(1, 1))[2]).toBe('+');
  expect(canPlace(empty, npn, post(1, 0), post(1, 1))).toBe('no-room'); expect(canPlace(empty, npn, post(1, 4), post(1, 3))).toBe('no-room'); expect(canPlace(empty, npn, '+', post(0, 1))).toBe('no-room');
});
test('nothing else fits where a transistor or a chip lies, but a wire does', () => {
  const b = place(place(empty, npn, post(2, 4), post(1, 4)), timer, post(2, 0), post(1, 0));
  expect(canPlace(b, bulb, post(2, 4), post(3, 4))).toBe('taken'); expect(canPlace(b, bulb, post(1, 3), post(2, 3))).toBe('taken'); expect(canPlace(b, wire('w'), post(1, 3), post(2, 3))).toBe('ok');
  expect(canPlace(b, bulb, post(1, 1), post(1, 2))).toBe('ok'); expect(canPlace(b, { ...npn, id: 'q2' }, post(2, 2), post(3, 2))).toBe('taken');
});
test('a chip goes across the middle, in two places only, and either tap finds one', () => {
  expect(legs(timer, post(2, 1), post(1, 1))).toEqual([post(2, 1), post(2, 2), post(2, 3), post(2, 4), post(1, 4), post(1, 3), post(1, 2), post(1, 1)]);
  const fits = Array.from({ length: 20 }, (_, i) => post(Math.floor(i / 5), i % 5)).flatMap(a => ['+', '-', ...Array.from({ length: 20 }, (_, i) => post(Math.floor(i / 5), i % 5))].filter(b => canPlace(empty, timer, a, b) === 'ok').map(b => [a, b]));
  expect(fits).toEqual([[post(2, 0), post(1, 0)], [post(2, 1), post(1, 1)]]);
  expect([post(2, 0), post(1, 0), post(3, 0)].map(chipAt)).toEqual([post(2, 0), post(2, 0), post(2, 0)]); expect([post(2, 1), post(1, 4)].map(chipAt)).toEqual([post(2, 1), post(2, 1)]);
  expect(['+', post(0, 2), post(2, 2)].map(chipAt)).toEqual([null, null, null]);
});
test('turning a transistor swaps its outer legs, and a chip does not turn', () => {
  const b = turn(turn(on([{ part: npn, a: post(3, 2), b: post(2, 2) }, { part: timer, a: post(2, 0), b: post(1, 0) }]), 'q'), 'u');
  expect(legsOf(b.placed[0]!)).toEqual(['-', post(3, 2), post(2, 2)]); expect(b.placed[1]).toMatchObject({ a: post(2, 0), b: post(1, 0) }); expect(legsOf(turn(b, 'q').placed[0]!)[0]).toBe(post(2, 2));
});
test('buttons are held, doors and the battery box are pressed, and sliders stop at their ends', () => {
  const b = on([...circuits.doorAlarm, ...circuits.handMixer.filter(q => q.part.id === 'dial')]), part = (c: Board, id: string) => c.placed.find(q => q.part.id === id)!.part;
  expect(part(hold(b, 'quiet', true), 'quiet')).toMatchObject({ down: true }); expect(part(press(b, 'door'), 'door')).toMatchObject({ open: true });
  expect(part(press(b, 'pack'), 'pack')).toMatchObject({ off: true }); expect(part(press(press(b, 'pack'), 'pack'), 'pack')).not.toHaveProperty('off');
  expect(part(set(b, 'dial', 99_999), 'dial')).toMatchObject({ ohms: 50_000 });
  const f = on(circuits.fridgeAlarm); expect([-300, 20, 999].map(level => (part(sense(f, 'sensor', level), 'sensor') as { level: number }).level)).toEqual([SENSES.warmth.least, 20, SENSES.warmth.most]);
});
test('what gives out shows, and says how', () => {
  const b = on(circuits.stairLight), part = (id: string, what: Parameters<typeof fail>[2]) => fail(b, id, what).placed.find(q => q.part.id === id)!.part;
  expect(part('transistor', 'overvolts')).toMatchObject({ fault: 'bridged', name: 'Dead transistor' }); expect(part('capacitor', 'burst')).toMatchObject({ fault: 'open', name: 'Burst 100 \u00b5F capacitor' }); expect(part('bulb', 'blew')).toMatchObject({ fault: 'open', name: 'Blown bulb' });
  for (const [id, what] of [['transistor', 'overheated'], ['capacitor', 'burst'], ['bulb', 'blew']] as const) expect(isBlown(part(id, what))).toBe(true);
  expect(fail(b, 'pack', 'blew')).toMatchObject({ fuse: 'popped' }); expect(isBlown(circuits.found.nightLight.find(q => q.part.id === 'transistor')!.part)).toBe(false); // broken when it was found, so it looks like any other
});
test("room 1's simulator refuses a part it doesn't know, rather than guess", () => { expect(() => settle(on(circuits.stairLight))).toThrow(/bench/); });

test('a corroded switch holds current back when it is on, in either simulator, and is no plain way round', () => {
  const at = (part: object, a: string, b: string) => ({ part: part as Part, a, b }), loop = (ohms?: number): Placed[] => [at({ id: 's', name: 'Switch', kind: 'switch', on: true, ...(ohms && { corroded: ohms }) }, post(0, 0), post(0, 1)), at({ id: 'b', name: 'Bulb', kind: 'bulb', ohms: 60, volts: 6 }, post(0, 1), post(1, 1)), at({ id: 'w', name: 'Wire', kind: 'wire' }, post(1, 1), post(1, 0))];
  const old = (ohms?: number) => settle({ placed: [at({ id: 'p', name: '6 V pack', kind: 'pack', volts: 6 }, post(0, 0), post(1, 0)), ...loop(ohms)], fuse: 'ok' }).reading!, now = (ohms?: number) => { const live = createLive(circuitOf({ placed: [at({ id: 'p', name: '6 V pack', kind: 'pack', volts: 6 }, '+', '-'), at({ id: 'up', name: 'Wire', kind: 'wire' }, '+', post(0, 0)), at({ id: 'down', name: 'Wire', kind: 'wire' }, post(1, 0), '-'), ...loop(ohms)], fuse: 'ok' })); live.go(0.01); return live.now; };
  for (const reads of [old, now]) {
    expect(reads(40).amps('b') * 1000).toBeCloseTo(60, 0); expect(reads(40).volts(post(0, 0), post(0, 1))).toBeCloseTo(2.4, 1); expect(reads(40).volts(post(0, 1), post(1, 1))).toBeCloseTo(3.6, 1);
    expect(reads().amps('b') * 1000).toBeCloseTo(100, 0); expect(reads().volts(post(0, 0), post(0, 1))).toBeCloseTo(0, 1);
  }
  expect(isWire({ id: 's', name: 'Switch', kind: 'switch', on: true, corroded: 40 })).toBe(false); expect(isWire({ id: 's', name: 'Switch', kind: 'switch', on: true })).toBe(true);
});
