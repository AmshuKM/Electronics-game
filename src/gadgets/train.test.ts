import { expect, test, vi } from 'vitest';
import { meterShows, play, read, showOhms, start, stepOf, type Action, type Game } from '../game/game';
import { between, canPlace, COLS, post, ROWS, set, settle, withSwitches, type Board, type Part } from '../mat/board';
import { gaugeSays } from './gauge';
import { train } from './train';

const tally = vi.hoisted(() => ({ n: 0 })); // circuits worked out so far
vi.mock('../sim/solve', async load => { const real = await load<typeof import('../sim/solve')>(); return { ...real, solve: (parts: Parameters<typeof real.solve>[0]) => { tally.n++; return real.solve(parts); } }; });

const run = (g: Game, ...actions: Action[]) => actions.reduce(play, g);
const spare = (id: string) => train.spares.find(s => s.id === id)!.make();
const choose = (g: Game, label: string) => play(g, { type: 'choose', index: stepOf(g).choices!.findIndex(c => c.label === label) });
const ends = (id: string) => train.start.find(p => p.part.id === id)!;
const across = (id: string, flip = false): Action[] => { const { a, b } = ends(id); return (flip ? [b, a] : [a, b]).map(p => ({ type: 'measure', post: p })); };
const press: Action = { type: 'press', id: 'switch' };
const lift = (id: string): Action => ({ type: 'lift', id });
const put = (id: string, a: string, b: string): Action => ({ type: 'place', part: spare(id), a, b });
const fill = (id: string, at: string): Action => put(id, ends(at).a, ends(at).b);
const swap = (id: string, by: string): Action => ({ type: 'swap', id, part: spare(by) });
const testOld = (g: Game, id = 'lower') => play(g, { type: 'test', part: g.aside.find(p => p.id === id)! });
const title = (g: Game) => read(stepOf(g).title, g), body = (g: Game) => read(stepOf(g).body, g);
const first = (g: Game) => play({ ...g, hint: 0 }, { type: 'stuck' }).say;
const last = (g: Game) => run({ ...g, hint: 0 }, { type: 'stuck' }, { type: 'stuck' }).say;
const newest = (g: Game) => g.board.placed.at(-1)!.part.id;
const turn = (id: string): Action => ({ type: 'turn', id }), says = (g: Game) => meterShows(g).text;
const slide = (ohms: number, held?: true): Action => ({ type: 'set', id: 'trimmer', ohms, ...(held && { held }) });
const packId = (g: Game) => g.board.placed.find(p => p.part.kind === 'pack')!.part.id;
const on = () => play(start(train), press);
/** Knows the resistor is cracked. It's off the mat, the tired pack is in, and the switch is off. */
const found = () => testOld(run(on(), swap('pack', 'tired'), press, lift('lower')));
/** A new resistor and a fresh pack are in, switched on, with the meter across the gauge. */
const ready = () => { const g = run(found(), fill('r6800', 'lower')); return run(g, swap(packId(g), 'pack'), press, ...across('gauge')); };
const mended = () => play(ready(), slide(3300));
const withOld = () => run(choose(choose(mended(), "What would Grandad's old meter say?"), 'Less'), { type: 'meter' });

