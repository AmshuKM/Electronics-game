// The card and the meter must never say something that isn't true of the circuit on the mat.
import { expect, test } from 'vitest';
import { play, read, readouts, start, stepOf, type Action, type Game } from '../game/game';
import { post } from '../mat/board';
import { lamp } from './lamp';
import { lights } from './lights';
import { once } from './shared';
import { torch } from './torch';
import { train } from './train';

const A = post(0, 1), B = post(0, 2), C = post(1, 4), D = post(2, 4), PLUS = post(1, 0), MINUS = post(2, 0);
const run = (g: Game, ...actions: Action[]) => actions.reduce(play, g);
const spare = (id: string) => lamp.spares.find(s => s.id === id)!.make();
const press: Action = { type: 'press', id: 'switch' };
const at = (p: string): Action => ({ type: 'measure', post: p });
const put = (id: string, a: string, b: string): Action => ({ type: 'place', part: spare(id), a, b });
const lift = (id: string): Action => ({ type: 'lift', id });
const newWire = (): Action => ({ type: 'swap', id: 'old-wire', part: spare('wire') });
const all = [at(A), at(B), at(C), at(D)];
const choose = (g: Game, label: string) => play(g, { type: 'choose', index: stepOf(g).choices!.findIndex(c => c.label === label) });
const title = (g: Game) => read(stepOf(g).title, g), body = (g: Game) => read(stepOf(g).body, g);
const toGuess = () => choose(run(choose(run(start(lamp), press, ...all), 'Wire from B to C'), press, newWire(), press), 'What if I change the battery?');

test('measuring a post again moves the meter back to it', () => {
  expect(run(start(lamp), press, ...all, at(B)).probe).toBe(B);
});

test('it only says where the push stopped when the readings show it', () => {
  const skipped = run(start(lamp), put('wire', A, C), press, ...all);
  expect(skipped.stepId).toBe('measure'); expect(title(skipped)).toContain('It lights');
  for (const change of [{ type: 'turn', id: 'pack' }, lift('wire-a')] as Action[]) {
    const g = run(start(lamp), change, press, ...all);
    expect(g.stepId).toBe('measure'); expect(g.say).toContain('something has moved');
  }
  const small = run(start(lamp), { type: 'swap', id: 'pack', part: spare('pack3') }, press, ...all);
  expect(small.stepId).toBe('blame'); expect(title(small) + body(small)).not.toContain('6 V');
});

test('laying a 3 V pack on empty posts is not the experiment', () => {
  const g = choose(toGuess(), 'Half as bright');
  expect(play(g, put('pack3', post(3, 0), post(3, 1))).stepId).toBe('swap-pack');
  expect(play(toGuess(), put('pack3', post(3, 0), post(3, 1))).stepId).toBe('guess');
});

test('the ending only praises measuring if they measured', () => {
  const finish = (g: Game) => choose(run(choose(g, 'Half as bright'), { type: 'swap', id: 'pack', part: spare('pack3') }), 'Finish');
  expect(body(finish(toGuess()))).toContain('by measuring');
  const lucky = choose(choose(run(start(lamp), newWire(), press), 'Carry on'), 'What if I change the battery?');
  expect(body(finish(lucky))).not.toContain('You found the fault by measuring');
});

test('someone who measured B and C and then mended it is not asked how they knew', () => {
  expect(run(start(lamp), press, at(A), at(B), at(C), newWire()).stepId).toBe('works');
});

test('putting the old wire back after an early fix picks the story up again', () => {
  let g = run(start(lamp), newWire(), press);
  expect(g.stepId).toBe('early');
  expect(play(g, press).stepId).toBe('early'); // switched off, but still mended
  const fitted = g.board.placed.find(p => p.a === B && p.b === C)!.part.id;
  g = play(g, { type: 'swap', id: fitted, part: g.aside[0]! });
  expect(g.stepId).toBe('measure');
  g = choose(run(g, ...all), 'Wire from B to C');
  expect(run(g, press, newWire(), press).stepId).toBe('works');
});

test('the repair instructions fit what is on the mat', () => {
  const blamed = run(start(lamp), press, ...all);
  expect(body(run(choose(blamed, 'Wire from B to C'), press))).toContain('tap the old one');
  const lifted = run(blamed, lift('old-wire'), press);
  expect(lifted.stepId).toBe('mend'); expect(body(lifted)).toContain('tap B and C');
  expect(run(lifted, { type: 'stuck' }, { type: 'stuck' }).say).toContain('tap B, then C');
  expect(body(play(lifted, lift('bulb')))).toContain('The bulb is off the mat. Put it back');
});

