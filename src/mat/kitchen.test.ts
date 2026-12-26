// Every number in the kitchen's tables in the design, from the layouts at the end of it. The mixer's battery column is the corrected one.
import { describe, expect, test } from 'vitest';
import { imagine } from '../bench/trial';
import { createLive, type LivePart } from '../sim/live';
import { post, type Placed } from './board';
import { but, cookerFan, deskFan, found, fridgeAlarm, handMixer, kitchenScale } from './circuits';
import { circuitOf, ohmsOf } from './rails';

const p = post, mat = (placed: Placed[]) => imagine({ placed, fuse: 'ok' }), TURN = 60 / (2 * Math.PI);
const near = (got: number | null, want: number, half: number, what = '') => { expect(got, what).not.toBeNull(); expect(Math.abs(got! - want), `${what} ${got} for ${want}`).toBeLessThanOrEqual(Math.max(0.04 * want, half)); };

describe('desk fan', () => {
  const run = (placed: Placed[]) => { const m = mat(placed); let most = 0; m.press('switch'); m.go(0.02, () => { most = Math.max(most, m.amps('motor')); }); m.go(3); return { m, most }; };
  test('running and starting', () => { const { m, most } = run(deskFan); near(m.amps('motor') * 1000, 139, 0.5); near(most * 1000, 450, 5); });
  test('as found, it dies as it is switched off, and runs on', () => {
    const { m } = run(found.deskFan); m.press('switch'); let most = 0; const all = m.go(1, () => { most = Math.max(most, m.volts(p(2, 2))); });
    expect(all).toMatchObject([{ id: 'transistor', what: 'overvolts' }]); expect(m.amps('motor') * 1000).toBeGreaterThan(130); expect(m.board.placed.find(q => q.part.id === 'transistor')!.part.fault).toBe('bridged');
  });
  test('with a new diode the push only steps up a little, and the current dies away in a quarter of a thousandth of a second', () => {
    const { m } = run(deskFan); m.press('switch'); const from = m.seconds; let most = 0, gone: number | null = null;
    expect(m.go(5, () => { most = Math.max(most, m.volts(p(2, 2))); if (m.amps('motor') < 0.001) gone ??= m.seconds - from; })).toEqual([]);
    near(most, 6.7, 0.05); near(gone! * 1000, 0.25, 0.05); expect(m.speed('motor')).toBe(0);
  });
  test('with the diode backwards it overheats in a seventh of a second', () => {
    const m = mat(deskFan.map(q => (q.part.id === 'diode' ? { ...q, a: q.b, b: q.a } : q))); m.press('switch'); const [first] = m.go(1); expect(first).toMatchObject({ id: 'transistor', what: 'overheated' }); near(first!.at, 1 / 7, 0.01);
  });
  test("a bulb in the motor's place doesn't kick", () => {
    const m = mat(found.deskFan.map(q => (q.part.id === 'motor' ? { ...q, part: { id: 'motor', name: 'Bulb', kind: 'bulb', ohms: 60, volts: 6 } } : q))); m.press('switch'); m.go(1); m.press('switch'); let most = 0; expect(m.go(0.01, () => { most = Math.max(most, m.volts(p(2, 2))); })).toEqual([]); near(most, 6, 0.05);
  });
});

