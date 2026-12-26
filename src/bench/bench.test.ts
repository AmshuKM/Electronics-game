// The bench: one mat with rails, its clock, its paper and its story, with no browser anywhere.
import { describe, expect, test } from 'vitest';
import { stepOf, type Gadget, type Game } from '../game/game';
import { post, type Placed } from '../mat/board';
import * as circuits from '../mat/circuits';
import { but, deskFan, found, handMixer, stairLight } from '../mat/circuits';
import { pack } from '../save/record';
import { createBench, type Bench } from './bench';
import { imagine, type Trial } from './trial';

const LEG6 = post(1, 2), LEG3 = post(2, 2);
/** Presses, and waits for the bulb to go out. */
const goesOut: Trial = function* (mat) {
  yield* mat.wait(0.5); mat.hold('button', true); yield* mat.wait(0.1); mat.hold('button', false);
  const from = mat.seconds - 0.1, all = yield* mat.wait(60), off = all.find(h => h.id === 'chip' && h.what === 'low');
  return off ? off.at - from : null;
};
const rig = (start: Placed[], more: Partial<Gadget> = {}): Gadget => ({
  id: 'rig', name: 'rig', note: '', rails: true, meter: 'two leads', amps: true, readouts: [], flips: true, labels: {}, start, spares: [], lit: () => false, fixed: () => false, warmth: () => 0,
  notice: g => g.happened.map(h => `${h.id}:${h.what}`), remark: () => null,
  steps: [{ id: 'try', title: 'Try it', body: '', hints: ['', ''], done: g => g.found.mended === true }, { id: 'works', title: 'It works', body: '', hints: ['', ''], done: () => false }], early: { id: 'early', title: 'Early', body: '', hints: ['', ''], done: () => true }, ...more,
});
const run = (b: Bench, seconds: number, frame = 1 / 60) => { for (let t = 0; t < seconds - 1e-9; t += frame) b.tick(Math.min(frame, seconds - t)); return b.game; };
const amps = (b: Bench, id: string) => b.now!.amps(id), partOf = (g: Game, id: string) => g.board.placed.find(p => p.part.id === id)!.part;

describe('time on the mat', () => {
  test('one tap lights the stair light, and it goes out by itself after 11 seconds', () => {
    const b = createBench(rig(stairLight)); run(b, 0.5); expect(amps(b, 'bulb')).toBeLessThan(0.001);
    b.tap('button'); const from = b.seconds; run(b, 1); expect(amps(b, 'bulb')).toBeGreaterThan(0.09); expect(partOf(b.game, 'button')).toMatchObject({ down: false });
    let off = 0; while (!off && b.seconds < 20) { run(b, 1 / 60); if (amps(b, 'bulb') < 0.001) off = b.seconds - from; } expect(off).toBeCloseTo(11, 0); expect(Math.abs(off - 10.99)).toBeLessThan(0.05);
  });
  test('60 times faster and 10 times slower, it is the mat that takes 11 seconds, not the clock on the wall', () => {
    for (const speed of [60, 0.1]) { const b = createBench(rig(stairLight)); run(b, 0.5); b.tap('button'); b.speed = speed; const from = b.seconds; let real = 0; b.tick(1 / 60); while (amps(b, 'bulb') > 0.05 || b.seconds - from < 0.2) { b.tick(1 / 60); real += 1 / 60; if (real > 130) break; } expect(Math.abs(b.seconds - from - 10.99), `${speed}`).toBeLessThan(speed > 1 ? 1.1 : 0.05); }
  });
  test("slowed 1000 times, a quick tap still presses for a tenth of a second of the mat's time", () => {
    const b = createBench(rig(stairLight)); run(b, 0.5); b.speed = 0.001; b.tap('button'); const from = b.seconds; run(b, 1); expect(partOf(b.game, 'button')).toMatchObject({ down: true });
    b.speed = 1; run(b, 0.2); expect(partOf(b.game, 'button')).toMatchObject({ down: false }); expect(amps(b, 'bulb')).toBeGreaterThan(0.09); expect(b.seconds - from).toBeGreaterThan(0.1);
  });
  test('held down, it stays down until it is let go', () => {
    const b = createBench(rig(stairLight)); run(b, 0.2); b.send({ type: 'hold', id: 'button', down: true }); run(b, 13); expect(partOf(b.game, 'button')).toMatchObject({ down: true }); expect(amps(b, 'bulb')).toBeGreaterThan(0.09);
    b.send({ type: 'hold', id: 'button', down: false }); expect(partOf(b.game, 'button')).toMatchObject({ down: false }); run(b, 0.2); expect(amps(b, 'bulb')).toBeLessThan(0.001);
  });
  test('paused, nothing moves, but the meter reads and parts can change', () => {
    const b = createBench(rig(stairLight)); run(b, 0.2); b.tap('button'); run(b, 4); b.paused = true; const at = b.seconds;
    b.send({ type: 'measure', post: LEG6 }); b.send({ type: 'measure', post: '-' }); run(b, 3); expect(b.seconds).toBe(at); expect(b.meter()).toMatchObject({ unit: 'V', average: false }); expect(Number(b.meter().text)).toBeGreaterThan(1.5);
    const was = b.meter().text; b.send({ type: 'swap', id: 'timing', part: { id: 'big', name: '1,000,000 ohm resistor', kind: 'resistor', ohms: 1e6 } }); expect(b.meter().text).toBe(was); // the capacitor keeps what it holds
    b.send({ type: 'lift', id: 'bulb' }); expect(amps(b, 'bulb')).toBe(0); b.paused = false; run(b, 1); expect(b.seconds).toBeCloseTo(at + 1, 2);
  });
  test('coming back after a long gap, the clock carries on from where it was', () => { const b = createBench(rig(stairLight)); run(b, 1); b.tick(3600); expect(b.seconds).toBeLessThan(1.2); });
  test("with no time to finish, the mat's clock runs slow and says by how much, and nothing is skipped", () => {
    const b = createBench(rig(handMixer)); for (let i = 0; i < 60; i++) { let asked = 0; b.tick(1 / 60, () => ++asked > 10); } expect(b.seconds).toBeLessThan(0.9); expect(b.seconds).toBeGreaterThan(0.05); expect(b.pace).toBeLessThan(0.95); expect(b.pace).toBeGreaterThan(0);
    const c = createBench(rig(stairLight)); run(c, 1); expect(c.pace).toBe(1);
  });
});

