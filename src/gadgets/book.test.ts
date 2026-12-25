import { expect, test, vi } from 'vitest';
import { play, read, start, stepOf, type Action, type Game } from '../game/game';
import { between, canPlace, COLS, isBlown, post as p, ROWS, settle, swap as swapOn, turn, withSwitches, type Board, type Part, type PostId } from '../mat/board';
import { book, sharing } from './book';
import { bulb, flick, led, mat, ohms, pack, rails, wire } from './mats';
import { measure, meets, now } from './measure';

const tally = vi.hoisted(() => ({ n: 0 })); // circuits worked out so far
vi.mock('../sim/solve', async load => { const real = await load<typeof import('../sim/solve')>(); return { ...real, solve: (parts: Parameters<typeof real.solve>[0]) => { tally.n++; return real.solve(parts); } }; });

const run = (g: Game, ...actions: Action[]) => actions.reduce(play, g);
const title = (g: Game) => read(stepOf(g).title, g), body = (g: Game) => read(stepOf(g).body, g), nudge = (g: Game) => read(stepOf(g).hints[0], g), hint = (g: Game) => read(stepOf(g).hints[1], g);
const spare = (id: string) => book.spares.find(s => s.id === id)!.make(), of = (g: Game, name: string) => g.board.placed.find(q => q.part.name === name)!.part.id;
const press = (g: Game) => play(g, { type: 'press', id: of(g, 'Switch') }), swap = (g: Game, name: string, by: string) => play(g, { type: 'swap', id: of(g, name), part: spare(by) });
/** Builds this a part at a time, as a learner would. */
const build = (b: Board, from = start(book)): Game => b.placed.reduce((g, { part, a, b }) => play(g, { type: 'place', part, a, b }), from);
const clear: Action = { type: 'again' };

