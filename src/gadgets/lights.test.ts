import { expect, test } from 'vitest';
import { play, read, readouts, showVolts, start, stepOf, type Action, type Game } from '../game/game';
import { post, type Part } from '../mat/board';
import { lights, THIRD } from './lights';

const run = (g: Game, ...actions: Action[]) => actions.reduce(play, g);
const spare = (id: string) => lights.spares.find(s => s.id === id)!.make();
const choose = (g: Game, label: string) => play(g, { type: 'choose', index: stepOf(g).choices!.findIndex(c => c.label === label) });
const ends = (id: string) => lights.start.find(p => p.part.id === id)!;
const across = (id: string, flip = false): Action[] => { const { a, b } = ends(id); return (flip ? [b, a] : [a, b]).map(p => ({ type: 'measure', post: p })); };
const press: Action = { type: 'press', id: 'switch' };
const lift = (id: string): Action => ({ type: 'lift', id });
const newBulb = (id = 'b6'): Action => ({ type: 'swap', id, part: spare('bulb') });
const bridge = (id: string): Action => ({ type: 'swap', id, part: { ...spare('wire') } });
const testOld = (g: Game, id: string) => play(g, { type: 'test', part: g.aside.find(p => p.id === id)! });
const title = (g: Game) => read(stepOf(g).title, g), body = (g: Game) => read(stepOf(g).body, g);
const mended = () => choose(run(start(lights), press, ...across('b5'), ...across('b6'), newBulb()), 'What about a third string?');

test('as found: the good dark bulbs have nothing across them, the blown one has it all', () => {
  const g = run(start(lights), press, ...across('b2'), ...across('b5'), ...across('b6'));
  expect(['b2', 'b5', 'b6'].map(id => showVolts(g.across[id]!))).toEqual(['1.5', '0.0', '6.0']);
  expect(readouts(g).current).toBe('100 mA'); expect(g.say).toBe('6 V across bulb 6. The whole push is here.');
});

test('the whole story', () => {
  let g = run(start(lights), press); expect(g.stepId).toBe('measure');
  g = run(g, ...across('b5'), ...across('b6')); expect(g.stepId).toBe('blame');
  g = choose(g, 'Bulb 7'); expect(g.event).toBe('wrong');
  g = choose(g, 'Bulb 6'); expect(g.stepId).toBe('test');
  g = run(g, press, lift('b6')); g = play(g, { type: 'test', part: g.aside[0]! });
  expect(g.say).toContain('No path'); expect(g.stepId).toBe('mend');
  const { a, b } = ends('b6');
  g = run(g, { type: 'place', part: spare('bulb'), a, b }); expect(g.stepId).toBe('power');
  g = play(g, press); expect(g.stepId).toBe('works'); expect(g.event).toBe('lit'); expect(readouts(g).current).toBe('199 mA');
  g = choose(choose(g, 'What about a third string?'), "They'd stay the same"); expect(g.stepId).toBe('hang');
  g = choose(g, 'Hang the third string'); expect(g.stepId).toBe('answer'); expect(readouts(g).current).toBe('298 mA');
  expect(read(stepOf(choose(g, 'Finish')).body, choose(g, 'Finish'))).toContain('by measuring');
});

test('leads the other way round still count, and the minus sign is explained', () => {
  const g = run(start(lights), press, ...across('b5'), ...across('b6', true));
  expect(showVolts(g.across.b6!)).toBe('-6.0'); expect(g.say).toContain('the other way round'); expect(g.stepId).toBe('blame');
});

test('a wire in place of the bulb lights them, but is not a repair', () => {
  const g = run(start(lights), bridge('b6'), press);
  expect(lights.fixed(g.board)).toBe(false); expect(g.say).toContain('2.0 V'); expect(readouts(g).current).toBe('232 mA');
});

test('bridging a second bulb blows the rest, and spares alone can recover it', () => {
  let g = run(start(lights), press, bridge('b6'), bridge('b7'));
  expect(g.event).toBe('blown'); expect(g.board.placed.filter(p => p.part.fault).map(p => p.part.id)).toEqual(['b5', 'b8']);
  const row = g.board.placed.filter(p => [p.a, p.b].every(e => e.startsWith('r2'))).map(p => p.part.id);
  g = run(g, press, ...row.map(lift), ...[0, 1, 2, 3].map((c): Action => ({ type: 'place', part: spare('bulb'), a: post(2, c), b: post(2, c + 1) })), press);
  expect(lights.fixed(g.board)).toBe(true); expect(lights.lit(g.board)).toBe(true);
});

