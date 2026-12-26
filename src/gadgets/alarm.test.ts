import { describe, expect, test } from 'vitest';
import { post as p } from '../mat/board';
import { doorAlarm } from './alarm';
import { open } from './playing';

const A = p(1, 2), B = p(2, 1);
const upTo = { measure: () => open(doorAlarm).press('door').wait().press('door').wait(), blame: () => upTo.measure().press('door').wait().measure(A, '-'), mend: () => upTo.blame().choose('To B, below the buzzer'), works: () => upTo.mend().lift('wire-4').put('wire', A, B), power: () => upTo.works().choose('What if the battery is switched off and on?').choose('It stays quiet') };

test('every card, in order, from the note to the end', () => {
  const g = open(doorAlarm), seen: string[] = [], look = () => { if (seen.at(-1) !== g.step) seen.push(g.step); return g; };
  look().press('door').wait(); expect(g.amps('buzzer')).toBeGreaterThan(0.02); g.press('door').wait(); expect(g.amps('buzzer')).toBeLessThan(0.001); look().press('door').wait().measure(A, '-'); expect(g.say).toMatch(/^A read 6\.0 V while it was sounding/);
  look().choose('To B, below the buzzer'); look().lift('wire-4'); expect(g.body).toMatch(/^Now join A to B/); g.put('wire', A, B); look(); g.press('door').wait(); expect(g.amps('buzzer')).toBeGreaterThan(0.02);
  g.choose('What if the battery is switched off and on?'); look().choose('It stays quiet'); look(); expect(g.body).toMatch(/It's sounding, and the door is shut/); g.press('pack').wait(); expect(g.body).toMatch(/The battery is off/); g.press('pack').wait(); look(); expect(g.title).toMatch(/You called it/); g.choose('Finish'); look();
  expect(seen).toEqual(['try', 'measure', 'blame', 'mend', 'works', 'guess', 'power', 'answer', 'end']); expect(g.title).toBe('The door alarm works again');
});
test('a new wire where the wrong one was is still the wire to move', () => { const g = upTo.mend().swap('wire-4', 'wire'); expect(g.body).toMatch(/^Lift off the wire that goes from A to the plus rail\./); });
test('the wrong places for the wire do just what their answers say', () => {
  const g = upTo.blame(); g.choose('To the minus rail'); expect(g.say).toMatch(/sound all the time/); g.choose('Nowhere. Take it off'); expect(g.say).toMatch(/sound all the time/);
  for (const put of [() => {}, (h: typeof g) => h.put('wire', A, '-')]) { const h = open(doorAlarm).lift('wire-4'); put(h); h.wait(); expect(h.amps('buzzer')).toBeGreaterThan(0.02); h.do({ type: 'hold', id: 'quiet', down: true }).wait().do({ type: 'hold', id: 'quiet', down: false }).wait(); expect(h.amps('buzzer')).toBeGreaterThan(0.02); }
});
test('"quiet" with the door open is only quiet for as long as it is held, and it says so', () => {
  const g = upTo.works().do({ type: 'hold', id: 'quiet', down: true }).wait(); expect(g.amps('buzzer')).toBeLessThan(0.001); expect(g.say).toMatch(/^It's only quiet while you hold that\./); g.do({ type: 'hold', id: 'quiet', down: false }).wait(); expect(g.amps('buzzer')).toBeGreaterThan(0.02);
  const h = upTo.works().press('door').wait().do({ type: 'hold', id: 'quiet', down: true }); expect(h.say).toBe('');
});
test('mended first, and mended another way', () => { const g = open(doorAlarm).lift('wire-4').put('wire', p(1, 2), p(0, 1)); expect(g.step).toBe('early'); g.choose('Carry on'); expect(g.step).toBe('works'); });
describe('out of the usual order, the card says what is different and no more', () => {
  for (const from of ['try', 'measure', 'mend'] as const) for (const [what, act, says] of [
    ['a part off', g => g.lift('top'), /The 15,000 ohm resistor is off the mat/], ['an extra wire', g => g.put('wire', p(2, 2), p(3, 1)), /There's an extra wire on the mat/], ['a transistor turned', g => g.do({ type: 'turn', id: 'transistor-2' }), /Transistor 2 lies the other way round/], ['the box off', g => g.press('pack'), /The battery box is switched off/],
  ] as [string, (g: ReturnType<typeof open>) => unknown, RegExp][]) test(`${what}, at "${from}"`, () => { const g = from === 'try' ? open(doorAlarm) : upTo[from](); act(g); expect(g.card).toMatch(says); });
  test('the wire put somewhere else', () => { const g = upTo.mend().lift('wire-4').put('wire', A, p(3, 0)); expect(g.step).toBe('mend'); expect(g.body).toMatch(/A to B/); });
});
test('the what-if waits until it is sounding with the door shut, whatever was done first', () => { const g = upTo.power(); expect(g.body).toMatch(/^The door is open/); g.press('pack').wait().press('door').press('pack').wait(); expect(g.step).toBe('power'); expect(g.body).toMatch(/^Open the door/); g.press('door').wait(); expect(g.body).toMatch(/^The door is open/); g.press('door').wait().press('pack').reload(); expect(g.step).toBe('power'); });
test('with the battery off nothing will sound again, so holding the button promises nothing', () => {
  const quiet = (g: ReturnType<typeof open>) => g.do({ type: 'hold', id: 'quiet', down: true }).say; expect(quiet(upTo.works().wait())).toBe("It's only quiet while you hold that. With the door open, it sounds again when you let go."); expect(quiet(upTo.works().press('pack').wait())).toBe('');
});
test('it only went quiet by itself if that is what happened', () => {
  const g = open(doorAlarm).press('door').wait(); g.press('pack').wait().press('door').wait().press('pack').wait(0.5); expect(g.step).toBe('try'); g.press('door').wait().press('door').wait(); expect(g.title).toBe('It went quiet by itself');
  expect(open(doorAlarm).press('door').hints[1]).toBe('Tap Door: open.');
});
test('another wire moved so that it ends on A has moved, and is not off the mat', () => {
  const g = upTo.mend().lift('wire-3'); g.do({ type: 'place', part: g.g.aside.find(q => q.id === 'wire-3')!, a: p(3, 3), b: A }); expect(g.step).toBe('mend'); expect(g.body).toMatch(/^One of the wires isn't where it was\./); expect(g.hints[0]).toBe('Look for what has moved.'); expect(g.hints[1]).toMatch(/^Lift it off\. Then tap/);
});
describe('it has only forgotten if it was sounding until the battery went off', () => {
  const guessed = () => upTo.works().wait().press('door').wait().choose('What if the battery is switched off and on?').choose('It stays quiet').wait(), quiet = (g: ReturnType<typeof open>) => g.do({ type: 'hold', id: 'quiet', down: true }).wait(0.3).do({ type: 'hold', id: 'quiet', down: false }).wait(0.2), cycle = (g: ReturnType<typeof open>) => g.press('pack').wait(0.2).press('pack').wait(0.3);
  test('sounding, off, on', () => { const g = guessed(); expect(g.amps('buzzer')).toBeGreaterThan(0.02); expect(cycle(g).title).toMatch(/^It has forgotten/); });
  test('silenced by hand first, off, on: nothing was forgotten, and it asks for it to be set off again', () => {
    const g = cycle(quiet(guessed())); expect(g.amps('buzzer')).toBeLessThan(0.001); expect(g.step).toBe('power'); expect(g.body).toBe('Open the door to set it off, then shut it again.'); g.press('door').wait().press('door').wait(); expect(g.body).toMatch(/^It's sounding, and the door is shut/); expect(cycle(g).title).toMatch(/^It has forgotten/);
  });
  test('cut off once, then silenced by hand before the next time', () => { const g = guessed().press('pack').wait(0.2).press('door').press('pack').wait(0.3); expect(g.amps('buzzer')).toBeGreaterThan(0.02); g.press('door').wait(); expect(cycle(quiet(g)).step).toBe('power'); });
  test('a reload is no forgetting that anyone saw, and nor is an open door', () => { const g = cycle(guessed().reload().wait()); expect(g.step).toBe('power'); expect(cycle(guessed().press('door').wait()).step).toBe('power'); });
});