test('the whole story', () => {
  let g = play(on(), swap('pack', 'tired')); expect(g.say).toBe('The train crawls, but the gauge still says full.'); expect(g.stepId).toBe('measure');
  g = run(g, ...across('gauge')); expect(says(g)).toBe('4.3'); expect(g.stepId).toBe('share'); expect(body(g)).toContain('4.3 V');
  g = choose(g, 'The gauge is broken'); expect(g.event).toBe('wrong');
  g = choose(g, 'Nothing gets through below that point'); expect(g.stepId).toBe('test');
  g = testOld(run(g, press, lift('lower'))); expect(g.say).toContain('cracked inside'); expect(g.stepId).toBe('mend');
  g = play(g, fill('r6800', 'lower')); expect(g.stepId).toBe('set'); expect(title(g)).toBe('Put a fresh pack in');
  g = run(g, swap(packId(g), 'pack'), press, ...across('gauge')); expect(says(g)).toBe('2.6');
  g = play(g, slide(3300)); expect(says(g)).toBe('3.0'); expect(g.stepId).toBe('works'); expect(g.event).toBe('lit'); expect(body(g)).toContain('10,000 ohms above'); expect(body(g)).toContain('10,100 below');
  g = play(g, swap(packId(g), 'tired')); expect(g.say).toBe('The train crawls, and now the gauge says so: three quarters.'); expect(says(run(g, ...across('gauge')))).toBe('2.2');
  g = choose(choose(play(g, swap(packId(g), 'pack')), "What would Grandad's old meter say?"), 'The same'); expect(g.stepId).toBe('old');
  g = run(g, { type: 'meter' }, ...across('gauge')); expect(says(g)).toBe('2.0'); expect(g.say).toBe("Grandad's meter says 2.0 V, and the gauge has dropped too."); expect(g.stepId).toBe('answer');
  g = choose(g, 'Finish'); expect(g.stepId).toBe('end'); expect(body(g)).toContain('The gauge was never broken');
});
test('as found, the gauge gets nearly everything, and the trimmer makes no difference', () => {
  expect(says(run(on(), ...across('gauge')))).toBe('5.9'); expect(says(run(on(), ...across('trimmer')))).toBe('0.0');
  expect(play(on(), slide(5000)).say).toBe('The gauge takes no notice of the trimmer.');
  const g = run(on(), ...across('lower')); expect(g.say).toContain('5.9 V across the 6800 ohm resistor'); expect(g.stepId).toBe('mend'); // that finds it
});
test('blaming the gauge gets a fair try: a new one says full as well', () => {
  const g = play(on(), swap('gauge', 'gauge')); expect(g.stepId).toBe('tired'); expect(body(g)).toContain('the gauge says full');
  expect(play(g, swap('pack', 'tired')).stepId).toBe('measure');
});
test('sliding past full does not count, and letting go there says why', () => {
  const by = run(ready(), slide(3300, true)); expect(by.stepId).toBe('set'); expect(by.event).toBeNull();
  const past = run(by, slide(5000, true), slide(5000)); expect(past.stepId).toBe('set'); expect(title(past)).toBe('More than full'); expect(says(past)).toBe('3.2');
  expect(play(past, slide(3400)).event).toBe('lit');
});
test('it has to be set on a fresh pack, with the switch able to stop it', () => {
  expect(title(run(found(), fill('r6800', 'lower'), press, slide(3300)))).toBe('Put a fresh pack in');
  expect(run(ready(), press, slide(3300)).stepId).toBe('power');
  expect(train.fixed(run(mended(), fill('wire', 'switch')).board)).toBe(false);
});
test('which resistors will do', () => {
  const fit = (id: string, ohms: number) => train.fixed(run(on(), swap('lower', id), slide(ohms)).board);
  expect([fit('r6800', 2700), fit('r6800', 2800), fit('r6800', 4100), fit('r6800', 4200)]).toEqual([false, true, true, false]);
  expect([fit('r10000', 0), fit('r10000', 3300), fit('r680', 5000)]).toEqual([true, false, false]);
  const small = run(found(), fill('r680', 'lower')); expect(title(small)).toBe('Try another resistor'); expect(body(small)).toContain('bigger');
});
test('mended without finding the fault leads to the early card', () => {
  const g = run(on(), swap('lower', 'r6800'), slide(3300)); expect(g.stepId).toBe('early'); expect(testOld(g).stepId).toBe('works');
});
test('whatever is back to front is named, and a backwards motor does no harm', () => {
  expect(title(play(on(), turn('gauge')))).toBe('The gauge is the wrong way round'); expect(title(play(on(), turn('pack')))).toBe('The 6 V pack is the wrong way round');
  const g = play(mended(), turn('motor')); expect(g.say).toContain('running backwards'); expect(train.fixed(g.board)).toBe(true);
  expect(run(on(), turn('gauge'), ...across('gauge')).say).not.toContain('hard against');
});
test('the repair card names what is really wrong', () => {
  const g = run(found(), fill('r6800', 'lower'));
  expect(title(play(g, fill('wire', 'trimmer')))).toBe('One part too many');
  expect(body(play(g, lift('upper')))).toContain('The 10,000 ohm resistor is off the mat'); expect(body(play(g, lift('motor')))).toContain('The motor is off the mat');
  expect(body(run(found(), fill('wire', 'lower')))).toContain('wire where a resistor should be');
  expect(title(play(g, fill('wire', 'pack')))).toBe('The fuse has popped');
});
test('a tired pack never makes a mended train look broken, but moving the trimmer does', () => {
  const g = mended(); expect(title(play(g, swap(packId(g), 'tired')))).toBe('Now full means full'); expect(title(play(g, slide(0)))).toBe("It isn't working properly now");
});
test("Grandad's meter the wrong way round, and somewhere it makes no difference", () => {
  const back = run(withOld(), ...across('gauge', true)); expect(back.say).toContain('below 0'); expect(back.stepId).toBe('old');
  expect(run(withOld(), ...across('pack')).say).toBe("Grandad's meter says 6.0 V.");
  expect(run(mended(), { type: 'meter' }).meter).toBe('modern'); // it isn't in the tray until the story brings it out
});