test('from an empty mat, a first light and then a design that passes', () => {
  expect(title(start(book))).toBe('An empty mat'); expect(body(start(book))).toContain('get **one LED** to light');
  const one = build(rails(1000, [100], false)); expect(title(one)).toBe('Switch it on and see');
  expect(title(press(one))).toBe('Not enough to read by yet'); expect(body(press(one))).toContain('**15 mA**');
  const g = press(build(rails(1000, [100, 100, 100], false))); expect(g.event).toBe('lit'); expect(g.stepId).toBe('works');
  expect(body(g)).toContain('30 nights on the small pack'); expect(body(g)).toContain('just two LEDs'); expect(stepOf(g).choices!.map(c => c.label)).toEqual(['Build it for real', 'Back to the room']);
});
test('parts laid out with no wires yet: each hint joins the next two', () => {
  const g = build(mat(pack(1000), flick(p(0, 1), p(0, 2)), ohms(68, p(1, 3), p(1, 4)), led(p(3, 3), p(3, 2)))); expect(title(g)).toBe("There's a gap");
  expect(hint(g)).toContain('row 2, column 1, and the post at row 1, column 2');
  const next = play(g, { type: 'place', part: spare('wire'), a: p(1, 0), b: p(0, 1) }); expect(hint(next)).toContain('row 1, column 3, and the post at row 2, column 4');
});
test('too little light, too few nights, too much for an LED: each says so with the numbers on the mat', () => {
  expect(body(build(rails(1000, [68, 100])))).toContain('**35 mA**');
  const short = build(rails(1000, [68, 68, 68])); expect(title(short)).toBe('It would run out too soon'); expect(body(short)).toContain('**1000 mAh**'); expect(body(short)).toContain('**61 mA**'); expect(body(short)).toContain("that's **22** nights"); expect(hint(short)).toContain('Tap Bigger pack');
  const died = build(rails(2000, [10])); expect(title(died)).toBe('An LED has died'); expect(body(died)).toContain('**79 mA**'); expect(died.say).toContain('It can take 30 mA');
  expect(body(build(rails(1000, [100, 100, 100, 1000])))).toContain("that's **29.6** nights");
});
test('two in a row, and one facing the wrong way, are named', () => {
  const row = build(mat(pack(2000), flick(p(1, 0), p(1, 1)), ohms(47, p(1, 1), p(1, 2)), led(p(1, 2), p(1, 3)), led(p(1, 3), p(2, 3)), wire(p(2, 3), p(2, 0))));
  expect(title(row)).toBe('Two LEDs in a row'); expect(body(row)).toContain('LED 1 and LED 2 come one after the other');
  const g = build(rails(1000, [68, 68])), back = play(g, { type: 'turn', id: of(g, 'LED 2') }); expect(title(back)).toBe('LED 2 is facing the wrong way'); expect(body(back)).toContain('No harm done');
});
test('a switch that is missing, or that current gets round', () => {
  const { placed } = rails(1000, [68, 68]), top = wire(p(0, 0), p(0, 1));
  expect(title(build(mat(...placed.filter(q => q.part.kind !== 'switch'), top)))).toBe('It lights. Can you turn it off?');
  const round = build(mat(...placed, top)); expect(title(round)).toBe("The switch can't stop it"); expect(body(round)).toContain('**41 mA** still leaves the battery'); expect(hint(round)).toBe('Lift off the wire from row 1, column 1 to row 1, column 2.');
});
test('only the bulb is lit: it is not called enough, or broken', () => {
  const g = build(mat(pack(2000), flick(p(1, 0), p(1, 1)), bulb(p(1, 1), p(2, 1)), wire(p(2, 1), p(2, 0)))); expect(body(g)).toContain('mostly makes heat'); expect(g.event).not.toBe('lit');
});
test('sharing passes, with a note, and the note is what to try next', () => {
  const g = build(mat(pack(1000), wire(p(1, 0), p(0, 0)), flick(p(0, 0), p(0, 1)), wire(p(0, 1), p(0, 3)), wire(p(2, 1), p(2, 0)), wire(p(2, 2), p(2, 3)),
    ...[1, 3].flatMap(c => [ohms(68, p(0, c), p(1, c)), led(p(1, c), p(2, c)), wire(p(1, c), p(1, c + 1)), wire(p(2, c), p(2, c + 1)), led(p(1, c + 1), p(2, c + 1))])));
  expect(g.stepId).toBe('works'); expect(body(g)).toContain('one would hog the current'); expect(body(g)).toContain('a resistor of its own');
});
test('the different thing to try is never what is on the mat, or something already done', () => {
  let g = build(rails(2000, [47, 47, 47])); expect(body(g)).toContain('Could it last the month on the small pack?');
  g = build(rails(1000, [68, 68]), run(g, clear)); expect(body(g)).toContain('three LEDs on the small pack');
  g = build(rails(1000, [100, 100, 100]), run(g, clear)); expect(body(g)).not.toMatch(/small pack\?/); expect(body(g)).toContain('two months');
  g = build(rails(2000, [68, 68]), run(g, clear)); expect(body(g)).toContain('never just one right answer');
});
test('once it has passed, switching off keeps the card, and spoiling it brings the brief back', () => {
  const g = build(rails(2000, [68, 68, 68])); expect(press(g).stepId).toBe('works'); expect(body(press(g))).toBe(body(g));
  const small = swap(g, 'Bigger pack', 'small'); expect(title(small)).toBe('It would run out too soon'); expect(hint(small)).toContain('Two LEDs will do it'); // not back to the pack they came from
});
test('a bright setting and a dim one: two switches are judged as they stand', () => {
  const g = build(mat(...rails(2000, [47, 47, 47]).placed, flick(p(0, 3), p(0, 4), false), ohms(47, p(0, 4), p(1, 4)), led(p(1, 4), p(2, 4)), wire(p(2, 4), p(2, 3)))); expect(g.stepId).toBe('works');
  const second = g.board.placed.find(q => q.a === p(0, 3) && q.part.kind === 'switch')!.part.id; expect(title(play(g, { type: 'press', id: second }))).toBe('It would run out too soon');
});
test('a short that pops the fuse is named by where it runs', () => {
  const g = build(mat(...rails(1000, [68, 68]).placed, wire(p(0, 1), p(2, 1)))); expect(title(g)).toBe('The fuse has popped'); expect(body(g)).toContain('the wire from row 1, column 2 to row 3, column 2');
});

