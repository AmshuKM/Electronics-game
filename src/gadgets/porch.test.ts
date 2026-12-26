import { describe, expect, test } from 'vitest';
import type { Placed } from '../mat/board';
import { but, porchLight as good } from '../mat/circuits';
import { FLAPS, type Bar } from '../game/game';
import type { Evenings } from './jobs';
import { open } from './playing';
import { porchLight } from './porch';

const bench = (placed: Placed[], found?: unknown) => { const g = open({ ...porchLight, start: placed, ...(found !== undefined && { trials: () => ({ mended: function* () { return found; } }) }) }); for (let i = 0; i < 400 && !('mended' in g.g.found); i++) g.think(); return g; };
const bars = (g: ReturnType<typeof open>) => porchLight.bars!(g.g), read = (all: Bar[]) => all.map(b => `${b.is} ${b.says}`), change = (changes: Record<string, object>) => Object.entries(changes).reduce((placed, [id, more]) => but(placed, id, more), good);
const night = (more: Partial<Evenings>): Evenings => ({ works: false, spells: [{ from: 2400, to: 2682, lux: 26 }, { from: 88800, to: 89082, lux: 26 }], nights: 206, waits: 8.2, lights: 1.6, most: 4, ...more });

describe('the known designs, on the bars and on the card', () => {
  for (const [name, changes, says, title] of [
    ['33,000 ohms', { top: { ohms: 33_000 } }, ['pass 4[34] lux', 'pass 4.[567] min', 'pass yes', 'pass 18\\d'], "There's a light on the porch"], ['47,000 ohms', {}, ['pass 2[567] lux', 'pass 4.[567] min', 'pass yes', 'pass 20\\d'], "There's a light on the porch"],
    ['10,000 ohms', { top: { ohms: 10_000 } }, ['fail 2[34]\\d lux', 'pass 4.[567] min', 'pass yes', 'fail 99'], 'It comes on too early'], ['100,000 ohms', { top: { ohms: 100_000 } }, ['fail 8\\.\\d lux', 'pass 4.[567] min', 'pass yes', 'pass 24\\d'], 'It comes on too late'], ['10,000 holding up the first transistor', { 'pull-up': { ohms: 10_000 } }, ['pass 2[123] lux', 'pass 4.[567] min', 'pass yes', 'fail 12\\d'], "The batteries won't last the winter"],
  ] as [string, Record<string, object>, string[], string][]) test(name, () => { const g = bench(change(changes)); read(bars(g)).forEach((said, i) => expect(said).toMatch(new RegExp(`^${says[i]}$`))); expect(g.title).toBe(title); });
  test('what it costs to wait and to light is what its own trial found', () => { const g = bench(good); expect(g.body).toMatch(/about 8 mAh a day to wait, and 1\.6 to light/); expect(g.body).toMatch(/Waiting costs more than lighting/); expect(bench(good, night({ works: true, waits: 1.2, lights: 6.1 })).body).not.toMatch(/Waiting costs more/); });
});
test('it starts with the timer and its power, and the card says what the note asks for', () => { const g = open(porchLight); expect(g.g.board.placed.map(p => p.part.kind).sort()).toEqual(['chip', 'pack', 'wire', 'wire', 'wire']); expect(g.title).toBe('A light for coming home'); expect(read(bars(g))).toEqual(['waiting \u2013', 'waiting \u2013', 'waiting \u2013', 'waiting \u2013']); expect(g.hints[1]).toMatch(/passes on the change, and not the level/); });
test('while the trial runs, nothing on show has a number in it', () => { const g = open({ ...porchLight, start: good, trials: () => ({}) }); expect(bars(g).every(b => b.is === 'waiting' && b.quiet)).toBe(true); expect(g.title).toBe('Trying out two evenings'); expect(g.card).not.toMatch(/\d/); });
describe('one card for each thing that can be wrong, the first that matters first', () => {
  const evening = (from: number, to: number | null, lux: number) => ({ from, to, lux }), DAY = 86400;
  for (const [what, found, title, words, failing] of [
    ['restarts', night({ trouble: { what: 'restarts', at: 2500 }, nights: 0 }), 'The timer keeps restarting', /The timer keeps restarting at dusk/, 'dusk'], ['restarts at dawn', night({ trouble: { what: 'restarts', at: 42_000 }, nights: 0 }), 'The timer keeps restarting', /at dawn/, 'dusk'],
    ['blinks', night({ trouble: { what: 'blinks', at: 300 }, nights: 0 }), 'It keeps coming on and going off', /more than a dozen times/, 'dark'], ['flips', night({ trouble: { what: 'flips', at: 300 }, nights: 0 }), "The timer won't settle", /hundreds of times/, 'dark'], ['flaps', FLAPS, "The timer won't settle", /thousands of times a second/, 'dark'],
    ['a dead LED', night({ ends: 'the LED has died', spells: [], nights: 0 }), 'Something gives out', /the LED has died/, null], ['never', night({ spells: [], most: 0 }), "It doesn't come on yet", /nothing lit up/, 'dusk'], ['too faint', night({ spells: [], most: 0.6 }), "It doesn't come on yet", /too faintly/, 'dusk'],
    ['on all day', night({ spells: [evening(0, null, 1000)] }), 'It comes on too early', /already on in the afternoon/, 'dusk'], ['the first evening only', night({ spells: [evening(2400, 2682, 26)] }), 'It only comes on one evening', /second evening/, 'dusk'],
    ['too short', night({ spells: [evening(2400, 2450, 26), evening(DAY + 2400, DAY + 2450, 26)] }), 'It goes out too soon', /0\.8 minutes/, 'minutes'], ['too long', night({ spells: [evening(2400, 2928, 11), evening(DAY + 2400, DAY + 2928, 11)] }), 'It stays on too long', /8\.8 minutes/, 'minutes'], ['only just too long', night({ spells: [evening(2400, 2761.2, 26), evening(DAY + 2400, DAY + 2761.2, 26)] }), 'It stays on too long', /6\.02 minutes/, 'minutes'],
    ['never off again', night({ spells: [evening(2400, null, 26)] }), 'It only comes on one evening', /never went out/, 'dusk'], ['at dawn too', night({ spells: [evening(2400, 2682, 26), evening(41_000, 41_300, 1), evening(DAY + 2400, DAY + 2682, 26), evening(DAY + 41_000, DAY + 41_300, 1)] }), 'It comes on at other times too', /at dawn/, 'dark'], ['twice an evening', night({ spells: [evening(2400, 2682, 26), evening(3000, 3282, 3), evening(DAY + 2400, DAY + 2682, 26)] }), 'It comes on at other times too', /a second time in the evening/, 'dark'],
    ['only just too few nights', night({ nights: 149.6 }), "The batteries won't last the winter", /149\.6 nights/, 'winter'],
  ] as [string, unknown, string, RegExp, string | null][]) test(what, () => { const g = bench(good, found); expect(g.title).toBe(title); expect(g.body).toMatch(words); const fails = bars(g).filter(b => b.is === 'fail').map(b => b.id); if (failing) expect(fails[0]).toBe(failing); else expect(fails).toEqual([]); for (const b of bars(g)) expect(b.full, b.id).toMatch(/^(On at dusk|About five minutes|Dark the rest of the time|Lasts the winter): .+\.$/); });
});
test('very little light is not none', () => { const at = (lux: number) => bars(bench(good, night({ spells: night({}).spells.map(s => ({ ...s, lux })) })))[0]!.says; expect(at(2.3)).toBe('2.3 lux'); expect(at(0.06)).toBe('0.1 lux'); expect(at(26.4)).toBe('26 lux'); });
test('a number that fails never looks like one that passes', () => { const both = (more: object) => night({ spells: night({}).spells.map(s => ({ ...s, ...more })) }); expect(bars(bench(good, both({ lux: 9.7 })))[0]!.says).toBe('9.7 lux'); expect(bars(bench(good, both({ lux: 100.3 })))[0]!.says).toBe('100.3 lux'); expect(bars(bench(good, night({ nights: 149.97 })))[3]!.says).toBe('149.97'); expect(bars(bench(good, night({ nights: 150.9 })))[3]!.says).toBe('150'); });
test('what comes before anything else: the fuse, the box, no light, no battery', () => { const g = open(porchLight).put('wire', '+', '-').wait(0.1); expect(g.card).toMatch(/The fuse has popped \| The wire from the plus rail to the minus rail lets/); expect(read(bars(g))[0]).toBe('waiting \u2013'); expect(open(porchLight).press('pack').title).toBe('The battery box is switched off'); expect(open(porchLight).put('wire', '+', 'r0c1').title).toBe("Nothing here gives light yet"); });
test('what it says can be tried again, and it offers what it can', () => { expect(porchLight.reminders!.map(r => r.name)).toEqual(['Night light', 'Stair light']); const labels = bench(good).g.gadget.steps.map(s => s.choices!.map(c => c.label)); expect(labels).toEqual([['Remind me', 'Run an evening'], ['Run an evening', 'Remind me', 'Back to the room']]); });
test('a light that is on for more than an hour is not given to a tenth of a minute, since what puts it out then is too fine to say', () => {
  const g = bench(good, night({ spells: [{ from: 2172, to: 6000, lux: 26 }, { from: 88572, to: 92400, lux: 26 }] })); expect(g.title).toBe('It stays on too long'); expect(g.body).toMatch(/it was on for more than 60 minutes\./);
});

