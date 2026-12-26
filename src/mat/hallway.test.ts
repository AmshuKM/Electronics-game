// Every number in the hallway's tables in the design, from the layouts at the end of it.
import { describe, expect, test } from 'vitest';
import { imagine } from '../bench/trial';
import { post, type Placed } from './board';
import { but, doorAlarm, doorbell, found, nightLight, porchLight, stairLight } from './circuits';

const p = post, mat = (placed: Placed[]) => imagine({ placed, fuse: 'ok' });
/** Within 4%, or half the last digit the design prints, whichever is more. */
const near = (got: number | null, want: number, half: number, what = '') => { expect(got, what).not.toBeNull(); expect(Math.abs(got! - want), `${what} ${got} for ${want}`).toBeLessThanOrEqual(Math.max(0.04 * want, half)); };
const luxFor = (ohms: number) => 10 * (10_000 / ohms) ** (1 / 0.7), DAY = luxFor(500), NIGHT = luxFor(200_000);

describe('night light', () => {
  const at = (placed: Placed[], lux: number) => { const m = mat(but(placed, 'sensor', { level: lux })); m.go(0.05); return { middle: m.volts(p(0, 1)), across: m.volts(p(2, 2)), led: m.amps('led') * 1000 }; };
  test('as found, it is on in daylight, though the middle point does its job', () => {
    const day = at(found.nightLight, DAY), night = at(found.nightLight, NIGHT);
    near(day.middle, 0.2, 0.05); near(day.across, 0, 0.05); near(day.led, 20, 0.5); near(night.middle, 0.8, 0.05); near(night.led, 20, 0.5);
  });
  test('mended, it is off by day and on in the dark', () => {
    const day = at(nightLight, DAY), night = at(nightLight, NIGHT);
    near(day.middle, 0.2, 0.05); expect(day.across).toBeGreaterThan(1.5); expect(day.across).toBeLessThan(2.5); near(day.led, 0, 0.05);
    near(night.middle, 0.7, 0.05); near(night.across, 0.1, 0.05); near(night.led, 19, 0.5);
  });
  test('it comes on as the sensor passes 1700 to 2600 ohms', () => {
    expect(at(nightLight, luxFor(1700)).led).toBeLessThan(1.5); expect(at(nightLight, luxFor(2600)).led).toBeGreaterThan(17); expect(at(nightLight, luxFor(2100)).led).toBeGreaterThan(1);
  });
  test('with the sensor and the resistor in each other\'s places, it comes on by day and goes off at night', () => {
    const swapped = nightLight.map(q => (q.part.id === 'top' ? { ...q, a: p(3, 1), b: '-' } : q.part.id === 'sensor' ? { ...q, a: '+', b: p(0, 1) } : q));
    near(at(swapped, DAY).led, 20, 0.5); near(at(swapped, NIGHT).led, 0, 0.05);
  });
});

describe('doorbell', () => {
  const rings = (farads: number) => {
    const m = mat(but(doorbell, 'capacitor', { farads, holds: farads })); m.go(1); expect(m.amps('chime')).toBeLessThan(1e-6);
    m.hold('button', true); m.go(0.3); near(m.amps('chime') * 1000, 30, 0.5); m.hold('button', false);
    m.watch([['full', 27], ['half', 15]].map(([id, mA]) => ({ id: id as string, post: '+', from: p(0, 3), volts: (mA as number) * 0.2 })));
    const from = m.seconds, all = m.go(20), when = (id: string) => { const h = all.find(h => h.id === id && h.what === 'fell'); return h ? h.at - from : null; }; return { full: when('full'), half: when('half') };
  };
  test('dried out, it cuts off at once', () => { const { full, half } = rings(1e-6); near(full, 0.01, 0.005); near(half, 0.02, 0.005); });
  test('47, 220 and 470 \u00b5F hold it for longer and longer', () => {
    for (const [micro, full, half] of [[47, 0.6, 0.9], [220, 3, 4.3], [470, 6.3, 9.1]] as const) { const r = rings(micro * 1e-6); near(r.full, full, 0.05, `${micro} full`); near(r.half, half, 0.05, `${micro} half`); }
  });
});

describe('stair light', () => {
  const press = (placed: Placed[]) => {
    const m = mat(placed); m.go(1); expect(m.volts(p(2, 2))).toBeLessThan(0.05); const from = m.seconds; m.hold('button', true); m.go(0.2); m.hold('button', false);
    let off: number | null = null; m.go(1); const level = m.volts(p(1, 3)), lit = m.amps('bulb') * 1000; m.go(40, () => { if (m.volts(p(2, 2)) < 1) off ??= m.seconds - from; }); return { off, level, lit, leg6: m.volts(p(1, 2)) };
  };
  test('as found, leg 6 stalls at 3 V when the chip waits for 4, so it never goes out', () => {
    const { off, level, lit, leg6 } = press(found.stairLight); expect(off).toBeNull(); near(leg6, 3, 0.05); near(level, 4, 0.05); expect(lit).toBeGreaterThan(90);
  });
  test('mended, it goes out after 11 seconds, whatever the battery, and twice that with twice the ohms', () => {
    near(press(stairLight).off, 11, 0.05); near(press(but(stairLight, 'timing', { ohms: 200_000 })).off, 22, 0.05);
    const tired = press(but(stairLight, 'pack', { volts: 4.4 })); near(tired.off, 11, 0.05); near(tired.level, 2.9, 0.05);
  });
  test('pressing again half way through does not start it again', () => {
    const m = mat(stairLight); m.go(1); const from = m.seconds; let off: number | null = null;
    for (const wait of [5, 20]) { m.hold('button', true); m.go(0.1); m.hold('button', false); m.go(wait, () => { if (m.volts(p(2, 2)) < 1) off ??= m.seconds - from; }); if (off) break; }
    near(off, 11, 0.05);
  });
});