test('a dead LED is only ready to swap if a new one would live with the switches as they are, and with all of them on', () => {
  // 47 ohms with two 1000s beside it kills an LED. A second switch brings in another LED, which would take some of the current
  const shared = [ohms(10, p(0, 1), p(0, 2)), ohms(10, p(0, 2), p(0, 3)), led(p(0, 3), p(1, 3)), wire(p(1, 3), p(2, 0)), flick(p(0, 3), p(0, 4), false), led(p(0, 4), p(1, 4)), wire(p(1, 4), p(1, 3))];
  const g = build(mat(pack(2000), wire(p(1, 0), p(0, 0)), flick(p(0, 0), p(0, 1)), ...shared)); expect(title(g)).toBe('An LED has died');
  expect(body(g)).toContain('A new one there would get **53 mA**'); expect(body(g)).not.toContain('has gone');
});
test('another LED is never put where current can get to it round the switch', () => {
  // the second switch's far side is fed through two resistors as well, so with both switches off a new LED there would still glow
  const g = build(mat(pack(1000), wire(p(1, 0), p(1, 1)), flick(p(1, 1), p(1, 2)), ohms(68, p(1, 1), p(0, 1)), wire(p(0, 1), p(0, 2)), ohms(68, p(0, 2), p(1, 2)),
    flick(p(0, 1), p(0, 0)), wire(p(0, 0), p(3, 0)), ohms(68, p(3, 0), p(3, 1)), led(p(3, 1), p(2, 1)), wire(p(2, 1), p(2, 0))));
  expect(title(g)).toBe('Not enough to read by yet'); expect(hint(g)).toContain('with the switch next to the battery');
});
test('two dead LEDs that would be fine together are judged one at a time, as they are swapped', () => {
  // each has 47 ohms, with a bulb between them. Whichever goes back first gets the other's share as well
  const g = build(mat(pack(2000), wire(p(1, 0), p(0, 0)), flick(p(0, 0), p(0, 1)), ohms(47, p(1, 0), p(1, 1)), wire(p(0, 1), p(0, 2)), ohms(47, p(0, 2), p(1, 2)), bulb(p(1, 1), p(1, 2)), wire(p(2, 1), p(2, 0)), wire(p(2, 1), p(2, 2)), led(p(1, 1), p(2, 1)), led(p(1, 2), p(2, 2))));
  expect(title(g)).toBe('2 LEDs have died'); expect(body(g)).toMatch(/^A new one in place of LED 1 would get \*\*37 mA\*\*/); expect(hint(g)).toContain('Lift off the dead LED 1');
});
test('many small currents that pop the fuse together are not called a short', () => {
  const g = build(mat(pack(2000), ...[[1, 1], [1, 2], [1, 3], [1, 4], [3, 1]].flatMap(([r, c]) => [ohms(10, p(r!, c! - (r === 1 ? 0 : 1)), r === 1 ? p(2, c!) : p(3, c!)), wire(p(1, 0), p(r!, c! - (r === 1 ? 0 : 1))), wire(r === 1 ? p(2, c!) : p(3, c!), p(2, 0))])));
  expect(title(g)).toBe('The fuse has popped'); expect(body(g)).toBe('Between them, the parts on the mat take more than the battery should give. Lift some off, then press the fuse.'); expect(hint(g)).toMatch(/^Lift off the 10 ohm resistor from .+\. Then tap Press the fuse\.$/);
});

const POSTS = Array.from({ length: ROWS * COLS }, (_, i) => p(Math.floor(i / COLS), i % COLS));
const SIMPLE: [mah: number, each: number[]][] = [[1000, [68, 68]], [1000, [100, 100, 100]], [2000, [47, 47]], [2000, [47, 47, 47]], [2000, [68, 68, 68]]];
const random = (seed: number) => <T>(from: readonly T[]): T => from[(seed = (seed * 16807) % 2147483647) % from.length]!;
const put = (id: string, a: PostId, b: PostId): Action => ({ type: 'place', part: spare(id), a, b });
/** Something anyone might do next. */
function anything(g: Game, pick: ReturnType<typeof random>): Action {
  const id = pick(['small', 'big', 'led', 'led', 'led', 'switch', 'wire', 'wire', 'wire', 'wire', 'r10', 'r47', 'r68', 'r68', 'r100', 'r100', 'r220', 'r1000', 'bulb']), part = spare(id), a = pick(POSTS);
  const b = pick(POSTS.filter(q => canPlace(mat(), part, a, q) === 'ok')), same = g.board.placed.filter(q => q.part.kind === part.kind), one = g.board.placed.length ? pick(g.board.placed).part.id : '', switches = g.board.placed.filter(q => q.part.kind === 'switch');
  return pick<Action>([
    ...(canPlace(g.board, part, a, b) === 'ok' ? [1, 2, 3].map((): Action => ({ type: 'place', part, a, b })) : []), ...(one ? [{ type: 'lift', id: one }, { type: 'turn', id: one }] as Action[] : []),
    ...(same.length ? [{ type: 'swap', id: pick(same).part.id, part } as Action] : []), ...(switches.length ? [{ type: 'press', id: pick(switches).part.id } as Action] : []), { type: 'reset-fuse' }, { type: 'measure', post: a },
  ]);
}

