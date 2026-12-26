// What each thing in the kitchen has to do, against the design's "What counts as mended", line by line.
import { describe, expect, test } from 'vitest';
import { imagine, type Trial } from '../bench/trial';
import { MINUS, PLUS, post, type Part, type Placed } from '../mat/board';
import * as circuits from '../mat/circuits';
import { but, found } from '../mat/circuits';
import { cookerJob, fanJob, FLAT_OUT, fridgeJob, mixerJob, scaleJob, takesJob } from './kitchenjobs';

const p = post, TURN = 60 / (2 * Math.PI);
function tried<T>(job: Trial, placed: Placed[]): T & { works: boolean; ends?: string } { const mat = imagine({ placed, fuse: 'ok' }), going = job(mat); for (;;) { const { done, value } = going.next(); expect(mat.failed).toBe(false); if (done) return value as T & { works: boolean }; if (mat.flapping) return { works: false } as T & { works: boolean }; } } // the bench stops one that flaps as well
const without = (placed: Placed[], ...ids: string[]) => placed.filter(q => !ids.includes(q.part.id)), moved = (placed: Placed[], id: string, a: string, b: string) => placed.map(q => (q.part.id === id ? { ...q, a, b } : q)), turned = (placed: Placed[], id: string) => placed.map(q => (q.part.id === id ? { ...q, a: q.b, b: q.a } : q));
const part = (more: object, a: string, b: string): Placed => ({ part: { id: `${a}${b}`, name: 'x', ...more } as Part, a, b }), wire = (a: string, b: string) => part({ kind: 'wire' }, a, b);

describe('desk fan: it starts and stops three times, and the transistor is still alive', () => {
  const run = (placed: Placed[]) => tried<{ runs: boolean; stops: boolean }>(fanJob, placed), { deskFan } = circuits, dead = (placed: Placed[]) => but(placed, 'transistor', { fault: 'bridged' });
  test('mended, it does', () => { expect(run(deskFan)).toEqual({ works: true, runs: true, stops: true }); expect(run(but(deskFan, 'switch', { on: true })).works).toBe(true); });
  test('as found, it never stops, and a new transistor dies', () => { expect(run(dead(found.deskFan))).toMatchObject({ works: false, runs: true, stops: false }); expect(run(found.deskFan)).toMatchObject({ works: false, ends: 'the transistor has died' }); });
  test('a new diode alone, one the wrong way round, and one that is only a wire do not mend it', () => { expect(run(dead(deskFan))).toMatchObject({ works: false, stops: false }); expect(run(turned(deskFan, 'diode'))).toMatchObject({ works: false, ends: 'the fuse has popped' }); expect(run([...without(deskFan, 'diode'), wire(p(0, 3), PLUS)]).works).toBe(false); });
  test('with nothing to turn, or no switch, there is an answer all the same', () => { expect(run(without(deskFan, 'motor'))).toMatchObject({ works: false, runs: false }); expect(run(without(deskFan, 'switch'))).toMatchObject({ works: false }); expect(run(without(deskFan, 'pack')).works).toBe(false); });
  test('wired another way, it counts: a switch straight to the motor, with the diode across it', () => { expect(run([...deskFan.filter(q => ['pack', 'motor', 'diode'].includes(q.part.id)), part({ kind: 'switch', on: false }, p(3, 2), MINUS), wire(p(0, 2), p(3, 2)), wire(p(0, 2), p(0, 3))]).works).toBe(true); });
});

describe("hand mixer: the dial's two ends differ by at least half of full speed", () => {
  const run = (placed: Placed[]) => tried<{ slow: number; fast: number }>(mixerJob, placed), { handMixer } = circuits;
  test('mended, one end is flat out and the other a third of that', () => { const got = run(handMixer); expect(got.works).toBe(true); expect(got.fast * TURN).toBeGreaterThan(1950); expect(Math.abs(got.slow * TURN - 600)).toBeLessThan(25); expect(FLAT_OUT * TURN).toBeCloseTo(1990, -1); });
  test('as found, they are the same', () => { const got = run(found.handMixer); expect(got.works).toBe(false); expect(got.fast - got.slow).toBeLessThan(1); expect(got.fast * TURN).toBeGreaterThan(1950); });
  test('with a smaller capacitor it works as well, and with none, no dial or no motor it does not', () => { expect(run(but(handMixer, 'capacitor', { farads: 1e-7 })).works).toBe(true); for (const id of ['capacitor', 'dial', 'motor', 'chip', 'pack']) expect(run(without(handMixer, id)).works, id).toBe(false); });
  test("what it takes from the battery: 44 mA with pulses, and 64 with a 47 ohm resistor in the motor's way", () => {
    const takes = (placed: Placed[]) => tried<{ turns: number; mA: number }>(takesJob, placed), slowed = moved(moved(without(found.handMixer, 'wire-10'), 'motor', p(0, 3), p(0, 4)), 'diode', p(1, 4), p(0, 4));
    const pulses = takes(but(handMixer, 'dial', { ohms: 10_000 })); expect(Math.abs(pulses.turns - 1150)).toBeLessThan(46); expect(Math.abs(pulses.mA - 44)).toBeLessThan(1.8);
    const heat = takes([...slowed, part({ kind: 'resistor', ohms: 47 }, PLUS, p(0, 3))]); expect(Math.abs(heat.turns - 1180)).toBeLessThan(47); expect(Math.abs(heat.mA - 66)).toBeLessThan(2.6);
  });
});

