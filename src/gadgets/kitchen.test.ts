// What a fresh pair of eyes found in the kitchen: things said of a mat that no story had in mind.
import { describe, expect, test } from 'vitest';
import type { Gadget } from '../game/game';
import { MINUS, PLUS, post, type Placed } from '../mat/board';
import { but, cookerFan as pulsed, plainFan } from '../mat/circuits';
import { cookerFan } from './cooker';
import { deskFan } from './deskfan';
import { fridgeAlarm } from './fridge';
import { asOurs, gaugeSays } from './gauge';
import { handMixer } from './mixer';
import { open } from './playing';
import { kitchenScale } from './scale';

type Player = ReturnType<typeof open>;
const from = (gadget: Gadget, start: Placed[]) => open({ ...gadget, start }), without = (start: Placed[], ...ids: string[]) => start.filter(p => !ids.includes(p.part.id));
const turned = (start: Placed[], id: string) => start.map(p => (p.part.id === id ? { ...p, a: p.b, b: p.a } : p)), now = (p: Player, kind: string) => p.g.board.placed.find(x => x.part.kind === kind)!.part;
const all = (p: Player) => [p.card, ...p.hints].join(' ');

describe('a transistor that died is said to have died of what killed it', () => {
  const kicked = (p: Player) => { expect(now(p, 'transistor').fault).toBe('bridged'); expect(p.card).toMatch(/The transistor has died, stuck on/); expect(p.card).toMatch(/past 45 V/); expect(p.card).not.toMatch(/too hot/); p.reload(); expect(p.card).toMatch(/past 45 V/); expect(p.card).not.toMatch(/too hot/); };
  test('on the cooker fan, with no diode beside the motor', () => { const p = from(cookerFan, without(pulsed, 'diode', 'wire-10')); p.wait(1); kicked(p); });
  test('on the mixer, with its diode lifted off', () => { const p = open(handMixer); p.lift('diode').swap('capacitor', 'c0_22').wait(1); expect(now(p, 'transistor').fault).toBe('bridged'); expect(all(p)).not.toMatch(/too hot/); expect(all(p)).toMatch(/past 45 V/); });
  test("in the desk fan's what-if, with the diode off before the motor", () => {
    const p = open(deskFan); p.lift('diode').test('diode').put('diode', post(0, 3), PLUS).swap('transistor', 'transistor'); p.choose("What if a bulb took the motor's place?").choose('To 12 V'); p.lift(now(p, 'diode').id); p.press('switch').wait(2); p.press('switch').wait(0.2); kicked(p);
  });
  test('and one that got too hot still says so', () => { const p = from(cookerFan, turned(plainFan, 'diode')); p.sense(80).wait(1).do({ type: 'turn', id: 'diode' }, { type: 'reset-fuse' }).wait(0.3); expect(p.title).toBe('The transistor has died, stuck on'); expect(p.body).toMatch(/too hot/); expect(p.body).not.toMatch(/45 V/); });
});

describe('a fuse that would only pop again', () => {
  const said = (p: Player) => { expect(p.g.board.fuse).toBe('popped'); expect(p.title).toBe('The fuse has popped'); expect(p.body).toMatch(/straight through the .*diode.* and the .*transistor/i); expect(p.body).toMatch(/Turn the diode round/); expect(p.hints.at(-1)).toMatch(/Turn round.*Press the fuse/); };
  test('names the diode that is in backwards, on the desk fan', () => { const p = open(deskFan); p.lift('diode').test('diode').put('diode', PLUS, post(0, 3)).swap('transistor', 'transistor').press('switch').wait(1); said(p); p.do({ type: 'turn', id: now(p, 'diode').id }, { type: 'reset-fuse' }).wait(0.5); expect(p.g.board.fuse).toBe('ok'); });
  test('and on the cooker fan, walked through or not', () => { const p = from(cookerFan, turned(pulsed, 'diode')); p.wait(1); said(p); p.walk(); said(p); p.do({ type: 'turn', id: 'diode' }, { type: 'reset-fuse' }).wait(0.5); expect(p.g.board.fuse).toBe('ok'); expect(p.title).toMatch(/transistor/i); });
  test('says so at the moment that it pops as well', () => { const p = from(cookerFan, turned(pulsed, 'diode')); p.wait(1); expect(p.say).toMatch(/straight round with nothing to slow it down/); expect(p.say).not.toMatch(/Take some away/); });
  test('and says nothing of the kind once the way is gone', () => { const p = open(deskFan); p.put('wire', PLUS, MINUS).wait(0.1); expect(p.g.board.fuse).toBe('popped'); p.lift(p.g.board.placed.at(-1)!.part.id); expect(p.body).toBe('Nothing can work until you press it.'); });
});

