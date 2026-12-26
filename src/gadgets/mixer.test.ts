import { describe, expect, test } from 'vitest';
import { isFixed } from '../game/game';
import { MINUS, post } from '../mat/board';
import { handMixer } from './mixer';
import { open } from './playing';

const A = post(2, 2), B = post(2, 1), turns = (p: ReturnType<typeof open>) => (p.bench.now!.speed!('motor') * 60) / (2 * Math.PI), fit = (p: ReturnType<typeof open>, spare = 'c0_22') => p.swap('capacitor', spare);

test('the fault causes the complaint, and the repair cures it', () => {
  const p = open(handMixer); for (const ohms of [0, 50_000]) { p.turn(ohms).wait(1.2); expect(turns(p)).toBeGreaterThan(1950); } expect(isFixed(p.g)).toBe(false); fit(p).wait(1.2); expect(isFixed(p.g)).toBe(true); expect(Math.abs(turns(p) - 600)).toBeLessThan(40); p.turn(0).wait(1.2); expect(turns(p)).toBeGreaterThan(1900);
});
describe('on their own', () => {
  test('what they find out is written down', () => {
    const p = open(handMixer).wait(1); expect(p.step).toBe('open'); p.turn(0).turn(50_000); expect(p.notes).toEqual(['At both ends of the dial, the motor went flat out.']); p.measure(A, MINUS); expect(p.notes.at(-1)).toMatch(/^Leg 3 read 4\.4\d V, and it held still\.$/); p.blue(B); expect(p.notes.at(-1)).toBe('Leg 2 read 0.00 V. The chip goes whenever that one is low.'); expect(p.g.did.has('found')).toBe(true);
    p.lift('capacitor').test('capacitor'); expect(p.say).toMatch(/shorted inside/); expect(p.notes.at(-1)).toMatch(/straight through, like a wire/); expect(p.notes).toHaveLength(4); p.reload(); expect(p.notes).toHaveLength(4);
  });
  test('three hints, before it is found and after, and with the old one off', () => {
    const p = open(handMixer); expect([p.stuck(), p.stuck(), p.stuck()]).toEqual(p.hints); expect(p.hints[1]).toMatch(/Leg 3, at A/); expect(p.hints[2]).toMatch(/Lift off the small capacitor/); expect(p.offer).toBe('Walk me through the rest'); p.lift('capacitor'); expect(p.hints[2]).toMatch(/^With the old capacitor in, leg 2 never got a push\. Test it/); p.test('capacitor'); expect(p.hints[2]).toBe('Tap 0.22 \u00b5F, then tap row 4, column 2, then the minus rail. Rows count down from the top.');
  });
  test('a dial that has been turned is not something that has changed', () => { const p = open(handMixer).turn(3000); expect(p.hints[1]).toMatch(/Leg 3, at A/); p.walk(); expect(p.title).toBe('The dial does nothing'); });
  test('a smaller capacitor does the job as well, and mending it by guessing is told apart', () => { const p = open(handMixer); fit(p, 'c0_1'); expect(isFixed(p.g)).toBe(true); expect(p.step).toBe('early'); p.choose('Carry on'); expect(p.body).toMatch(/PWM/); });
});
test('walked through, every step is there', () => {
  const p = open(handMixer).wait(1).walk(), steps = [p.step], next = () => steps.push(p.step); p.turn(0).turn(50_000); next(); p.measure(A, MINUS); next(); p.measure(B, MINUS); next(); for (const [label, why] of [['The dial', /Not the dial/], ['The transistor', /Not the transistor/]] as const) { p.choose(label); expect(p.say).toMatch(why); } p.choose('The small capacitor'); next(); p.lift('capacitor').test('capacitor'); next(); p.put('c0_22', post(3, 1), MINUS); next();
  expect(steps).toEqual(['try', 'out', 'low', 'blame', 'test', 'mend', 'works']); expect(p.body).toMatch(/PWM/); p.walk(false); expect(p.step).toBe('works');
});
test('what if a resistor slowed it down instead: it takes half as much again from the battery', () => {
  const p = open(handMixer); p.lift('capacitor').test('capacitor').put('c0_22', post(3, 1), MINUS); p.choose('What if a resistor slowed it down instead?').choose('The pulses do'); expect(p.step).toBe('swap'); expect(p.body).toMatch(/Have the mat laid out/); p.choose('Do it for me'); p.think(); expect(p.step).toBe('answer'); expect(p.title).toBe('The resistor takes more'); const [, turn, mA] = /motor turn (\d+) times a minute, and the battery gave (\d+) mA/.exec(p.body)!; expect(Math.abs(Number(turn) - 1180)).toBeLessThan(40); expect(Math.abs(Number(mA) - 66)).toBeLessThan(3);
  p.wait(1.5); expect(Math.abs(turns(p) - Number(turn))).toBeLessThan(20); p.reload(); expect(p.body).toMatch(/\d+ mA\. With pulses/); p.choose('Put it back'); expect(p.step).toBe('end'); expect(isFixed(p.g)).toBe(true); expect(p.body).toMatch(/dry out, or leak/);
});
test('its paper shows the two levels the chip waits for, on the leg that waits', () => { const p = open(handMixer); fit(p); p.measure(B, MINUS); expect(handMixer.dotted!(p.g).map(l => l.volts.toFixed(0))).toEqual(['4', '2']); });