test('before the lamp is lit, the card follows the mat', () => {
  const ready = run(choose(run(start(lamp), press, ...all), 'Wire from B to C'), press, newWire());
  expect(ready.stepId).toBe('power');
  expect(play(ready, lift('bulb')).stepId).toBe('mend');
});

test('remarks never give a false reason', () => {
  const skip = spare('wire');
  const unskipped = run(start(lamp), { type: 'place', part: skip, a: A, b: C }, lift(skip.id));
  expect(unskipped.say).not.toContain('switch off first');
  expect(run(start(lamp), lift('switch'), at(B)).say).toBe('0.0 V here.');
  expect(run(start(lamp), { type: 'turn', id: 'pack' }, at(A)).say).toBe('0.0 V here.');
  expect(run(start(lamp), put('wire', PLUS, B), at(B)).say).toBe('6.0 V here.');
  expect(run(start(lamp), press, lift('wire-back'), at(D)).say).toBe('0.0 V here.');
  const noSwitch = run(start(lamp), newWire(), lift('switch'), put('wire', A, B));
  expect(noSwitch.say).toBe("It lights, but there's no switch to turn it off.");
});

test('the fuse says so when it pops again', () => {
  const g = run(start(lamp), put('wire', PLUS, MINUS), { type: 'reset-fuse' });
  expect(g.event).toBe('fuse'); expect(g.say).toContain('It popped again');
});

test('the readouts describe the whole mat, not just the first pack', () => {
  const lit = run(start(lamp), newWire(), press);
  expect(readouts(lit)).toEqual({ battery: '6 V', current: '100 mA', power: '0.60 W' });
  const second = run(lit, lift('wire-a'), lift('wire-back'), put('pack6', post(3, 3), post(3, 4)), put('wire', post(3, 3), A), put('wire', post(3, 4), D));
  expect(readouts(second)).toEqual({ battery: '2 packs', current: '100 mA', power: '0.60 W' });
  const beside = run(lit, put('pack6', post(3, 0), post(3, 1)), put('wire', PLUS, post(3, 0)), put('wire', MINUS, post(3, 1)));
  expect(readouts(beside)).toEqual({ battery: '2 packs', current: '100 mA', power: '0.60 W' });
  expect(readouts(run(start(lamp), lift('pack'))).battery).toBe('None');
});

test('with a blown bulb on the mat, the repair card asks for a new one', () => {
  const pop = run(choose(run(start(lamp), press, ...all), 'Wire from B to C'), press, newWire(), lift('wire-a'),
    put('pack6', post(0, 0), PLUS), put('wire', post(0, 0), A), press);
  expect(pop.event).toBe('blown');
  const g = play(pop, press); expect(g.stepId).toBe('mend');
  expect(body(g)).toContain('blown bulb'); expect(body(g)).not.toContain('has moved');
});

test('mended the safe way, with the switch off, nothing is called broken', () => {
  const g = run(start(lamp), press, press, newWire());
  expect(g.stepId).toBe('measure'); expect(title(g)).toBe('Did that do it?'); expect(body(g)).not.toContain('broken');
  expect(run(g, { type: 'stuck' }, { type: 'stuck' }).say).toBe('Tap Switch: off.');
});

test('a bulb that blows before the fault is found is not hidden', () => {
  // two packs in a row and a wire round the snapped one
  const g = run(start(lamp), press, lift('wire-a'), put('pack6', post(0, 0), PLUS), put('wire', post(0, 0), A), put('wire', A, C));
  expect(g.event).toBe('blown'); expect(title(g)).toBe('The bulb has blown'); expect(body(g)).toContain('new one');
});

test('the lamp asks for one wire whenever one would do, and names the right place', () => {
  const g = run(choose(run(start(lamp), press, ...all), 'Wire from B to C'), press, newWire(), lift('wire-a'));
  expect(g.stepId).toBe('mend'); expect(body(g)).toContain('the two posts in the gap'); expect(body(g)).not.toContain('B and C');
  const round = run(choose(run(start(lamp), press, ...all), 'Wire from B to C'), press, put('wire', A, B), newWire());
  expect(body(round)).toContain('a way round the switch');
});