/** What a fan or a mixer settles to: the share of time its output is high, pulses a second, turns a minute, and mA from the battery. */
function settled(m: ReturnType<typeof mat>, after = 1.2, over = 0.2) {
  m.go(after); let on = 0, charge = 0, heat = 0, was = m.amps('pack');
  const heating = () => Math.abs(m.volts(p(2, 4)) * m.amps('transistor')), all = m.go(over, h => { if (m.volts(p(2, 2)) > 2.5) on += h; const now = m.amps('pack'); charge += (h * (now + was)) / 2; was = now; heat += h * heating(); });
  return { on: (100 * on) / over, hz: all.filter(h => h.what === 'high').length / over, rpm: m.speed('motor') * TURN, mA: (1000 * charge) / over, watts: heat / over };
}
describe('hand mixer', () => {
  test('as found, it runs flat out wherever the dial is', () => {
    for (const ohms of [0, 50_000]) { const m = mat(but(found.handMixer, 'dial', { ohms })), { rpm, mA } = settled(m); near(rpm, 1990, 5); near(mA, 149, 0.5); near(m.volts(p(2, 1)), 0, 0.05); near(m.volts(p(2, 2)), 4.4, 0.05); }
  });
  for (const [ohms, on, hz, rpm, mA] of [[2500, 69, 800, 1470, 69], [10_000, 36, 420, 1150, 44], [50_000, 10, 120, 600, 17]] as const) test(`mended, with the dial at ${ohms}`, () => {
    const got = settled(mat(but(handMixer, 'dial', { ohms }))); near(got.on, on, 0.5, 'on'); near(got.hz, hz, 10, 'pulses'); near(got.rpm, rpm, 5, 'turns'); near(got.mA, mA, 0.5, 'mA');
  });
  test('slowed by a 47 ohm resistor instead, it takes half as much again', () => {
    const placed = found.handMixer.map(q => (q.part.id === 'motor' ? { ...q, a: p(0, 3), b: p(0, 4) } : q.part.id === 'diode' ? { ...q, part: { id: 'slow', name: '47 ohm resistor', kind: 'resistor' as const, ohms: 47 }, a: '+', b: p(0, 3) } : q)).filter(q => !(q.part.kind === 'wire' && q.a === p(0, 3)));
    const { rpm, mA } = settled(mat(placed)); near(rpm, 1180, 5); near(mA, 66, 1.5);
  });
});

describe('fridge alarm', () => {
  /** Warms it slowly until the buzzer sounds, then cools it until it stops. */
  const ends = (ohms: number) => {
    const m = mat(but(fridgeAlarm, 'back', { ohms })); let starts: number | null = null, stops: number | null = null; m.sense('sensor', 3); m.go(0.01);
    for (let t = 3; t < 25 && starts === null; t += 0.05) { m.sense('sensor', t); m.go(0.001); if (m.amps('buzzer') > 0.015) starts = t; }
    for (let t = starts!; t > 0 && stops === null; t -= 0.05) { m.sense('sensor', t); m.go(0.001); if (m.amps('buzzer') < 0.015) stops = t; } return { starts, stops };
  };
  /** How often it switches as the fridge warms from 5 to 12 degrees in two minutes, with the air's own wobble. */
  const switches = (ohms: number) => {
    const m = mat(but(fridgeAlarm, 'back', { ohms })); m.sense('sensor', 5); m.go(0.01); let count = 0;
    for (let s = 0; s < 120; s += 0.05) { m.sense('sensor', 5 + s * 0.06 + 0.25 * Math.sin((s * 2 * Math.PI) / 2.3) + 0.12 * Math.sin((s * 2 * Math.PI) / 0.7 + 1)); count += m.go(0.05).filter(h => h.id === 'chip').length; } return count;
  };
  for (const [ohms, starts, stops] of [[2_200_000, 8.3, 8.2], [220_000, 9.1, 8.1], [100_000, 10.2, 8], [22_000, 15.9, 7.4]] as const) test(`${ohms} ohms back to the line`, () => { const got = ends(ohms); near(got.starts, starts, 0.1); near(got.stops, stops, 0.1); });
  test('as found it chatters, and mended it switches once', () => { const many = switches(2_200_000); expect(many).toBeGreaterThanOrEqual(7); expect(many).toBeLessThanOrEqual(13); expect(switches(220_000)).toBe(1); expect(switches(100_000)).toBe(1); });
  test('the line jumps by 0.07 V once mended, and hardly at all as found', () => {
    const line = (ohms: number, level: number) => { const m = mat(but(but(fridgeAlarm, 'back', { ohms }), 'sensor', { level })); m.go(0.01); return m.volts(p(2, 2)); };
    near(line(2_200_000, 4), 2.99, 0.005); near(line(2_200_000, 12), 3, 0.005); expect(line(220_000, 12) - line(220_000, 4)).toBeCloseTo(0.07, 2);
  });
});