test('mended without measuring leads to the early card', () => {
  expect(run(start(lights), newBulb(), press).stepId).toBe('early');
});

test('nothing claims a push that is not there', () => {
  expect(run(start(lights), ...across('b6')).say).toContain('the switch is off');
  expect(run(start(lights), press, lift('w6'), ...across('b6')).say).toBe('0.0 V between those posts.');
});

// Everything below: whatever order things are done in, the words have to stay true.

test('the first lead says what to do next, and a lone lead claims nothing', () => {
  const g = run(start(lights), press, across('b5')[0]!);
  expect(g.say).toBe('Red lead on. Now tap where the black lead goes.');
  expect(play(g, across('b5')[0]!).say).toBe('');
});

test('a popped fuse or a missing battery explains the zeros', () => {
  const short: Action = { type: 'place', part: spare('wire'), a: ends('pack').a, b: ends('pack').b };
  expect(run(start(lights), short, ...across('b2')).say).toBe('Nothing anywhere: the fuse has popped.');
  expect(run(start(lights), press, lift('pack'), ...across('b2')).say).toBe("Nothing anywhere: there's no battery.");
});

test('finding the broken bulb by testing it counts as finding it', () => {
  let g = testOld(run(start(lights), press, press, lift('b6')), 'b6');
  expect(g.say).toBe("No path. Current can't get through bulb 6, so it's broken."); expect(g.stepId).toBe('mend');
  g = run(g, { type: 'place', part: spare('bulb'), a: ends('b6').a, b: ends('b6').b }, press);
  expect(g.stepId).toBe('works');
});

test('a test only calls a part broken when it is', () => {
  const say = (part: Part) => play(start(lights), { type: 'test', part }).say;
  expect(testOld(run(start(lights), lift('b7')), 'b7').say).toBe("15 ohms. Current can get through, so this one's fine.");
  expect(say(spare('switch'))).toContain('switched off'); expect(say(spare('switch'))).not.toContain('broken');
  expect(say(spare('wire'))).toContain("so this one's fine");
  expect(say(spare('lamp-bulb'))).toContain("isn't like the others");
  const blown = run(start(lights), press, bridge('b6'), bridge('b7'), lift('b5'));
  expect(testOld(blown, 'b5').say).toBe("No path. Current can't get through blown bulb 5, so it's broken.");
});

test('the measuring card only says one string works while one does', () => {
  expect(title(play(start(lights), press))).toBe("One string works. One doesn't.");
  expect(title(run(start(lights), press, { type: 'turn', id: 'pack' }))).toBe("One string works. One doesn't.");
  const changed = run(start(lights), press, bridge('b6'));
  expect(changed.stepId).toBe('measure'); expect(title(changed)).toBe('Something has changed');
  const ready = run(start(lights), press, press, newBulb());
  expect(ready.stepId).toBe('measure'); expect(body(ready)).toContain('Turn the switch on');
});

test('lifting a part to look at it is not treated as a mistake', () => {
  for (const [id, words] of [['b2', 'Bulb 2 is off the mat'], ['b6', 'Bulb 6 is off the mat'], ['w3', 'The wire is off the mat'], ['pack', 'The 6 V pack is off the mat']] as const) {
    const g = run(start(lights), press, lift(id));
    expect(g.stepId).toBe('measure'); expect(title(g)).toBe("There's a gap now"); expect(body(g)).toContain(words);
  }
  expect(body(run(start(lights), press, lift('b5'), lift('b7')))).toContain('2 parts are off the mat');
  const moved = run(start(lights), press, lift('b5'));
  expect(title(play(moved, { type: 'place', part: moved.aside[0]!, a: post(3, 0), b: post(3, 1) }))).toBe('Something has changed');
});

test('the wrong bulb in the gap is explained with its own readings', () => {
  const g = run(start(lights), { type: 'swap', id: 'b6', part: spare('lamp-bulb') }, press);
  expect(lights.fixed(g.board)).toBe(false);
  expect(g.say).toBe('The lamp bulb takes 3.4 V of the push, which leaves the small bulbs in its row with 0.9 V each. This string needs small bulbs all the way along.');
});