test('the scale says how many times bigger as the meter does, and gives the right reason', () => {
  const p = open(kitchenScale); p.lift('gain').test('gain'); expect(all(p)).not.toMatch(/350/); const hint = p.hints[1]!; p.put('r1800', post(2, 1), post(3, 1)).sense(5).wait(0.5); const n = p.bench.now!, went = n.volts(post(2, 2), post(3, 1)), came = n.volts(post(3, 0), post(3, 1)); expect(came / went).toBeGreaterThan(530); expect(came / went).toBeLessThan(570); expect(went * 1000).toBeLessThan(4);
  expect(p.step).toBe('works'); expect(p.body).toMatch(/by the same amount every time/); expect(p.body).not.toMatch(/460/); expect(hint).toMatch(/gives a little less/);
  const light = open(kitchenScale); light.swap('gain', 'r2200'); expect(light.hints[0]).toMatch(/gives a little less/); expect(all(light)).not.toMatch(/350/);
});

describe('watching a new transistor on the desk fan', () => {
  test('one that is turned round is noticed, and so is a new diode in backwards', () => {
    const p = open(deskFan).walk(); p.press('switch').press('switch').swap('transistor', 'transistor'); expect(p.step).toBe('again'); p.do({ type: 'turn', id: now(p, 'transistor').id }); expect(p.title).toMatch(/transistor is the other way round/); p.do({ type: 'turn', id: now(p, 'transistor').id }); expect(p.title).toBe('Put a new one in, and watch');
    p.swap('diode', 'diode').do({ type: 'turn', id: now(p, 'diode').id }); expect(all(p)).toMatch(/diode is the other way round/);
  });
  test('"it worked until the switch went off" is only said of the one that did', () => {
    const p = open(deskFan).walk(); p.press('switch').press('switch').swap('transistor', 'transistor').press('switch').wait(1.2); p.press('switch').wait(0.2); expect(p.body).toMatch(/It worked until the switch went off/);
    p.swap('diode', 'diode').do({ type: 'turn', id: now(p, 'diode').id }); p.swap(now(p, 'transistor').id, 'transistor').press('switch').wait(1); expect(now(p, 'transistor').fault).toBe('bridged'); p.lift(now(p, 'diode').id).do({ type: 'reset-fuse' }).wait(0.1); expect(p.g.board.fuse).toBe('ok'); expect(p.card).not.toMatch(/until the switch went off/);
  });
});

test('the mixer asks what should join leg 2 to the minus rail once nothing does', () => {
  const p = open(handMixer); p.lift('capacitor').test('capacitor'); expect(p.hints[0]).toBe('What should join leg 2 to the minus rail?'); expect(p.hints[1]).toMatch(/^A small capacitor should\./); p.do({ type: 'undo' }); expect(p.hints[0]).toBe('What joins leg 2 to the minus rail?'); expect(p.hints[1]).toMatch(/^The small capacitor does\./);
});

describe('when something gives out in the trial of a cooker fan', () => {
  test("the coil is blamed for a kick, and not for a transistor that got too hot", () => {
    const kick = from(cookerFan, without(pulsed, 'diode', 'wire-10')); kick.bench.paused = true; kick.think(); expect(kick.title).toBe('Something gives out'); expect(kick.body).toMatch(/past 45 V/); expect(kick.hints[1]).toMatch(/A diode beside the motor/);
    const two = from(cookerFan, [...but(without(plainFan, 'diode'), 'warm-lower', { ohms: 1000, name: '1000 ohm resistor' }), { part: { id: 'motor-2', name: 'Motor', kind: 'motor', ohms: 6, size: 'big' }, a: PLUS, b: post(0, 3) }, { part: { id: 'w-2', name: 'Wire', kind: 'wire' }, a: post(0, 3), b: post(0, 4) }]);
    two.bench.paused = true; two.think(); if (two.title === 'Something gives out') { expect(two.body).toMatch(/too hot/); expect(all(two)).not.toMatch(/diode/); } else expect(two.title).toBe('The transistor cooks');
  });
});

