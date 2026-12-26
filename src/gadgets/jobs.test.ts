// What each thing in the hallway has to do, tried on the design's circuits, on ones that nearly work, and on ones wired another way.
import { describe, expect, test } from 'vitest';
import { finish, imagine, type Trial } from '../bench/trial';
import { post as p, type Part, type Placed, type PostId } from '../mat/board';
import { but, doorAlarm, doorbell, found, nightLight, porchLight, stairLight } from '../mat/circuits';
import { alarmJob, eveningJob, nightJob, ringJob, stairJob, verdict, type Evenings, type Job } from './jobs';

let steps = 0;
const run = <T extends Job>(job: Trial, placed: Placed[]): T => { const mat = imagine({ placed, fuse: 'ok' }), answer = finish(job(mat)) as T; steps = mat.steps; return answer; };
const at = (id: string, part: object, a: PostId, b: PostId): Placed => ({ part: { id, name: id, ...part } as Part, a, b }), wire = (a: PostId, b: PostId, id = `w-${a}${b}`) => at(id, { kind: 'wire', name: 'Wire' }, a, b), ohms = (n: number, a: PostId, b: PostId, id = `r-${a}${b}`) => at(id, { kind: 'resistor', ohms: n }, a, b);
const less = (placed: Placed[], ...ids: string[]) => placed.filter(q => !ids.includes(q.part.id)), moved = (placed: Placed[], id: string, a: PostId, b: PostId) => placed.map(q => (q.part.id === id ? { ...q, a, b } : q));

test('each one works mended, and not as it was found', () => {
  for (const [job, good, bad] of [[nightJob, nightLight, found.nightLight], [ringJob, doorbell, found.doorbell], [stairJob, stairLight, found.stairLight], [alarmJob, doorAlarm, found.doorAlarm]] as const) { expect(run(job, good).works).toBe(true); expect(run(job, bad).works).toBe(false); }
});
test('however the mat was left, the trial starts from the beginning: box off, sensor in the dark, door open', () => {
  const off = (placed: Placed[]) => but(placed, 'pack', { off: true });
  expect(run(nightJob, off(but(nightLight, 'sensor', { level: 0.05 }))).works).toBe(true); expect(run(alarmJob, off(but(doorAlarm, 'door', { open: true }))).works).toBe(true); expect(run(stairJob, off(stairLight)).works).toBe(true); expect(run(ringJob, off(doorbell)).works).toBe(true);
});

describe('night light', () => {
  type Night = Job & { day: number; dark: number };
  test('at least 15 mA in the dark, and nothing by day', () => {
    const { day, dark } = run<Night>(nightJob, nightLight); expect(day).toBeLessThan(5e-4); expect(dark * 1000).toBeCloseTo(19, 0);
    expect(run(nightJob, but(nightLight, 'for-led', { ohms: 82 })).works).toBe(true); expect(run(nightJob, but(nightLight, 'for-led', { ohms: 100 })).works).toBe(false);
    const stuck = run<Night>(nightJob, found.nightLight); expect(Math.abs(stuck.day * 1000 - 20)).toBeLessThan(0.6); expect(Math.abs(stuck.dark * 1000 - 20)).toBeLessThan(0.6);
  });
  test('one that comes on by day and goes off at night does not count', () => {
    const swapped = nightLight.map(q => (q.part.id === 'top' ? { ...q, a: p(3, 1), b: '-' } : q.part.id === 'sensor' ? { ...q, a: '+', b: p(0, 1) } : q)), back = run<Night>(nightJob, swapped);
    expect(back.works).toBe(false); expect(Math.abs(back.day * 1000 - 20)).toBeLessThan(0.6); expect(back.dark).toBeLessThan(5e-4);
  });
  test('wired another way, it still counts', () => { expect(run(nightJob, [...less(nightLight, 'top', 'sensor', 'wire-1', 'wire-2'), ohms(10_000, '+', p(0, 4)), at('sensor', { kind: 'sensor', of: 'light', level: 720 }, p(3, 4), '-'), wire(p(0, 4), p(3, 4)), wire(p(3, 4), p(3, 2))]).works).toBe(true); });
  test('an LED with too little to hold its current back dies, and that is what it says', () => { const bare = run(nightJob, but(nightLight, 'for-led', { ohms: 10 })); expect(bare.works).toBe(false); expect(bare.ends).toBe('the LED has died'); });
});

