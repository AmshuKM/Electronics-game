import { expect, test } from 'vitest';
import { meterShows, play, read, readouts, start, stepOf, type Action, type Game } from '../game/game';
import { canPlace, COLS, isBlown, post, ROWS, settle, withSwitches, type Part } from '../mat/board';
import { torch } from './torch';

const run = (g: Game, ...actions: Action[]) => actions.reduce(play, g);
const spare = (id: string) => torch.spares.find(s => s.id === id)!.make();
const choose = (g: Game, label: string) => play(g, { type: 'choose', index: stepOf(g).choices!.findIndex(c => c.label === label) });
const ends = (id: string) => torch.start.find(p => p.part.id === id)!;
const across = (id: string, flip = false): Action[] => { const { a, b } = ends(id); return (flip ? [b, a] : [a, b]).map(p => ({ type: 'measure', post: p })); };
const press: Action = { type: 'press', id: 'switch' };
const lift = (id: string): Action => ({ type: 'lift', id });
const put = (id: string, a: string, b: string): Action => ({ type: 'place', part: spare(id), a, b });
const fill = (id: string, at: string): Action => put(id, ends(at).a, ends(at).b);
const swap = (id: string, by: string): Action => ({ type: 'swap', id, part: spare(by) });
const back = (g: Game, id: string): Action => ({ type: 'place', part: g.aside.find(p => p.id === id)!, a: ends(id).a, b: ends(id).b });
const testOld = (g: Game, id = 'resistor') => play(g, { type: 'test', part: g.aside.find(p => p.id === id)! });
const title = (g: Game) => read(stepOf(g).title, g), body = (g: Game) => read(stepOf(g).body, g);
const last = (g: Game) => run({ ...g, hint: 0 }, { type: 'stuck' }, { type: 'stuck' }).say;
const ledId = (g: Game) => g.board.placed.find(p => p.part.kind === 'led')!.part.id;
const newest = (g: Game) => g.board.placed.at(-1)!.part.id;

/** Knows the old LED is dead, switched off. */
const blamed = () => choose(run(start(torch), press, ...across('led'), press), 'The LED is dead');
/** Has seen a new one die and tested the resistor, which is off the mat. Switched off, with the dead LED still there. */
const found = () => testOld(run(blamed(), swap('led', 'led'), press, press, lift('resistor')));
const mended = () => { const g = run(found(), fill('r68', 'resistor')); return run(g, swap(ledId(g), 'led'), press); };
const ended = () => { const g = choose(choose(mended(), 'What if the LED goes in backwards?'), 'It dies'), turnIt: Action = { type: 'turn', id: ledId(g) }; return run(g, turnIt, turnIt); };

test('the whole story, two dead LEDs and all', () => {
  let g = run(start(torch), press, ...across('led')); expect(g.stepId).toBe('dead'); expect(g.say).toBe("4.5 V across the LED, and it's still dark.");
  g = choose(g, 'The battery is flat'); expect(g.event).toBe('wrong');
  g = choose(g, 'The LED is dead'); expect(g.stepId).toBe('relight');
  g = play(g, { type: 'swap', id: 'led', part: spare('led') }); expect(g.event).toBe('blown'); expect(g.stepId).toBe('why');
  g = run(choose(g, 'Resistor'), press, { type: 'lift', id: 'resistor' }); expect(g.stepId).toBe('test');
  g = play(g, { type: 'test', part: g.aside.find(p => p.id === 'resistor')! }); expect(g.say).toContain('its stripes say 68'); expect(g.stepId).toBe('mend');
  expect(body(g)).toContain('dead LED on the mat');
  g = run(g, put('r68', post(0, 2), post(0, 3)), { type: 'swap', id: ledId(g), part: spare('led') }); expect(g.stepId).toBe('power');
  g = play(g, press); expect(g.stepId).toBe('works'); expect(body(g)).toContain('1.4 V across 68 ohms lets 20 mA through');
  g = play(g, { type: 'current', id: 'w3' }); expect(g.say).toBe("20 mA through this wire. It's the same all the way round the loop.");
  g = choose(choose(g, 'What if the LED goes in backwards?'), 'It stays dark'); expect(g.stepId).toBe('turn');
  g = run(g, press, { type: 'turn', id: ledId(g) }, press); expect(g.stepId).toBe('answer');
  g = run(g, press, { type: 'turn', id: ledId(g) }, press); expect(g.stepId).toBe('end'); expect(body(g)).toContain('the resistor was what broke');
});