test('whoever finishes one of these is told that the real ones run on mains', () => {
  for (const gadget of [deskFan, handMixer, fridgeAlarm]) expect(String(gadget.steps.find(s => s.id === 'end')!.body)).toMatch(/plugs into the wall/);
});

describe('what a trial sets for itself is no new question', () => {
  test.each([['the hob', cookerFan, pulsed, 45], ['the fridge', fridgeAlarm, fridgeAlarm.start, 12], ['the pan', kitchenScale, kitchenScale.start, 3]] as const)('%s', (_, gadget, start, level) => { const p = from(gadget, [...start]); p.bench.paused = true; p.think(); const was = p.g.found.mended; expect(was).toBeDefined(); p.bench.send({ type: 'sense', id: p.g.board.placed.find(x => x.part.kind === 'sensor')!.part.id, level }); expect(p.g.found.mended).toBe(was); });
  test("the mixer's dial, and the fan's switch", () => { const p = open(handMixer); const was = p.g.found.mended; p.bench.send({ type: 'set', id: 'dial', ohms: 100 }); expect(p.g.found.mended).toBe(was); const q = open(deskFan), it = q.g.found.mended; q.bench.send({ type: 'press', id: 'switch' }); expect(q.g.found.mended).toBe(it); });
  test('but another part is', () => { const p = open(kitchenScale), was = p.g.found.mended; p.swap('gain', 'r2200'); expect(p.g.found.mended).not.toBe(was); });
});

test("the scale's what-if asks for a good resistor if there isn't one", () => {
  const p = open(kitchenScale); p.lift('gain').test('gain').put('r1800', post(2, 1), post(3, 1)).choose("What if the chip's answer never came back to it?").choose('It stays at empty'); p.lift('feedback'); expect(p.body).toMatch(/Nothing brings its answer back/); p.lift(p.g.board.placed.find(x => x.part.kind === 'resistor' && x.part.ohms === 1800)!.part.id);
  expect(all(p)).not.toMatch(/Lift off the 1,000,000|Tap the 1,000,000/); expect(p.hints.at(-1)).toMatch(/1800 ohms/);
});

test('the fridge only writes down a wobble that its paper has shown', () => {
  const p = open(fridgeAlarm); p.sense(8.4); const beeps = () => Number([...p.g.did].map(f => /^beeps:[\d.]+:(\d+)$/.exec(f)?.[1]).find(Boolean) ?? 0); for (let i = 0; i < 2000 && beeps() < 1; i++) p.wait(1 / 60); p.measure(post(2, 1), MINUS).blue(post(2, 2));
  for (let i = 0; i < 2000 && beeps() < 2; i++) p.wait(1 / 60); expect(p.notes.join()).not.toMatch(/back and forth/); for (let i = 0; i < 2000 && beeps() < 3; i++) p.wait(1 / 60); expect(p.notes.join()).toMatch(/back and forth/);
});

test("a cooker fan's hints don't speak of parts that aren't there", () => {
  const motor = pulsed.filter(p => ['pack', 'chip', 'wire-1', 'wire-2', 'wire-3', 'motor'].includes(p.part.id)), p = from(cookerFan, motor); p.bench.paused = true; p.think(); expect(p.title).toBe("It doesn't turn yet"); expect(p.hints.join(' ')).not.toMatch(/own transistor|Warm the sensor/); expect(p.hints[0]).toMatch(/chip/);
  const no = from(cookerFan, without(pulsed, 'sensor', 'base')); no.bench.paused = true; no.think(); expect(no.title).toBe("It doesn't turn yet"); expect(no.hints.join(' ')).not.toMatch(/Warm the sensor/);
});

test('a fridge that is too warm is not asked to be warmed', () => { const p = open(fridgeAlarm).walk(); p.sense(15); expect(p.step).toBe('try'); expect(all(p)).not.toMatch(/warm it to/); expect(p.body).toMatch(/set it to a little over 8 degrees/); });

