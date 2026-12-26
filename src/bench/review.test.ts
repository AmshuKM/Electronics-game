// @vitest-environment happy-dom
// What a fresh pair of eyes found on the finished mat, kept as one list. Each is something a player could do in a minute.
import { describe, expect, test } from 'vitest';
import { lamp } from '../gadgets/lamp';
import { aboutFailure, liftedText } from '../gadgets/parts';
import { tryOut } from '../gadgets/tryout';
import { FLAPS, play, read, resume, start, stepOf, type Action, type Gadget, type Game } from '../game/game';
import { isShorted, place, post, press, swap, type Board, type Part, type Placed } from '../mat/board';
import { but, doorbell, handMixer, stairLight } from '../mat/circuits';
import { circuitOf } from '../mat/rails';
import { verdict } from '../rooms/kit';
import { pack } from '../save/record';
import { tapPost, pickUp, emptyHands } from '../ui/hands';
import { schematic } from '../ui/schematic';
import { symbols } from '../ui/symbols';
import { createLive } from '../sim/live';
import { createBench, type Bench } from './bench';
import { imagine, type Trial } from './trial';

const open = (placed: Placed[], more: Partial<Gadget> = {}) => createBench({ ...tryOut, start: placed, ...more }), run = (b: Bench, seconds: number, frame = 1 / 60) => { for (let t = 0; t < seconds - 1e-9; t += frame) b.tick(frame); return b; };
const box = (volts = 6): Placed => ({ part: { id: 'pack', name: '6 V pack', kind: 'pack', volts }, a: '+', b: '-' }), at = (part: Part, a: string, b: string): Placed => ({ part, a, b }), measure = (post: string): Action => ({ type: 'measure', post });
const wire = (id = 'w'): Part => ({ id, name: 'Wire', kind: 'wire' }), big = (id = 'c'): Part => ({ id, name: '100 \u00b5F capacitor', kind: 'capacitor', farads: 1e-4 }), ohms = (n: number, id = `r${n}`): Part => ({ id, name: `${n} ohm resistor`, kind: 'resistor', ohms: n }), body = (b: Bench) => read(stepOf(b.game).body, b.game);