describe('doorbell', () => {
  type Ring = Job & { before: boolean; lasts: number | null }; const size = (micro: number) => run<Ring>(ringJob, but(doorbell, 'capacitor', { farads: micro * 1e-6 }));
  test('it has to carry on for at least 2 seconds after a short press', () => {
    expect(size(47).works).toBe(false); expect(size(47).lasts).toBeCloseTo(0.9, 1); expect(size(220).lasts!).toBeGreaterThan(4); expect(size(470).works).toBe(true);
    expect(size(470).lasts! / size(220).lasts!).toBeGreaterThan(1.7); expect(size(470).lasts! / size(220).lasts!).toBeLessThan(2.2); expect(run<Ring>(ringJob, found.doorbell).lasts!).toBeLessThan(0.05);
  });
  test('ringing before anyone presses, never stopping, or having no button does not count', () => {
    const early = run<Ring>(ringJob, [...doorbell, wire(p(0, 1), '+')]); expect(early.before).toBe(true); expect(early.works).toBe(false);
    const forever = run<Ring>(ringJob, moved([...doorAlarm, wire(p(2, 3), p(3, 3))], 'quiet', p(3, 4), '-')); expect(forever).toMatchObject({ before: false, lasts: null, works: false }); // pressed once, this one holds itself on
    expect(run(ringJob, less(doorbell, 'button')).works).toBe(false); expect(steps).toBeLessThan(2000);
  });
  test('wired another way, it still counts', () => { expect(run(ringJob, but(doorbell, 'base', { ohms: 22_000 })).works).toBe(true); });
});

describe('stair light', () => {
  type Stair = Job & { lit: boolean; lasts: number | null; again: boolean }; const timed = (n: number) => run<Stair>(stairJob, but(stairLight, 'timing', { ohms: n }));
  test('it has to go out by itself after 5 to 60 seconds', () => {
    expect(timed(40_000).works).toBe(false); expect(timed(40_000).lasts).toBeCloseTo(4.4, 1); expect(timed(47_000).works).toBe(true); expect(timed(100_000).lasts).toBeCloseTo(11, 0); expect(timed(560_000).works).toBe(false); expect(timed(560_000).lasts).toBeNull();
    const leaky = run<Stair>(stairJob, found.stairLight); expect(leaky.lit).toBe(true); expect(leaky.lasts).toBeNull();
  });
  test('one that only works once, because nothing empties its capacitor, does not count', () => { const once = run<Stair>(stairJob, [...less(stairLight, 'wire-4', 'wire-5'), wire(p(0, 1), p(1, 2))]); expect(once.lasts).toBeCloseTo(11, 0); expect(once.again).toBe(false); expect(once.works).toBe(false); });
  test('one that is on before it is pressed, or that nothing lights, does not count', () => { expect(run<Stair>(stairJob, [...stairLight, wire(p(0, 4), '-')]).works).toBe(false); const none = run<Stair>(stairJob, less(stairLight, 'chip')); expect(none.lit).toBe(false); expect(none.works).toBe(false); });
});

describe('door alarm', () => {
  type Alarm = Job & { before: boolean; open: boolean; shut: boolean; quiet: boolean };
  test('it has to go on after the door shuts, and "quiet" has to stop it', () => {
    expect(run<Alarm>(alarmJob, doorAlarm)).toMatchObject({ before: false, open: true, shut: true, quiet: true }); expect(run<Alarm>(alarmJob, found.doorAlarm)).toMatchObject({ before: false, open: true, shut: false });
    expect(run<Alarm>(alarmJob, less(doorAlarm, 'wire-4'))).toMatchObject({ before: true, works: false }); expect(run<Alarm>(alarmJob, moved(doorAlarm, 'wire-4', p(1, 2), '-'))).toMatchObject({ before: true, works: false }); expect(run(alarmJob, less(doorAlarm, 'quiet')).works).toBe(false);
  });
});

