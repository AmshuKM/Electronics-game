import { expect, test } from 'vitest';
import { meterShows, play, read, showOhms, start, stepOf, type Action, type Game } from '../game/game';
import { between, canPlace, COLS, post, ROWS, set, settle, withSwitches, type Board, type Part } from '../mat/board';
import { gaugeSays } from './gauge';
import { train } from './train';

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
      is(/can't rise|wrong way round/, () => !train.fixed(g.board), words); is(/its needle stays at empty/, () => gauges.some(v => v <= -0.05));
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