test('which resistors will do', () => {
  const fit = (id: string) => run(start(torch), { type: 'swap', id: 'resistor', part: spare(id) }, { type: 'swap', id: 'led', part: spare('led') }, press);
  expect(['r10', 'r68', 'r100', 'r1000'].map(id => torch.fixed(fit(id).board))).toEqual([false, true, true, false]);
  expect(fit('r10').event).toBe('blown'); expect(fit('r1000').say).toContain('barely: 2 mA');
});

test('a new LED the wrong way round is explained, and never called dead', () => {
  const g = run(start(torch), press, ...across('led'), { type: 'choose', index: 1 }, press, { type: 'swap', id: 'led', part: spare('led') });
  const back = run(g, { type: 'turn', id: ledId(g) }, press);
  expect(back.event).not.toBe('blown'); expect(back.stepId).toBe('relight'); expect(body(back)).toContain('wrong way round'); expect(body(back)).not.toContain('dead');
});

test('mended without finding the fault leads to the early card', () => {
  const g = run(start(torch), swap('resistor', 'r68'), swap('led', 'led'), press);
  expect(g.stepId).toBe('early'); expect(g.event).toBe('lit'); expect(body(g)).toContain('put the old resistor back');
  expect(choose(g, 'Carry on').stepId).toBe('works');
});

test('two good resistors in a row still count', () => {
  const inRow = (g: Game) => run(g, lift('w2'), fill('r68', 'w2'), swap('led', 'led'), press);
  for (const g of [inRow(start(torch)), inRow(run(start(torch), swap('resistor', 'r68')))]) { expect(torch.fixed(g.board)).toBe(true); expect(torch.lit(g.board)).toBe(true); }
});

test('nothing claims a push or a current that is not there', () => {
  expect(run(start(torch), ...across('led')).say).toBe('0 V, but the switch is off. Turn it on and try again.');
  expect(run(start(torch), ...across('led')).did.has('traced')).toBe(false);
  expect(run(start(torch), { type: 'current', id: 'w3' }).say).toBe('0 mA. Nothing is flowing.');
  expect(run(start(torch), press, { type: 'current', id: 'w3' }).say).toBe('0 mA. Nothing is flowing.');
  expect(run(start(torch), press, lift('w1'), ...across('led')).say).toBe('0.0 V between those posts.');
});

const beside = (g: Game) => run(g, put('wire', post(1, 3), post(1, 4)), put('wire', post(2, 3), post(2, 4)), put('led', post(1, 4), post(2, 4)));

test('the sum only appears when it is the sum for this circuit', () => {
  const pair = beside(run(mended(), press));
  expect(torch.fixed(pair.board)).toBe(true); expect(pair.stepId).toBe('works'); expect(body(pair)).not.toContain('ohms lets'); expect(body(play(pair, press))).toContain("Ohm's law");
  const other = run(mended(), press), r = other.board.placed.find(p => p.part.kind === 'resistor')!.part.id;
  expect(body(run(other, swap(r, 'r100'), press))).toContain('1.5 V across 100 ohms lets 15 mA through');
});

// Everything below: whatever order things are done in, the words have to stay true.

test('there are no numbers along the top, and the room is only warmed a little', () => {
  expect(torch.readouts).toEqual([]); expect(readouts(mended()).battery).toBe('4.5 V');
  expect(torch.warmth(start(torch))).toBe(0); expect(torch.warmth(mended())).toBe(0.2);
});

test('whatever lets too much through, every new LED dies, and there is always another', () => {
  let g = run(start(torch), lift('resistor'), fill('wire', 'resistor'), press);
  for (let i = 0; i < 4; i++) {
    g = play(g, swap(ledId(g), 'led'));
    expect(g.event).toBe('blown'); expect(g.say).toBe('The LED died in a flash. It can take 30 mA, and more than that went through it.');
  }
});