const moved = (placed: Placed[], id: string, a: string, b: string) => placed.map(q => (q.part.id === id ? { ...q, a, b } : q)), less = (placed: Placed[], ...ids: string[]) => placed.filter(q => !ids.includes(q.part.id)), said = (g: ReturnType<typeof open>) => bars(g).map(b => `${b.is} | ${b.says} | ${b.full}`), START = porchLight.start;
const more = (id: string, kind: 'led' | 'wire' | 'bulb', a: string, b: string): Placed => ({ part: kind === 'bulb' ? { id, name: 'Bulb', kind, ohms: 60, volts: 6 } : { id, name: kind === 'led' ? 'LED' : 'Wire', kind }, a, b }), ohms = (id: string, n: number, a: string, b: string): Placed => ({ part: { id, name: `${n} ohm resistor`, kind: 'resistor', ohms: n }, a, b });
describe('lights that come on at the wrong time', () => {
  test('the sensor and its resistor the wrong way round: only at dawn, and it says so', () => {
    for (const n of [1000, 10_000]) {
      const g = bench(moved(moved(but(good, 'top', { ohms: n }), 'top', 'r3c3', '-'), 'sensor', 'r2c3', 'r3c3')); expect(g.card).toMatch(/^It comes on at the wrong time \| On an imagined copy, it came on at dawn, and not in the evening\./); expect(g.hints[1]).toMatch(/the sensor is on the minus side and its resistor on the plus side/);
      const [dusk, minutes, dark] = said(g); expect(dusk).toMatch(/^fail \| never \| On at dusk: it came on in neither evening\./); expect(minutes).toMatch(/^waiting \| \u2013 \| .*nothing to judge until it comes on in the evening\./); expect(dark).toMatch(/^fail \| dawn \| .*it came on at dawn\./);
    }
  });
  test('on by day and off at night: it did go out, and a bigger resistor is not the way', () => {
    const g = bench(good, night({ spells: [{ from: 0, to: 3504, lux: 1000 }, { from: 42_600, to: 89_904, lux: 3 }, { from: 129_000, to: null, lux: 3 }] })); expect(g.title).toBe('It comes on too early'); expect(said(g)[2]).toMatch(/^fail \| dawn too \| .*it also came on at dawn\./); expect(said(g).join()).not.toMatch(/never went out/); expect(g.hints[1]).toMatch(/goes up as it gets dark/);
  });
  test('always on, with nothing that can tell day from night', () => {
    const g = bench([...START, ohms('r', 150, '+', 'r0c4'), more('l', 'led', 'r0c4', 'r1c4'), more('w', 'wire', 'r1c4', '-')]); expect(g.title).toBe('It comes on too early'); expect(said(g)[2]).toMatch(/^fail \| always on \| .*it was never off\./); expect(g.hints.join()).not.toMatch(/shares its push|shares the push/); expect(g.hints[1]).toMatch(/^A light sensor and a resistor/);
  });
  test('on all night is not dark the rest of the time', () => {
    const g = bench(good, night({ spells: [{ from: 2000, to: 45_900, lux: 40 }, { from: 88_400, to: 132_300, lux: 40 }] })); expect(said(g)[2]).toMatch(/^fail \| stays on \| .*it was still on at dawn\./);
  });
  test('it only never went out after the first evening if that is the light still on', () => { const g = bench(good, night({ spells: [{ from: 2400, to: 2682, lux: 26 }, { from: 50_000, to: null, lux: 1000 }] })); expect(g.body).not.toMatch(/never went out/); expect(g.body).toMatch(/one evening, but not the second/); });
});
describe('advice that could mend it', () => {
  test('a bulb costs too much to light, whatever the resistors are', () => {
    const g = bench([...less(good, 'led', 'for-led'), more('bulb', 'bulb', '+', 'r0c4'), more('wx', 'wire', 'r0c4', 'r1c4')]); expect(g.title).toBe("The batteries won't last the winter"); expect(g.hints.join(' ')).toMatch(/An LED, with a resistor to hold its current back, takes much less than a bulb/); expect(g.hints.join(' ')).not.toMatch(/while nothing is lit/);
    expect(bench(change({ 'pull-up': { ohms: 10_000 } })).hints[0]).toMatch(/while nothing is lit/); expect(bench(good, night({ nights: 100, waits: 5, lights: 15 })).hints[1]).toMatch(/while it's lit/);
  });
  test('an LED the wrong way round in a finished design is not a matter of joining it', () => { const g = bench(good.map(q => (q.part.id === 'led' ? { ...q, a: q.b, b: q.a } : q))); expect(g.title).toBe("It doesn't come on yet"); expect(g.hints[1]).toMatch(/An LED only works one way round/); expect(bench([...START, ohms('r', 150, 'r2c2', 'r3c2'), more('l', 'led', 'r3c2', 'r3c3')]).hints[1]).toMatch(/^Join the two/); });
  test('no timing capacitor, nothing to time it', () => { const g = bench(less(good, 'capacitor'), night({ spells: [{ from: 2000, to: 45_900, lux: 40 }, { from: 88_400, to: 132_300, lux: 40 }] })); expect(g.title).toBe('It stays on too long'); expect(g.hints[0]).toBe('Does anything on the mat count the minutes yet?'); expect(bench(good, night({ spells: [{ from: 2400, to: 2928, lux: 26 }, { from: 88_800, to: 89_328, lux: 26 }] })).hints[1]).not.toMatch(/Join the two/); });
  test('when the timer restarts, it says when', () => { for (const [at, when] of [[-500, 'in the afternoon'], [300, 'in the afternoon'], [2500, 'at dusk'], [20_000, 'in the night'], [42_000, 'at dawn'], [60_000, 'by day'], [88_900, 'at dusk']] as const) { const g = bench(good, night({ trouble: { what: 'restarts', at }, nights: 0 })); expect(g.body).toMatch(new RegExp(`^The timer keeps restarting ${when}: `)); expect(bars(g)[0]!.full).toBe(`On at dusk: The timer keeps restarting ${when}.`); } });
  test('a burst capacitor may burst the other way round as well', () => expect(bench(good, night({ ends: 'the capacitor has burst', spells: [], nights: 0 })).hints[1]).toMatch(/If it bursts that way as well, the push changes sides/));
});
