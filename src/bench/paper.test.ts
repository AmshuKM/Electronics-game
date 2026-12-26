import { expect, test } from 'vitest';
import { createPaper } from './paper';

const drawn = (seconds: number, step: number, volts: (t: number) => number, grain = 0.04) => { const p = createPaper(); p.grain = grain; for (let i = 1; i <= Math.round(seconds / step); i++) p.add(step, volts(i * step)); return p; };
test('it fills from the left, then rolls', () => {
  const at = (s: number) => { const { from, to } = drawn(s, 0.01, t => t).sheet(10, false); return [from, to].map(n => +n.toFixed(2)); };
  expect(at(4)).toEqual([0, 10]); expect(at(10)).toEqual([0, 10]); expect(at(14)).toEqual([4, 14]);
});
test('with reduced motion it turns to a new sheet and nothing rolls', () => { const at = (s: number) => { const { from, to } = drawn(s, 0.01, t => t).sheet(10, true); return [from, to].map(n => +n.toFixed(2)); }; expect(at(9.9)).toEqual([0, 10]); expect(at(14)).toEqual([10, 20]); expect(at(27)).toEqual([20, 30]); });
test('a spike of 30 millionths of a second still shows, whatever the scale', () => {
  const p = createPaper(); p.grain = 0.04; p.add(3, 6); p.add(3e-5, 45); p.add(3, 6);
  expect(Math.max(...p.sheet(10, false).marks.map(m => m.high))).toBe(45); expect(p.sheet(10, false).high).toBe(45);
});
test('it reads back any moment, and says when it was pulsing', () => {
  const p = drawn(9, 0.01, t => t / 3); expect(p.at(7)!.volts).toBeCloseTo(7 / 3, 1); expect(p.at(7)!.average).toBe(false); expect(p.at(0)!.volts).toBeCloseTo(0, 1); expect(p.at(9.5)).toBeNull(); expect(p.at(-1)).toBeNull(); expect(createPaper().at(0)).toBeNull();
  const fast = drawn(2, 0.0005, t => (Math.floor(t * 500) % 2 ? 4 : 0)); expect(fast.at(1)!.average).toBe(true); expect(fast.at(1)!.volts).toBeCloseTo(2, 0);
});
test('changing speed keeps what was drawn, at the right times', () => {
  const p = drawn(5, 0.01, t => t); p.grain = 0.00004; for (let i = 0; i < 1000; i++) p.add(0.00001, 5); expect(p.at(3)!.volts).toBeCloseTo(3, 1); expect(p.seconds).toBeCloseTo(5.01, 3);
  const { marks, from } = p.sheet(0.016, false); expect(from).toBeCloseTo(4.994, 3); expect(marks.at(-1)!.to).toBeCloseTo(5.01, 3); expect(marks.every(m => m.to >= from)).toBe(true);
});
test('after slowing down, a coarse stretch of pulses is read as an average, right up to where the finer ones begin', () => {
  const p = drawn(2, 0.0005, t => (Math.floor(t * 500) % 2 ? 4 : 0)); p.grain = 0.00004; for (let i = 0; i < 100; i++) p.add(0.00004, 4);
  const edge = p.at(1.999)!; expect(edge.average).toBe(true); expect(edge.volts).toBeCloseTo(2, 0); expect(p.at(p.seconds - 0.001)).toEqual({ volts: 4, average: false });
});
test('it only keeps so much, however long it runs', () => { const p = drawn(4000, 0.05, () => 1); expect(p.sheet(1e9, false).marks.length).toBeLessThan(5000); expect(p.seconds).toBeCloseTo(4000, 0); });
test('cleared, it starts again from the left', () => { const p = drawn(5, 0.1, () => 2); p.clear(); expect(p.seconds).toBe(0); expect(p.sheet(10, false).marks).toEqual([]); });