describe('what the meter and the cards say', () => {
  test('a million ohms is a million ohms on the meter too', () => { const b = open(stairLight); for (const n of [68, 1000, 10_000, 1_000_000]) { b.send({ type: 'test', part: ohms(n) }); expect(parseFloat(b.meter().text), `${n}`).toBe(n); expect(b.meter().unit).toBe('ohm'); expect(liftedText(ohms(n))).toMatch(/ohms$/); } });
  test('with the fuse popped, a capacitor can still hold a charge, so nobody says there is nothing anywhere', () => {
    const b = open(doorbell); run(b, 0.1); b.send({ type: 'hold', id: 'button', down: true }); run(b, 0.5); b.send({ type: 'hold', id: 'button', down: false }); b.send({ type: 'place', part: wire('short'), a: '+', b: '-' }); run(b, 0.1); expect(b.game.board.fuse).toBe('popped');
    b.send(measure(post(3, 1))); const { say } = b.send(measure('-')); expect(Number(b.meter().text)).toBeGreaterThan(3); expect(say).not.toMatch(/nothing/i); expect(say).toMatch(/fuse has popped/);
  });
  test('a burst capacitor holds nothing, so lifting it empties nothing', () => {
    const b = open([box(), at(big(), '-', post(3, 0)), at(wire(), post(3, 0), '+')]); run(b, 1.3); expect(b.game.board.placed.find(p => p.part.id === 'c')!.part.fault).toBe('open'); expect(b.send({ type: 'lift', id: 'c' }).say).not.toMatch(/holding a charge/);
  });
  test('a press that kills something says so, and not that it lights nothing', () => {
    const led: Part = { id: 'l', name: 'LED 1', kind: 'led' }, button: Part = { id: 'button', name: 'Button', kind: 'button', down: false };
    const b = open([box(), at(led, '+', post(0, 0)), at(button, post(3, 0), '-'), at(wire(), post(0, 0), post(3, 0))]); run(b, 0.1); expect(body(b)).toMatch(/by the end of one press, LED 1 has broken\./);
    const c = open([box(), at(button, post(3, 0), '-'), at(wire(), '+', post(3, 0))]); run(c, 0.1); expect(body(c)).toMatch(/by the end of one press, the fuse has popped\./);
  });
  test('a light that takes its time to come on still counts, and one that never does says how long it was given', () => {
    const slow = open([...stairLight, at({ id: 'slow', name: '1,000 \u00b5F capacitor', kind: 'capacitor', farads: 1e-3 }, post(3, 4), '-')]); run(slow, 0.5); expect(body(slow)).toMatch(/one press lights the bulb for about 1\d seconds/);
    const dim = open([...stairLight, at({ id: 'other', name: 'Bulb', kind: 'bulb', ohms: 60, volts: 6 }, post(1, 1), post(1, 0)), at({ id: 'beam', name: 'Beam', kind: 'sensor', of: 'weight', level: 2.36 }, post(3, 1), post(3, 2))]); run(dim, 0.5); expect(body(dim)).toMatch(/doesn't light anything/); // both bulbs flicker here, press or no press, and one of them right at the level that counts as lit
    const none = open(stairLight.filter(p => p.part.id !== 'base')); run(none, 0.5); expect(body(none)).toMatch(/one press doesn't light anything in the first 3 seconds\./);
  });
  test('every failure says that a real one can do the same', () => {
    for (const what of ['burst', 'overvolts', 'overheated'] as const) expect(aboutFailure([{ at: 0, id: 'x', what }], { placed: [box()], fuse: 'ok' }), what).toMatch(/real one/);
  });
  test('the back of the mat says when a capacitor has burst', () => { expect(symbols.name({ ...big(), fault: 'open', name: 'Burst 100 \u00b5F capacitor' })).toMatch(/burst/i); expect(symbols.name(big())).not.toMatch(/burst/i); });
});

describe('parts and the box', () => {
  const dead: Part = { id: 't', name: 'Dead transistor', kind: 'transistor', fault: 'bridged' }, board = (...placed: Placed[]): Board => ({ placed: [box(), ...placed], fuse: 'ok' });
  test('a transistor that died stuck on joins its two outer legs, and not its middle one', () => {
    expect(isShorted(board(at(dead, post(0, 1), '+'), at(wire(), post(1, 1), '-')))).toBe(true); // '+', r0c1, r1c1
    expect(isShorted(board(at(dead, post(0, 1), '+'), at(wire(), post(0, 1), '-')))).toBe(false);
  });
  test('a transistor that will not go in blames its legs, not a part between those posts', () => {
    const b = open([box(), at(ohms(470), post(1, 1), post(2, 1))]).game, one = tapPost(b, pickUp(emptyHands, { id: 't', name: 'Transistor', kind: 'transistor' }), post(1, 1)), two = tapPost(b, one.hands, post(0, 1));
    expect(two.action).toBeNull(); expect(two.say).toMatch(/one of its legs/i); expect(two.say).not.toMatch(/between those posts/);
  });
  test('a new pack goes into a box that stays switched the way it was', () => {
    const off = press({ placed: [box()], fuse: 'ok' }, 'pack'), other: Part = { id: 'p2', name: '4.5 V pack', kind: 'pack', volts: 4.5 }; expect(swap(off, 'pack', other).placed[0]!.part).toMatchObject({ volts: 4.5, off: true });
    expect(swap({ placed: [box()], fuse: 'ok' }, 'pack', { ...other, off: true }).placed[0]!.part).not.toHaveProperty('off'); expect(place({ placed: [], fuse: 'ok' }, other, '+', '-').placed[0]!.part).not.toHaveProperty('off');
  });
  test("a living-room record holding a part that only goes on the other mat starts that gadget afresh, and doesn't crash", () => {
    const saved = { ...pack(start(lamp), 1), placed: [...start(lamp).board.placed, at(big(), post(3, 0), post(3, 1))], did: ['switched-on'] }; expect(resume(lamp, saved).board.placed).toEqual(start(lamp).board.placed);
    expect(play(resume(lamp, saved), { type: 'press', id: 'switch' }).reading).not.toBeNull(); expect(resume(lamp, { ...pack(start(lamp), 1), aside: [big(), wire('mine')] }).aside.map(p => p.id)).toEqual(['mine']);
  });
});

describe('readings of things that pulse', () => {
  const across = (b: Bench, a: string, z: string) => b.game.board.placed.find(p => p.part.kind === 'wire' && [p.a, p.b].sort().join() === [a, z].sort().join())!.part.id;
  test('the current through a pulsing wire is its true average, says so, and stays put', () => {
    const b = open(handMixer), id = across(b, post(0, 4), post(2, 4)); run(b, 1.5); b.send({ type: 'current', id }); run(b, 0.5);
    let sum = 0, time = 0; const other = imagine({ placed: handMixer, fuse: 'ok' }, { finer: 2 }); other.go(2); other.go(0.05, h => { sum += h * other.amps(id); time += h; }); const want = Math.abs(1000 * sum) / time, all: number[] = [];
    for (let i = 0; i < 12; i++) { run(b, 0.1); const { text, unit, average } = b.meter(); expect(unit).toBe('mA'); expect(average).toBe(true); all.push(Number(text)); } expect(Math.max(...all) - Math.min(...all), all.join(' ')).toBeLessThanOrEqual(3); expect(Math.abs(all[0]! - want)).toBeLessThan(3);
  });
  test('a chip that wakes while its legs are still settling wakes the same way whatever the size of the steps', () => {
    const laid = [...stairLight, at({ id: 's', name: 'Warmth sensor', kind: 'sensor', of: 'warmth', level: 20 }, post(1, 3), post(1, 2)), at({ id: 't2', name: 'Transistor', kind: 'transistor' }, post(0, 2), post(0, 3))]; // leg 2 rises in a few millionths of a second, and starts below its line
    for (const finer of [0.5, 1, 3, 20]) { const m = imagine({ placed: laid, fuse: 'ok' }, { finer }); m.go(0.05); expect(m.amps('bulb'), `${finer}`).toBeGreaterThan(0.09); }
  });
  test('every wire reads the same at each step as it does in a whole reading', () => {
    for (const laid of [stairLight, handMixer, doorbell]) { const live = createLive(circuitOf({ placed: laid, fuse: 'ok' })); live.go(0.013); for (const { part } of laid) expect(live.through(part.id)(), part.name).toBeCloseTo(live.now.amps(part.id), 6); }
  });
  test('what labels and symbols read is steady too, and never the wrong side of what is there', () => {
    const b = open(handMixer), id = 'transistor', seen: number[] = []; run(b, 1.5); for (let i = 0; i < 12; i++) { run(b, 0.25); seen.push(b.steady!.amps(id, 0)); } expect(Math.min(...seen)).toBeGreaterThan(0.01); expect(Math.max(...seen) / Math.min(...seen)).toBeLessThan(1.6);
    b.send({ type: 'press', id: 'pack' }); run(b, 0.05); expect(b.steady!.amps('pack')).toBeCloseTo(0, 9);
  });
});

describe('a leg with nothing else on it, on the mat', () => {
  const t = (a: string, b: string): Placed => at({ id: 't', name: 'Transistor', kind: 'transistor' }, a, b), led = (a: string, b: string): Placed => at({ id: 'l', name: 'LED 1', kind: 'led' }, a, b), ten = (a: string, b: string, id = 'r'): Placed => at(ohms(10_000, id), a, b);
  // a transistor lies in a straight line: its load side, its middle leg, and its third leg beyond
  const mats: [string, Placed[], string, number, number][] = [
    ['third leg loose, load at +', [t(post(0, 1), '+'), ten('+', post(0, 2)), at(wire(), post(0, 2), post(0, 1))], post(1, 1), 5.5, 0],
    ['third leg loose, load through a bulb', [t(post(1, 1), post(0, 1)), at({ id: 'bulb', name: 'Bulb', kind: 'bulb', ohms: 60, volts: 6 }, '+', post(0, 1)), ten('+', post(0, 2)), at(wire(), post(0, 2), post(1, 1))], post(2, 1), 5.5, 0],
    ['third leg loose, middle at half the battery', [t(post(0, 1), '+'), ten('+', post(0, 2)), at(wire(), post(0, 2), post(0, 1)), ten(post(3, 3), '-', 's'), at(wire('w2'), post(3, 3), post(0, 2))], post(1, 1), 2.6, 0],
    ['load leg loose, the others at +', [t(post(0, 1), post(1, 1)), at(wire(), post(0, 1), '+')], post(1, 1), 5.5, 0],
    ['only the middle leg joined', [t(post(1, 1), post(0, 1)), ten('+', post(0, 2)), at(wire(), post(0, 2), post(1, 1))], post(2, 1), 5.5, 0],
    ['an LED joined to minus only', [led(post(3, 1), '-')], post(3, 1), 0, 3.1],
  ];
  for (const [what, placed, loose, toMinus, fromPlus] of mats) test(what, () => {
    for (const [red, black, want] of [[loose, '-', toMinus], ['-', loose, -toMinus], ['+', loose, fromPlus], [loose, '+', -fromPlus]] as const) {
      const b = open([box(), ...placed]); run(b, 0.1); b.send(measure(red)); b.send(measure(black)); expect(Number(b.meter().text), `${red} ${black} at once`).toBeCloseTo(want, 1); run(b, 0.3); expect(Number(b.meter().text), `${red} ${black}`).toBeCloseTo(want, 1);
      expect(b.paper.at(b.paper.seconds)!.volts, 'on the paper').toBeCloseTo(Number(b.meter().text), 0); expect(b.game.reading!.volts(red, black), 'to the story').toBeCloseTo(want, 1);
    }
  });
  test('the meter comes off with its leads, and a circuit with it on is hardly changed', () => {
    const b = open(stairLight); run(b, 0.2); const lasts = () => { b.tap('button'); const from = b.seconds; run(b, 0.3); while (b.now!.amps('bulb') > 0.05 && b.seconds < from + 20) run(b, 1 / 60); return b.seconds - from; };
    const bare = lasts(); b.send(measure(post(1, 2))); b.send(measure('-')); const metered = lasts(); expect(metered / bare).toBeGreaterThan(1.002); expect(metered / bare).toBeLessThan(1.015); b.send(measure('+')); expect(lasts()).toBeCloseTo(bare, 1); // one lead on its own measures nothing
  });
});

describe('while things go on happening', () => {
  test('when one failure follows another, the first is still explained, and the fuse blames the way straight round', () => {
    const b = open([box(), at({ id: 't', name: 'Transistor', kind: 'transistor' }, post(1, 1), post(0, 1)), at(wire('w1'), post(0, 1), '+'), at(ohms(1000), post(1, 1), post(1, 0)), at(wire('w2'), post(1, 0), '+'), at(wire('w3'), post(2, 1), '-')]); run(b, 1.5);
    expect(b.game.board.fuse).toBe('popped'); expect(b.game.say).toMatch(/^The transistor got too hot/); expect(b.game.say).toMatch(/The fuse popped\. Something let the battery's push straight round/);
  });
  test('a failure long after another is not told with it', () => {
    const b = open([box(), at(big(), '-', post(3, 0)), at(wire('w1'), post(3, 0), '+')]); run(b, 1.3); expect(b.game.say).toMatch(/burst/); run(b, 3); b.send({ type: 'place', part: wire('w2'), a: '+', b: '-' }); run(b, 0.1); expect(b.game.say).toMatch(/fuse popped/); expect(b.game.say).not.toMatch(/burst/);
  });
  test('frames too slow to keep up with are owned up to, and a page that was asleep is not', () => {
    const b = open(stairLight); run(b, 5, 0.25); expect(b.seconds).toBeLessThan(2.5); expect(b.pace).toBeLessThan(0.6); const c = open(stairLight); run(c, 1); c.tick(3600); run(c, 0.1); expect(c.pace).toBeGreaterThan(0.98);
  });
});

describe('a mended thing that is changed', () => {
  const slow: Trial = function* (mat) { yield* mat.wait(3); return mat.volts(post(2, 1)) > 1; }, card = (id: string, title: string, done: (g: Game) => boolean) => ({ id, title, body: '', hints: ['', ''] as [string, string], done });
  const mender = (placed: Placed[], trial = slow, more: Partial<Gadget> = {}) => open(placed, { trials: () => ({ mended: trial }), steps: [card('try', 'Try it', g => g.found.mended === true), card('works', 'It works', () => false)], early: card('early', 'Early', () => true), notice: () => [], ...more }); // a repair, so its last card stays up
  const spent = () => { let n = 0; return (share = 1) => ++n > 40 * share; }; // a frame with only so much time in it
  test('until the answer is in, no card says that it works or that it does not', () => {
    const b = mender(stairLight); run(b, 0.1); b.send(measure('+')); expect(stepOf(b.game).title).toBe('It works'); b.send({ type: 'lift', id: 'bulb' }); expect(stepOf(b.game).title).not.toMatch(/works|isn't working/); expect(stepOf(b.game).id).toBe('trying'); run(b, 0.1); expect(stepOf(b.game).title).toBe('It works');
  });
  test('the answer comes even when the mat takes all the time there is, and even if it never settles', () => {
    const b = mender(handMixer); run(b, 0.1); for (let i = 0; i < 4000 && !('mended' in b.game.found); i++) b.tick(1 / 60, spent()); expect(b.game.found).toHaveProperty('mended'); b.send(measure('+')); expect(stepOf(b.game).id).toBe('works');
    b.send({ type: 'lift', id: 'capacitor' }); for (let i = 0; i < 20_000 && !('mended' in b.game.found); i++) b.tick(1 / 60, spent()); expect(b.game.found.mended).toBe(FLAPS); expect(stepOf(b.game).id).toBe('changed');
  }, 20_000);
  test('the sound of something coming on is played when it comes on, not after every change', () => {
    const b = mender(but(handMixer, 'dial', { ohms: 5000 }), function* () { return true; }), heard: (string | null)[] = []; const tick = () => { const was = b.game; b.tick(1 / 60); if (b.game !== was) heard.push(b.game.event); };
    tick(); expect(heard).toContain('lit'); heard.length = 0; for (const n of [6000, 7000, 8000]) { b.send({ type: 'set', id: 'dial', ohms: n }); tick(); tick(); } expect(heard).not.toContain('lit');
  });
});

describe('getting a mat back', () => {
  test('a mat wiped with a finger on its button comes back with nobody pressing it, and nothing set off', () => {
    const b = open(stairLight); run(b, 0.1); b.send({ type: 'hold', id: 'button', down: true }); b.send({ type: 'choose', index: 2 }); b.paused = true; b.send({ type: 'undo' }); expect(b.game.board.placed.find(p => p.part.id === 'button')!.part).toMatchObject({ down: false }); expect(b.now!.amps('bulb')).toBeLessThan(0.001); b.paused = false; run(b, 0.2); expect(b.now!.amps('bulb')).toBeLessThan(0.001);
  });
  test('whatever wipes a mat can be undone, until something else is changed', () => {
    for (const how of [{ type: 'again' }, { type: 'choose', index: 2 }] as Action[]) {
      const b = open(stairLight), before = b.send({ type: 'lift', id: 'bulb' }).board; expect(b.game.wiped).toBeFalsy(); b.send(how); expect(b.game.wiped).toBe(true); b.send(measure('+')); run(b, 0.1); expect(b.game.wiped).toBe(true);
      expect(b.send({ type: 'undo' }).board.placed).toEqual(before.placed); expect(b.game.wiped).toBeFalsy(); b.send(how); b.send({ type: 'place', part: wire('x'), a: post(3, 3), b: post(3, 4) }); expect(b.game.wiped).toBeFalsy();
    }
  });
});

describe('the back of the mat', () => {
  const says = (b: Bench) => schematic(b.game.board, b.steady, 'x', symbols);
  test('says what flows through a part whichever leg it flows in at, and where all its legs are', () => {
    const chip: Part = { id: 'chip', name: 'Comparator chip', kind: 'chip', type: 'comparator' }, b = open([box(), at(chip, post(2, 0), post(1, 0)), at(wire('up'), post(1, 0), '+'), at(wire('down'), post(2, 3), '-')]); run(b, 0.1); expect(b.now!.amps('chip', 7)).toBeGreaterThan(4e-4);
    expect(says(b)).toMatch(/Comparator chip, leg 1 at row 3, column 1, (?:a trickle of current|current flowing)\./); expect(says(b)).toMatch(/data-id="chip" class="live"/);
    const c = open([box(), at({ id: 't', name: 'Transistor', kind: 'transistor' }, post(1, 1), post(0, 1)), at(ohms(1000), post(1, 1), post(1, 0)), at(wire('w'), post(1, 0), '+'), at(wire('w2'), post(2, 1), '-')]); run(c, 0.1); // its load side is joined to nothing
    expect(says(c)).toMatch(/Transistor, middle leg at row 2, column 2, load side at row 1, column 2, third leg at row 3, column 2, current flowing\./);
  });
  test('and it does not flicker with the pulses of a mixer', () => { const b = open(handMixer), seen = new Set<string>(); run(b, 1.5); for (let i = 0; i < 12; i++) { run(b, 0.25); seen.add(/Transistor[^.]*\./.exec(says(b))![0]); } expect([...seen]).toHaveLength(1); });
});
test("the speed test's verdict goes by the time a frame has, not by the whole second", () => {
  expect(verdict(0.05)).toMatch(/keeps up/); expect(verdict(0.22)).toMatch(/keeps up/); expect(verdict(0.31)).not.toMatch(/keeps up/); expect(verdict(0.31)).toMatch(/slow/); expect(verdict(1.4)).toMatch(/slow/); expect(verdict(1.4)).not.toBe(verdict(0.31));
});
