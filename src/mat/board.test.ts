import { expect, test } from 'vitest';
import { canPlace, cellsIn, crossesFromA, isBlown, lift, place, post, press, resetFuse, set, settle, swap, turn, withSwitches, type Board, type Part } from './board';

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
