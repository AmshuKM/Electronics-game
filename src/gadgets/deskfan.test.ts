import { describe, expect, test } from 'vitest';
import { isFixed } from '../game/game';
import { MINUS, PLUS, post } from '../mat/board';
import { deskFan } from './deskfan';
import { open } from './playing';

const A = post(2, 2), B = post(3, 2);
type Player = ReturnType<typeof open>;
const fit = (p: Player, id = 'transistor') => p.swap(id, 'transistor'), stopped = (p: Player) => p.wait(3).bench.now!.speed!('motor');
const kill = (p: Player) => { p.press('switch'); p.wait(1); return p.slowly(1, () => p.press('switch')); }, now = (p: Player, kind: string) => p.g.board.placed.find(x => x.part.kind === kind)!.part;

test('the fault causes the complaint, and the repair cures it', () => {
  const p = open(deskFan); p.wait(1); expect(p.amps('motor')).toBeGreaterThan(0.13); expect(isFixed(p.g)).toBe(false); fit(p); p.wait(3); expect(p.amps('motor')).toBeLessThan(1e-6); p.press('switch').wait(1); expect(p.amps('motor')).toBeGreaterThan(0.13); p.press('switch').wait(0.2); expect(now(p, 'transistor').fault).toBe('bridged'); expect(p.amps('motor')).toBeGreaterThan(0.1);
  p.swap('diode', 'diode'); expect(isFixed(p.g)).toBe(false); fit(p, now(p, 'transistor').id); expect(isFixed(p.g)).toBe(true); for (let i = 0; i < 3; i++) { p.press('switch').wait(1); expect(p.amps('motor')).toBeGreaterThan(0.13); p.press('switch'); expect(stopped(p)).toBeLessThan(1); } expect(now(p, 'transistor').fault).toBeUndefined();
});
describe('on their own, with only the note', () => {
  test('it opens with the note, no steps, and nothing written down', () => { const p = open(deskFan); expect(p.step).toBe('open'); expect(p.title).toBe("It won't stay off"); expect(p.body).toMatch(/That's all the note says/); expect(p.notes).toEqual([]); expect(p.offer).toBe(''); });
  test('what they find out is written down, in the past tense, and stays there', () => {
    const p = open(deskFan); p.wait(1).press('switch').press('switch'); expect(p.notes).toEqual(['With the switch off, the fan went on turning.']); p.measure(A, MINUS); expect(p.notes.at(-1)).toBe('With the switch off, there were 0.00 V across the transistor.'); expect(p.say).toMatch(/There was no push across the transistor/);
    p.lift('transistor').test('transistor'); expect(p.notes.at(-1)).toBe('The old transistor was stuck on.'); p.put('transistor', B, A).measure(A, MINUS); kill(p); expect(p.say).toBe("The transistor died just as the motor was cut off, and now it's stuck on."); expect(p.notes.slice(-2)).toEqual(['A new transistor worked, until the switch went off. After that it was stuck on as well.', 'As the switch went off, the push across the transistor shot past 45 V. The battery only has 6.']);
    expect(p.body).toBe(''); p.lift('diode').test('diode'); expect(p.notes.at(-1)).toBe('The diode let nothing through, either way round.'); expect(p.notes).toHaveLength(6); const was = p.notes; p.reload(); expect(p.notes).toEqual(was); expect(p.step).toBe('open');
  });
  test('without the leads on, nobody has seen the kick', () => { const p = open(deskFan); fit(p); p.wait(2); kill(p); expect(p.notes.join()).toMatch(/worked, until/); expect(p.notes.join()).not.toMatch(/45 V/); expect(p.g.did.has('found')).toBe(false); });
  test('three hints, one at a time: which half, what to measure, what to do. Then the offer', () => {
    const p = open(deskFan); expect(p.stuck()).toMatch(/Look at the moment/); expect(p.offer).toBe(''); expect(p.stuck()).toMatch(/slow the clock right down/); expect(p.offer).toBe(''); expect(p.stuck()).toMatch(/Lift the diode off, and test it/); expect(p.offer).toBe('Walk me through the rest'); expect(p.stuck()).toMatch(/Lift the diode off/);
    p.lift('diode'); expect(p.hints[2]).toMatch(/Test the old diode/); p.test('diode'); expect(p.hints[1]).toMatch(/round through it/); expect(p.hints[2]).toMatch(/Tap New diode, then tap .*Then fit a new transistor as well/); p.put('diode', post(0, 3), PLUS); expect(p.hints[2]).toBe('Tap New transistor, then tap the old one.');
  });
  test('found out and mended, it goes straight to working', () => { const p = open(deskFan); p.lift('diode').test('diode').put('diode', post(0, 3), PLUS); fit(p); expect(p.step).toBe('works'); expect(p.body).toMatch(/goes round through the diode instead/); });
  test('mended by guessing, it asks how they knew', () => { const p = open(deskFan); p.swap('diode', 'diode'); fit(p); expect(p.step).toBe('early'); expect(p.body).toMatch(/test the old diode/); p.choose('Carry on'); expect(p.step).toBe('works'); });
});
describe('walked through', () => {
  test('from the start, every step is there, one at a time', () => {
    const p = open(deskFan); p.wait(0.5).walk(); const steps: string[] = [p.step], next = () => steps.push(p.step); expect(p.offer).toBe("I'll take it from here"); p.press('switch').press('switch'); next(); p.lift('transistor').test('transistor'); next(); p.put('transistor', B, A); expect(p.body).toMatch(/red lead on A/); p.measure(A, MINUS); expect(p.body).toMatch(/Switch the fan on/); p.press('switch').wait(1); expect(p.body).toMatch(/slow the clock right down/);
    p.slowly(1, () => p.press('switch')); next(); expect(p.title).toMatch(/45 V/); p.choose('The switch'); expect(p.say).toMatch(/Not the switch/); p.choose('The diode beside the motor'); next(); p.lift('diode').test('diode'); next(); p.put('diode', post(0, 3), PLUS); expect(p.title).toBe('Fit a new transistor'); fit(p, now(p, 'transistor').id); next(); expect(steps).toEqual(['try', 'stuck', 'again', 'blame', 'test', 'mend', 'works']); expect(p.offer).toBe('');
  });
  test('it can be turned off again, and the mat and the notes stay as they were', () => { const p = open(deskFan); p.wait(1).press('switch').press('switch').walk(); expect(p.step).toBe('stuck'); const { board } = p.g, was = p.notes; p.walk(false); expect(p.step).toBe('open'); expect(p.g.board).toBe(board); expect(p.notes).toEqual(was); expect(p.offer).toBe(''); p.walk(); expect(p.step).toBe('stuck'); p.reload(); expect(p.step).toBe('stuck'); });
  test('a second dead one is not blamed on the switch unless that is what did it', () => {
    const p = open(deskFan); p.walk().press('switch').press('switch'); p.do({ type: 'turn', id: 'diode' }); fit(p); p.press('switch').wait(1); expect(p.step).toBe('again'); p.press('switch').wait(0.1); expect(p.title).toBe('That one is dead as well'); expect(p.body).toMatch(/It worked until the switch went off/);
    const q = open(deskFan); q.walk().swap('diode', 'diode'); q.do({ type: 'turn', id: now(q, 'diode').id }); fit(q); q.press('switch').wait(1); expect(now(q, 'transistor').fault).toBe('bridged'); expect(q.say).toMatch(/too hot/); expect(q.card).not.toMatch(/until the switch went off/);
  });
});
test('with something else changed, the hints are about that, and so are the steps', () => { const p = open(deskFan); p.lift('base'); expect(p.step).toBe('open'); expect(p.hints[1]).toMatch(/1000 ohm resistor is off the mat/); p.walk(); expect(p.title).toBe('Something has changed'); p.do({ type: 'undo' }); expect(p.title).toBe('The switch makes no difference'); });
test('the fuse and the battery box come first, and a dead transistor does not', () => { const p = open(deskFan); p.press('pack'); expect(p.title).toBe('The battery box is switched off'); p.press('pack'); fit(p); p.wait(2); kill(p); expect(p.title).toBe("It won't stay off"); p.put('wire', PLUS, MINUS).wait(0.1); expect(p.title).toBe('The fuse has popped'); });
test('what if there was a bulb: no kick at all', () => {
  const p = open(deskFan); p.lift('diode').test('diode').put('diode', post(0, 3), PLUS); fit(p); p.choose("What if a bulb took the motor's place?"); expect(p.step).toBe('guess'); p.choose('To 6 V, and no further'); expect(p.body).toMatch(/Or have it done for you/); p.choose('Do it for me'); expect(p.body).toMatch(/The bulb is in/); p.measure(A, MINUS); p.press('switch').wait(0.5); expect(p.step).toBe('swap'); p.slowly(2, () => p.press('switch')); p.wait(0.2);
  expect(p.bench.paper.sheet(0.016, false).high).toBeLessThan(6.1); expect(now(p, 'transistor').fault).toBeUndefined(); expect(p.title).toBe('No kick at all. You called it.'); p.choose('Put them back'); expect(p.step).toBe('end'); expect(isFixed(p.g)).toBe(true); expect(p.body).toMatch(/nasty jolt/);
});
test('a bulb with the diode still there says nothing about the kick', () => { const p = open(deskFan); p.swap('diode', 'diode'); fit(p); p.choose('Carry on').choose("What if a bulb took the motor's place?").choose('To 12 V'); p.lift('motor').put('bulb', PLUS, post(0, 2)); p.press('switch').wait(0.3); p.press('switch').wait(0.3); expect(p.step).toBe('swap'); expect(p.title).toBe('Now find out'); expect(p.body).toMatch(/Or have it done/); });