test('too bright is blamed on a wire only when a wire did it', () => {
  expect(run(start(lights), press, bridge('b6')).say).toContain('Fit a bulb there, not a wire.');
  const beside = run(start(lights), newBulb(), press, { type: 'place', part: spare('wire'), a: ends('b7').a, b: ends('b7').b });
  expect(beside.say).toContain('2.0 V'); expect(beside.say).toContain('lift the wire off'); expect(beside.say).not.toContain('not a wire');
});

test('the repair instructions fit what is on the mat', () => {
  const blamed = choose(run(start(lights), press, ...across('b5'), ...across('b6')), 'Bulb 6');
  const tested = testOld(run(blamed, press, lift('b6')), 'b6'), { a, b } = ends('b6');
  expect(tested.stepId).toBe('mend'); expect(body(tested)).toContain('the two posts in the gap');
  const back = play(tested, { type: 'place', part: tested.aside[0]!, a, b });
  expect(back.stepId).toBe('mend'); expect(body(back)).toContain('tap bulb 6');
  expect(body(play(tested, { type: 'place', part: spare('lamp-bulb'), a, b }))).toContain('tap the lamp bulb');
  expect(body(play(tested, { type: 'place', part: spare('wire'), a, b }))).toContain('lift it off');
  expect(body(play(tested, lift('b1')))).toContain('Bulb 1 is off the mat. Put it back');
  expect(run(tested, lift('b1'), { type: 'stuck' }, { type: 'stuck' }).say).toBe("If it isn't in your hand, tap Old bulb 1 in the tray. Then tap the post on each side of the gap. Or press Reset.");
  const blown = run(tested, { type: 'place', part: spare('wire'), a, b }, bridge('b7'), press);
  expect(blown.event).toBe('blown'); expect(body(blown)).toContain('every blown bulb');
});

test('the test card fits whether bulb 6 is on the mat or off it', () => {
  const blamed = choose(run(start(lights), press, ...across('b5'), ...across('b6')), 'Bulb 6');
  expect(body(blamed)).toContain('Switch off, lift bulb 6'); expect(body(play(blamed, press))).toMatch(/^Lift bulb 6/);
  const off = run(blamed, lift('b6'));
  expect(off.stepId).toBe('test'); expect(body(off)).toContain('Bulb 6 is off the mat');
  expect(run(off, { type: 'stuck' }, { type: 'stuck' }).say).toContain('Old bulb 6');
});

test('the third string can go up with the switch off, and the card keeps up', () => {
  let g = choose(mended(), "They'd get dimmer");
  g = choose(play(g, press), 'Hang the third string');
  expect(g.stepId).toBe('hang'); expect(body(g)).toContain('turn the switch on');
  expect(choose(g, 'Hang the third string').say).toBe("That's already on the mat.");
  expect(play(g, press).stepId).toBe('answer');
  expect(THIRD).toHaveLength(6);
});

test('hanging the third string by hand before guessing counts too', () => {
  const g = run(mended(), ...THIRD.map((p): Action => ({ type: 'place', ...p })));
  expect(g.stepId).toBe('answer');
});

test('the ending only praises measuring if they measured', () => {
  let g = choose(run(start(lights), newBulb(), press), 'Carry on'); expect(g.stepId).toBe('works');
  g = choose(choose(choose(g, 'What about a third string?'), "They'd get brighter"), 'Hang the third string');
  expect(body(choose(g, 'Finish'))).not.toContain('You found');
});

test('they stay lit with the switch off only when something goes round it', () => {
  const round = run(start(lights), { type: 'place', part: spare('wire'), a: ends('switch').a, b: ends('switch').b });
  expect(round.say).toBe('Some of these stay lit with the switch off. The push has found a way round it.');
  expect(run(start(lights), press, newBulb()).say).toContain('switch off first');
  const none = run(start(lights), lift('switch'), { type: 'place', part: spare('wire'), a: ends('switch').a, b: ends('switch').b });
  expect(none.say).toBe("They light, but there's no switch to turn them off.");
});

test('fairy lights are gentle: they never warm the room as much as the lamp', () => {
  expect(lights.warmth(start(lights))).toBe(0);
  expect(lights.warmth(run(start(lights), press))).toBeCloseTo(0.2, 5);
  expect(lights.warmth(choose(choose(mended(), "They'd stay the same"), 'Hang the third string'))).toBeCloseTo(0.4, 5);
});

// Found by the stage 2 review. Each one was a card that could say something untrue, or lead nowhere.