describe('changing the mat while it runs', () => {
  test('a capacitor lifted full goes back empty, and the first time it says so', () => {
    const b = createBench(rig(stairLight)); run(b, 0.2); b.tap('button'); run(b, 5); const c = stairLight.find(p => p.part.id === 'capacitor')!;
    expect(b.send({ type: 'lift', id: 'capacitor' }).say).toMatch(/empt/); expect(b.game.aside.map(p => p.id)).toEqual(['capacitor']);
    b.send({ type: 'place', part: c.part, a: c.a, b: c.b }); expect(Math.abs(b.now!.volts(c.a, c.b))).toBeLessThan(0.05);
    run(b, 5); expect(b.send({ type: 'lift', id: 'capacitor' }).say).not.toMatch(/empt/); // it has been said
  });
  test('an empty one goes without a word', () => { const b = createBench(rig(stairLight)); run(b, 0.2); expect(b.send({ type: 'lift', id: 'capacitor' }).say).toBe(''); });
  test('switching the battery box off empties everything and forgets everything', () => {
    const b = createBench(rig(stairLight)); run(b, 0.2); b.tap('button'); run(b, 5); b.send({ type: 'press', id: 'pack' }); expect(b.now!.volts(LEG6, '-')).toBeCloseTo(0, 6); run(b, 0.5); expect(amps(b, 'bulb')).toBeCloseTo(0, 6);
    b.send({ type: 'press', id: 'pack' }); run(b, 0.5); expect(amps(b, 'bulb')).toBeLessThan(0.001); expect(b.now!.volts(LEG6, '-')).toBeLessThan(0.05);
  });
  test('undo never brings back a finger', () => {
    const b = createBench(rig(stairLight)); run(b, 0.2); b.send({ type: 'hold', id: 'button', down: true }); run(b, 0.3); b.send({ type: 'lift', id: 'base' }); b.send({ type: 'hold', id: 'button', down: false }); run(b, 0.2);
    b.send({ type: 'undo' }); expect(partOf(b.game, 'button')).toMatchObject({ down: false }); expect(b.game.board.placed.some(p => p.part.id === 'base')).toBe(true);
  });
  test('a button lifted while it is held lets go', () => { const b = createBench(rig(stairLight)); b.send({ type: 'hold', id: 'button', down: true }); b.send({ type: 'lift', id: 'button' }); run(b, 1); const p = stairLight.find(q => q.part.id === 'button')!; b.send({ type: 'place', part: { ...p.part, down: true } as Placed['part'], a: p.a, b: p.b }); expect(partOf(b.game, 'button')).toMatchObject({ down: false }); });
  test('letting go of everything, as when the page is hidden, ends any press', () => { const b = createBench(rig(stairLight)); run(b, 0.2); b.send({ type: 'hold', id: 'button', down: true }); run(b, 0.3); b.letGo(); expect(partOf(b.game, 'button')).toMatchObject({ down: false }); });
  test('leads stay on when the mat changes, and the paper goes on', () => {
    const b = createBench(rig(stairLight)); b.send({ type: 'measure', post: LEG6 }); b.send({ type: 'measure', post: '-' }); run(b, 1); b.tap('button'); run(b, 1); b.send({ type: 'lift', id: 'bulb' }); expect(b.game.leads).toEqual({ red: LEG6, black: '-' }); expect(b.paper.seconds).toBeCloseTo(2, 1);
    b.send({ type: 'measure', post: LEG3 }); expect(b.paper.seconds).toBe(0); // somewhere else, so a new line
  });
  test('there is one battery box: a second pack has to take the first one\'s place', () => { const b = createBench(rig(stairLight)), tired = { id: 'tired', name: 'Tired pack', kind: 'pack' as const, volts: 4.4 }; expect(b.send({ type: 'place', part: tired, a: '+', b: '-' }).say).toMatch(/One set of batteries/); b.send({ type: 'swap', id: 'pack', part: tired }); run(b, 0.1); expect(b.now!.volts('+', '-')).toBeCloseTo(4.4, 1); });
  test('a saved mat of the other kind is not put on this one', () => { const gadget = rig(stairLight), b = createBench(gadget, { changed: 1, fixed: false, on: false, placed: [{ part: { id: 'w', name: 'Wire', kind: 'wire' }, a: post(0, 0), b: post(1, 1) }], fuse: 'ok', aside: [], did: [], step: 'try' }); expect(b.game.board.placed).toEqual(stairLight); });
  test('every circuit opens again however it was left, with a finger on its button or its battery off, and every current can be read', () => {
    const legs = (g: Game) => g.board.placed.map(p => p.part.id);
    for (const laid of [...Object.values(circuits).filter(Array.isArray), ...Object.values(found)]) for (const left of ['hold', 'press'] as const) {
      const gadget = rig(laid), b = createBench(gadget), button = laid.find(p => p.part.kind === (left === 'hold' ? 'button' : 'pack'));
      if (!button) continue;
      run(b, 0.05); b.send(left === 'hold' ? { type: 'hold', id: button.part.id, down: true } : { type: 'press', id: button.part.id }); run(b, 0.05);
      const back = createBench(gadget, JSON.parse(JSON.stringify(pack(b.game, 1)))); run(back, 0.02); for (const id of legs(back.game)) { expect(back.now!.amps(id)).not.toBeNaN(); for (const r of back.flow) expect(r.amps(id)).not.toBeNaN(); }
    }
  });
  test('a saved mat opens as if its battery had just been switched on, and remembers nothing of the mat it was laid over', () => {
    const loose = stairLight.filter(p => !(p.part.kind === 'wire' && (p.a === post(2, 0) || p.a === post(3, 4)))).concat({ part: { id: 'door', name: 'Door switch', kind: 'door', open: true }, a: post(3, 4), b: '-' }); // the chip's minus leg is joined to nothing, so how it started matters
    const gadget = rig(stairLight), b = createBench(gadget, { ...pack(createBench(rig(loose)).game, 1), step: 'try' }), alone = imagine({ placed: loose, fuse: 'ok' }); run(b, 0.2); alone.go(0.2);
    for (const q of [post(2, 0), post(1, 2), LEG3]) expect(b.now!.volts(q, '-'), q).toBeCloseTo(alone.volts(q), 2);
  });
  test('Reset lays it out again with everything empty', () => { const b = createBench(rig(stairLight, { early: undefined })); run(b, 0.2); b.tap('button'); run(b, 5); b.send({ type: 'again' }); expect(b.now!.volts(LEG6, '-')).toBeLessThan(0.05); expect(b.game.board.placed).toEqual(stairLight); });
});

