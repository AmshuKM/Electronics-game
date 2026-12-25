import { expect, test } from 'vitest';
import { solve, WIRE_OHMS, type SimPart } from './solve';

const pack = (volts: number, a = 'P', b = 'N'): SimPart => ({ id: 'pack', kind: 'pack', a, b, volts });
const r = (id: string, a: string, b: string, ohms: number): SimPart => ({ id, kind: 'resistance', a, b, ohms });
const wire = (id: string, a: string, b: string) => r(id, a, b, WIRE_OHMS);
const led = (id: string, a: string, b: string): SimPart => ({ id, kind: 'led', a, b });
const open = (id: string, a: string, b: string): SimPart => ({ id, kind: 'open', a, b });
const run = (...parts: SimPart[]) => { const s = solve(parts); if (!s) throw new Error('not solved'); return s; };
const V = (actual: number, expected: number) => expect(Math.abs(actual - expected)).toBeLessThanOrEqual(0.05);
const mA = (amps: number, expected: number) => expect(Math.abs(amps * 1000 - expected)).toBeLessThanOrEqual(1);

test('reading lamp', () => {
  const lamp = (volts: number, bc: SimPart) => run(pack(volts), wire('sw', 'P', 'B'), bc, r('bulb', 'C', 'N', 60));
  const broken = lamp(6, open('bc', 'B', 'C'));
  V(broken.volts('B'), 6); V(broken.volts('C'), 0); mA(broken.amps('bulb'), 0);
  const fixed = lamp(6, wire('bc', 'B', 'C'));
  V(fixed.volts('C'), 6); V(fixed.volts('N'), 0); mA(fixed.amps('bulb'), 100); mA(fixed.amps('pack'), 100);
  mA(lamp(3, wire('bc', 'B', 'C')).amps('bulb'), 50);
});

const string = (n: string, second: (id: string, a: string, b: string) => SimPart) => [
  r(n + 0, 'P', n + 'x', 15), second(n + 1, n + 'x', n + 'y'), r(n + 2, n + 'y', n + 'z', 15), r(n + 3, n + 'z', 'N', 15)];
const good = (id: string, a: string, b: string) => r(id, a, b, 15);

test('fairy lights', () => {
  const found = run(pack(6), ...string('a', good), ...string('b', open));
  V(found.volts('bx') - found.volts('by'), 6); V(found.volts('P') - found.volts('bx'), 0);
  V(found.volts('P') - found.volts('ax'), 1.5); mA(found.amps('pack'), 100);
  mA(run(pack(6), ...string('a', good), ...string('b', good)).amps('pack'), 199);
  mA(run(pack(6), ...string('a', good), ...string('b', good), ...string('c', good)).amps('pack'), 299);
  const bridged = run(pack(6), ...string('a', good), ...string('b', wire));
  V(bridged.volts('P') - bridged.volts('bx'), 2); mA(bridged.amps('pack'), 232);
});

test('torch', () => {
  const torch = (ohms: number) => run(pack(4.5), r('r', 'P', 'M', ohms), led('led', 'M', 'N'));
  for (const [ohms, expected] of [[WIRE_OHMS, 158], [10, 80], [68, 20], [100, 15], [1000, 2]] as const) mA(torch(ohms).amps('led'), expected);
  V(torch(68).volts('M'), 3.1);
  mA(run(pack(4.5), r('r', 'P', 'M', 68), led('led', 'N', 'M')).amps('led'), 0);
  mA(run(pack(4.5), led('one', 'P', 'M'), led('two', 'M', 'N')).amps('one'), 0);
});

test('toy train gauge', () => {
  const middle = (volts: number, lower: SimPart, ...extra: SimPart[]) => run(pack(volts), r('motor', 'P', 'N', 30),
    r('top', 'P', 'M', 10_000), lower, r('trim', 'L', 'N', 3300), r('gauge', 'M', 'N', 1e6), ...extra).volts('M');
  const cracked = open('low', 'M', 'L'), whole = r('low', 'M', 'L', 6800);
  V(middle(6, cracked), 5.9); V(middle(4.4, cracked), 4.3);
  V(middle(6, whole), 3); V(middle(4.4, whole), 2.2);
  V(middle(6, whole, r('old meter', 'M', 'N', 10_000)), 2);
});

test('book light: two LEDs with 68 ohms each draw 41 mA', () => {
  const s = run(pack(4.5), r('r1', 'P', 'x', 68), led('l1', 'x', 'N'), r('r2', 'P', 'y', 68), led('l2', 'y', 'N'));
  mA(s.amps('pack'), 41); mA(s.amps('l1'), 20);
});

test('awkward circuits give plain zeros, never errors', () => {
  expect(run().volts('anywhere')).toBe(0);
  expect(run(r('bulb', 'X', 'Y', 60)).volts('X')).toBe(0);             // no pack
  const loose = run(pack(6), r('bulb', 'X', 'Y', 60));                  // part joined to nothing
  expect(Math.abs(loose.volts('X'))).toBeLessThan(0.001);
  expect(loose.amps('missing')).toBe(0);
});

test('a short is a large current, not a failure', () => {
  expect(run(pack(6), wire('w', 'P', 'N')).amps('pack')).toBeGreaterThan(50);
});

test('a circuit not joined to the meter reads 0, but still carries its own current', () => {
  const s = run(pack(6), { ...pack(3, 'X', 'Y'), id: 'other' }, r('bulb', 'X', 'Y', 60));
  expect(s.volts('X')).toBe(0); expect(s.volts('Y')).toBe(0);
  mA(s.amps('bulb'), 50); mA(s.amps('other'), 50);
});

test('voltage between any two joined posts', () => {
  const s = run(pack(6), r('a', 'P', 'M', 60), r('b', 'M', 'N', 60));
  V(s.volts('P', 'M'), 3); V(s.volts('M', 'P'), -3); V(s.volts('P'), 6);
  const apart = run(pack(6), { ...pack(3, 'X', 'Y'), id: 'other' }, r('bulb', 'X', 'Y', 60));
  V(apart.volts('X', 'Y'), 3);                 // a real reading, on its own island
  expect(apart.volts('X', 'P')).toBe(0);       // nothing joins these two
});
