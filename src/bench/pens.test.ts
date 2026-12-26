// The kitchen's finer meter, its second pen, and air that moves by itself.
import { describe, expect, test } from 'vitest';
import { inVolts, meterShows, type Gadget } from '../game/game';
import { MINUS, PLUS, post, type Placed } from '../mat/board';
import { but, deskFan, found, fridgeAlarm, handMixer, kitchenScale, stairLight } from '../mat/circuits';
import { createBench, type Bench } from './bench';

const rig = (start: Placed[], more: Partial<Gadget> = {}): Gadget => ({
  id: 'rig', name: 'rig', note: '', rails: true, fine: true, meter: 'two leads', amps: true, readouts: [], flips: true, labels: {}, start, spares: [], lit: () => false, fixed: () => false, warmth: () => 0,
  notice: () => [], remark: () => null, steps: [{ id: 'try', title: '', body: '', hints: ['', ''], done: () => false }, { id: 'works', title: '', body: '', hints: ['', ''], done: () => false }], ...more,
});
const run = (b: Bench, seconds: number) => { for (let t = 0; t < seconds - 1e-9; t += 1 / 60) b.tick(1 / 60); return b; };
const on = (b: Bench, red: string, black: string, blue?: string) => { b.send({ type: 'measure', post: red }); b.send({ type: 'measure', post: black }); if (blue) b.send({ type: 'blue', post: blue }); return run(b, 0.3); };
const A = post(2, 1), B = post(2, 2);

describe('a finer meter', () => {
  test('two decimal places, and thousandths of a volt below a tenth of one', () => {
    const fine = (v: number) => { const { text, unit } = inVolts(v, true); return `${text} ${unit}`; };
    expect([2.99321, 0.1, 0.0999, 0.09996, 0.0044889, -0.0044889, -2.5, 0.00004, -0.00004, 0, 45.31].map(fine)).toEqual(['2.99 V', '0.10 V', '99.9 mV', '0.10 V', '4.5 mV', '-4.5 mV', '-2.50 V', '0.00 V', '0.00 V', '0.00 V', '45.31 V']);
    const plain = (v: number) => { const { text, unit } = inVolts(v); return `${text} ${unit}`; }; expect([2.99321, 0.0044889, -0.04].map(plain)).toEqual(['3.0 V', '0.0 V', '0.0 V']);
  });
  test("the scale's bridge and the fridge's line can be told apart, and the hallway's meter is as it was", () => {
    const scale = on(createBench(rig(but(found.kitchenScale, 'beam', { level: 5 }))), post(2, 2), post(3, 1)); expect(scale.meter()).toMatchObject({ text: '4.5', unit: 'mV', average: false }); expect(meterShows({ ...scale.game, reading: scale.now })).toEqual({ text: '4.5', unit: 'mV' });
    expect(on(createBench(rig(found.fridgeAlarm)), B, MINUS).meter()).toMatchObject({ text: '2.99', unit: 'V' }); expect(on(createBench(rig(stairLight, { fine: undefined })), post(2, 1), MINUS).meter()).toMatchObject({ text: '6.0', unit: 'V' });
  });
  test('what pulses still says that it is an average', () => { const b = on(createBench(rig(handMixer)), post(2, 2), MINUS); run(b, 1); const { text, unit, average } = b.meter(); expect(average).toBe(true); expect(unit).toBe('V'); expect(Number(text)).toBeGreaterThan(1.2); expect(Number(text)).toBeLessThan(2); expect(text).toMatch(/^\d\.\d\d$/); });
});