const put = (id: string, a: string, b: string): Action => ({ type: 'place', part: spare(id), a, b });
const place = (id: string, from: Game): Action => ({ type: 'place', part: from.aside.find(p => p.id === id)!, a: ends(id).a, b: ends(id).b });
const byHand = THIRD.map(({ part, a, b }) => put(part.kind === 'wire' ? 'wire' : 'bulb', a, b));
const blamed = () => choose(run(start(lights), press, ...across('b5'), ...across('b6')), 'Bulb 6');
const last = (g: Game) => run({ ...g, hint: 0 }, { type: 'stuck' }, { type: 'stuck' }).say;

test('a third string built by hand does not mend the second', () => {
  const g = run(start(lights), press, ...byHand);
  expect(lights.fixed(g.board)).toBe(false); expect(g.stepId).toBe('measure'); expect(title(g)).toBe('Something has changed');
  const later = run(blamed(), press, ...byHand);
  expect(later.stepId).not.toBe('power'); expect(run(later, lift('b6'), press).stepId).not.toBe('works');
  // and neither does one beside a string that a wire has made too bright
  expect(lights.fixed(run(start(lights), bridge('b6'), ...byHand).board)).toBe(false);
  // but moving the whole second string down a row is a fair repair
  const moved = run(start(lights), ...['b5', 'b6', 'b7', 'b8'].map(lift), ...byHand);
  expect(lights.fixed(moved.board)).toBe(true);
});

test('testing the old bulb after mending them is not how they found it', () => {
  let g = run(start(lights), press, newBulb('b5'), newBulb('b6'));
  expect(g.stepId).toBe('early');
  g = testOld(g, 'b6'); expect(g.stepId).toBe('early');
  g = choose(choose(choose(choose(g, 'Carry on'), 'What about a third string?'), "They'd get dimmer"), 'Hang the third string');
  expect(body(choose(g, 'Finish'))).not.toContain('You found');
});

test('at the mending step, one new bulb is asked for whenever one would do', () => {
  const tested = testOld(run(blamed(), press, lift('b6')), 'b6');
  const other = run(tested, place('b6', tested), newBulb('b6'), lift('b1')); // mended, then bulb 1 comes off
  expect(other.stepId).toBe('mend'); expect(body(other)).toContain('the two posts in the gap');
  // bulbs 5 and 6 change places, to see whether the fault follows the bulb
  let g = run(blamed(), press, lift('b5'), lift('b6'));
  const [five, six] = ['b5', 'b6'].map(id => g.aside.find(p => p.id === id)!) as [Part, Part];
  g = run(g, { type: 'place', part: six, a: ends('b5').a, b: ends('b5').b }, { type: 'place', part: five, a: ends('b6').a, b: ends('b6').b });
  g = testOld(play(g, lift('b6')), 'b6');
  expect(g.stepId).toBe('mend'); expect(body(g)).toContain('the two posts in the gap');
});

test('at the mending step, the fuse, a way round the switch and missing parts have their own words', () => {
  const tested = testOld(run(blamed(), press, lift('b6')), 'b6'), { a, b } = ends('switch');
  const round = run(tested, put('wire', a, b), put('bulb', ends('b6').a, ends('b6').b));
  expect(round.stepId).toBe('mend'); expect(body(round)).toContain('a way round the switch');
  const short = run(tested, put('wire', ends('pack').a, ends('pack').b));
  expect(body(short)).toContain('Lift it off, then press the fuse');
  const shorting = short.board.placed.at(-1)!.part.id;
  expect(body(play(short, lift(shorting)))).toContain('until you press it');
  // a short that only the switch completes is still there while the switch is off
  const past = run(tested, press, put('wire', ends('switch').b, ends('pack').b), press);
  expect(past.board.fuse).toBe('popped'); expect(body(past)).toContain('Lift it off, then press the fuse');
  expect(body(run(tested, lift('w5')))).toContain('The wire is off the mat. Put it back'); expect(body(run(tested, lift('w5'), lift('switch')))).toContain('2 parts are off the mat. Put them back');
  for (const g of [tested, round, short, run(tested, lift('b1')), run(tested, lift('w5'))]) expect(body(g) + last(g)).not.toContain("won't do it");
});

