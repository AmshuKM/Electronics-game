import { describe, expect, test } from 'vitest';
import { createLive, type Live, type LivePart, type Happening } from './live';

const pack = (volts: number, a = '+', b = '-', more = {}): LivePart => ({ id: 'pack', kind: 'pack', legs: [a, b], volts, ...more });
const ohms = (id: string, a: string, b: string, n: number, more = {}): LivePart => ({ id, kind: 'resistance', legs: [a, b], ohms: n, ...more });
const cap = (id: string, a: string, b: string, farads: number, more = {}): LivePart => ({ id, kind: 'capacitor', legs: [a, b], farads, ...more });
const npn = (id: string, load: string, middle: string, third: string): LivePart => ({ id, kind: 'transistor', legs: [load, middle, third] });
const diode = (id: string, a: string, b: string): LivePart => ({ id, kind: 'diode', legs: [a, b] });
const joined = (id: string, a: string, b: string, on: boolean): LivePart => (on ? ohms(id, a, b, 0.01) : { id, kind: 'open', legs: [a, b] });
const FAN = { ohms: 12, henries: 0.01, push: 0.02, inertia: 4e-6, drag: [2e-4, 1e-6, 5.5e-8] as [number, number, number] };
const motor = (id: string, a: string, b: string, more = {}): LivePart => ({ id, kind: 'motor', legs: [a, b], ...FAN, ...more });
/** legs in order: ground, trigger, out, reset, control, threshold, discharge, supply */
const timer = (id: string, legs: string[]): LivePart => ({ id, kind: 'timer', legs });
const what = (all: Happening[], id: string) => all.filter(h => h.id === id).map(h => h.what);
/** Runs on, and says when something first became true. */
const until = (live: Live, seconds: number, is: () => boolean) => { let when: number | null = null; live.go(seconds, () => { if (when === null && is()) when = live.seconds; }); return when as number | null; };

