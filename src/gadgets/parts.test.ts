import { describe, expect, test } from 'vitest';
import { createBench, type Bench } from '../bench/bench';
import { read, stepOf, type Action } from '../game/game';
import { legsOf, post, type Part, type Placed } from '../mat/board';
import { but, deskFan, found, fridgeAlarm, handMixer, kitchenScale, nightLight, stairLight } from '../mat/circuits';
import { aboutLeg, liftedSays, liftedText, waitingFor } from './parts';
import { tryOut } from './tryout';

const open = (start: Placed[], ...actions: Action[]) => { const b = createBench({ ...tryOut, start }); b.tick(0.05); for (const a of actions) b.send(a); return b; };
const at = (p: string): Action => ({ type: 'measure', post: p }), leg = (b: Bench, n: number) => { const chip = b.game.board.placed.find(p => p.part.kind === 'chip')!; return aboutLeg(b.game, legsOf(chip)[n - 1]!)!; };
const part = (placed: Placed[], id: string) => placed.find(p => p.part.id === id)!.part;

describe("what each leg does, from the makers' own data sheets", () => {
  test('the timer: ground, trigger, output, reset, control, threshold, discharge, supply', () => {
    const b = open(stairLight), all = [1, 2, 3, 4, 5, 6, 7, 8].map(n => leg(b, n)); all.forEach((says, i) => expect(says.startsWith(`Leg ${i + 1}: `)).toBe(true));
    for (const [n, word] of [[1, /minus/], [2, /below 2\.0 V/], [3, /output/], [4, /below 1 V/], [5, /leg 6/], [6, /4\.0 V/], [7, /minus/], [8, /plus/]] as const) expect(all[n - 1], `leg ${n}`).toMatch(word);
  });
  test('the comparator and the op-amp share their legs: out, minus in, plus in, ground, plus in, minus in, out, supply', () => {
    for (const mat of [fridgeAlarm, kitchenScale]) { const b = open(mat), all = [1, 2, 3, 4, 5, 6, 7, 8].map(n => leg(b, n)); for (const n of [1, 7]) expect(all[n - 1]).toMatch(/output/); for (const n of [2, 6]) expect(all[n - 1]).toMatch(/minus input/); for (const n of [3, 5]) expect(all[n - 1]).toMatch(/plus input/); expect(all[3]).toMatch(/minus side/); expect(all[7]).toMatch(/plus side/); }
    expect(leg(open(fridgeAlarm), 1)).toMatch(/only pull down|pulls down/); expect(leg(open(kitchenScale), 1)).not.toMatch(/pull/);
  });
  test('the level it waits for goes with the battery, and is only named when nothing else can move it', () => {
    expect(leg(open(but(stairLight, 'pack', { volts: 4.4 })), 6)).toMatch(/2\.9 V/);
    const loaded = open([...stairLight, { part: { id: 'extra', name: '10,000 ohm resistor', kind: 'resistor', ohms: 1e4 }, a: post(1, 3), b: post(0, 3) }]); expect(leg(loaded, 6)).not.toMatch(/\d V/); expect(leg(loaded, 6)).toMatch(/leg 5/);
    for (const b of [open(stairLight, { type: 'press', id: 'pack' }), open(stairLight.filter(p => p.a !== post(1, 0)))]) expect(leg(b, 6)).not.toMatch(/\d V/); // switched off, or with leg 8 joined to nothing
    expect(aboutLeg(open(stairLight).game, post(3, 0))).toBeNull(); expect(aboutLeg(open(stairLight).game, '+')).toBeNull();
  });
  test('the level it names is the one that lasts, even on a paused mat whose supply has only just gone back', () => {
    const supply = stairLight.find(p => p.part.kind === 'wire' && p.a === post(1, 0))!.part.id, b = open(stairLight, { type: 'lift', id: supply }); for (let i = 0; i < 6; i++) b.tick(1 / 60); b.paused = true; b.send({ type: 'undo' });
    expect(b.now!.volts(post(1, 0), '-')).toBeLessThan(5.9); expect(b.send(at(post(1, 2))).say).toMatch(/waits for 4\.0 V/); expect(leg(b, 2)).toMatch(/below 2\.0 V/);
  });
  test('the dotted line is that same number, and only there when the paper shows that leg', () => {
    expect(waitingFor(open(stairLight, at(post(1, 2)), at('-')).game)).toEqual([{ volts: expect.closeTo(4, 1), says: expect.stringContaining('leg 6') }]); expect(waitingFor(open(stairLight, at(post(3, 2)), at(post(2, 0))).game)).toHaveLength(1); // the same leg, by its wire
    expect(waitingFor(open(stairLight, at(post(2, 1)), at('-')).game)).toEqual([{ volts: expect.closeTo(2, 1), says: expect.stringContaining('leg 2') }]);
    expect(waitingFor(open(handMixer, at(post(3, 1)), at('-')).game).map(l => Math.round(l.volts))).toEqual([4, 2]); // both legs are on this one
    for (const b of [open(stairLight, at(post(2, 2)), at('-')), open(stairLight, at('-'), at(post(1, 2))), open(stairLight, at(post(1, 2)))]) expect(waitingFor(b.game)).toEqual([]);
  });
});