describe('telling the story', () => {
  test('a transistor that dies is told once, with what is left on the mat', () => {
    const b = createBench(rig(found.deskFan)); let told = 0; const send = b.send({ type: 'press', id: 'switch' }); expect(send.event).toBe('press'); run(b, 1); b.send({ type: 'press', id: 'switch' });
    for (let i = 0; i < 120; i++) { const was = b.game; b.tick(1 / 60); if (b.game !== was && b.game.happened.length) told++; }
    expect(told).toBe(1); expect(partOf(b.game, 'transistor')).toMatchObject({ fault: 'bridged', name: 'Dead transistor' }); expect(b.game.event).toBe('blown'); expect(b.game.did.has('transistor:overvolts')).toBe(true); expect(b.game.say).toMatch(/45 V/); expect(amps(b, 'motor')).toBeGreaterThan(0.13);
  });
  test('the game stays the same object while nothing happens, however long the motor runs', () => { const b = createBench(rig(deskFan)); b.send({ type: 'press', id: 'switch' }); run(b, 0.1); const { game } = b; run(b, 2); expect(b.game).toBe(game); });
  test('the fuse pops at the moment it would, and pressing it brings the mat back', () => {
    const b = createBench(rig(stairLight)); b.send({ type: 'place', part: { id: 'short', name: 'Wire', kind: 'wire' }, a: '+', b: '-' }); expect(b.game.board.fuse).toBe('ok'); run(b, 0.1); expect(b.game.board.fuse).toBe('popped'); expect(b.game.event).toBe('fuse'); expect(b.game.say).toMatch(/fuse popped/);
    b.send({ type: 'lift', id: 'short' }); b.send({ type: 'reset-fuse' }); run(b, 0.2); expect(b.game.board.fuse).toBe('ok'); expect(b.now!.volts('+', '-')).toBeCloseTo(6, 1);
  });
  test('while the clock is paused, taking a part off still shows at once what that stops', () => {
    const b = createBench(rig(deskFan)); b.send({ type: 'press', id: 'switch' }); run(b, 1); b.paused = true; b.tick(1 / 60); expect(b.flow).toHaveLength(1); expect(b.flow[0]!.amps('pack')).toBeGreaterThan(0.05);
    const at = b.seconds; b.send({ type: 'lift', id: 'base' }); b.send({ type: 'lift', id: 'diode' }); b.send({ type: 'lift', id: 'motor' }); b.tick(1 / 60); expect(b.flow[0]!.amps('pack')).toBeCloseTo(0, 6); expect(b.seconds).toBe(at);
  });
  test('a watched line is told, and a chip that flips is only told to a story that asked', () => {
    const watch = () => [{ id: 'three', post: LEG6, from: '-', volts: 3 }], b = createBench(rig(stairLight, { watch })); run(b, 0.2); b.tap('button'); run(b, 9); expect([...b.game.did].filter(d => d.startsWith('three'))).toEqual(['three:rose']); expect([...b.game.did].some(d => d.startsWith('chip'))).toBe(false);
    const c = createBench(rig(stairLight, { hears: h => h.id === 'chip' })); run(c, 0.2); c.tap('button'); run(c, 12); expect(c.game.did.has('chip:low')).toBe(true);
  });
  test('opened again, it is as if the battery had just been switched on, with nothing held down', () => {
    const gadget = rig(stairLight), b = createBench(gadget); run(b, 0.2); b.send({ type: 'hold', id: 'button', down: true }); run(b, 5); b.send({ type: 'press', id: 'pack' }); b.send({ type: 'press', id: 'pack' });
    const back = createBench(gadget, JSON.parse(JSON.stringify(pack(b.game, 1)))); expect(back.seconds).toBe(0); run(back, 0.5); expect(back.now!.volts(LEG6, '-')).toBeLessThan(0.05); expect(partOf(back.game, 'button')).toMatchObject({ down: false });
  });
});