describe('sums known in advance', () => {
  test('a chip notices at once when a sensor has changed, however long nothing had happened before', () => {
    const parts = (sensor: number) => [pack(6), ohms('top', '+', 'x', 1e4), ohms('sensor', 'x', '-', sensor), cap('c', '+', 'y', 1e-6), ohms('r', 'y', '-', 1e5), timer('t', ['-', 'x', 'out', '+', 'ctl', 'x', 'dis', '+'])];
    const live = createLive(parts(1e5)); live.go(60); live.change(parts(100)); const from = live.seconds; expect(live.go(2).find(h => h.what === 'high')!.at - from).toBeLessThan(0.02);
  });
  test('a capacitor fills on its curve, and empties on it', () => {
    const live = createLive([pack(6), joined('switch', '+', 'x', true), ohms('r', 'x', 'y', 1e4), cap('c', 'y', '-', 220e-6)]);
    for (const at of [1.1, 2.2, 4.4, 8.8]) { live.go(at - live.seconds); expect(live.now.volts('y')).toBeCloseTo(6 * (1 - Math.exp(-at / 2.2)), 2); expect(Math.abs(live.now.volts('y') - 6 * (1 - Math.exp(-at / 2.2)))).toBeLessThan(0.005); }
    const full = live.now.volts('y');
    live.change([pack(6), joined('switch', '+', 'x', false), ohms('r', 'x', 'y', 1e4), cap('c', 'y', '-', 220e-6), ohms('drain', 'y', '-', 1e4)]);
    live.go(2.2); expect(Math.abs(live.now.volts('y') - full / Math.E)).toBeLessThan(0.005);
  });
  test("a coil's current builds on its curve", () => {
    const live = createLive([pack(6), motor('m', '+', '-', { push: 1e-9, inertia: 1 })]);
    for (const ms of [0.5, 1, 3]) { live.go(ms / 1000 - live.seconds); expect(Math.abs(live.now.amps('m') - (6 / 12.1) * (1 - Math.exp((-ms / 1000) * 1210)))).toBeLessThan(0.001); }
  });
  test("a timer's one shot lasts 1.1 times the ohms times the farads", () => {
    const parts = (down: boolean) => [pack(6), ohms('pull', '+', 'go', 1e4), joined('button', 'go', '-', down), timer('u', ['-', 'go', 'out', '+', 'hold', 'top', 'top', '+']), ohms('r', '+', 'top', 1e5), cap('c', 'top', '-', 1e-4)];
    const live = createLive(parts(false)); live.go(1); expect(live.now.volts('out')).toBeLessThan(0.05);
    live.change(parts(true)); const from = live.seconds; live.go(0.1); live.change(parts(false));
    const off = until(live, 20, () => live.now.volts('out') < 1)!;
    expect(Math.abs((off - from) / (Math.log(3) * 10) - 1)).toBeLessThan(0.005);
  });
  test('a timer that repeats keeps time', () => {
    const live = createLive([pack(6), timer('u', ['-', 'n', 'out', '+', 'hold', 'n', 'd', '+']), ohms('r1', '+', 'd', 4700), ohms('r2', 'd', 'n', 1e4), cap('c', 'n', '-', 1e-7)]);
    const ups = live.go(0.05).filter(h => h.id === 'u' && h.what === 'high').map(h => h.at).slice(-5), period = (ups.at(-1)! - ups[0]!) / (ups.length - 1);
    expect(Math.abs(period / (Math.LN2 * (4700 + 2e4) * 1e-7) - 1)).toBeLessThan(0.01);
  });
  test('a transistor passes 200 times what goes in', () => {
    const live = createLive([pack(6), ohms('load', '+', 'c', 60), ohms('base', '+', 'b', 1e5), npn('q', 'c', 'b', '-')]); live.go(0.01);
    expect(live.now.amps('load') / live.now.amps('base')).toBeCloseTo(200, 0);
    expect(live.now.amps('q', 0)).toBeCloseTo(live.now.amps('load'), 6); expect(live.now.amps('q', 1)).toBeCloseTo(live.now.amps('base'), 6);
    expect(live.now.amps('q', 0) + live.now.amps('q', 1) + live.now.amps('q', 2)).toBeCloseTo(0, 6);
  });
  test('its middle leg follows the standard law from a millionth of an amp to 20 mA', () => {
    const at = (want: number) => { const live = createLive([pack(6), ohms('load', '+', 'c', 1), ohms('base', '+', 'b', (6 - 0.7) / (want / 200)), npn('q', 'c', 'b', '-')]); live.go(0.05); return [live.now.amps('load'), live.now.volts('b')] as const; };
    const [i0, v0] = at(1e-6), law = (i: number) => v0 + 0.026 * Math.log(i / i0);
    for (const want of [1e-5, 1e-4, 1e-3]) { const [i, v] = at(want); expect(Math.abs(v - law(i))).toBeLessThan(0.005); }
    const [i, v] = at(0.02); expect(Math.abs(v - law(i) - (i / 200) * 20)).toBeLessThan(0.005); // and its own 20 ohms begin to show
    expect(at(0.001)[1]).toBeCloseTo(0.66, 1);
  });
  test('the leak from every post is too small to disturb a million ohms', () => {
    const live = createLive([pack(4.5), ohms('a', '+', 'x', 350), ohms('b', 'x', '-', 350), ohms('far', 'x', 'y', 1e6)]); live.go(1);
    expect(Math.abs(live.now.volts('y', 'x'))).toBeLessThan(1e-5);
  });
  test("room 1's LED and bulb read as they did", () => {
    const live = createLive([pack(4.5), ohms('r', '+', 'x', 68), { id: 'l', kind: 'led', legs: ['x', '-'] }]); live.go(0.001);
    expect(live.now.amps('l') * 1000).toBeCloseTo((4.5 - 2.9) / 78.1 * 1000, 1);
  });
});