describe('every wrong resistor in the tray is told what the trial saw of it, and which way to go', () => {
  const WRONG = [[fridgeAlarm, 'back', 'r10000', /kept quiet all the way to 20 °C/, /bigger/i, '220,000'], [fridgeAlarm, 'back', 'r22000', /kept quiet until the fridge was at 16\.\d/, /bigger/i, '220,000'], [fridgeAlarm, 'back', 'r2200000', /started, stopped and started again/, /smaller/i, '220,000'],
    [kitchenScale, 'gain', 'r1000000', /5 kg made 0\.01 V/, /smaller this resistor is, the more/, '1800'], [kitchenScale, 'gain', 'r22000', /5 kg made 0\.20 V/, /smaller this resistor is, the more/, '1800'], [kitchenScale, 'gain', 'r2200', /5 kg made 1\.75 V/, /smaller this resistor is, the more/, '1800'], [kitchenScale, 'gain', 'r220', /5 kg made 2\.23 V/, /bigger this resistor is, the less/, '1800']] as const;
  test.each(WRONG.map(w => [`${w[2].slice(1)} ohms on the ${w[0].name}`, ...w] as const))('%s', (_, gadget, old, spare, saw, way, right) => {
    const p = open(gadget); p.swap(old, spare); const told = () => { const all = [p.title, p.body, ...p.hints].join(' '); expect(all).toMatch(saw); expect(all).toMatch(way); expect(all).not.toMatch(/Not yet|Press Reset/); };
    told(); const alike = p.g.board.placed.filter(x => x.part.name === p.make(spare).name).length; expect(p.hints.at(-1)).toMatch(new RegExp(`^Tap ${right} ohms, then tap the .+ ohm resistor${alike > 1 ? ' from .+ to .+' : ''}\\.`)); p.walk(); told();
  });
  test('and with none in at all, nothing is said of a trial', () => { for (const [gadget, old] of [[fridgeAlarm, 'back'], [kitchenScale, 'gain']] as const) { const p = open(gadget).walk(); p.lift(old); expect(all(p)).not.toMatch(/imagined copy,? (?:it|5 kg)/); } });
});

describe("the scale's what-if, with nothing coming back", () => {
  const bare = () => { const p = open(kitchenScale); p.lift('gain').test('gain').put('r1800', post(2, 1), post(3, 1)).choose("What if the chip's answer never came back to it?").choose('It stays at empty'); return p.lift('feedback'); };
  const says = (p: Player) => p.bench.now!.volts(post(3, 0), post(3, 1)), isFull = (p: Player) => gaugeSays(asOurs(says(p), 2)) === 'full';
  test('any light load that slams the needle counts, though the slider still says 0.4', () => { const p = bare(); p.sense(0.44).wait(0.6); expect(says(p)).toBeGreaterThan(1.95); expect(p.step).toBe('answer'); expect(p.title).toBe('Straight to full'); });
  test('one that leaves it short of full does not, and nor does a heavy one', () => { const p = bare(); p.sense(0.4).wait(0.6); expect(p.step).toBe('swap'); expect(isFull(p)).toBe(false); expect(p.body).toMatch(/only 0\.4 kg on the pan.*Make it half a kilogram/); p.sense(0).wait(0.6); expect(p.step).toBe('swap'); const q = bare(); q.sense(3).wait(0.6); expect(q.step).toBe('swap'); expect(q.body).toMatch(/more flour than this needs/); });
  test('coming down from a heavy load, the needle has to stay at full', () => { const p = bare(); p.sense(5).wait(0.6); p.sense(0.3); expect(p.step).toBe('swap'); p.wait(0.6); expect(p.step).toBe('swap'); const q = bare(); q.sense(5).wait(0.6).sense(0.6); q.wait(0.3); expect(q.step).toBe('answer'); });
  test('it counts from just where the gauge begins to say full', () => { for (const [kg, full] of [[0.42, false], [0.43, true]] as const) { const p = bare(); p.sense(kg).wait(1); expect(isFull(p), String(kg)).toBe(full); expect(p.step).toBe(full ? 'answer' : 'swap'); } });
  test('and the answer is true of it: more flour changes nothing, and less can still be seen', () => {
    const p = bare(); p.sense(0.44).wait(0.6); expect(p.body).toMatch(/thousands of times bigger/); expect(p.body).toMatch(/more of it changes nothing/); expect(p.body).not.toMatch(/doesn't measure/); const n = p.bench.now!, times = n.volts(post(3, 0), post(3, 1)) / n.volts(post(2, 2), post(3, 1)); expect(times).toBeGreaterThan(2000);
    const at = (kg: number) => { p.sense(kg).wait(0.6); return says(p); }; expect(Math.abs(at(3) - at(1))).toBeLessThan(0.01); expect(at(0.2)).toBeLessThan(1);
  });
});