test("nobody is asked to set the gauge with Grandad's meter", () => {
  const g = play(withOld(), slide(0)); expect(g.meter).toBe('old'); expect(body(g)).toContain('swap back to the modern one'); expect(last(g)).toContain('Tap Modern meter');
});

test('whatever someone does, the card never says something that is not so', () => {
  let seed = 7;
  const pick = <T>(from: readonly T[]) => from[(seed = (seed * 16807) % 2147483647) % from.length]!;
  const posts = Array.from({ length: ROWS * COLS }, (_, i) => post(Math.floor(i / COLS), i % COLS)), seen = new Set<string>();
  const motorsOf = (b: Board, r = settle(b).reading) => b.placed.filter(p => p.part.kind === 'motor').map(p => r?.amps(p.part.id) ?? 0), runs = (b: Board) => motorsOf(b).some(a => Math.abs(a) >= 0.05);
  const from = [() => start(train), on, () => play(on(), swap('pack', 'tired')), found, ready, mended, withOld, () => run(withOld(), ...across('gauge')), () => run(on(), swap('lower', 'r6800'), slide(3300))];
  for (let game = 0; game < 72; game++) {
    let g = from[game % from.length]!();
    for (let i = 0; i < 40; i++) {
      const placed = g.board.placed.length ? g.board.placed : train.start, { part } = pick(placed), held = pick([...train.spares.map(s => s.make()), spare('r6800'), ...g.aside]);
      const same = g.board.placed.filter(p => p.part.kind === held.kind), a = pick(posts), b = pick(posts), spot = pick(train.start), lead = pick([...placed, ends('gauge'), ends('gauge')]);
      const fits = (x: string, y: string) => (canPlace(g.board, held, x, y) === 'ok' ? [{ type: 'place', part: held, a: x, b: y } as const] : []);
      const knob = g.board.placed.find(p => p.part.kind === 'trimmer')?.part.id ?? 'trimmer', sw = g.board.placed.find(p => p.part.kind === 'switch')?.part.id ?? 'switch';
      const actions: Action[] = [
        { type: 'press', id: sw }, { type: 'press', id: sw }, { type: 'reset-fuse' }, { type: 'measure', post: lead.a }, { type: 'measure', post: lead.b }, { type: 'current', id: part.id }, { type: 'test', part: held }, { type: 'meter' },
        { type: 'choose', index: pick([0, 1, 2, 3]) }, { type: 'choose', index: pick([0, 1, 2, 3]) }, ...[1, 2].map(() => ({ type: 'set', id: knob, ohms: pick([0, 1000, 3000, 3300, 3600, 5000]) }) as const),
        ...(pick([0, 0, 1]) ? [lift(part.id), turn(part.id)] : []), ...fits(a, b), ...fits(spot.a, spot.b), ...fits(spot.a, spot.b), ...fits(spot.b, spot.a),
        ...(same.length ? [{ type: 'swap', id: pick(same).part.id, part: held } as const] : []),
      ];
      g = play(g, pick(actions));
      seen.add(g.stepId);

      const step = stepOf(g), T = title(g), B = body(g), [H1, H2] = step.hints.map(t => read(t, g)) as [string, string], words = `${T} ${B} ${H1} ${H2}`, all = `${words} ${g.say}`, told = `${g.stepId}: ${words} / ${g.say}`;
      const is = (claim: RegExp, true_: () => boolean, where = all) => { if (claim.test(where)) expect(true_(), `${claim} ${told}`).toBe(true); };
      const gauges = g.board.placed.filter(p => p.part.kind === 'gauge').map(p => g.reading!.volts(p.a, p.b)), amps = motorsOf(g.board, g.reading), packs = g.board.placed.flatMap(p => (p.part.kind === 'pack' ? [p.part.volts] : []));
      const isOff = () => g.board.placed.some(p => p.part.kind === 'switch' && !p.part.on), has = (id: string) => g.board.placed.some(p => p.part.id === id), running = amps.some(x => Math.abs(x) >= 0.05);
      const settable = () => train.fixed(g.board) || g.board.placed.some(p => p.part.kind === 'trimmer' && Array.from({ length: 251 }, (_, n) => n * 20).some(ohms => train.fixed(set(g.board, p.part.id, ohms))));
      expect(told).not.toMatch(/NaN|undefined|null|-0\.0\b/);
      is(/still says full|and the gauge says full|so the gauge says full/, () => gauges.some(v => v >= 2.9));
      is(/hard against the stop|More than full/, () => gauges.some(v => v > 3.1));
      is(/The train runs(?! even)|It runs, but|train is running/, () => running);
      is(/even with the switch off|It runs with/, () => runs(withSwitches(g.board, false)));
      is(/crawls/, () => running && packs.every(v => v < 6));
      is(/running backwards/, () => amps.some(x => x <= -0.05));
      is(/now the gauge says so|splits about in half|gets about half|gauge is set\./, () => train.fixed(g.board));
      is(/gets about half|splits about in half/, () => packs.length === 1);
      is(/says so: /, () => all.includes(`says so: ${gaugeSays(gauges[0]!)}`));
      is(/can't be set to 3 V/, () => !settable()); is(/can follow the battery now/, settable);
      is(/can't rise/, () => { const best = withSwitches(g.board, true), r = settle(best).reading!; return !train.fixed(g.board) && best.placed.some(p => p.part.kind === 'gauge' && r.volts(p.a, p.b) <= -0.05); }, words);
      const wrong = /^The (.+) is the wrong way round$/.exec(T)?.[1]; if (wrong) expect(g.board.placed.some(p => p.part.name.toLowerCase() === wrong.toLowerCase() && !train.start.some(s => s.part.kind === p.part.kind && s.a === p.a && s.b === p.b)), told).toBe(true);
      is(/Nothing is flowing/, () => gauges.every(v => gaugeSays(v) === 'empty')); is(/its needle stays at empty/, () => gauges.some(v => v <= -0.05));
      is(/Tap Switch: off|[Tt]urn the switch (back )?on/, isOff);
      is(/swap the 6 V pack back in|The tired pack is in|This pack is tired/, () => packs.some(v => v < 6));
      const off = /(?:^|[.] )The (?:old )?([^.]+?) is off the mat/.exec(B)?.[1];
      if (off) expect(train.start.some(p => p.part.name.toLowerCase() === off.toLowerCase() && !has(p.part.id)), told).toBe(true);
      is(/dropped too/, () => g.meter === 'old' && !!g.leads.black);
      is(/There are .* above/, () => { const at = (id: string) => (g.board.placed.find(p => p.part.kind === ends(id).part.kind && between(p, ends(id).a, ends(id).b))!.part as { ohms: number }).ohms; return B.includes(`${showOhms(at('upper'))} ohms above`) && B.includes(`${showOhms(at('lower') + at('trimmer'))} below`); });
      is(/One of them lets nothing through|through the old resistor|stuck here/, () => has('lower'));
      is(/There's an extra/, () => g.board.placed.some(p => !train.start.some(s => s.part.kind === p.part.kind && between(p, s.a, s.b))));
      is(/Grandad's meter is ready|Tap Modern meter|Grandad's meter says/, () => g.meter === 'old'); is(/Tap Grandad's meter/, () => g.meter === 'modern' && train.oldMeter!(g));
      is(/takes no notice/, () => { const ends_ = [0, 5000].map(n => { const b = set(g.board, knob, n), r = settle(b).reading!; return b.placed.filter(p => p.part.kind === 'gauge').map(p => r.volts(p.a, p.b).toFixed(1)).join(); }); return running && ends_[0] === ends_[1]; });
    }
  }
  expect([...seen].sort()).toEqual([...train.steps.map(s => s.id), 'early'].sort()); // the walk has to reach every card for this to mean anything
}, 30_000);

test('with one part off the mat, the second hint says how to put it back', () => {
  const back = (it: string) => `If it isn't in your hand, tap Old ${it} in the tray. Then tap the post on each side of the gap. Or press Reset.`;
  expect(last(play(on(), lift('trimmer')))).toBe(back('trimmer')); expect(last(run(found(), fill('r6800', 'lower'), lift('motor')))).toBe(back('motor'));
});

test('before the switch is pressed the gauge is at empty, so the first card does not say otherwise', () => {
  const g = start(train), { a, b } = ends('gauge'); expect(gaugeSays(g.reading!.volts(a, b))).toBe('empty');
  expect(title(g)).toBe('It says full whenever it runs'); expect(title(play(g, lift('switch')))).toBe('The switch is gone');
});

// Found by the stage 4 review. Each one was a card, a hint or a remark that could be untrue, or lead nowhere.

test('a second battery that pops the fuse is named, and lifting it off ends the trouble', () => {
  const g = play(on(), put('pack', post(1, 0), post(0, 0))); expect(title(g)).toBe('The fuse has popped');
  expect(body(g)).toBe('The extra 6 V pack lets too much current through. Lift it off, then press the fuse.'); expect(last(g)).toBe('Tap the extra 6 V pack, then Lift off. Then tap Press the fuse.');
  expect(title(run(g, lift(newest(g)), { type: 'reset-fuse' }))).toBe('Full. But is it?');
  expect(body(play(on(), put('trimmer', post(2, 0), post(2, 1))))).toContain('The extra trimmer lets too much'); // a new one starts at 0 ohms
  expect(body(play(on(), fill('wire', 'motor')))).toBe('The extra wire, across the motor, lets too much current through. Lift it off, then press the fuse.');
});
test('a battery where a wire was has to come off before the wire goes back', () => {
  const g = run(on(), lift('w1'), put('pack', post(0, 0), post(1, 0))); expect(g.board.fuse).toBe('ok');
  expect(body(g)).toBe('A 6 V pack is where the wire was. Lift it off and put the wire back, or press Reset.'); expect(last(g)).toMatch(/^Lift it off\. Then tap Old wire/);
});
test('only something that has been moved is called the wrong way round, and only while the needle is held down', () => {
  const pack = run(on(), turn('pack'), ...across('gauge')); expect(title(pack)).toContain('6 V pack is the wrong way round');
  expect(pack.say).toContain('5.9 V, but the wrong way round for the gauge, so its needle stays at empty.');
  for (const flip of [false, true]) { // a battery fitted in the gap, by picking the first tile in the tray
    const { a, b } = ends('lower'), g = play(found(), flip ? put('pack', b, a) : put('pack', a, b));
    expect(title(g)).toBe('Fit a new resistor'); expect(body(g)).toBe("There's a 6 V pack where a resistor should be. Lift it off, then fit a resistor from the tray.");
  }
});
test('nobody is asked to press a switch that is not there, or to set a gauge that no position of the slider can set', () => {
  const none = run(on(), lift('switch'), put('pack', post(2, 1), post(2, 2))); expect(last(none)).not.toContain('Switch: off');
  const odd = run(on(), put('r680', post(2, 1), post(2, 2)), lift('lower')), g = run(testOld(odd), fill('r6800', 'lower'));
  expect(title(g)).toBe('One part too many'); expect(body(g)).toContain('extra 680 ohm resistor');
});
test('a current that moves the needle is never called nothing', () => {
  const g = run(on(), swap('lower', 'r680'), { type: 'current', id: 'w7' }), { a, b } = ends('gauge');
  expect(gaugeSays(g.reading!.volts(a, b))).toBe('a quarter'); expect(g.say).toBe('Less than 1 mA through this wire.');
});

/** Does what the second hint says, as someone who is stuck would. Null when it sends them to Reset, or the story is over. */
function follow(g: Game): Game | null {
  const hint = read(stepOf(g).hints[1], g), of = (kind: string) => g.board.placed.filter(p => p.part.kind === kind), low = (s: string) => s.toLowerCase(), can = (next: Game) => { expect(next, `can't be done: ${hint}`).not.toBe(g); return next; };
  const named = (name: string) => { const found = g.board.placed.filter(p => low(p.part.name) === low(name)); return (found.find(p => !train.start.some(s => s.part.kind === p.part.kind && between(p, s.a, s.b))) ?? found[0])!.part.id; };
  const tile = (label: string) => train.spares.find(s => low(s.label) === low(label))!.make(), old = (name: string) => g.aside.find(p => low(p.name) === low(name))!, fit = (on: Game, part: Part, at: string) => can(play(on, { type: 'place', part, a: ends(at).a, b: ends(at).b }));
  const gauge = of('gauge')[0], readIt = (on: Game) => run(on, { type: 'measure', post: gauge!.a }, { type: 'measure', post: gauge!.b }), off = of('switch').find(p => p.part.kind === 'switch' && !p.part.on)?.part.id;
  let m: RegExpExecArray | null;
  if (/^(Look for|Follow|Press Reset)/.test(hint) || g.stepId === 'end') return null; // no one thing to do
  if (/answer below|Pick any/.test(hint)) return can(play(g, { type: 'choose', index: stepOf(g).choices!.length > 2 ? 2 : 0 }));
  if (hint.startsWith('Nothing gets through below')) return can(play(g, { type: 'choose', index: 3 }));
  if (hint === 'Tap Switch: off.') return can(play(g, { type: 'press', id: off! }));
  if (hint.startsWith('Tap New switch')) return fit(g, tile('New switch'), 'switch');
  if (hint === 'Tap Press the fuse.') return can(play(g, { type: 'reset-fuse' }));
  if ((m = /^Tap the extra (.+), then Lift off\.( Then tap Press the fuse\.)?$/.exec(hint))) return can(run(g, lift(named(m[1]!)), ...(m[2] ? [{ type: 'reset-fuse' } as const] : [])));
  if ((m = /^Tap the (.+), then Turn round/.exec(hint))) return can(play(g, turn(named(m[1]!))));
  if ((m = /^Tap the (.+) in the gap, then Lift off/.exec(hint))) return fit(play(g, lift(g.board.placed.find(p => between(p, ends('lower').a, ends('lower').b))!.part.id)), tile('6800 ohm resistor'), 'lower');
  if ((m = /tap Old (.+?) in the tray(.*)$/i.exec(hint))) {
    const part = old(m[1]!); if (m[2]!.includes('Test it')) return can(play(g, { type: 'test', part }));
    const at = g.board.placed.find(p => between(p, ends(part.id).a, ends(part.id).b)); return fit(hint.startsWith('Lift it off') ? play(g, lift(at!.part.id)) : g, part, part.id);
  }
  if (hint.startsWith('Tap 6800 ohm resistor, then tap the post')) return fit(g, tile('6800 ohm resistor'), 'lower');
  if ((m = /^Tap (.+ ohm resistor), then tap the (.+)\.$/.exec(hint))) return can(play(g, { type: 'swap', id: m[2] === 'old one' ? 'lower' : named(m[2]!), part: tile(m[1]!) }));
  if (hint.startsWith('Tap 6 V pack, then')) return can(play(g, { type: 'swap', id: of('pack').find(p => p.part.name === 'Tired pack')!.part.id, part: tile('6 V pack') }));
  if (hint.startsWith('Tap Tired pack')) return can(run(g, { type: 'swap', id: of('pack')[0]!.part.id, part: tile('Tired pack') }, ...(hint.includes('switch on') ? [{ type: 'press', id: off! } as const] : [])));
  if (hint.startsWith('Tap the 6800 ohm resistor, then Lift off')) return testOld(play(g, lift('lower')));
  if (/until the meter says 3\.0 V/.test(hint)) {
    const at = readIt(hint.startsWith('Tap Modern') ? play(g, { type: 'meter' }) : g), id = of('trimmer')[0]!.part.id;
    const ohms = Array.from({ length: 51 }, (_, i) => i * 100).find(n => says(play(at, { type: 'set', id, ohms: n, held: true })) === '3.0'); expect(ohms, `never says 3.0 V: ${hint}`).toBeDefined(); return play(at, { type: 'set', id, ohms: ohms! });
  }
  if (hint.startsWith("Tap Grandad's meter")) return readIt(can(play(g, { type: 'meter' })));
  if (hint.startsWith('Tap the post at each end')) return readIt(hint.includes('switch on') && off ? play(g, { type: 'press', id: off }) : g);
  throw new Error(`nobody could follow this: ${hint}`);
}
test('from one change anywhere, doing what the hints say never goes in circles', () => {
  const posts = Array.from({ length: ROWS * COLS }, (_, i) => post(Math.floor(i / COLS), i % COLS)), ended: Record<string, number> = { end: 0, reset: 0 };
  let n = 0;
  for (const from of [on, () => play(on(), swap('pack', 'tired')), found, () => run(found(), fill('r6800', 'lower')), withOld]) {
    const g = from(), changes: Action[] = g.board.placed.flatMap(({ part }) => [lift(part.id), turn(part.id)]);
    for (const s of train.spares) for (const a of posts) for (const b of posts) if (canPlace(g.board, s.make(), a, b) === 'ok' && (s.id !== 'wire' || a < b) && n++ % 7 === 0) changes.push({ type: 'place', part: s.make(), a, b });
    for (const change of changes) {
      const seen = new Set<string>(), said: string[] = [];
      for (let now: Game | null = play(g, change); now;) {
        const key = JSON.stringify([now.stepId, title(now), body(now), now.board.fuse, now.meter, now.leads, now.board.placed.map(p => [p.part.kind, p.part.name, 'ohms' in p.part && p.part.ohms, 'on' in p.part && p.part.on, p.a, p.b]).sort()]);
        said.push(`${title(now)}: ${read(stepOf(now).hints[1], now)}`); expect(seen.has(key), `${JSON.stringify(change)} goes in circles:\n${said.slice(-5).join('\n')}`).toBe(false);
        seen.add(key); const next = follow(now); if (!next) ended[now.stepId === 'end' ? 'end' : 'reset']!++; now = next;
      }
    }
  }
  expect(ended.end).toBeGreaterThan(ended.reset!); // most of the time the hints get there by themselves
}, 30_000);

test('nobody is asked to swap a resistor for another just like it', () => {
  const g = run(found(), fill('r6800', 'lower')), odd = run(g, turn(packId(g)), put('pack', post(0, 2), post(0, 3)));
  expect(train.fixed(odd.board)).toBe(false); expect(body(odd)).not.toContain('With the 6800'); expect(last(odd)).not.toMatch(/^Tap 6800 ohm resistor, then tap the 6800/);
});

test('no card tries more than 500 circuits, however crowded the mat', () => {
  let seed = 777, most = 0; const pick = <T>(from: readonly T[]) => from[(seed = (seed * 16807) % 2147483647) % from.length]!, posts = Array.from({ length: ROWS * COLS }, (_, i) => post(Math.floor(i / COLS), i % COLS));
  for (let mats = 0; mats < 25; mats++) {
    let g = found();
    for (let i = 0; i < 900 && g.board.placed.length < 34; i++) { const part = spare(pick(['r680', 'r6800', 'r10000', 'r10000', 'trimmer', 'gauge', 'wire'])), a = pick(posts), b = pick(posts); if (canPlace(g.board, part, a, b) !== 'ok') continue; const next = play(g, { type: 'place', part, a, b }); if (next.board.fuse === 'ok') g = next; }
    g = play(g, press); const before = tally.n; title(g); body(g); first(g); most = Math.max(most, tally.n - before);
  }
  expect(most).toBeGreaterThan(50); expect(most).toBeLessThanOrEqual(500);
}, 30_000);