test('leads the other way round still count, and the minus sign is explained', () => {
  const g = run(start(torch), press, ...across('led', true));
  expect(g.stepId).toBe('dead'); expect(meterShows(g).text).toBe('-4.5');
  expect(g.say).toBe("4.5 V across the LED, and it's still dark. The minus sign only means the leads are the other way round.");
});

test('4.5 V only says the LED is dead when it is the right way round, and the switch is what brings it there', () => {
  for (const change of [{ type: 'turn', id: 'led' }, { type: 'turn', id: 'pack' }] as Action[]) {
    const g = run(start(torch), change, press, ...across('led'));
    expect(g.stepId).toBe('measure'); expect(g.say).toContain('between those posts'); expect(title(g)).toBe('The LED is the wrong way round');
  }
  const round = run(start(torch), fill('wire', 'switch'), press, ...across('led'));
  expect(round.stepId).toBe('measure'); // "the push got through the switch" would be untrue
  // but a new wire, or a new battery, changes nothing that matters
  expect(run(start(torch), swap('w3', 'wire'), swap('pack', 'pack'), press, ...across('led')).stepId).toBe('dead');
});

test('the measuring card fits the mat', () => {
  expect(body(run(start(torch), press))).toBe("It's switched on, but dark. Read the push across the LED: tap the post at each end of it.");
  expect(body(run(start(torch), press, press))).toMatch(/^Turn the switch back on/);
  const gap = run(start(torch), press, lift('resistor'));
  expect(gap.stepId).toBe('measure'); expect(title(gap)).toBe("There's a gap now"); expect(body(gap)).toMatch(/^The 68 ohm resistor is off the mat\. You can test it/);
  expect(body(testOld(gap))).toContain('Fit a good one from the tray');
  expect(body(run(start(torch), press, lift('pack')))).toMatch(/^The 4.5 V pack is off the mat\. Put it back/);
  expect(title(run(start(torch), press, fill('wire', 'pack')))).toBe('The fuse has popped');
  expect(title(run(start(torch), press, lift('w3'), put('wire', post(3, 0), post(3, 1))))).toBe('Something has changed');
});

test('the card about a new LED fits the mat', () => {
  expect(body(blamed())).toBe('Swap in a new LED from the tray, then switch on.');
  expect(body(play(blamed(), press))).toMatch(/^Switch off, swap in a new LED/);
  const gap = run(blamed(), lift('led')); expect(gap.stepId).toBe('relight'); expect(body(gap)).toContain('where the old one was');
  const ready = play(gap, fill('led', 'led')); expect(body(ready)).toBe('The new LED is in. Now switch on.'); expect(last(ready)).toBe('Tap Switch: off.');
  const { a, b } = ends('led'), wrong = play(gap, put('led', b, a));
  expect(body(wrong)).toContain('wrong way round'); expect(last(wrong)).toBe('Tap the LED, then Turn round.');
  expect(body(run(gap, lift('resistor'), fill('led', 'led')))).toContain('The 68 ohm resistor is off the mat');
  const dim = run(gap, swap('resistor', 'r1000'), fill('led', 'led'), press);
  expect(dim.stepId).toBe('relight'); expect(body(dim)).toContain('Try a smaller number');
});

test('the old resistor is asked about wherever it is', () => {
  const g = choose(run(blamed(), swap('led', 'led'), press), 'Resistor');
  expect(g.stepId).toBe('test'); expect(body(g)).toContain('Switch off, lift it off'); expect(body(play(g, press))).toContain('Lift it off');
  const off = run(g, press, swap('resistor', 'r10'));
  expect(off.stepId).toBe('test'); expect(body(off)).toContain('The old resistor is off the mat'); expect(last(off)).toContain('Old 68 ohm resistor');
});