describe('what each part does', () => {
  test('more than 2 A for a hundredth of a second pops the fuse, and filling a capacitor does not', () => {
    const live = createLive([pack(6, '+', '-', { most: 2 }), ohms('r', '+', '-', 2.3)]), all = live.go(0.05);
    expect(all).toHaveLength(1); expect(all[0]).toMatchObject({ id: 'pack', what: 'blew' }); expect(all[0]!.at).toBeCloseTo(0.01, 3); expect(live.now.amps('r')).toBeCloseTo(0, 6);
    const filling = createLive([pack(6, '+', '-', { most: 2 }), cap('c', '+', '-', 1e-3)]); let most = 0;
    expect(filling.go(1, () => { most = Math.max(most, filling.now.amps('pack')); })).toEqual([]); expect(most).toBeGreaterThan(5);
  });
  test('a wire straight across the battery pops the fuse even when there is nothing else on the mat', () => {
    const live = createLive([pack(6, '+', '-', { most: 2 }), { id: 'w', kind: 'resistance', legs: ['+', '-'], ohms: 0.001 }]); expect(live.now.amps('w')).toBeGreaterThan(2);
    expect(live.go(0.05)).toMatchObject([{ id: 'pack', what: 'blew' }]); expect(live.now.amps('w')).toBeCloseTo(0, 6); expect(live.failed).toBe(false);
  });
  test('nothing makes a push by itself: with the battery out, a diode across the rails leaves them at zero', () => {
    const live = createLive([{ id: 'pack', legs: ['+', '-'], kind: 'open' }, { id: 'd', kind: 'diode', legs: ['-', '+'] }, ohms('r', '+', 'x', 10_000), npn('t', 'x', 'b', '-')]); live.go(5); expect(Math.abs(live.now.volts('+', '-'))).toBeLessThan(0.001); expect(live.now.amps('d')).toBeCloseTo(0, 14);
  });
  test('moving a dial changes nothing about a reading already taken, and every part can still be read, even from equal copies', () => {
    const parts = (dial: number): LivePart[] => [pack(6), ohms('dial', '+', 'b', dial), npn('t', 'c', 'b', '-'), motor('m', '+', 'c'), cap('c', 'b', '-', 1e-6), { id: 'chip', kind: 'op-amp', legs: ['-', 'b', 'o', '-', '+', 'x', 'x', 'q'] }];
    const live = createLive(parts(1000)); live.go(0.5); const was = live.now, before = was.amps('dial'); expect(before).toBeGreaterThan(0.004);
    live.change(parts(2000)); live.go(0.1); expect(was.amps('dial')).toBeCloseTo(before, 6); expect(live.now.amps('dial')).toBeLessThan(before * 0.6); for (const { id, legs } of parts(1)) legs.forEach((_, i) => expect(live.now.amps(id, i)).not.toBeNaN()); expect(live.now.amps('t', 0)).toBeGreaterThan(0.01);
  });
  test('a bulb or an LED that gets too much for that long blows, and stops', () => {
    const live = createLive([pack(12), ohms('bulb', '+', '-', 60, { most: 0.15 })]), all = live.go(0.05);
    expect(all).toMatchObject([{ id: 'bulb', what: 'blew' }]); expect(live.now.amps('bulb')).toBe(0);
    const led = createLive([pack(6), ohms('r', '+', 'x', 68), { id: 'l', kind: 'led', legs: ['x', '-'], most: 0.03 }]);
    expect(led.go(0.05)).toMatchObject([{ id: 'l', what: 'blew' }]);
  });
  test('a big capacitor in backwards bursts after a second, and a small one never does', () => {
    const live = createLive([pack(6), ohms('r', '+', 'x', 10), cap('c', '-', 'x', 100e-6, { plus: true })]), all = live.go(3);
    expect(all).toMatchObject([{ id: 'c', what: 'burst' }]); expect(all[0]!.at).toBeGreaterThan(0.95); expect(all[0]!.at).toBeLessThan(1.05); expect(live.now.amps('r')).toBeCloseTo(0, 6);
    expect(createLive([pack(6), ohms('r', '+', 'x', 10), cap('c', '-', 'x', 2.2e-7)]).go(3)).toEqual([]);
    expect(createLive([pack(6), ohms('r', '+', 'x', 10), cap('c', 'x', '-', 100e-6, { plus: true })]).go(3)).toEqual([]);
  });
  const fan = (on: boolean, extra: LivePart[] = []) => [pack(6), joined('switch', '+', 'x', on), ohms('base', 'x', 'b', 1000), npn('q', 'c', 'b', '-'), motor('m', '+', 'c'), ...extra];
  test('a transistor that switches off a coil with no way round dies, stuck on', () => {
    const live = createLive(fan(true)); expect(live.go(1)).toEqual([]);
    live.change(fan(false)); const all = live.go(2);
    expect(all).toMatchObject([{ id: 'q', what: 'overvolts' }]); expect(all[0]!.at).toBeLessThan(1.001); expect(live.now.amps('m')).toBeGreaterThan(0.13); // it runs with the switch off
  });
  test('with a diode across the coil it lives, and the push only steps up by the diode', () => {
    const live = createLive(fan(true, [diode('d', 'c', '+')])); live.go(1); live.change(fan(false, [diode('d', 'c', '+')]));
    let most = 0; expect(live.go(0.5, () => { most = Math.max(most, live.now.volts('c')); })).toEqual([]);
    expect(most).toBeGreaterThan(6.5); expect(most).toBeLessThan(6.9); expect(live.now.amps('m')).toBeCloseTo(0, 4);
  });
  test('one that has to swallow 4 watts overheats in about a seventh of a second', () => {
    const live = createLive(fan(true, [diode('d', '+', 'c')])), all = live.go(1);
    expect(all).toMatchObject([{ id: 'q', what: 'overheated' }]); expect(all[0]!.at).toBeGreaterThan(0.12); expect(all[0]!.at).toBeLessThan(0.17);
  });
  test('a motor settles where its push meets its drag, and stops when it is let go', () => {
    const live = createLive(fan(true, [diode('d', 'c', '+')])); live.go(3);
    expect((live.now.speed('m') * 60) / (2 * Math.PI)).toBeGreaterThan(1950); expect(live.now.amps('m') * 1000).toBeCloseTo(139, 0);
    live.change(fan(false, [diode('d', 'c', '+')])); live.go(5); expect(live.now.speed('m')).toBe(0);
  });
  test('a timer whose power drops out waits a tenth of a second, and has forgotten', () => {
    const parts = (on: boolean, go: boolean) => [pack(6), joined('power', '+', 'v', on), ohms('pull', 'v', 'go', 1e4), joined('button', 'go', '-', go), timer('u', ['-', 'go', 'out', 'v', 'hold', 'top', 'top', 'v']), ohms('r', 'v', 'top', 1e6), cap('c', 'top', '-', 1e-4)];
    const live = createLive(parts(true, false)); live.go(0.1); live.change(parts(true, true)); live.go(0.1); live.change(parts(true, false)); live.go(0.1); expect(live.now.volts('out')).toBeGreaterThan(5);
    live.change(parts(false, false)); live.go(0.05); expect(live.now.volts('out')).toBeLessThan(0.1);
    live.change(parts(true, false)); const from = live.seconds, all = live.go(0.5), again = all.find(h => h.what === 'started')!;
    expect(again.at - from).toBeGreaterThan(0.04); expect(again.at - from).toBeLessThan(0.11); expect(live.now.volts('out')).toBeLessThan(0.1);
  });
  test("a comparator only pulls down, and both its halves work", () => {
    const at = (level: number) => { const live = createLive([pack(6), pack2(level), { id: 'u', kind: 'comparator', legs: ['o1', 'line', 'x', '-', 'x', 'line', 'o2', '+'] }, ohms('p1', '+', 'o1', 1e4), ohms('p2', '+', 'o2', 1e4), ohms('t', '+', 'line', 1e4), ohms('b', 'line', '-', 1e4)]); live.go(0.01); return [live.now.volts('o1'), live.now.volts('o2')]; };
    const pack2 = (volts: number): LivePart => ({ id: 'other', kind: 'pack', legs: ['x', '-'], volts });
    for (const [level, low] of [[2, true], [4, false]] as const) for (const out of at(level)) { if (low) expect(out).toBeLessThan(0.1); else expect(out).toBeCloseTo(6, 1); }
  });
  test('an op-amp multiplies by what its two resistors say, and stops at the rails', () => {
    const at = (volts: number) => { const live = createLive([pack(4.5), { id: 'in', kind: 'pack', legs: ['in', '-'], volts }, { id: 'u', kind: 'op-amp', legs: ['out', 'm', 'in', '-', '-', 'o2', 'o2', '+'] }, ohms('rf', 'out', 'm', 1e5), ohms('rg', 'm', '-', 1e4)]); live.go(0.1); return live.now.volts('out'); };
    expect(at(0.1)).toBeCloseTo(1.1, 3); expect(at(0.3)).toBeCloseTo(3.3, 3); expect(at(1)).toBeGreaterThan(4.4); expect(at(1)).toBeLessThanOrEqual(4.5);
  });
  test('a watched line reports each crossing, and when', () => {
    const live = createLive([pack(6), ohms('r', '+', 'y', 1e4), cap('c', 'y', '-', 220e-6)]); live.watch([{ id: 'four', post: 'y', volts: 4 }]);
    const [up, ...none] = live.go(10); expect(none).toEqual([]); expect(up).toMatchObject({ id: 'four', what: 'rose' }); expect(Math.abs(up!.at / (2.2 * Math.log(3)) - 1)).toBeLessThan(0.02);
    live.change([pack(6), ohms('r', '-', 'y', 1e4), cap('c', 'y', '-', 220e-6)]); expect(live.go(10)).toMatchObject([{ id: 'four', what: 'fell' }]);
  });
  test('posts with no path between them read 0, and a loose end reads what it is joined to', () => {
    const live = createLive([pack(6), ohms('r', '+', 'x', 1e4), ohms('apart', 'p', 'q', 100), { id: 'gap', kind: 'open', legs: ['x', 'p'] }]); live.go(0.01);
    expect(live.now.volts('x')).toBeCloseTo(6, 3); expect(live.now.volts('p')).toBe(0); expect(live.now.volts('p', 'x')).toBe(0); expect(live.now.volts('nowhere', '+')).toBe(0);
  });
  test("a meter sees through a transistor that's on, even with nothing flowing yet, and not through one that's off", () => {
    const at = (base: number) => { const live = createLive([pack(6), ohms('up', '+', 'b', 1e4), ohms('down', 'b', '-', base), npn('q', 'c', 'b', '-')]); live.go(0.01); return [live.now.volts('+', 'c'), live.now.volts('c', '-')]; };
    expect(at(1e6)[0]).toBeCloseTo(6, 1); expect(at(1e6)[1]).toBeCloseTo(0, 1); expect(at(1)).toEqual([0, 0]);
  });
  describe('a leg with nothing else on it reads what holds it up', () => {
    const reads = (parts: LivePart[], a: string, b: string, loaded = false) => { const live = createLive([pack(6), ...parts, ...(loaded ? [ohms('meter', a, b, 1e7)] : [])]); live.go(0.05); return live.now.volts(a, b); };
    const y = ohms('r', '+', 'y', 1e4), half = ohms('s', 'y', '-', 1e4), led: LivePart = { id: 'l', kind: 'led', legs: ['+', 'x'] };
    const held: [string, LivePart[]][] = [['third leg, load at +', [y, npn('q', '+', 'y', 'x')]], ['third leg, load through 60 ohms', [y, ohms('b', '+', 'z', 60), npn('q', 'z', 'y', 'x')]], ['third leg, middle at half the battery', [y, half, npn('q', '+', 'y', 'x')]], ['load leg, the others at +', [npn('q', 'x', '+', '+')]], ['load leg, only the middle joined', [y, npn('q', 'x', 'y', 'w')]], ['third leg, only the middle joined', [y, npn('q', 'w', 'y', 'x')]], ['a diode', [diode('d', '+', 'x')]], ['an LED', [led]]];
    for (const [what, parts] of held) test(what, () => {
      const real = reads(parts, 'x', '-', true); expect(real).toBeGreaterThan(2.5); expect(Math.abs(reads(parts, 'x', '-') - real)).toBeLessThan(0.55); expect(reads(parts, '-', 'x')).toBeCloseTo(-reads(parts, 'x', '-'), 9); // a junction drops about half a volt more once a real meter draws on it
      expect(reads(parts, '+', 'x', true)).toBeLessThan(0.2); // a real meter draws the other way round there, and nothing can hold it down
    });
    test('a load leg under a transistor that is all but off reads what a real meter would, on or off', () => {
      for (const n of [1, 100, 300, 500, 600, 700, 900, 1000, 1200, 10_000]) { const parts = [ohms('r', '+', 'b', 1e4), ohms('s', 'b', '-', n), npn('q', 'x', 'b', '-')], real = reads(parts, '+', 'x', true); expect(reads(parts, '+', 'x') > 3, `${n}: ${real}`).toBe(real > 3); expect(reads(parts, 'x', '-')).toBeCloseTo(0, 2); }
    });
    test('and one that nothing holds up reads nothing, until a real meter draws through it', () => { for (const [parts, real] of [[[npn('q', '+', 'x', '-')], 5.4], [[diode('d', 'x', '-')], 5.7], [[{ ...led, legs: ['x', '-'] }], 3.1]] as [LivePart[], number][]) { expect(reads(parts, 'x', '-')).toBe(0); expect(reads(parts, '+', 'x')).toBe(0); expect(reads(parts, '+', 'x', true)).toBeCloseTo(real, 1); } expect(reads([diode('d', 'x', '+')], 'x', '-', true)).toBeCloseTo(0, 2); expect(reads([diode('d', 'x', '+')], 'x', '-')).toBe(0); });
  });
  test('with no battery, or nothing at all, everything reads 0', () => {
    for (const parts of [[], [ohms('r', 'x', 'y', 100), cap('c', 'x', 'y', 1e-4)]] as LivePart[][]) { const live = createLive(parts); expect(live.go(1)).toEqual([]); expect(live.now.volts('x', 'y')).toBe(0); expect(live.now.amps('r')).toBe(0); expect(live.failed).toBe(false); }
  });
  test('wires say what each of them carries', () => {
    const live = createLive([pack(6), ohms('w1', '+', 'x', 0.01), ohms('w2', '+', 'x', 0.01), ohms('w3', 'x', 'y', 0.01), ohms('r', 'y', '-', 60), ohms('loose', 'y', 'z', 0.01)]); live.go(0.01);
    const amps = 6 / 60.1; expect(live.now.amps('w3')).toBeCloseTo(amps, 4); expect(live.now.amps('w1')).toBeCloseTo(amps / 2, 4); expect(live.now.amps('w2')).toBeCloseTo(amps / 2, 4); expect(live.now.amps('loose')).toBeCloseTo(0, 6);
    const round = createLive([pack(6), ohms('short', '+', '-', 0.01)]); round.go(0.001); expect(round.now.amps('short')).toBeGreaterThan(50); expect(round.now.amps('pack')).toBeGreaterThan(50);
  });
});