describe('the meter', () => {
  const leads = (b: Bench, red: string, black: string) => { b.send({ type: 'measure', post: red }); b.send({ type: 'measure', post: black }); };
  test('a steady voltage reads as it is, and pulses too fast to follow read as their average, and say so', () => {
    const b = createBench(rig(but(handMixer, 'dial', { ohms: 10_000 }))); leads(b, '+', '-'); run(b, 0.6); expect(b.meter()).toMatchObject({ unit: 'V', average: false });
    leads(b, LEG3, '-'); run(b, 1.5); const { text, average } = b.meter(); expect(average).toBe(true); expect(Math.abs(Number(text) - 4.4 * 0.363)).toBeLessThan(0.15);
    b.speed = 0.001; run(b, 1); expect(b.meter().average).toBe(false); // slow enough to follow now
  });
  test('an average never outlives the pulses it came from', () => { const b = createBench(rig(handMixer)); leads(b, LEG3, '-'); run(b, 1); expect(b.meter().average).toBe(true); b.send({ type: 'press', id: 'pack' }); expect(b.meter()).toMatchObject({ text: '0.0', average: false }); });
  test('it reads the current in a wire, as it is now', () => { const b = createBench(rig(stairLight)); run(b, 0.2); const w = stairLight.find(p => p.part.kind === 'wire' && p.b === '-' && p.a === post(2, 4))!.part.id; b.send({ type: 'current', id: w }); run(b, 0.5); expect(b.meter()).toMatchObject({ text: '0', unit: 'mA' }); b.tap('button'); run(b, 1); expect(Number(b.meter().text)).toBeGreaterThan(95); });
  test('with no path between the leads it reads nothing, whatever the simulator thinks', () => { const b = createBench(rig([...stairLight])); leads(b, post(0, 3), post(3, 0)); run(b, 0.3); expect(b.meter()).toMatchObject({ text: '0.0', unit: 'V' }); });
});