test('after bulbs blow, the card asks for new ones and never leads to readings of nothing', () => {
  let g = run(start(lights), press, bridge('b6'), bridge('b7'));
  expect(title(g)).toBe('2 bulbs have blown'); expect(body(g)).toContain('swap each blown bulb'); expect(last(g)).toContain('New bulb');
  for (const id of ['b6', 'b7']) {
    const wire = g.board.placed.find(p => p.part.kind === 'wire' && p.a === ends(id).a && p.b === ends(id).b)!.part.id;
    g = play(g, { type: 'swap', id: wire, part: g.aside.find(p => p.id === id)! });
  }
  expect(title(g)).toBe('2 bulbs have blown');
  g = run(g, newBulb('b5'), newBulb('b8')); expect(title(g)).toBe('Something has changed');
  g = run(g, ...across('b7'), ...across('b6')); expect(showVolts(g.across.b6!)).toBe('6.0'); expect(g.stepId).toBe('blame');
});

test('with the fuse popped, the card is about the fuse', () => {
  const g = run(start(lights), press, put('wire', ends('pack').a, ends('pack').b));
  expect(title(g)).toBe('The fuse has popped'); expect(body(g)).toContain('press the fuse');
});

test('it never sends anyone to a dark bulb when none is dark', () => {
  const { a, b } = ends('switch'), g = run(start(lights), press, newBulb(), press, put('wire', a, b));
  expect(g.stepId).toBe('measure'); expect(title(g)).toBe("They light, but the switch doesn't work"); expect(body(g)).not.toContain('dark bulb and');
  expect(body(run(start(lights), press, bridge('b6')))).not.toMatch(/tap one end of a dark bulb/i);
});

test('it only says each string gets the full push while it does', () => {
  const lifted = run(start(lights), press, lift('w4'));
  const laid = play(lifted, { type: 'place', part: lifted.aside[0]!, a: post(3, 0), b: post(3, 1) });
  expect(title(laid)).toBe('Something has changed');
  const greedy = run(start(lights), press, lift('w5'), put('lamp-bulb', post(0, 0), post(1, 0)));
  expect(body(greedy)).not.toContain('full push');
});

test('6 V across bulb 6 counts wherever bulb 6 is', () => {
  let g = run(start(lights), press, lift('b5'), lift('b6'));
  const part = (id: string) => g.aside.find(p => p.id === id)!;
  g = run(g, { type: 'place', part: part('b6'), a: ends('b5').a, b: ends('b5').b }, { type: 'place', part: part('b5'), a: ends('b6').a, b: ends('b6').b });
  expect(run(g, ...across('b5'), newBulb('b6')).stepId).toBe('works'); // measured where bulb 5 was, which is where bulb 6 is now
});

test('a third string with a gap in it is described as it is', () => {
  let g = choose(play(choose(mended(), "They'd get dimmer"), press), 'Hang the third string');
  g = play(g, lift('b9')); expect(body(g)).toContain('gap'); expect(last(g)).not.toContain('Tap Hang the third string');
  g = play(g, put('bulb', post(3, 0), post(3, 1))); expect(body(g)).toContain('turn the switch on');
  expect(choose(g, 'Hang the third string').say).toBe("That's already on the mat.");
});

test('what three strings take is said in a way that stays true when one comes down', () => {
  const g = choose(choose(mended(), "They'd get dimmer"), 'Hang the third string');
  expect(body(g)).toContain('300 mA'); expect(body(g)).not.toContain('now feeds');
});

test('hints and offers fit: the switch when they are mended, and no testing of a battery', () => {
  const ready = run(start(lights), press, press, newBulb());
  expect(title(ready)).toBe('Did that do it?'); expect(last(ready)).toBe('Tap Switch: off.');
  expect(body(run(start(lights), press, lift('pack')))).toMatch(/^The 6 V pack is off the mat\. Put it back, and read/);
});

test('a bulb that has blown is never asked to go back', () => {
  const tested = testOld(run(start(lights), press, press, lift('b6')), 'b6'), wire = spare('wire'), { a } = ends('b1'), { b } = ends('b2');
  const blown = run(tested, { type: 'place', part: wire, a, b }, press); expect(blown.event).toBe('blown');
  const g = run(blown, lift(wire.id), newBulb('b3'), lift('b4')); expect(g.aside.map(p => p.name)).toContain('Blown bulb 4');
  expect(body(g)).toBe('Bulb 4 is off the mat, and it has blown. Fit a new one from the tray where it was, or press Reset.'); expect(read(stepOf(g).hints[1], g)).toMatch(/^Take a new one from the tray/);
});