describe('kitchen scale', () => {
  const reads = (placed: Placed[], kg: number) => { const m = mat(but(placed, 'beam', { level: kg })); m.go(3); return { gauge: m.volts(p(3, 0), p(3, 1)), bridge: m.volts(p(2, 2), p(3, 1)) }; };
  test('as found, the bridge gives 4.5 mV and so does the chip', () => { const at5 = reads(found.kitchenScale, 5); expect(at5.bridge * 1000).toBeCloseTo(4.5, 1); near(at5.gauge, 0, 0.005); near(reads(found.kitchenScale, 1).gauge, 0, 0.005); });
  for (const [ohms, one, five] of [[22_000, 0.04, 0.2], [2200, 0.34, 1.75], [1800, 0.41, 2.07], [220, 1.51, 2.23]] as const) test(`${ohms} ohms`, () => { const placed = but(kitchenScale, 'gain', { ohms }); near(reads(placed, 1).gauge, one, 0.005); near(reads(placed, 5).gauge, five, 0.005); expect(Math.abs(reads(placed, 0).gauge)).toBeLessThan(0.05); });
  test('with nothing to bring the answer back, a small weight slams it to full', () => { const placed = kitchenScale.filter(q => q.part.id !== 'feedback'); for (const kg of [0.6, 5]) expect(reads(placed, kg).gauge).toBeGreaterThan(2.1); });
});

describe('cooker fan', () => {
  const flat = settled(mat(but(cookerFan, 'capacitor', { fault: 'bridged' }))), share = (rpm: number) => (100 * rpm) / flat.rpm;
  test('flat out it takes 364 mA', () => { const m = mat(but(cookerFan, 'capacitor', { fault: 'bridged' })); m.go(1.5); near(m.amps('motor') * 1000, 364, 0.5); });
  for (const [ohms, shares, watts] of [[2200, [30, 48, 72], 0.03], [4700, [50, 67, 85], 0.06], [10_000, [69, 81, 92], 0.09], [1000, [11, 29, 52], 0.01]] as const) test(`the mixer with ${ohms} ohms`, () => {
    const got = [20, 50, 80].map(level => settled(mat(but(but(cookerFan, 'charging', { ohms }), 'sensor', { level })))); got.forEach(({ rpm }, i) => near(share(rpm), shares[i]!, 1.5, `at ${[20, 50, 80][i]}`)); near(Math.max(...got.map(g => g.watts)), watts, 0.01);
  });
  const motor = circuitOf({ placed: cookerFan, fuse: 'ok' }).find(q => q.id === 'motor')!, R = (id: string, a: string, b: string, ohms: number): LivePart => ({ id, kind: 'resistance', legs: [a, b], ohms }), box: LivePart = { id: 'pack', kind: 'pack', legs: ['+', '-'], volts: 6, most: 2 };
  const rest: LivePart[] = [{ ...motor, legs: ['+', 'c'] }, { id: 'd', kind: 'diode', legs: ['c', '+'] }, { id: 'q', kind: 'transistor', legs: ['c', 'b', '-'] }], ntc = (level: number) => ohmsOf({ of: 'warmth', level });
  const spin = (parts: LivePart[]) => { const live = createLive(parts); live.go(1.4); let heat = 0; live.go(0.05, h => { heat += h * Math.abs(live.now.volts('c', '-') * live.now.amps('q')); }); return { share: share(live.now.speed('motor') * TURN), watts: heat / 0.05 }; };
  test('two comparators: off, somewhere between, and flat out', () => {
    const got = [20, 50, 80].map(t => spin([box, { id: 'u', kind: 'comparator', legs: ['o', 'ramp', 'line', '-', 'warm', 'ramp', 'b', '+'] }, R('1', '+', 'line', 1e4), R('2', 'line', '-', 1e4), R('3', 'o', 'line', 1e4), R('4', '+', 'o', 1000), R('5', 'o', 'ramp', 22_000), { id: 'c', kind: 'capacitor', legs: ['ramp', '-'], farads: 1e-7 }, R('6', '+', 'warm', ntc(t)), R('7', 'warm', '-', 3300), R('8', '+', 'b', 1000), ...rest]));
    near(got[0]!.share, 0, 0.5); near(got[1]!.share, 62, 1.5); near(got[2]!.share, 100, 1); near(Math.max(...got.map(g => g.watts)), 0.13, 0.01);
  });
  test('the sensor straight onto a transistor cooks it part way', () => {
    const at = (t: number) => spin([box, R('1', '+', 'b', ntc(t)), R('2', 'b', '-', 1000), ...rest]); near(at(20).share, 0, 0.5); near(at(50).share, 55, 1.5); near(at(80).share, 100, 1); near(Math.max(...[50, 54, 58].map(t => at(t).watts)), 0.47, 0.01);
  });
});