describe('answers it once got wrong', () => {
  test('a transistor just beginning to turn on under an LED settles between the rails, and lives', () => {
    for (const n of [1500, 1600, 1700, 1750]) {
      const live = createLive([pack(4.5), ohms('top', '+', 'b', 1e4), ohms('sensor', 'b', '-', n), npn('q', 'c', 'b', '-'), ohms('r', '+', 'a', 68), { id: 'l', kind: 'led', legs: ['a', 'c'] }]);
      expect(live.now.volts('c'), `${n} at once`).toBeGreaterThanOrEqual(-0.01); expect(live.now.volts('c')).toBeLessThan(4.51);
      expect(live.go(0.05), String(n)).toEqual([]); expect(live.now.volts('c')).toBeGreaterThan(1.4); expect(live.now.volts('c')).toBeLessThan(1.7);
    }
  });
  test('two transistors that hold each other off come on with one of them winning, not balanced between', () => {
    const live = createLive([pack(6), ohms('buzzer', '+', 'c1', 200), ohms('top', '+', 'b1', 15_000), npn('q1', 'c1', 'b1', '-'), ohms('base', 'c1', 'b2', 1e4), npn('q2', 'b1', 'b2', '-')]);
    live.go(0.1); expect(live.now.amps('buzzer')).toBeLessThan(0.001);
  });
  test('nothing with no way to get there climbs above the battery', () => {
    const live = createLive([pack(4.5), diode('d', '+', 'c'), ohms('r1', '+', 'b', 470), ohms('r2', 'b', '-', 550), npn('q', 'loose', 'b', 'c')]); let most = 0;
    live.go(1, () => { most = Math.max(most, live.now.volts('c')); }); expect(most).toBeLessThan(4.6);
  });
  test('a wheel that gets small kicks creeps round, and is not stopped between them', () => {
    // 12 mA for a third of the time, where 10 mA is just enough to turn it
    const kick = (on: boolean) => [pack(6), on ? ohms('r', '+', 'x', 100) : { id: 'r', kind: 'open', legs: ['+', 'x'] } as LivePart, motor('m', 'x', '-'), diode('d', '-', 'x')], live = createLive(kick(true));
    for (let i = 0; i < 200; i++) { live.change(kick(true)); live.go(0.001); live.change(kick(false)); live.go(0.001); } expect(live.now.speed('m')).toBeGreaterThan(5);
  });
});