test('the repair card names what is still needed, and nothing else', () => {
  const g = found();
  expect(body(g)).toContain('Fit a resistor from the tray'); expect(body(g)).toContain('This LED can take 30 mA'); expect(last(g)).toBe('Fit the 68 ohm resistor and a new LED.');
  const good = run(g, fill('r68', 'resistor'));
  expect(title(good)).toBe('Fit a new LED'); expect(body(good)).toBe("There's a dead LED on the mat. Swap it for a new one from the tray.");
  const lit = run(g, swap(ledId(g), 'led')); expect(body(lit)).toContain('Fit a resistor from the tray'); expect(body(lit)).not.toContain('dead');
  // the old resistor again, or a plain wire
  expect(body(play(lit, back(g, 'resistor')))).toContain('Nothing there is holding the current back yet. Swap the old resistor');
  expect(body(play(lit, fill('wire', 'resistor')))).toContain('Nothing there is holding the current back yet. Lift the wire off');
  // a resistor that is there, but hasn't been tried
  const ten = play(lit, fill('r10', 'resistor')); expect(body(ten)).toMatch(/^Now switch on and see/); expect(last(ten)).toBe('Tap Switch: off.');
  const died = play(ten, press); expect(body(died)).toContain('Try a different resistor'); expect(body(died)).toContain('dead LED on the mat');
  const dim = run(lit, fill('r1000', 'resistor'), press); expect(body(dim)).toBe('The resistor is holding back too much. Try a smaller number.');
  // the LED turned round, missing, or the first dead one again
  const turned = run(lit, { type: 'turn', id: ledId(lit) }, fill('r68', 'resistor')); expect(body(turned)).toBe("The LED is the wrong way round, so it's blocking. Tap it and choose Turn round.");
  expect(body(run(lit, { type: 'turn', id: ledId(lit) }))).toContain('The LED is the wrong way round as well');
  expect(body(run(good, lift(ledId(good))))).toContain('where the old one was'); expect(body(run(g, lift(ledId(g))))).toContain('Fit a resistor from the tray and a new LED');
  expect(body(run(good, lift(ledId(good)), { type: 'turn', id: 'pack' }))).toContain('where the old one was'); // it can be turned once it's in
  // something else off the mat, a way round the switch, and the fuse
  expect(body(run(good, lift('w4')))).toContain('The wire is off the mat as well');
  const round = run(lit, fill('r68', 'resistor'), fill('wire', 'switch')); expect(round.stepId).toBe('mend'); expect(body(round)).toContain('a way round the switch');
  expect(body(run(lit, fill('wire', 'pack')))).toContain('press the fuse');
});

test('LEDs side by side that share too little current are not blamed on the resistor', () => {
  const g = beside(run(found(), fill('r68', 'resistor')));
  const three = run(g, swap(ledId(g), 'led'), put('wire', post(1, 3), post(1, 2)), put('led', post(1, 2), post(2, 2)), press);
  expect(torch.lit(three.board)).toBe(false); expect(three.say).toBe('They glow, but barely: the brightest gets 7 mA.');
  expect(body(three)).toContain('One LED with one resistor is enough');
});

test('two LEDs in a row stay dark, unharmed, and nothing says they work', () => {
  const g = run(mended(), press, lift('w3'), put('led', post(2, 3), post(2, 2)), press);
  expect(g.event).not.toBe('blown'); expect(torch.lit(g.board)).toBe(false); expect(torch.fixed(g.board)).toBe(false); expect(title(g)).toBe("It isn't working properly now");
});

test('a light the switch cannot turn off is not a repair', () => {
  const g = run(start(torch), swap('resistor', 'r68'), swap('led', 'led'), fill('wire', 'switch'));
  expect(torch.fixed(g.board)).toBe(false); expect(g.say).toBe("It lights, but the switch can't turn it off any more. The push has found a way round it.");
  expect(run(g, lift('switch')).say).toBe("It lights, but there's no switch to turn it off.");
  expect(run(mended(), swap('w3', 'wire')).say).toContain('switch off first');
});

test('an LED that would die the moment it is switched on is not a repair, even beside one that works', () => {
  // a second LED straight across the battery, after the switch
  const g = run(mended(), press, put('wire', post(0, 2), post(3, 2)), put('led', post(3, 2), post(3, 1)), put('wire', post(3, 1), post(2, 1)));
  expect(torch.fixed(g.board)).toBe(false); expect(play(g, press).event).toBe('blown');
});

