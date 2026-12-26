import { describe, expect, test } from 'vitest';
import { isFixed } from '../game/game';
import { MINUS, post } from '../mat/board';
import { fridgeAlarm } from './fridge';
import { open } from './playing';

const A = post(2, 1), B = post(2, 2), sounds = (p: ReturnType<typeof open>) => p.amps('buzzer') > 0.015;
/** Warms it to here half a degree at a time, and counts how often it begins to sound. */
const warm = (p: ReturnType<typeof open>, from: number, to: number, each = 1) => { let on = sounds(p), times = 0; for (let level = from; level <= to; level += 0.5) { p.sense(level); for (let t = 0; t < each; t += 1 / 60) { p.wait(1 / 60); if (sounds(p) !== on) { on = !on; times += +on; } } } return times; };

test('the fault causes the complaint, and the repair cures it', () => { const p = open(fridgeAlarm); expect(warm(p, 6, 10, 3)).toBeGreaterThanOrEqual(3); expect(isFixed(p.g)).toBe(false); const q = open(fridgeAlarm); q.swap('back', 'r220000'); expect(isFixed(q.g)).toBe(true); expect(warm(q, 6, 11, 3)).toBe(1); expect(sounds(q)).toBe(true); });
describe('on their own', () => {
  test('what they find out is written down, with how warm it was', () => {
    const p = open(fridgeAlarm); p.measure(B, MINUS); expect(p.notes).toEqual(['With the alarm quiet, the line at B read 2.99 V.']); p.sense(8.4).wait(12); expect(p.notes).toContain('At about 8.4 \u00b0C, it kept on starting and stopping.'); p.sense(12).wait(0.3).measure(B, MINUS); expect(p.notes).toContain('While it sounded, the line at B read 3.00 V.'); expect(p.g.did.has('found')).toBe(true); const was = p.notes; p.reload(); expect(p.notes).toEqual(was);
  });
  test('both pens at once show it as well', () => { const p = open(fridgeAlarm); p.measure(A, MINUS).blue(B); p.sense(8.4).wait(8); expect(p.notes.join()).toMatch(/wobbled back and forth/); expect(p.g.did.has('found')).toBe(true); const sheet = p.bench.paper.sheet(16, false); expect(Math.max(...sheet.marks.map(m => m.high)) - Math.min(...p.bench.second.sheet(16, false).marks.map(m => m.low))).toBeLessThan(0.5); });
  test('nothing is said of chattering that was not seen at one place on the slider', () => { const p = open(fridgeAlarm); for (const level of [12, 4, 12, 4, 12, 4, 12]) p.sense(level).wait(0.3); expect(p.notes.join()).not.toMatch(/kept on/); });
  test('three hints, before it is found and after', () => { const p = open(fridgeAlarm); expect([p.stuck(), p.stuck(), p.stuck()]).toEqual(p.hints); expect(p.hints[1]).toMatch(/blue lead from the tray on B/); expect(p.hints[2]).toMatch(/220,000 ohms\.$/); p.measure(B, MINUS); p.sense(12).wait(0.3).measure(B, MINUS); expect(p.hints[0]).toMatch(/How far does the line move/); expect(p.hints[2]).toBe('Tap 220,000 ohms, then tap the old one.'); });
  test('others that will not do are told why, and one that will is taken', () => {
    const p = open(fridgeAlarm); p.swap('back', 'r22000'); expect(p.step).toBe('open'); expect(p.hints[1]).toMatch(/kept quiet until the fridge was at 1[56]\.\d/); const q = open(fridgeAlarm); q.swap('back', 'r2200000'); expect(q.hints[1]).toMatch(/started, stopped and started again/); expect(q.hints[2]).toMatch(/220,000/); const r = open(fridgeAlarm); r.swap('back', 'r100000'); expect(isFixed(r.g)).toBe(true); expect(r.step).toBe('early'); r.choose('Carry on'); expect(r.body).toMatch(/hysteresis/);
  });
});
test('walked through, every step is there', () => {
  const p = open(fridgeAlarm).walk(), steps = [p.step], next = () => steps.push(p.step); expect(p.body).toMatch(/warm it to a little over 8 degrees/); p.sense(8.4); expect(p.body).toMatch(/warm enough now/); p.wait(9); next(); p.measure(A, MINUS).blue(B).wait(6); next(); p.choose('A steadier sensor'); expect(p.say).toMatch(/Not that/); p.choose('A line that moves further'); next(); expect(p.hints[1]).toBe('Tap 220,000 ohms, then tap the old one.'); p.swap('back', 'r220000'); next(); expect(steps).toEqual(['try', 'pens', 'blame', 'mend', 'works']);
});
test('what if it was 22,000 ohms: it waits too long', () => {
  const p = open(fridgeAlarm); p.measure(B, MINUS).sense(12).wait(0.3).measure(B, MINUS).swap('back', 'r220000'); p.choose('What if that resistor was smaller still?').choose('It sounds much later'); expect(p.step).toBe('swap'); const back = p.g.board.placed.find(x => x.part.kind === 'resistor' && x.a === post(0, 2) && x.b === post(0, 3))!.part.id; p.swap(back, 'r22000').sense(4).wait(0.3); expect(sounds(p)).toBe(false); p.sense(12).wait(1); expect(sounds(p)).toBe(false); expect(p.step).toBe('swap'); p.sense(17).wait(1); expect(p.title).toBe('It waits too long. You called it.');
  p.choose('Put the other one back'); expect(p.step).toBe('end'); expect(isFixed(p.g)).toBe(true); expect(p.body).toMatch(/for its maker to say/);
});
test('warmed all at once with the usual resistor in, nothing is said of the other one', () => { const p = open(fridgeAlarm); p.swap('back', 'r220000').choose('Carry on').choose('What if that resistor was smaller still?').choose('It chatters again'); expect(p.body).toMatch(/^Swap the 22,000 ohm resistor in/); p.sense(20).wait(1); expect(sounds(p)).toBe(true); expect(p.step).toBe('swap'); });
test('nothing here says what temperature is safe for food', () => { const all = JSON.stringify(fridgeAlarm.steps.map(s => [s.title, s.body, s.choices])); expect(all).not.toMatch(/safe/i); });