describe('door alarm', () => {
  test('as the battery goes on its two transistors race, and however small the steps, the same one wins', () => { for (const finer of [0.5, 1, 4, 20]) { const m = imagine({ placed: doorAlarm, fuse: 'ok' }, { finer }); m.go(0.5); near(buzz(m), 0.5, 0.05); } });
  const buzz = (m: ReturnType<typeof mat>) => m.amps('buzzer') * 1000;
  const shut = (placed: Placed[]) => { const m = mat(placed), all: number[] = []; for (const press of [false, true, true]) { if (press) m.press('door'); m.go(0.1); all.push(buzz(m)); } return { m, all }; };
  test('as found, shutting the door stops it, and the wire still reads 6 V while it sounds', () => {
    const { all: [first, open, again] } = shut(found.doorAlarm); near(first!, 0, 0.05); near(open!, 29, 0.5); near(again!, 0, 0.05);
    const m = mat(found.doorAlarm); m.press('door'); m.go(0.1); near(m.volts(p(1, 2)), 6, 0.05);
  });
  test('mended, it goes on, and "quiet" stops it', () => {
    const { m, all: [first, open, again] } = shut(doorAlarm); near(first!, 0.5, 0.05); near(open!, 29, 0.5); near(again!, 29, 0.5);
    m.hold('quiet', true); m.go(0.1); near(buzz(m), 0.5, 0.05); m.hold('quiet', false); m.go(0.1); near(buzz(m), 0.5, 0.05);
  });
  test('a door open for a hundredth of a second is enough, and quiet does not last while it is still open', () => {
    const m = mat(doorAlarm); m.go(0.1); m.press('door'); m.go(0.01); m.press('door'); m.go(1); near(buzz(m), 29, 0.5);
    m.press('door'); m.go(0.1); m.hold('quiet', true); m.go(0.1); expect(buzz(m)).toBeLessThan(0.6); m.hold('quiet', false); m.go(0.1); near(buzz(m), 29, 0.5);
  });
  test('switched off and on with the door shut, it has forgotten', () => {
    const { m } = shut(doorAlarm); m.battery(false); m.go(1); near(buzz(m), 0, 1e-6); m.battery(true); m.go(0.2); near(buzz(m), 0.5, 0.05);
  });
});

describe('porch light', () => {
  const DAYS: [seconds: number, lux: number][] = [[0, 1000], [1200, 300], [3000, 3.4], [4800, 0.05], [40800, 0.05], [42600, 3.4], [48000, 1000], [86400, 1000]];
  const lux = (t: number) => { const i = DAYS.findIndex(([at]) => at >= t); if (i < 1) return 1000; const [a, x] = DAYS[i - 1]!, [b, y] = DAYS[i]!; return x * (y / x) ** ((t - a) / (b - a)); };
  /** Two whole days: when it came on, for how long, and how many nights 2000 mAh would last. */
  function evenings(placed: Placed[]) {
    const m = mat(placed), spells: { lux: number; minutes: number }[] = []; let on: [number, number] | null = null, charge = 0, step = 0;
    for (let day = 0; day < 2; day++) for (let t = 0; t < 86400; t += step) {
      step = lux(t) < 400 && lux(t) > 3 ? 4 : 15; m.sense('sensor', lux(t + step / 2)); // a real dusk doesn't go in steps
      let was = m.amps('pack');
      m.go(step, h => { const led = m.amps('led'), now = m.amps('pack'); charge += (h * (now + was)) / 2; was = now; if (!on && led > 0.005) on = [m.seconds, lux(t)]; else if (on && led < 0.005) { spells.push({ lux: on[1], minutes: (m.seconds - on[0]) / 60 }); on = null; } });
    }
    return { spells, nights: 2000 / ((charge / 3.6) / 2) };
  }
  for (const [name, change, at, minutes, nights] of [
    ['33,000 ohms with the sensor', { top: { ohms: 33_000 } }, 44, 4.6, 182], ['47,000', {}, 26, 4.6, 206], ['68,000', { top: { ohms: 68_000 } }, 15, 4.6, 227],
    ['560,000 and 470 \u00b5F', { timing: { ohms: 560_000 }, capacitor: { farads: 470e-6 } }, 27, 4.5, 206], ['2,700,000 and 100 \u00b5F', { timing: { ohms: 2_700_000 }, capacitor: { farads: 100e-6 } }, 27, 4.6, 205],
    ['a 4.5 V pack and 68 ohms', { pack: { volts: 4.5 }, 'for-led': { ohms: 68 } }, 17, 4.6, 259], ['10,000 fails: too early', { top: { ohms: 10_000 } }, 240, 4.6, 99],
    ['100,000 fails: too late', { top: { ohms: 100_000 } }, 9, 4.6, 245], ['10,000 holding up the first transistor fails', { 'pull-up': { ohms: 10_000 } }, 22, 4.6, 125],
  ] as [string, Record<string, object>, number, number, number][]) test(name, () => {
    const { spells, nights: lasts } = evenings(Object.entries(change).reduce((placed, [id, more]) => but(placed, id, more), porchLight));
    expect(spells).toHaveLength(2); // once each evening, and never at dawn
    for (const s of spells) { near(s.lux, at, 0.5, 'lux'); near(s.minutes, minutes, 0.05, 'minutes'); }
    near(lasts, nights, 0.5, 'nights');
  });
});