test('what the meter says about a lifted part is true of that part', () => {
  const say = (part: Part) => play(start(torch), { type: 'test', part }).say;
  expect(testOld(run(start(torch), lift('resistor'))).say).toBe('0 ohms, but its stripes say 68. Current is going straight past it, through that blob of solder.');
  expect(testOld(run(start(torch), lift('led')), 'led').say).toBe('No path, either way round. This LED is dead.');
  expect(say(spare('led'))).toBe('It lets current through one way only, which is just what an LED should do.');
  expect(say(spare('r1000'))).toBe('1000 ohms, just as its stripes say.'); expect(say(spare('wire'))).toContain('fine'); expect(say(spare('pack'))).toContain('in volts');
});

test('current is only called the same all the way round when it is', () => {
  const pair = play(beside(run(mended(), press)), press), side = pair.board.placed.find(p => p.a === post(2, 3) && p.b === post(2, 4))!.part.id;
  expect(run(pair, { type: 'current', id: side }).say).toBe('11 mA through this wire.'); expect(run(pair, { type: 'current', id: 'w3' }).say).toBe('22 mA through this wire.');
  const loose = run(mended(), put('wire', post(3, 0), post(3, 1)));
  expect(run(loose, { type: 'current', id: newest(loose) }).say).toBe('0 mA. Nothing is flowing through this wire.');
});

test('the early card only asks for what has not been seen, and testing the old resistor answers it', () => {
  const died = run(blamed(), swap('led', 'led'), press, press, swap('resistor', 'r68')), g = run(died, swap(ledId(died), 'led'), press);
  expect(g.stepId).toBe('early'); expect(body(g)).toContain('test the old resistor on the meter'); expect(testOld(g).stepId).toBe('works');
  const still = run(start(torch), lift('w2'), fill('r68', 'w2'), swap('led', 'led'), press); // the old one is still on the mat
  expect(still.stepId).toBe('early'); expect(body(still)).toContain('lift the old resistor off');
});

test('turning the LED round, in whatever order', () => {
  const g = choose(mended(), 'What if the LED goes in backwards?'), id = ledId(g);
  const first = run(g, press, { type: 'turn', id }); expect(first.stepId).toBe('turn'); expect(body(first)).toContain('Now switch on'); // turned before guessing
  expect(run(g, { type: 'turn', id }).stepId).toBe('answer'); // with the switch still on
  const guessed = choose(g, 'It dies'); expect(body(guessed)).toBe('Switch off, tap the LED and choose Turn round, then switch on.'); expect(body(play(guessed, press))).toMatch(/^Tap the LED/);
  expect(last(guessed)).toContain('Turn round'); expect(last(guessed)).not.toContain('Pick an answer');
  expect(body(run(guessed, lift(id)))).toContain('new LED');
  const back = run(guessed, press, { type: 'turn', id }, press); expect(body(back)).toContain('Turn it back round and it will light again'); expect(last(back)).toContain('Turn round');
  // with nothing to protect it, turning it back would kill it, so the card must not promise a light
  const bare = run(back, press, lift(back.board.placed.find(p => p.part.kind === 'resistor')!.part.id), fill('wire', 'resistor'));
  expect(bare.stepId).toBe('answer'); expect(body(bare)).not.toContain('will light again'); expect(body(bare)).toContain('holding the current back');
  const dead = run(bare, { type: 'turn', id }, press); expect(dead.event).toBe('blown'); expect(title(dead)).not.toContain('not dead');
});

test('one of two LEDs turned round still gets its answer', () => {
  const pair = beside(run(choose(choose(mended(), 'What if the LED goes in backwards?'), 'It dies'), press));
  const g = run(pair, { type: 'turn', id: newest(pair) }, press);
  expect(g.stepId).toBe('answer'); expect(run(g, press, { type: 'turn', id: newest(pair) }).stepId).toBe('end');
});