describe('fridge alarm: one clean start as the fridge warms, by 11 degrees', () => {
  const run = (back: number, more = {}) => tried<{ cold: boolean; starts: number | null; times: number }>(fridgeJob, but(but(circuits.fridgeAlarm, 'back', { ohms: back }), 'sensor', more));
  test('the right one starts once, a little after 9, and wherever the slider was', () => { const got = run(220_000); expect(got).toMatchObject({ works: true, cold: true, times: 1 }); expect(Math.abs(got.starts! - 9.1)).toBeLessThan(0.5); expect(run(220_000, { level: 20 }).works).toBe(true); });
  test('100,000 ohms also counts', () => { const got = run(100_000); expect(got).toMatchObject({ works: true, times: 1 }); expect(Math.abs(got.starts! - 10.2)).toBeLessThan(0.5); });
  test('as found, it chatters', () => { const got = run(2_200_000); expect(got.works).toBe(false); expect(got.times).toBeGreaterThanOrEqual(4); expect(Math.abs(got.starts! - 8.3)).toBeLessThan(0.6); });
  test('22,000 is far too late, and is told so', () => { const got = run(22_000); expect(got).toMatchObject({ works: false, times: 1 }); expect(Math.abs(got.starts! - 15.9)).toBeLessThan(0.6); });
  test('one that is always on, or never, or has lost a part, does not', () => { const all = circuits.fridgeAlarm, go = (placed: Placed[]) => tried<{ cold: boolean; starts: number | null }>(fridgeJob, placed); expect(go(without(all, 'sensor'))).toMatchObject({ works: false }); expect(go(without(all, 'top'))).toMatchObject({ works: false, cold: false }); expect(go(without(all, 'buzzer'))).toMatchObject({ works: false, starts: null }); expect(go(without(all, 'back')).works).toBe(false); });
});

describe('kitchen scale: 5 kg reads within 5%, and an empty pan reads nothing', () => {
  const run = (ohms: number, more = {}) => tried<{ empty: number; half: number; full: number }>(scaleJob, but(but(circuits.kitchenScale, 'gain', { ohms }), 'beam', more));
  test('1800 does, and half the weight reads half', () => { const got = run(1800, { level: 5 }); expect(got.works).toBe(true); expect(got.full).toBeCloseTo(2.07, 2); expect(got.half).toBeCloseTo(1.03, 1); expect(Math.abs(got.empty)).toBeLessThan(0.05); });
  test('the others do not', () => { expect(run(2200)).toMatchObject({ works: false }); expect(run(2200).full).toBeCloseTo(1.75, 2); expect(run(22_000).full).toBeCloseTo(0.2, 2); expect(run(220)).toMatchObject({ works: false }); expect(run(220).full).toBeCloseTo(2.23, 2); });
  test('as found, and with nothing to bring its answer back, it does not', () => { const as = tried<{ full: number }>(scaleJob, found.kitchenScale); expect(as.works).toBe(false); expect(as.full).toBeLessThan(0.01); expect(tried(scaleJob, without(circuits.kitchenScale, 'feedback')).works).toBe(false); expect(tried(scaleJob, without(circuits.kitchenScale, 'gauge')).works).toBe(false); });
  test('a gauge the other way round reads nothing', () => { expect(tried(scaleJob, turned(circuits.kitchenScale, 'gauge')).works).toBe(false); });
});

describe('cooker fan: the six known designs', () => {
  const run = (placed: Placed[]) => tried<{ shares: number[]; watts: number; at: number }>(cookerJob, placed), { cookerFan, plainFan, rampFan } = circuits;
  for (const [name, placed, shares, watts, works] of [
    ['the mixer with 2200 ohms', cookerFan, [30, 48, 72], 0.03, true], ['the mixer with 4700', but(cookerFan, 'charging', { ohms: 4700 }), [50, 67, 85], 0.06, true], ['two comparators', rampFan, [0, 62, 100], 0.13, true],
    ['the mixer with 10,000', but(cookerFan, 'charging', { ohms: 10_000 }), [69, 81, 92], 0.09, false], ['the mixer with 1000', but(cookerFan, 'charging', { ohms: 1000 }), [11, 29, 52], 0.01, false], ['the sensor straight onto a transistor', plainFan, [0, 55, 100], 0.47, false],
  ] as const) test(name, () => { const got = run([...placed]); expect(got.works).toBe(works); got.shares.forEach((s, i) => expect(Math.abs(100 * s - shares[i]!), `${s} for ${shares[i]}`).toBeLessThan(1.6)); expect(Math.abs(got.watts - watts)).toBeLessThan(0.012); });
  test('the one that cooks does it part way, and nowhere near either end', () => { const { at } = run(plainFan); expect(at).toBeGreaterThanOrEqual(45); expect(at).toBeLessThanOrEqual(65); });
  test('with a part missing there is an answer all the same', () => { for (const id of ['motor', 'sensor', 'chip', 'pack', 'transistor', 'capacitor']) expect(run(without(cookerFan, id)).works, id).toBe(false); });
  test('no diode, and the transistor dies of the kick', () => { expect(run(without(cookerFan, 'diode'))).toMatchObject({ works: false, ends: 'the transistor has died' }); });
});
test('none of them takes long to work out', () => {
  for (const [name, job, placed, most] of [['fan', fanJob, circuits.deskFan, 5000], ['mixer', mixerJob, circuits.handMixer, 90_000], ['fridge', fridgeJob, circuits.fridgeAlarm, 40_000], ['fridge as found', fridgeJob, found.fridgeAlarm, 40_000], ['scale', scaleJob, circuits.kitchenScale, 5000], ['cooker', cookerJob, circuits.cookerFan, 90_000], ['ramp', cookerJob, circuits.rampFan, 90_000]] as const) { const mat = imagine({ placed: placed as Placed[], fuse: 'ok' }); let slices = 0; for (const go = job(mat); !go.next().done;) slices++; expect(mat.steps, name).toBeLessThan(most); if (mat.steps > 1000) expect(slices, name).toBeGreaterThan(mat.steps / 1000); }
});
