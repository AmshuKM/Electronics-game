import { expect, test } from 'vitest';
import { keepUp } from './matView';

const after = (from: number, to: number, seconds: number, frame = 1 / 60) => { let is = from; for (let t = 0; t < seconds; t += frame) is = keepUp(is, to, frame); return is; };
test('the dots that show current are gone soon after it stops, however much there was', () => { expect(after(60, 0, 0.6)).toBe(0); expect(after(-0.1, 0, 0.45)).toBe(0); });
test('they settle on what flows, and one empty frame between two pulses does not put them out', () => { expect(after(0, 0.1, 1)).toBeCloseTo(0.1, 3); expect(after(0.1, 0, 1 / 60)).toBeGreaterThan(0.05); });
