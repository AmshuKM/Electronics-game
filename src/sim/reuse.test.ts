// Pulses that repeat are worked out once and used again. It must come out the same as working out every one.
import { describe, expect, test } from 'vitest';
import { dice, muddled } from '../bench/random';
import { imagine } from '../bench/trial';
import { post, type Placed } from '../mat/board';
import { but, handMixer } from '../mat/circuits';
import { circuitOf } from '../mat/rails';
import { createLive, type LivePart } from './live';

const p = post, mat = (placed: Placed[], finer = 1, reuse = finer === 1) => imagine({ placed, fuse: 'ok' }, { finer, reuse });
const dial = (ohms: number) => but(handMixer, 'dial', { ohms });
/** Averages over a fifth of a second. */
function gist(m: ReturnType<typeof mat>) {
  let charge = 0, was = m.amps('pack'), t = 0;
  const from = m.speed('motor'), all = m.go(0.2, h => { const now = m.amps('pack'); charge += (h * (now + was)) / 2; was = now; t += h; }), ups = all.filter(h => h.what === 'high').map(h => h.at), downs = all.filter(h => h.what === 'low').map(h => h.at);
  const on = ups.slice(0, -1).reduce((sum, up) => sum + downs.find(d => d > up)! - up, 0) / (ups.at(-1)! - ups[0]!);
  return { on, amps: charge / t, speed: (from + m.speed('motor')) / 2, pulses: all.filter(h => h.what === 'high').length };
}
const same = (a: ReturnType<typeof gist>, b: ReturnType<typeof gist>, by: number) => { for (const k of ['on', 'amps', 'speed'] as const) expect(Math.abs(a[k] / b[k] - 1), `${k}: ${a[k]} for ${b[k]}`).toBeLessThan(by); expect(Math.abs(a.pulses - b.pulses)).toBeLessThanOrEqual(2); };

describe('a mixer that has got up to speed', () => {
  test('costs next to nothing, and reads the same', () => {
    for (const ohms of [2500, 10_000]) {
      const m = mat(dial(ohms)), every = mat(dial(ohms), 1, false), costs = (x: typeof m) => { x.go(1.5); const from = x.steps; x.go(1.5); return x.steps - from; }; expect(costs(m)).toBeLessThan(costs(every) / 10);
      const fine = mat(dial(ohms), 10); fine.go(3); same(gist(m), gist(fine), 0.01);
    }
  });
  test('answers at once when the dial is turned', () => {
    const m = mat(dial(2500)), every = mat(dial(2500), 3); for (const x of [m, every]) { x.go(3.0003); x.set('dial', 50_000); x.go(0.1); } expect(m.speed('motor') / every.speed('motor')).toBeCloseTo(1, 1.7); same(gist(m), gist(every), 0.06); // a window this short can hold a pulse more or less
    for (const x of [m, every]) x.go(1); expect(Math.abs(m.speed('motor') / every.speed('motor') - 1)).toBeLessThan(0.01); same(gist(m), gist(every), 0.06);
  });
  test('stops when its battery is switched off part way through a pulse', () => { const m = mat(dial(10_000)); m.go(2.00037); m.press('pack'); m.go(3); expect(m.speed('motor')).toBe(0); expect(Math.abs(m.volts(p(2, 2)))).toBeLessThan(0.05); });
  test('says each pulse, and the time never goes back', () => {
    const m = mat(dial(10_000)); m.go(2); const all = m.go(0.5).filter(h => h.id === 'chip'); expect(all.length / 2).toBeGreaterThan(200); expect(all.length / 2).toBeLessThan(216);
    all.forEach((h, i) => { if (i) { expect(h.at).toBeGreaterThan(all[i - 1]!.at); expect(h.what).not.toBe(all[i - 1]!.what); } });
  });
});
test('a slow capacitor beside a mixer still fills on time', () => {
  // 1000 microfarads through 100,000 ohms: 100 seconds, so it barely moves from one pulse to the next
  const parts: LivePart[] = [...circuitOf({ placed: handMixer, fuse: 'ok' }), { id: 'slow', kind: 'resistance', legs: ['+', 'x'], ohms: 1e5 }, { id: 'tank', kind: 'capacitor', legs: ['x', '-'], farads: 1e-4 }], live = createLive(parts);
  for (const t of [2, 5, 10]) { live.go(t - live.seconds); expect(Math.abs(live.now.volts('x') / (5.995 * (1 - Math.exp(-t / 10))) - 1), `${t} s`).toBeLessThan(0.02); }
  expect(live.steps).toBeLessThan(60_000);
});
test('a chip that chases its own tail costs a lot, but not for ever', () => {
  let chasing = 0;
  for (const seed of [18]) { const d = dice(seed), live = createLive(circuitOf(muddled(d, d.pick([1, 2, 3, 4])))); let n = 0; const all = live.go(0.01, undefined, () => (n += 4) > 60_000); expect(live.seconds, `mat ${seed}`).toBeCloseTo(0.01, 6); if (all.length > 1000) chasing++; }
  expect(chasing).toBeGreaterThan(0);
});