describe('testing a part off the mat', () => {
  const says = (p: Part) => [liftedText(p), liftedSays(p)] as const;
  test('capacitors: good, dried out, leaking, shorted, burst', () => {
    expect(says(part(stairLight, 'capacitor'))).toEqual(['100 \u00b5F', expect.stringMatching(/just as it says/)]); expect(says(part(found.doorbell, 'capacitor'))).toEqual(['1 \u00b5F', expect.stringMatching(/says 220 \u00b5F.*dried out/)]);
    expect(says(part(found.stairLight, 'capacitor'))).toEqual(['100 \u00b5F, leaks', expect.stringMatching(/leak/)]); expect(says(part(found.handMixer, 'capacitor'))).toEqual(['0 ohms', expect.stringMatching(/straight through/)]);
    expect(says({ ...part(stairLight, 'capacitor'), fault: 'open', name: 'Burst 100 \u00b5F capacitor' })).toEqual(['no path', expect.stringMatching(/burst/)]); expect(liftedText(part(handMixer, 'capacitor'))).toBe('0.22 \u00b5F');
  });
  test('transistors, diodes, and the dial with its own top', () => {
    expect(says(part(nightLight, 'transistor'))).toEqual(['switches', expect.stringMatching(/middle leg/)]); expect(says(part(found.nightLight, 'transistor'))).toEqual(['stuck on', expect.stringMatching(/whatever its middle leg/)]);
    expect(says(part(deskFan, 'diode'))).toEqual(['one way', expect.stringMatching(/one way only/)]); expect(says(part(found.deskFan, 'diode'))).toEqual(['no path', expect.stringMatching(/broken/)]);
    expect(says(part(handMixer, 'dial'))).toEqual(['10,000 ohms', expect.stringMatching(/0 to 50,000/)]); expect(liftedText(part(fridgeAlarm, 'sensor'))).toMatch(/^2\d,\d{3} ohms$/); expect(liftedSays(part(handMixer, 'chip'))).toMatch(/can't test a chip/);
  });
});

describe('the try-out mat', () => {
  const body = (b: Bench) => { const s = stepOf(b.game); return read(s.body, b.game); };
  const choose = (b: Bench, label: string) => b.send({ type: 'choose', index: stepOf(b.game).choices!.findIndex(c => c.label === label) });
  test('it says what it is, and what one press would do once it has tried it', () => {
    const b = createBench(tryOut); expect(body(b)).toMatch(/isn't part of the game yet/); expect(body(b)).toMatch(/laid out as the stair light/); expect(body(b)).not.toMatch(/seconds/);
    b.tick(0.02); expect(body(b)).toMatch(/lights the bulb for about 11 seconds/);
    b.send({ type: 'swap', id: 'capacitor', part: { ...tryOut.spares.find(s => s.id === 'leaky')!.make() } }); expect(body(b)).not.toMatch(/laid out|seconds/); b.tick(0.02); expect(body(b)).toMatch(/a minute later it's still on/);
    b.send({ type: 'lift', id: 'bulb' }); b.tick(0.02); expect(body(b)).toMatch(/doesn't light anything/);
  });
  test('it judges a light as an eye would, and says when a chip only flaps', () => {
    const b = createBench(tryOut); b.send({ type: 'lift', id: 'wire-6' }); b.send({ type: 'place', part: { id: 'x', name: '1000 ohm resistor', kind: 'resistor', ohms: 1000 }, a: post(1, 2), b: post(0, 2) }); b.tick(0); // leg 7 now pulls on leg 2
    expect(body(b)).toMatch(/flips on and off thousands of times a second/); expect(body(b)).not.toMatch(/one press/);
  });
  test('its buttons lay out the mixer, an empty mat, and the stair light again', () => {
    const b = createBench(tryOut); choose(b, 'Hand mixer'); expect(body(b)).toMatch(/laid out as the hand mixer/); b.tick(0.1); expect(b.now!.speed!('motor')).toBeGreaterThan(1); expect(body(b)).not.toMatch(/one press/);
    choose(b, 'Empty mat'); expect(b.game.board.placed.map(p => p.part.kind)).toEqual(['pack']); choose(b, 'Stair light'); expect(b.game.board.placed).toEqual(stairLight); expect(b.send({ type: 'undo' }).board.placed).toHaveLength(1);
  });
  test('every new part is in its tray, and nobody needs two of the same name', () => {
    const kinds = new Set(tryOut.spares.map(s => { const p = s.make(); return p.kind === 'chip' ? p.type : p.kind === 'sensor' ? p.of : p.kind === 'sounder' ? p.sound : p.kind; }));
    for (const kind of ['wire', 'pack', 'resistor', 'led', 'bulb', 'button', 'switch', 'door', 'capacitor', 'transistor', 'diode', 'motor', 'timer', 'comparator', 'op-amp', 'light', 'warmth', 'weight', 'buzzer', 'chime', 'trimmer', 'gauge']) expect(kinds, kind).toContain(kind);
    expect(new Set(tryOut.spares.map(s => s.label)).size).toBe(tryOut.spares.length);
  });
  test('its two leads explain themselves, and say why when there is nothing to read', () => {
    const b = open(stairLight, at(post(1, 2))); expect(b.game.say).toBe("Leg 6: waits for 4.0 V, then switches leg 3 off if leg 2 isn't low. Red lead on. Now tap where the black lead goes."); expect(b.send(at('-')).say).toBe('');
    b.send({ type: 'press', id: 'pack' }); expect(b.send(at('+')).say).toMatch(/Red lead on/); expect(b.send(at('-')).say).toMatch(/switched off/);
  });
});
