import { describe, expect, test } from 'vitest';
import { isFixed } from '../game/game';
import { post } from '../mat/board';
import { open } from './playing';
import { kitchenScale } from './scale';

const A = post(2, 2), B = post(3, 1), C = post(3, 0), gauge = (p: ReturnType<typeof open>) => p.bench.now!.volts(C, B), at = (p: ReturnType<typeof open>, kg: number) => { p.sense(kg).wait(0.3); return gauge(p); };

test('the fault causes the complaint, and the repair cures it', () => { const p = open(kitchenScale); expect(at(p, 5)).toBeLessThan(0.01); expect(isFixed(p.g)).toBe(false); p.swap('gain', 'r1800'); expect(isFixed(p.g)).toBe(true); expect(at(p, 5)).toBeCloseTo(2.07, 2); expect(at(p, 1)).toBeCloseTo(0.41, 2); expect(Math.abs(at(p, 0))).toBeLessThan(0.05); });
describe('on their own', () => {
  test('what they find out is written down, in thousandths of a volt', () => {
    const p = open(kitchenScale).wait(0.1); p.measure(A, B); expect(p.notes).toEqual(['With an empty pan, the bridge gave 0.00 V.']); at(p, 5); p.measure(A, B); expect(p.notes.slice(1)).toEqual(['With 5 kg on the pan, the gauge stayed at empty.', 'With 5 kg on the pan, the bridge gave 4.5 mV.']); p.blue(C); expect(p.notes.at(-1)).toBe('With 5 kg on the pan, the chip gave the gauge 4.5 mV.'); expect(p.g.did.has('found')).toBe(true); p.lift('gain').test('gain'); expect(p.notes.at(-1)).toBe('The 1800 ohm resistor let nothing through.'); const was = p.notes; p.reload(); expect(p.notes).toEqual(was);
  });
  test('a half-loaded pan is not written down as a full one', () => { const p = open(kitchenScale); at(p, 2.5); p.measure(A, B).measure(C, B); expect(p.notes).toEqual([]); });
  test('three hints, before it is found and after', () => { const p = open(kitchenScale); expect([p.stuck(), p.stuck(), p.stuck()]).toEqual(p.hints); expect(p.hints[2]).toMatch(/Lift them off one at a time/); p.lift('gain'); expect(p.hints[2]).toMatch(/Test the old 1800 ohm one/); p.test('gain'); expect(p.hints[1]).toMatch(/About 450 times/); expect(p.hints[2]).toMatch(/^Tap 1800 ohms, then tap row 3, column 2, then B\./); });
  test('one that reads light and one that reads heavy are told so', () => { const p = open(kitchenScale); p.swap('gain', 'r2200'); expect(p.step).toBe('open'); expect(p.hints[1]).toMatch(/5 kg made 1\.75 V on the gauge.*The smaller this resistor is, the more/); const q = open(kitchenScale); q.swap('gain', 'r220'); expect(q.hints[1]).toMatch(/2\.23 V.*The bigger this resistor is, the less/); expect(q.hints[2]).toBe('Tap 1800 ohms, then tap the resistor on the mat.'); });
});
test('walked through, every step is there', () => {
  const p = open(kitchenScale).walk(), steps = [p.step], next = () => steps.push(p.step); at(p, 5); next(); p.measure(A, B); next(); p.measure(C, B); next(); p.choose('In the beam'); expect(p.say).toMatch(/Not the beam/); p.choose('In what tells the chip how much'); next(); p.lift('gain').test('gain'); next(); p.choose('About 45'); expect(p.say).toMatch(/only 0\.2 V/); p.choose('About 450'); next(); p.put('r1800', post(2, 1), B); next();
  expect(steps).toEqual(['try', 'bridge', 'out', 'blame', 'test', 'sum', 'mend', 'works']); expect(p.body).toMatch(/feedback/);
});
test("what if the chip's answer never came back: half a kilogram goes straight to full", () => {
  const p = open(kitchenScale); p.lift('gain').test('gain').put('r1800', post(2, 1), B); p.choose("What if the chip's answer never came back to it?").choose('It reads a tenth of full'); p.lift('feedback'); expect(p.body).toMatch(/Nothing brings its answer back now/); at(p, 5); p.do({ type: 'measure', post: A }); expect(p.body).toMatch(/more flour than this needs/); p.sense(0.5).wait(0.3).measure(C, B); expect(p.title).toBe('Straight to full'); expect(gauge(p)).toBeGreaterThan(2.2); p.choose('Put it back'); expect(p.step).toBe('end'); expect(isFixed(p.g)).toBe(true);
});