test('once mended, the card stops saying it works if it no longer does', () => {
  let g = choose(run(start(lamp), newWire(), press), 'Carry on');
  expect(title(g)).toBe('Let there be lamp');
  const off = play(g, lift('bulb'));
  expect(title(off)).toBe("It isn't working properly now"); expect(body(off)).toContain('press Reset');
  expect(title(play(off, { type: 'place', part: off.aside.find(p => p.id === 'bulb')!, a: C, b: D }))).toBe('Let there be lamp');
  g = choose(run(choose(choose(g, 'What if I change the battery?'), 'Half as bright'), { type: 'swap', id: 'pack', part: spare('pack3') }), 'Finish');
  expect(title(g)).toBe('The lamp works again');
  expect(title(play(g, put('wire', A, C)))).toBe("It isn't working properly now"); // lit, but the switch no longer works it
});

test('the first card never asks for a switch that is not there', () => {
  for (const gadget of [lamp, lights, torch, train]) {
    const g = run(start(gadget), lift('switch')), hint = (n: 0 | 1) => read(stepOf(g).hints[n], g);
    expect(g.stepId).toBe('try'); expect(body(g), gadget.id).toBe("There's no switch on the mat. Put one back where it was, then press it.");
    expect([hint(0), hint(1)]).toEqual(["There's one in the tray.", 'Tap New switch, then tap the two posts where it was.']);
    const { a, b } = gadget.start.find(p => p.part.id === 'switch')!, back = play(g, { type: 'place', part: gadget.spares.find(s => s.id === 'switch')!.make(), a, b });
    expect(body(back)).toBe(body(start(gadget))); expect(read(stepOf(back).hints[1], back)).toMatch(/Switch: off/);
  }
});

test('a card is worked out once for each state of the game, however often it is read', () => {
  let times = 0;
  const card = once(g => { times++; return { title: g.stepId }; }), g = start(lamp), next = play(g, press);
  expect([card(g).title, card(g).title, card(next).title, card(g).title]).toEqual(['try', 'try', 'measure', 'try']); expect(times).toBe(2);
});

test('with the fuse popped, no first card asks for the switch', () => {
  for (const gadget of [lamp, lights, torch, train]) {
    const { a, b } = gadget.start.find(p => p.part.kind === 'pack')!, g = play(start(gadget), { type: 'place', part: gadget.spares.find(s => s.id === 'wire')!.make(), a, b });
    expect(g.stepId).toBe('try'); expect(title(g), gadget.id).toBe('The fuse has popped'); expect(body(g)).toContain('press the fuse'); expect(read(stepOf(g).hints[0], g)).toContain('fuse');
  }
});

test('two or more extra batteries that pop the fuse are all named, and lifting them off ends the trouble', () => {
  const part = (gadget: typeof lamp, id: string) => gadget.spares.find(s => s.id === id)!.make(), on = (gadget: typeof lamp, id: string, a: string, b: string): Action => ({ type: 'place', part: part(gadget, id), a, b });
  // on the lamp each is joined to the first back to front, by wires of its own. On the train each lies across a wire. Either way, taking one off still leaves the other
  const back = (a: string, b: string) => [on(lamp, 'pack6', a, b), on(lamp, 'wire', MINUS, a), on(lamp, 'wire', PLUS, b)];
  for (const [gadget, actions] of [[lamp, [...back(post(3, 0), post(3, 1)), ...back(post(3, 2), post(3, 3))]], [train, [on(train, 'pack', post(1, 0), post(0, 0)), on(train, 'pack', post(3, 0), post(3, 1))]]] as const) {
    const g = run(start(gadget), ...actions); expect(title(g), gadget.id).toBe('The fuse has popped');
    expect(body(g), gadget.id).toBe('There are 2 extra batteries on the mat, and together they let too much current through. Lift them off, then press the fuse.');
    expect(read(stepOf(g).hints[1], g)).toBe('Tap each extra 6 V pack, then Lift off. Then tap Press the fuse.');
    const extras = g.board.placed.filter(p => p.part.kind === 'pack' && p.part.id !== 'pack').map(p => lift(p.part.id)), after = run(g, ...extras, { type: 'reset-fuse' });
    expect(extras).toHaveLength(2); expect(after.board.fuse, gadget.id).toBe('ok'); expect(title(after), gadget.id).not.toBe('The fuse has popped');
  }
});