test('whatever someone does, the card never says something that is not so', () => {
  let seed = 7;
  const pick = <T>(from: readonly T[]) => from[(seed = (seed * 16807) % 2147483647) % from.length]!;
  const posts = Array.from({ length: ROWS * COLS }, (_, i) => post(Math.floor(i / COLS), i % COLS));
  const seen = new Set<string>();
  const from = [() => start(torch), () => run(start(torch), press, ...across('led')), blamed, () => run(blamed(), swap('led', 'led')), found, () => play(mended(), press), () => run(found(), swap('w3', 'wire'), fill('r68', 'resistor')), () => choose(mended(), 'What if the LED goes in backwards?'), ended];
  for (let game = 0; game < 72; game++) {
    let g = from[game % from.length]!();
    for (let i = 0; i < 40; i++) {
      const placed = g.board.placed.length ? g.board.placed : torch.start, { part } = pick(placed), held = pick([...torch.spares.map(s => s.make()), spare('led'), spare('r68'), ...g.aside]);
      const same = g.board.placed.filter(p => p.part.kind === held.kind), a = pick(posts), b = pick(posts), home = pick(torch.start), lead = pick(placed);
      const fits = (x: string, y: string) => (canPlace(g.board, held, x, y) === 'ok' ? [{ type: 'place', part: held, a: x, b: y } as const] : []);
      const actions: Action[] = [
        press, press, press, { type: 'reset-fuse' }, { type: 'measure', post: lead.a }, { type: 'measure', post: lead.b }, { type: 'current', id: part.id }, { type: 'test', part: held },
        { type: 'choose', index: pick([0, 1, 2, 3]) }, { type: 'choose', index: pick([0, 1, 2, 3]) },
        ...(pick([0, 0, 1]) ? [lift(part.id), { type: 'turn', id: part.id } as const] : []), ...fits(a, b), ...fits(home.a, home.b), ...fits(home.a, home.b), ...fits(home.b, home.a),
        ...(same.length ? [{ type: 'swap', id: pick(same).part.id, part: held } as const] : []),
      ];
      const action = pick(actions);
      g = play(g, action);
      seen.add(g.stepId);

      const step = stepOf(g), words = [title(g), body(g), ...step.hints.map(t => read(t, g))].join(' '), told = `${g.stepId}: ${words} / ${g.say}`;
      const leds = g.board.placed.filter(p => p.part.kind === 'led'), on = settle(withSwitches(g.board, true)), isOn = g.board.placed.some(p => p.part.kind === 'switch' && p.part.on), isOff = g.board.placed.some(p => p.part.kind === 'switch' && !p.part.on);
      const amps = (id: string) => Math.abs(g.reading!.amps(id));
      expect(told).not.toMatch(/NaN|undefined|null|-0\b|lED/);
      if (/dead LED on the mat/.test(words)) expect(leds.some(p => isBlown(p.part)), told).toBe(true);
      if (/is the wrong way round/.test(words)) expect(leds.length, told).toBeGreaterThan(0);
      if (/switched on, but dark/.test(words)) { expect(isOn, told).toBe(true); expect(leds.every(p => amps(p.part.id) < 0.0005), told).toBe(true); }
      if (/[Nn]ow switch on|Turn the switch back on/.test(words)) expect(isOff, told).toBe(true);
      if (/(68 ohm|old) resistor is off the mat/.test(words)) expect(g.board.placed.some(p => p.part.id === 'resistor'), told).toBe(false);
      if (/The switch is off the mat/.test(words)) expect(g.board.placed.some(p => p.part.id === 'switch'), told).toBe(false);
      if (/both in place|ohms lets/.test(words)) expect(torch.fixed(g.board), told).toBe(true);
      if (/will light again/.test(words)) expect(leds.some(p => (on.reading?.volts(p.a, p.b) ?? 0) < -1), told).toBe(true);
      if (/barely|holding back too much/.test(words + g.say)) expect(leds.some(p => amps(p.part.id) > 0 && amps(p.part.id) < 0.01), told).toBe(true);
      const flowing = /^(\d+) mA through/.exec(g.say);
      if (flowing && action.type === 'current') expect(Math.round(amps(action.id) * 1000), told).toBe(Number(flowing[1]));
      if (/still dark/.test(g.say)) expect(isOn, told).toBe(true);
    }
  }
  expect([...seen].sort()).toEqual([...torch.steps.map(s => s.id), 'early'].sort()); // the walk has to reach every card for this to mean anything
}, 30_000);