describe('porch light', () => {
  const near = (got: number, want: number, half: number, what: string) => expect(Math.abs(got - want), `${what}: ${got} for ${want}`).toBeLessThanOrEqual(Math.max(0.04 * want, half)), go = (placed: Placed[]) => run<Evenings>(eveningJob, placed), all = { dusk: true, minutes: true, dark: true, winter: true };
  for (const [name, change, lux, minutes, nights, fails] of [
    ['33,000 ohms', { top: { ohms: 33_000 } }, 44, 4.6, 182, null], ['47,000 ohms', {}, 26, 4.6, 206, null], ['68,000 ohms', { top: { ohms: 68_000 } }, 16, 4.6, 227, null],
    ['560,000 and 470', { timing: { ohms: 560_000 }, capacitor: { farads: 470e-6 } }, 27, 4.5, 206, null], ['2,700,000 and 100', { timing: { ohms: 2_700_000 }, capacitor: { farads: 100e-6 } }, 27, 4.6, 205, null], ['4.5 V and 68 ohms', { pack: { volts: 4.5 }, 'for-led': { ohms: 68 } }, 17, 4.6, 259, null],
    ['10,000 ohms is too early, and wastes too much', { top: { ohms: 10_000 } }, 240, 4.6, 99, { dusk: false, winter: false }], ['100,000 ohms is too late', { top: { ohms: 100_000 } }, 9, 4.6, 245, { dusk: false }], ['10,000 holding up the first transistor wastes too much', { 'pull-up': { ohms: 10_000 } }, 22, 4.6, 125, { winter: false }],
  ] as [string, Record<string, object>, number, number, number, object | null][]) test(name, () => {
    const e = go(Object.entries(change).reduce((placed, [id, more]) => but(placed, id, more), porchLight)); expect(steps).toBeLessThan(40_000); expect(e.spells).toHaveLength(2);
    for (const s of e.spells) { near(s.lux, lux, 0.5, 'lux'); near((s.to! - s.from) / 60, minutes, 0.05, 'minutes'); }
    near(e.nights, nights, 0.5, 'nights'); expect(verdict(e)).toEqual({ ...all, ...fails }); expect(e.works).toBe(!fails);
  });
  test('waiting costs about 8 mAh a day, and lighting about 1.6', () => { const e = go(porchLight); expect(e.waits).toBeCloseTo(8.2, 0); expect(e.lights).toBeCloseTo(1.6, 1); });
  test('a light that only glowed as the power came on has not been on ever since', () => {
    const e = go([...but(porchLight, 'base', { ohms: 270_000 }).filter(q => q.part.id !== 'wire-5'), { part: { id: 'more', name: '270,000 ohm resistor', kind: 'resistor', ohms: 270_000 }, a: p(2, 3), b: p(2, 4) }, { part: { id: 'store', name: '470 \u00b5F capacitor', kind: 'capacitor', farads: 470e-6 }, a: p(1, 3), b: p(0, 3) }]);
    expect(e.most).toBeGreaterThan(0.5); expect(e.most).toBeLessThan(1); expect(e.spells).toEqual([]);
  });
  test('a light that is still on when dawn begins was not dark the rest of the time', () => { const on = (to: number | null) => verdict({ nights: 200, spells: [{ from: 2000, to: 40_700, lux: 40 }, { from: 88_400, to, lux: 40 }] }).dark; expect(on(127_100)).toBe(true); expect(on(127_300)).toBe(false); expect(on(null)).toBe(false); });
  test('a flicker as the power first comes on is not two evenings of blinking', () => {
    const e = go([...porchLight, { part: { id: 'second', name: 'Light sensor', kind: 'sensor', of: 'light', level: 720 }, a: '+', b: p(0, 2) }, { part: { id: 'extra', name: 'Transistor', kind: 'transistor' }, a: p(1, 1), b: p(1, 0) }]);
    expect(e.trouble).toBeUndefined(); expect(e.spells).toHaveLength(2); expect(e.nights).toBeLessThan(20);
  });
  /** The night light's transistor between the timer's minus leg and the battery, as the design tried it. */
  const powered = [porchLight[0]!, porchLight[1]!, wire(p(1, 0), '+'), wire(p(2, 3), '+'), at('t1', { kind: 'transistor' }, p(3, 0), p(2, 0)), ohms(33_000, '+', p(0, 1)), wire(p(0, 1), p(3, 1)), wire(p(3, 1), p(3, 0)), at('sensor', { kind: 'sensor', of: 'light', level: 720 }, p(3, 1), '-'), wire(p(2, 1), p(1, 2)), ohms(270_000, '+', p(0, 2)), wire(p(0, 2), p(1, 2)),
    at('c', { kind: 'capacitor', farads: 1e-3 }, p(2, 1), p(2, 0)), ohms(4700, p(2, 2), p(3, 2)), wire(p(3, 2), p(2, 4)), at('t2', { kind: 'transistor' }, p(2, 4), p(1, 4)), wire(p(3, 4), p(2, 0)), at('led', { kind: 'led' }, p(0, 4), p(1, 4)), ohms(100, '+', p(0, 4))];
  test("the night light's transistor powering the timer makes it start again and again, and the trial stops there", () => { const e = go(powered); expect(e.trouble).toMatchObject({ what: 'restarts' }); expect(e.trouble!.at).toBeLessThan(4800); expect(e.works).toBe(false); expect(steps).toBeLessThan(40_000); });
  test("the sensor straight to the timer's legs is on for 8 to 10 minutes at dusk, and again at dawn", () => {
    const e = go([porchLight[0]!, porchLight[1]!, wire(p(1, 0), '+'), wire(p(2, 0), '-'), ohms(47_000, '+', p(0, 1)), wire(p(0, 1), p(2, 3)), wire(p(2, 3), p(2, 1)), wire(p(2, 1), p(3, 1)), at('sensor', { kind: 'sensor', of: 'light', level: 720 }, p(3, 1), '-'), wire(p(1, 1), p(1, 2)), ohms(270_000, '+', p(0, 2)), wire(p(0, 2), p(1, 2)),
      wire(p(1, 2), p(3, 2)), at('c', { kind: 'capacitor', farads: 1e-3 }, p(3, 2), '-'), wire(p(2, 2), p(3, 3)), ohms(4700, p(3, 3), p(3, 4)), at('t', { kind: 'transistor' }, p(3, 4), p(2, 4)), wire(p(1, 4), p(2, 4)), at('led', { kind: 'led' }, p(0, 4), p(1, 4)), ohms(100, '+', p(0, 4))]), lasted = (e.spells[0]!.to! - e.spells[0]!.from) / 60;
    expect(e.spells).toHaveLength(4); expect(lasted).toBeGreaterThan(8); expect(lasted).toBeLessThan(10); expect(e.spells[1]!.from).toBeGreaterThan(40_800); expect(verdict(e)).toMatchObject({ minutes: false, dark: false });
  });
  test('a timer that repeats is found out without waiting for two whole days of it', () => {
    const e = go([porchLight[0]!, porchLight[1]!, wire(p(1, 0), '+'), wire(p(2, 3), '+'), wire(p(2, 0), '-'), ohms(4700, '+', p(0, 1)), wire(p(0, 1), p(1, 1)), ohms(10_000, p(1, 1), p(1, 2)), wire(p(1, 2), p(2, 1)), at('c', { kind: 'capacitor', farads: 1e-4 }, p(3, 1), '-'), wire(p(3, 1), p(2, 1)), ohms(150, p(2, 2), p(3, 2)), wire(p(3, 2), p(3, 4)), at('led', { kind: 'led' }, p(3, 4), '-')]);
    expect(e.trouble).toMatchObject({ what: 'blinks' }); expect(e.works).toBe(false); expect(steps).toBeLessThan(5000);
  });
  test('with no battery, no light or no sensor there is an answer at once, or nearly', () => { expect(go(less(porchLight, 'pack')).works).toBe(false); expect(steps).toBeLessThan(2000); const dark = go(less(porchLight, 'led')); expect(dark.spells).toEqual([]); expect(dark.most).toBe(0); expect(steps).toBeLessThan(2000); expect(go(less(porchLight, 'sensor')).works).toBe(false); expect(steps).toBeLessThan(40_000); });
});
test('a mended thing is mended however its box, its door and the light were left', () => {
  for (const [name, job, placed] of [['night light', nightJob, nightLight], ['doorbell', ringJob, doorbell], ['stair light', stairJob, stairLight], ['door alarm', alarmJob, doorAlarm], ['porch light', eveningJob, porchLight]] as [string, Trial, Placed[]][])
    for (const off of [false, true]) for (const open of [false, true]) for (const level of [0.1, 1000]) expect(run(job, placed.map(q => ({ ...q, part: { ...q.part, ...(q.part.kind === 'pack' && off && { off: true as const }), ...(q.part.kind === 'door' && { open }), ...(q.part.kind === 'sensor' && { level }) } })) as Placed[]).works, `${name}, ${off} ${open} ${level}`).toBe(true);
});