describe('changing parts', () => {
  const filling = (more: LivePart[] = []) => [pack(6), ohms('r', '+', 'y', 1e4), cap('c', 'y', '-', 220e-6), ...more];
  test('a capacitor keeps its charge while other parts come and go', () => {
    const live = createLive(filling()); live.go(2.2); const was = live.now.volts('y');
    live.change(filling([ohms('other', 'p', 'q', 100)])); live.go(0); expect(live.now.volts('y')).toBeCloseTo(was, 3);
  });
  test('one that has moved, or left and come back, is empty', () => {
    const live = createLive(filling()); live.go(5);
    live.change([pack(6), ohms('r', '+', 'y', 1e4), cap('c', 'z', '-', 220e-6)]); live.go(0); expect(live.now.volts('z')).toBeCloseTo(0, 3);
    live.change([pack(6)]); live.change(filling()); live.go(0); expect(live.now.volts('y')).toBeCloseTo(0, 3);
  });
  test('the new readings are there at once, before any time has passed', () => {
    const live = createLive([pack(6), ohms('a', '+', 'x', 100), ohms('b', 'x', '-', 100)]); expect(live.now.volts('x')).toBeCloseTo(3, 2); expect(live.seconds).toBe(0);
    live.change([pack(6), ohms('a', '+', 'x', 100), ohms('b', 'x', '-', 300)]); expect(live.now.volts('x')).toBeCloseTo(4.5, 2); expect(live.seconds).toBe(0);
  });
  test('a transistor put on a running mat reads as it will settle, before any time has passed', () => {
    const parts = (q: boolean) => [pack(6), ohms('load', '+', 'c', 60), ohms('base', '+', 'b', 1000), ...(q ? [npn('q', 'c', 'b', '-')] : [])], live = createLive(parts(false)); live.go(0.01);
    live.change(parts(true)); expect(live.now.amps('load')).toBeGreaterThan(0.09); expect(live.seconds).toBeCloseTo(0.01, 9); live.go(0.01); expect(live.now.amps('load')).toBeGreaterThan(0.09);
  });
  test("a chip's supply fades at the right speed once it's cut off", () => {
    const parts = (on: boolean) => [pack(6), joined('w', '+', 'v', on), timer('u', ['-', 'v', 'out', 'v', 'hold', '-', 'n', 'v'])], at = (finer: number) => { const live = createLive(parts(true), { finer }); live.go(0.1); live.change(parts(false)); return [0.0005, 0.0015].map(t => { live.go(t); return live.now.volts('v'); }); };
    const [rough, fine] = [at(1), at(30)]; rough.forEach((v, i) => expect(Math.abs(v - fine[i]!), `${rough} for ${fine}`).toBeLessThan(0.05));
  });
  test('a reading taken earlier does not move', () => {
    const live = createLive(filling()); live.go(1); const then = live.now, was = then.volts('y'); live.go(3); expect(then.volts('y')).toBe(was); expect(live.now.volts('y')).toBeGreaterThan(was + 1);
  });
  test('a new resistance alone does not send it back to tiny steps', () => {
    const lit = (n: number) => [pack(6), ohms('sensor', '+', 'y', n), cap('c', 'y', '-', 220e-6)], live = createLive(lit(1e4)); live.go(10);
    const from = live.steps; for (let i = 0; i < 100; i++) { live.change(lit(1e4 + i)); live.go(1); } expect(live.steps - from).toBeLessThan(250);
  });
  test('it can be stopped early, and carries on from there', () => {
    const live = createLive(filling()); let asked = 0; live.go(5, undefined, () => ++asked > 0); expect(live.seconds).toBeLessThan(5); live.go(5 - live.seconds); expect(live.now.volts('y')).toBeCloseTo(6 * (1 - Math.exp(-5 / 2.2)), 2);
  });
});