test('whatever someone does, the card never says something that is not so', () => {
  const pick = random(11), seen = new Set<string>(), amps = (id: string, b: Board) => Math.abs(settle(b).reading?.amps(id) ?? 0) * 1000;
  for (let game = 0; game < 150; game++) {
    let g = game % 3 ? build(rails(...SIMPLE[game % 5]!)) : start(book);
    for (let i = 0; i < 30; i++) {
      g = play(g, anything(g, pick)); seen.add(g.stepId);
      const T = title(g), B = body(g), all = `${T} | ${B} | ${nudge(g)} | ${hint(g)}`, told = `${g.stepId}: ${all} / ${g.say} ${JSON.stringify(g.board.placed.map(q => [q.part.name, 'on' in q.part && q.part.on, q.a, q.b]))}`;
      const b = g.board, on = withSwitches(b, true), m = measure(b, g.reading), best = meets(m) ? m : now(on), as = meets(m) ? b : settle(on).board, has = (name: string) => b.placed.some(q => q.part.name === name);
      const is = (claim: RegExp, true_: (found: RegExpExecArray) => boolean, where = all) => { const found = claim.exec(where); if (found) expect(true_(found), `${claim} ${told}`).toBe(true); };
      expect(told).not.toMatch(/NaN|undefined|null|Infinity|-0\.0\b|working properly/);
      is(/(LED \d+) is facing the wrong way/, ([, name]) => { const { id } = b.placed.find(q => q.part.name === name)!.part; return amps(id, b) < 0.5 && amps(id, turn(b, id)) >= 0.5; });
      is(/in a row/, () => b.placed.filter(q => q.part.kind === 'led' && !isBlown(q.part) && amps(q.part.id, b) < 0.5).length >= 2, T);
      is(/There's a gap|Nothing lights yet/, () => m.led < 0.5 && !m.dead);
      is(/The LEDs get \*\*([\d.]+) mA/, ([, n]) => Math.abs(Number(n) - m.led) <= 0.5 && Number(n) < 40);
      is(/that's \*\*([\d.]+)\*\* nights/, ([, n]) => Math.abs(Number(n) - m.nights) <= 0.5 && Number(n) < 30);
      is(/still leaves the battery/, () => m.leak > 0.0003); is(/Can you turn it off/, () => !m.switches && m.led >= 0.5);
      is(/would get (?:up to )?\*\*([\d.]+) mA/, ([, n]) => m.dead > 0 && Number(n) > 30); is(/has gone, but (LED \d+)/, ([, name]) => { const { id } = b.placed.find(q => q.part.name === `Dead ${name}`)!.part; return !settle(swapOn(on, id, spare('led'))).blown.includes(id); });
      is(/Tap Switch: off/, () => b.placed.some(q => q.part.kind === 'switch' && !q.part.on)); is(/Tap Bigger pack|small pack can give/, () => has('Small pack'));
      is(/^Good night/, () => meets(best)); is(/share what holds/, () => sharing(as).length > 0); is(/well over a month/, () => best.nights >= 45); is(/nothing is working hard/, () => best.hottest <= 20);
      is(/(\d+) nights on the small pack, which/, ([, n]) => has('Small pack') && Number(n) <= best.nights && Number(n) >= 30); is(/Could it last the month on the small pack/, () => !has('Small pack'));
      is(/with (three|just two) LEDs on the small/, ([, n]) => !has('Small pack') || as.placed.filter(q => q.part.kind === 'led' && amps(q.part.id, as) >= 0.5).length !== (n === 'three' ? 3 : 2));
      is(/no room for another LED/, () => b.placed.length > 8);
    }
  }
  expect([...seen].sort()).toEqual(book.steps.map(s => s.id).sort()); // it has to reach every card for this to mean anything
}, 30_000);

/** Does what the second hint says, as someone who is stuck would. */
function follow(g: Game): Game {
  const h = hint(g), at = String.raw`row (\d), column (\d)`, spot = (r?: string, c?: string) => p(Number(r) - 1, Number(c) - 1), can = (next: Game) => { expect(next.board, `can't be done: ${h} ${JSON.stringify(g.board.placed.map(q => [q.part.name, 'on' in q.part && q.part.on, q.a, q.b]))}`).not.toBe(g.board); return next; };
  /** The part these words name: "LED 2", "the dead LED 1", "the wire from row 1, column 2 to row 3, column 2". */
  const named = (words: string) => {
    const m = new RegExp(`^the (.+) from ${at} to ${at}$`).exec(words), all = g.board.placed.filter(q => (m ? q.part.name.toLowerCase() === m[1] && between(q, spot(m[2], m[3]), spot(m[4], m[5])) : q.part.name.toLowerCase() === words.replace('the ', '').toLowerCase()));
    expect(all, `which one is it? ${words}`).toHaveLength(1); return all[0]!;
  };
  const off = (words: string): Action => ({ type: 'lift', id: named(words).part.id }), small = (): Game => build(rails(1000, [100], false), g.board.placed.length ? run(g, clear) : g); // "make one loop", or "clear the mat"
  let m: RegExpExecArray | null;
  if (h === 'Tap Press the fuse.') return can(play(g, { type: 'reset-fuse' }));
  if (h === 'Tap Switch: off.') return can(play(g, { type: 'press', id: g.board.placed.find(q => q.part.kind === 'switch' && !q.part.on)!.part.id }));
  if (/^Make one loop|Clear the mat/.test(h)) return can(small());
  if (h.startsWith('Lift off the wires that join')) return can(run(g, ...g.board.placed.filter(q => q.part.kind === 'wire').map((q): Action => ({ type: 'lift', id: q.part.id })), { type: 'reset-fuse' }));
  if ((m = /^Lift off (.+)\. Then tap Press the fuse\.$/.exec(h))) return can(run(g, off(m[1]!), { type: 'reset-fuse' }));
  if ((m = /^Lift off (the dead LED \d+)\. Then fit/.exec(h))) return can(play(g, off(m[1]!)));
  if ((m = /^Tap LED, then tap (.+)\.$/.exec(h))) return can(play(g, { type: 'swap', id: named(m[1]!).part.id, part: spare('led') }));
  if ((m = /^Tap (LED \d+), then Turn round\.$/.exec(h))) return can(play(g, { type: 'turn', id: named(m[1]!).part.id }));
  if ((m = /^Lift off (LED \d+) and put a wire in its place/.exec(h))) { const { a, b } = named(m[1]!); return can(run(g, off(m[1]!), put('wire', a, b))); }
  if ((m = new RegExp(`^Tap Wire\\. Then tap the post at ${at}, and the post at ${at}\\.`).exec(h))) return can(play(g, put('wire', spot(m[1], m[2]), spot(m[3], m[4]))));
  if ((m = /^Lift off (.+), and put a switch in its place\.$/.exec(h))) { const { a, b } = named(m[1]!); return can(run(g, off(m[1]!), put('switch', a, b))); }
  if ((m = new RegExp(`^Lift off (.+)\\. Put a switch from ${at} to ${at}, and a wire from there to ${at}\\.$`).exec(h))) return can(run(g, off(m[1]!), put('switch', spot(m[2], m[3]), spot(m[4], m[5])), put('wire', spot(m[4], m[5]), spot(m[6], m[7]))));
  if ((m = /^Lift off (.+)\.$/.exec(h))) return can(play(g, off(m[1]!)));
  if ((m = /^Swap (.+) for a (\d+) ohm one\.$/.exec(h))) return can(play(g, { type: 'swap', id: named(m[1]!).part.id, part: spare(`r${m[2]}`) }));
  if (h.startsWith('Tap Bigger pack')) return can(play(g, { type: 'swap', id: of(g, 'Small pack'), part: spare('big') }));
  if (h.startsWith('Two LEDs will do it')) return build(rails(1000, [68, 68]), run(g, clear));
  if (h.startsWith('Put a 100 ohm resistor and another LED')) return can(beside(g));
  throw new Error(`nobody could follow this: ${h}`);
}
/** Finds somewhere for another LED and its resistor, and joins them to the loop. */
function beside(g: Game): Game {
  const empty = (q: PostId) => !g.board.placed.some(r => r.a === q || r.b === q), next = (q: PostId) => POSTS.filter(r => canPlace(mat(), spare('led'), q, r) === 'ok'), pack = g.board.placed.find(q => q.part.kind === 'pack')!, push = (q: PostId) => g.reading!.volts(q, pack.b), full = push(pack.a), was = measure(g.board, g.reading).led;
  const plus = POSTS.filter(q => !empty(q) && Math.abs(push(q) - full) < 0.03), minus = POSTS.filter(q => !empty(q) && Math.abs(push(q)) < 0.03);
  for (const y of POSTS.filter(empty)) for (const x of next(y)) for (const z of next(y)) {
    if (x === z || !(empty(x) || plus.includes(x)) || !(empty(z) || minus.includes(z))) continue;
    for (const from of empty(x) ? plus : [x]) for (const to of empty(z) ? minus : [z]) {
      const done = run(g, put('r100', x, y), put('led', y, z), ...(from === x ? [] : [put('wire', from, x)]), ...(to === z ? [] : [put('wire', z, to)])), m = measure(done.board, done.reading);
      if (m.led > was + 10 && m.leak < 0.0003 && !m.dead) return done;
    }
  }
  return g;
}
/** Follows the hints until the light passes. True if the mat had to be cleared on the way. */
function finish(from: Game, how: string): boolean {
  const seen = new Set<string>(), said: string[] = []; let g = from, clears = false;
  while (g.stepId !== 'works') {
    said.push(`${title(g)}: ${hint(g)}`); const key = JSON.stringify([g.board.fuse, g.board.placed.map(q => [q.part.name, 'on' in q.part && q.part.on, q.a, q.b]).sort()]);
    expect(seen.has(key) || seen.size > 25, `${how} goes in circles:\n${said.slice(-6).join('\n')}\n${key}`).toBe(false);
    seen.add(key); clears ||= /Clear the mat/.test(hint(g)); g = follow(g);
  }
  return clears;
}
const changes = (g: Game): Action[] => [
  ...g.board.placed.flatMap(({ part }): Action[] => [{ type: 'lift', id: part.id }, { type: 'turn', id: part.id }, ...book.spares.filter(s => s.make().kind === part.kind).map((s): Action => ({ type: 'swap', id: part.id, part: s.make() }))]),
  ...book.spares.flatMap(s => POSTS.flatMap(a => POSTS.filter(b => (s.id !== 'wire' || a < b) && canPlace(g.board, s.make(), a, b) === 'ok').map(b => put(s.id, a, b)))).filter((_, i) => i % 5 === 0),
];
test('from one change anywhere, doing what the hints say always ends in a light that passes', () => {
  let many = 0, cleared = 0;
  for (const [mah, each] of SIMPLE) { const g = build(rails(mah, each)); for (const change of changes(g)) { many++; cleared += +finish(play(g, change), `${mah} ${each} ${JSON.stringify(change)}`); } }
  expect(finish(start(book), 'an empty mat')).toBe(false); expect(cleared / many, `${cleared} of ${many}`).toBeLessThan(0.01);
}, 30_000);
test('from a mat in any sort of muddle, the hints still get there', () => {
  const pick = random(5);
  for (let game = 0; game < 150; game++) { let g = game % 3 ? build(rails(...SIMPLE[game % 5]!)) : start(book); for (let i = 0; i < 4 + (game % 26); i++) g = play(g, anything(g, pick)); finish(g, `muddle ${game}`); }
}, 30_000);
test('no card tries more than 60 circuits, however crowded the mat', () => {
  const pick = random(4242); let most = 0, full = 0;
  while (full < 100) {
    let g = build(rails(2000, [68, 100, 68, 100])); for (let i = 0; i < 400 && g.board.placed.length < 32; i++) { const next = anything(g, pick); if (next.type === 'place') { const now_ = play(g, next); if (now_.board.fuse === 'ok') g = now_; } }
    for (let i = 0; i < 5; i++) { g = play(g, anything(g, pick)); if (g.board.placed.length < 30) continue; full++; const before = tally.n; title(g); body(g); nudge(g); hint(g); most = Math.max(most, tally.n - before); }
  }
  expect(most).toBeGreaterThan(5); expect(most).toBeLessThanOrEqual(60);
}, 30_000);