describe('the blue lead', () => {
  test('it goes on, moves and comes off, and shares the black one', () => {
    const b = on(createBench(rig(fridgeAlarm)), A, MINUS, B); expect(b.game.leads).toEqual({ red: A, black: MINUS, blue: B }); expect(Number(b.meter().text)).toBeCloseTo(b.now!.volts(A), 1); expect(Number(b.blue()!.text)).toBeCloseTo(2.93, 2);
    b.send({ type: 'blue', post: PLUS }); run(b, 0.1); expect(Number(b.blue()!.text)).toBeCloseTo(6, 1); b.send({ type: 'blue', post: null }); expect(b.game.leads.blue).toBeUndefined(); expect(b.blue()).toBeNull(); expect(b.game.leads.red).toBe(A);
  });
  test('it waits for the black lead, and stays where it is while the others move', () => {
    const b = createBench(rig(fridgeAlarm)); b.send({ type: 'blue', post: B }); run(b, 0.2); expect(b.blue()).toBeNull(); expect(b.second.seconds).toBe(0); on(b, A, MINUS); expect(b.blue()).toMatchObject({ text: '2.93' }); b.send({ type: 'measure', post: PLUS }); expect(b.game.leads).toEqual({ red: PLUS, black: null, blue: B }); expect(b.blue()).toBeNull();
  });
  test('it comes off with the others when a part goes on the meter, or a wire is read', () => {
    const b = on(createBench(rig(fridgeAlarm)), A, MINUS, B); b.send({ type: 'current', id: 'wire-1' }); expect(b.game.leads.blue).toBeUndefined(); on(b, A, MINUS, B); b.send({ type: 'lift', id: 'back' }); expect(b.game.leads.blue).toBe(B); b.send({ type: 'test', part: b.game.aside[0]! }); expect(b.game.leads.blue).toBeUndefined();
  });
  test('both lines begin at the same moment, whichever lead moved last', () => { const b = on(createBench(rig(fridgeAlarm)), A, MINUS); run(b, 3); b.send({ type: 'blue', post: B }); run(b, 1); expect(b.paper.seconds).toBeCloseTo(b.second.seconds, 9); expect(b.paper.seconds).toBeLessThan(1.1); expect(b.second.at(0.5)!.volts).toBeCloseTo(2.93, 1); expect(b.paper.at(0.5)!.volts).toBeCloseTo(b.now!.volts(A), 1); });
  test('it is a real meter in the circuit too, and so it can move what it measures', () => {
    const start: Placed[] = [{ part: { id: 'pack', name: '6 V pack', kind: 'pack', volts: 6 }, a: PLUS, b: MINUS }, { part: { id: 'big', name: '1,000,000 ohm resistor', kind: 'resistor', ohms: 1e7 }, a: PLUS, b: post(0, 0) }]; const b = createBench(rig(start)); on(b, PLUS, MINUS, post(0, 0)); expect(Number(b.blue()!.text)).toBeCloseTo(3, 1);
  });
  test('the mat without a finer meter has no blue lead', () => { const b = on(createBench(rig(stairLight, { fine: undefined })), A, MINUS); b.send({ type: 'blue', post: B }); expect(b.game.leads.blue).toBeUndefined(); });
});

test('the paper shows the push that kills a transistor, and one that a new diode catches', () => {
  const kick = (placed: Placed[]) => { const b = createBench(rig(placed)); b.send({ type: 'press', id: 'switch' }); on(b, post(2, 2), MINUS); run(b, 1.5); b.speed = 0.001; b.send({ type: 'press', id: 'switch' }); run(b, 1); return { most: b.paper.sheet(0.016, false).high, b }; };
  const bad = kick(found.deskFan); expect(bad.most).toBeGreaterThan(45); expect(bad.b.game.board.placed.find(p => p.part.id === 'transistor')!.part.fault).toBe('bridged'); expect(bad.b.now!.volts(post(2, 2))).toBeLessThan(0.1); expect(kick(deskFan).most).toBeCloseTo(6.7, 1);
});

describe('air that moves', () => {
  const wobble = (t: number) => 0.25 * Math.sin((t * 2 * Math.PI) / 2.3) + 0.12 * Math.sin((t * 2 * Math.PI) / 0.7 + 1);
  const chips = { hears: (h: { id: string }) => h.id === 'chip', notice: (g: Parameters<Gadget['notice']>[0]) => g.happened.filter(h => h.what === 'high').map(() => `high:${g.did.size}`) }, highs = (b: Bench) => [...b.game.did].filter(f => f.startsWith('high')).length;
  test('at 8 degrees the alarm as found goes on and off by itself, and the slider stays where it was put', () => {
    const b = createBench(rig(found.fridgeAlarm, { air: wobble, ...chips })); b.send({ type: 'sense', id: 'sensor', level: 8.2 }); run(b, 8); expect(highs(b)).toBeGreaterThanOrEqual(3); expect(b.game.board.placed.find(p => p.part.id === 'sensor')!.part).toMatchObject({ level: 8.2 });
    const still = createBench(rig(found.fridgeAlarm, chips)); still.send({ type: 'sense', id: 'sensor', level: 8.2 }); run(still, 8); expect(highs(still)).toBeLessThanOrEqual(1);
  });
  test('mended, it goes on once and stays on', () => { const b = createBench(rig(fridgeAlarm, { air: wobble, ...chips })); for (let level = 6; level <= 10; level += 0.25) { b.send({ type: 'sense', id: 'sensor', level }); run(b, 0.6); } run(b, 5); expect(highs(b)).toBe(1); });
  test('it stops with the clock', () => { const b = on(createBench(rig(fridgeAlarm, { air: wobble })), A, MINUS); b.paused = true; const was = b.now!.volts(A); run(b, 3); expect(b.now!.volts(A)).toBe(was); b.paused = false; run(b, 0.6); expect(b.now!.volts(A)).not.toBe(was); });
});
test('nothing on the scale is changed by a second pen but its own ten million ohms', () => { const b = on(createBench(rig(but(kitchenScale, 'beam', { level: 5 }))), post(3, 0), post(3, 1)); const alone = Number(b.meter().text); b.send({ type: 'blue', post: post(2, 2) }); run(b, 0.3); expect(Math.abs(Number(b.meter().text) - alone)).toBeLessThan(0.02); });