describe('trials', () => {
  const tried = (start: Placed[], more = {}) => rig(start, { trials: () => ({ mended: function* (mat) { const s = (yield* goesOut(mat)) as number | null; return s !== null && s > 5 && s < 60; }, lasts: goesOut }), early: undefined, ...more });
  test('they answer without touching the mat, and the story moves on', () => {
    const b = createBench(tried(stairLight)), { board } = b.game; expect(b.game.found).toEqual({}); b.tick(0); expect(b.game.found.lasts).toBeCloseTo(10.99, 1); expect(b.game.board).toBe(board); expect(b.seconds).toBe(0); expect(stepOf(b.game).id).toBe('works'); expect(b.game.event).toBe('lit');
    const leaky = createBench(tried(found.stairLight)); leaky.tick(0); expect(leaky.game.found).toEqual({ mended: false, lasts: null }); expect(stepOf(leaky.game).id).toBe('try');
  });
  test('done in slices, they come out the same', () => { const b = createBench(tried(found.stairLight)), c = createBench(tried(stairLight)); let slices = 0; while (!('lasts' in c.game.found) && slices < 5000) { c.tick(0, () => true); slices++; } expect(slices).toBeGreaterThan(3); b.tick(0); const whole = createBench(tried(stairLight)); whole.tick(0); expect(c.game.found).toEqual(whole.game.found); });
  test('an answer for a mat that has since changed is dropped, and one that is known already comes back at once', () => {
    const b = createBench(tried(found.stairLight)); b.tick(0, () => true); b.send({ type: 'swap', id: 'capacitor', part: { id: 'new', name: '100 \u00b5F capacitor', kind: 'capacitor', farads: 1e-4 } }); expect(b.game.found).toEqual({}); b.tick(0); expect(b.game.found.mended).toBe(true);
    b.send({ type: 'undo' }); b.tick(0, () => true); b.tick(0); expect(b.game.found.mended).toBe(false); b.send({ type: 'swap', id: 'capacitor', part: { id: 'new', name: '100 \u00b5F capacitor', kind: 'capacitor', farads: 1e-4 } }); let asked = 0; b.tick(0, () => ++asked > 0); expect(b.game.found.mended).toBe(true);
  });
  test('pressing a button forgets nothing', () => { const b = createBench(tried(stairLight)); b.tick(0); const { found: was } = b.game; b.tap('button'); run(b, 0.3); expect(b.game.found).toEqual(was); });
  test('a mat that can\'t be worked out gives no answer, even to a trial that waits for something to happen', () => {
    let turns = 0;
    const never: Trial = function* (mat) { for (let past = 0; past < 60;) { if (++turns > 1000) throw new Error('it would go round for ever'); yield* mat.wait(1, passed => { past += passed; }); } return true; };
    const b = createBench(rig(stairLight.map(p => (p.part.kind === 'pack' ? { ...p, part: { ...p.part, volts: NaN } } : p)), { trials: () => ({ mended: never }) }));
    for (let i = 0; i < 5; i++) b.tick(1 / 60); expect(b.game.found).toEqual({}); expect(turns).toBeLessThan(10);
  });
  test('a card gets eight at most', () => { let ran = 0; const b = createBench(rig(stairLight, { trials: () => Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`t${i}`, function* () { ran++; return i; }])) })); b.tick(0); expect(ran).toBe(8); expect(Object.keys(b.game.found)).toHaveLength(8); });
});