describe('what someone watching sees as a part gives out', () => {
  const kicked = (on: boolean) => [pack(6), joined('switch', '+', 's', on), ohms('base', 's', 'b', 1000), npn('q', 'c', 'b', '-'), motor('m', '+', 'c'), ohms('far', 'c', 'x', 1000), ohms('near', 'x', '-', 1e6)];
  test('the push that killed a transistor is there to be seen, and gone a step later', () => {
    const live = createLive(kicked(true)); live.go(2); live.change(kicked(false)); const across = live.probe('c', '-'), seen: number[] = []; const all = live.go(0.01, () => seen.push(across()));
    expect(all).toMatchObject([{ id: 'q', what: 'overvolts' }]); expect(Math.max(...seen)).toBeGreaterThan(45); expect(Math.max(...seen)).toBeLessThan(50); expect(Math.abs(seen.at(-1)!)).toBeLessThan(0.2); expect(seen.findIndex(v => v > 45)).toBeLessThan(5);
  });
  test('a pen that was put down before a part died goes on reading the same posts', () => {
    const live = createLive(kicked(true)); live.go(2); live.change(kicked(false)); const pens = [['+', '-'], ['x', '-'], ['b', '-'], ['c', '-']].map(([a, b]) => ({ a: a!, b: b!, read: live.probe(a!, b!) })), through = live.through('m');
    live.go(0.5); for (const { a, b, read } of pens) expect(read(), a).toBeCloseTo(live.now.volts(a, b), 6); expect(through()).toBeCloseTo(live.now.amps('m'), 6); expect(through()).toBeGreaterThan(0.1);
  });
});
test('a transistor with nothing on two of its legs, right after its push was taken away, is worked out as well', () => {
  const link = ohms('link', 'middle', 'b', 0.01), live = createLive([]); live.change([ohms('m', 'base', '-', 1e7)]); live.go(0.004); live.change([pack(6), ohms('charging', '+', 'top', 4700), joined('w5', 'top', 'far', true), link, ohms('m', 'far', 'middle', 1e7)]);
  live.change([pack(6), ohms('470', 'base', 'middle', 470), npn('q', 'c', 'b', '-'), diode('d', 'x', '+'), link, joined('w9', 'y', 'c', true), joined('w10', 'x', 'y', true)]);
  live.go(0.004); expect(live.failed).toBe(false); expect(live.now.amps('q')).toBeLessThan(1e-6); // it used to go round in circles, and the mat went quiet
});
