// The book light: nothing is broken. The mat starts empty, and whatever meets the note counts, however it's wired.
import type { Action, Choice, Gadget, Game, Step } from '../game/game';
import { canPlace, COLS, isBlown, lift, place, post, resetFuse, ROWS, settle, swap, TRICKLE, turn, unharmed, withSwitches, type Board, type Part, type Placed, type PostId } from '../mat/board';
import { LIGHT, measure, meets, NIGHT, NIGHTS, now, shown, stops, type Measured } from './measure';
import { aboutCurrent, aboutLeads, aboutTest, lower, once, spare, type Card } from './shared';

const OHMS = [10, 47, 68, 100, 220, 1000], SMALL = 1000, BIG = 2000; // mAh
const POSTS = Array.from({ length: ROWS * COLS }, (_, i) => post(Math.floor(i / COLS), i % COLS));
const WIRE: Part = { id: 'imagined-wire', name: 'Wire', kind: 'wire' }, SWITCH: Part = { id: 'imagined-switch', name: 'Switch', kind: 'switch', on: true }, LED: Part = { id: 'imagined-led', name: 'LED', kind: 'led' };

type Of<K extends Part['kind']> = Placed & { part: Part & { kind: K } };
const of = <K extends Part['kind']>(board: Board, ...kinds: K[]) => board.placed.filter((p): p is Of<K> => (kinds as string[]).includes(p.part.kind));
const on = (board: Board) => withSwitches(board, true);
const isSmall = (board: Board) => of(board, 'pack')[0]?.part.mah === SMALL;

/** Which LEDs are lit, how much they get between them and how much leaves the pack in mA, and whether this does any harm. */
function lighting(board: Board): { ids: string[]; mA: number; out: number; harm: boolean } {
  const settled = settle(board), mA = (p: Placed) => Math.abs(settled.reading?.amps(p.part.id) ?? 0) * 1000, leds = of(settled.board, 'led'), [pack] = of(board, 'pack');
  return { ids: leds.filter(p => mA(p) >= 0.5).map(p => p.part.id), mA: leds.reduce((sum, p) => sum + mA(p), 0), out: pack ? mA(pack) : 0, harm: settled.popped || settled.blown.length > 0 };
}
const lights = (board: Board) => { const { ids, harm } = lighting(board); return ids.length > 0 && !harm; };
/** What still leaves the pack with every switch off, in amps. */
const leaks = (board: Board) => { const [pack] = of(board, 'pack'); return pack ? Math.abs(settle(withSwitches(board, false)).reading?.amps(pack.part.id) ?? 0) : 0; };
const switched = (board: Board) => leaks(board) < TRICKLE && lights(on(board));

const lit = (board: Board) => meets(now(board));
const known = new WeakMap<Board, boolean>(); // asked several times for each state
/** It passes as its switches are set now, or with all of them on. So a light with a bright and a dim setting counts. */
const fixed = (board: Board): boolean => {
  let passes = known.get(board);
  if (passes === undefined) known.set(board, (passes = lit(board) || lit(on(board))));
  return passes;
};
const measured = once((g: Game) => measure(g.board, g.reading));

/** Which posts are joined through parts like these. Two posts are if they give the same answer. */
function joined(board: Board, by: (part: Part) => boolean): (at: PostId) => PostId {
  const next = new Map<PostId, PostId>();
  const find = (at: PostId): PostId => { const to = next.get(at); return to === undefined ? at : find(to); };
  for (const { part, a, b } of board.placed) if (by(part) && find(a) !== find(b)) next.set(find(a), find(b));
  return find;
}
const isWire = (part: Part) => part.kind === 'wire' || (part.kind === 'switch' && part.on);
const conducts = (part: Part) => isWire(part) || part.kind === 'resistor' || part.kind === 'bulb';
const isEmpty = (board: Board, at: PostId) => !board.placed.some(p => p.a === at || p.b === at);

const spot = (at: PostId) => { const [row = 0, col = 0] = (at.match(/\d+/g) ?? []).map(Number); return `row ${row + 1}, column ${col + 1}`; };
/** "LED 2", or "the wire from row 1, column 2 to row 3, column 2", since wires all look alike. */
const where = ({ part, a, b }: Placed) => (part.kind === 'led' ? part.name : `the ${lower(part.name)} from ${spot(a)} to ${spot(b)}`);
const list = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0] ?? '');
const whole = (mA: number) => Math.round(mA);

const LOOP = 'Small pack, switch, 100 ohm resistor and LED, one after the other, with wires to join them up. Plus sides first.', PRESS = 'Tap Switch: off.';
const START = { nudge: 'Think of the torch: battery, switch, resistor, LED, and home again.', hint: `Make one loop. ${LOOP}` };
const WAY = { nudge: 'Which way does the current go round?', hint: (led: Placed) => `Tap ${led.part.name}, then Turn round.` };

/** Nothing on this mat is an extra part, so the one that lets too much through is named by where it runs. */
function popped({ board }: Game): Card | null {
  if (board.fuse === 'ok') return null;
  const title = 'The fuse has popped', ready = on(resetFuse(board)), pack = of(board, 'pack')[0], straight = (b: Board) => { const find = joined(b, isWire); return !!pack && find(pack.a) === find(pack.b); };
  if (straight(ready)) {
    const nudge = 'Follow the push from plus to minus. Where does nothing hold it back?', short = [...of(ready, 'switch'), ...of(ready, 'wire')].reverse().find(p => !straight(lift(ready, p.part.id))); // a wire before a switch, and the newest first
    return short ? { title, nudge, body: `The push can get straight round the battery through ${where(short)}, with nothing to slow it down. Lift that off, then press the fuse.`, hint: `Lift off ${where(short)}. Then tap Press the fuse.` }
      : { title, nudge, body: "There's more than one way straight round the battery, with nothing to slow the push down. Take them away, then press the fuse.", hint: 'Lift off the wires that join one side of the battery to the other. Then tap Press the fuse.' };
  }
  const [least] = of(ready, 'resistor').sort((a, b) => a.part.ohms - b.part.ohms);
  if (least && settle(ready).popped) return { title, body: 'Between them, the parts on the mat take more than the battery should give. Lift some off, then press the fuse.', nudge: 'Which parts let the most current through?', hint: `Lift off ${where(least)}. Then tap Press the fuse.` };
  return { title, body: 'Nothing can work until you press it.', nudge: 'Nothing can light until the fuse is pressed.', hint: 'Tap Press the fuse.' };
}

function died({ board }: Game): Card | null {
  const dead = of(board, 'led').filter(p => isBlown(p.part)), named = ({ part }: Placed) => part.name.replace('Dead ', '');
  if (!dead.length) return null;
  /** What a new one here would get while any others are still dead: the most, of the switches as they are now and all of them on. */
  const gets = dead.map(p => {
    const alone = dead.reduce((b, q) => (q === p ? b : lift(b, q.part.id)), board);
    return { p, mA: Math.max(...[alone, on(alone)].map(b => Math.abs(unharmed(b)?.amps(p.part.id) ?? 0) * 1000)) };
  });
  const title = dead.length > 1 ? `${dead.length} LEDs have died` : 'An LED has died', ready = gets.find(({ mA }) => mA <= 30), [{ p, mA }] = gets as [typeof gets[0]];
  if (ready) return { title, body: `What let too much through has gone, but ${named(ready.p)} is still dead. Swap it for a new one from the tray.`, nudge: 'The tray never runs out.', hint: `Tap LED, then tap the dead ${named(ready.p)}.` };
  return {
    title, body: `A new one ${dead.length > 1 ? `in place of ${named(p)}` : 'there'} would get **${shown(mA, 30, 'most')} mA**, and an LED can take 30 at most. Something has to hold back more of the current.`,
    nudge: 'Which part holds current back, and what do its numbers mean?', hint: `Lift off the dead ${named(p)}. Then fit a new LED with a 100 ohm resistor of its own, one after the other.`,
  };
}

/** Dark LEDs that come one after another. With wires in place of all but one, that one lights. Leave another of them in, and it doesn't. */
function inRow(board: Board, dark: Placed[]): Card | null {
  const lightsWithout = (led: Placed, gone: Placed[]) => {
    const settled = settle({ ...board, placed: board.placed.map(p => (gone.includes(p) ? { ...p, part: { ...WIRE, id: p.part.id } } : p)) });
    return settled.blown.includes(led.part.id) || Math.abs(settled.reading?.amps(led.part.id) ?? 0) >= 0.0005;
  };
  for (const led of dark) {
    const others = dark.filter(p => p !== led);
    if (!others.length || !lightsWithout(led, others)) continue;
    const row = [led, ...others.filter(p => !lightsWithout(led, others.filter(q => q !== p)))], [, second] = row;
    if (!second) return null;
    return {
      title: row.length > 2 ? `${row.length} LEDs in a row` : 'Two LEDs in a row',
      body: `${list(row.map(p => p.part.name))} come one after the other. Each one needs about 3 V before it lets current through, and the battery only has 4.5 V to give.`,
      nudge: 'The fairy lights had two strings. How were they joined?', hint: `Lift off ${second.part.name} and put a wire in its place. Then give it a loop of its own, with its own resistor.`,
    };
  }
  return null;
}

/** The next wire the loop needs: from what's already joined to the battery's plus side, on to a switch, a resistor, an LED, and home. */
function nextWire(board: Board): [PostId, PostId] | null {
  const [pack] = of(board, 'pack');
  if (!pack) return null;
  const find = joined(board, conducts), plus = find(pack.a), minus = find(pack.b), many = (at: PostId) => board.placed.filter(p => p.a === at || p.b === at).length;
  if (plus === minus) return null;
  const holdsBack = (group: PostId) => of(board, 'resistor', 'bulb').some(p => find(p.a) === group);
  const ends = (group: PostId) => POSTS.filter(at => many(at) && find(at) === group).sort((a, b) => many(a) - many(b)).slice(0, 5); // a loose end first
  const join = (from: PostId[], to: PostId[]) => from.flatMap(a => to.map((b): [PostId, PostId] => [a, b])).find(([a, b]) => canPlace(board, WIRE, a, b) === 'ok' && !lighting(place(board, WIRE, a, b)).harm);
  for (const led of of(board, 'led')) {
    if (led.part.fault) continue;
    const back = find(led.b) === plus || find(led.a) === minus, [from, to] = back ? [led.b, led.a] : [led.a, led.b]; // one that's in backwards gets a card of its own next
    let found: [PostId, PostId] | undefined;
    if (find(from) !== plus) {
      const loose = (...kinds: Part['kind'][]) => of(board, ...kinds).find(p => ![plus, minus, find(from), find(to)].includes(find(p.a)));
      const held = holdsBack(plus) || holdsBack(find(from)), next = loose('switch') ?? (held ? undefined : loose('resistor', 'bulb'));
      if (next || held) found = join(ends(plus).filter(at => at !== pack.a || many(at) === 1), next ? [next.a] : ends(find(from)));
    } else if (find(to) !== minus && holdsBack(plus)) found = join(ends(find(to)), ends(minus));
    if (found) return found;
  }
  return null;
}

/** Getting anything to light, and whatever stands in the way of that. */
function first(g: Game): Card {
  const { board } = g, other = popped(g) ?? died(g), title = 'Get one LED to light';
  if (other) return other;
  if (!board.placed.length) {
    return { title: 'An empty mat', body: 'The note asks for enough light to read by, every night for a month, on one set of batteries. The bars along the top keep count. Start small: get **one LED** to light.', ...START };
  }
  if (!of(board, 'pack').length || !of(board, 'led').length) {
    const old = measured(g).bulb ? "That's the old bulb glowing, and it mostly makes heat. Try an LED. " : '';
    return { title, body: `${old}It takes a battery, a switch, a resistor and an LED, one after the other, and back to the battery.`, ...START };
  }
  if (of(board, 'switch').some(p => !p.part.on)) return { title: 'Switch it on and see', body: "The bars can't tell you anything until current flows.", nudge: "It's the red rocker.", hint: PRESS };
  const leds = of(board, 'led'), back = leds.find(p => lights(turn(board, p.part.id)));
  if (back) {
    const { name } = back.part;
    return { title: `${name} is facing the wrong way`, body: `An LED only lets current through one way, from its plus side. ${name} and the battery face opposite ways, so nothing gets through. No harm done.`, nudge: WAY.nudge, hint: WAY.hint(back) };
  }
  const row = inRow(board, leds);
  if (row) return row;
  const wire = nextWire(board);
  if (wire) {
    return {
      title: "There's a gap", body: "The loop isn't closed yet. Start at the battery's plus side and follow the parts round. Somewhere, two ends don't meet.",
      nudge: 'Touch each part in turn, from plus round to minus.', hint: `Tap Wire. Then tap the post at ${spot(wire[0])}, and the post at ${spot(wire[1])}. Rows count down from the top.`,
    };
  }
  return {
    title: 'Nothing lights yet', body: 'It takes one loop: battery, switch, resistor, LED, and back to the battery, with nothing going straight across any of them.',
    nudge: "Follow the push round from the battery's plus side.", hint: `Clear the mat and start small. ${LOOP}`,
  };
}

/** Where a switch would stop everything: in a wire's place, or beside it if the wire is a long one. */
function switchHint(board: Board): string {
  const { reading } = settle(on(board)), [pack] = of(board, 'pack'), all = Math.abs(reading?.amps(pack?.part.id ?? '') ?? 0);
  for (const wire of of(board, 'wire').filter(p => Math.abs(Math.abs(reading?.amps(p.part.id) ?? 0) - all) < all * 0.01)) { // only one that carries everything will do
    const without = lift(board, wire.part.id), { a, b } = wire;
    if (canPlace(without, SWITCH, a, b) === 'ok' && switched(place(without, SWITCH, a, b))) return `Lift off ${where(wire)}, and put a switch in its place.`;
    for (const [from, to] of [[a, b], [b, a]] as const) {
      const between = POSTS.find(at => at !== to && isEmpty(board, at) && canPlace(without, SWITCH, from, at) === 'ok');
      if (between && switched(place(place(without, SWITCH, from, between), WIRE, between, to))) return `Lift off ${where(wire)}. Put a switch from ${spot(from)} to ${spot(between)}, and a wire from there to ${spot(to)}.`;
    }
  }
  return `Clear the mat and start again, with the switch next to the battery. ${LOOP}`;
}
function switching(g: Game): Card {
  const { board } = g;
  if (!of(board, 'switch').length) return { title: 'It lights. Can you turn it off?', body: 'It needs a switch, somewhere that all the current passes through.', nudge: 'Where does all the current go, before it splits up?', hint: switchHint(board) };
  const mA = whole(measured(g).leak), { reading } = settle(withSwitches(board, false)), round = [...board.placed].reverse().find(p => p.part.kind !== 'pack' && Math.abs(reading?.amps(p.part.id) ?? 0) >= TRICKLE && switched(lift(board, p.part.id)));
  return {
    title: "The switch can't stop it", nudge: 'Where can current get from plus to minus without the switch?', hint: round ? `Lift off ${where(round)}.` : switchHint(board),
    body: `With the switch off, ${mA ? `**${mA} mA**` : 'a trickle'} still leaves the battery${round ? `, by way of ${where(round)}` : ''}. Everything has to go through the switch.`,
  };
}

/** How to add another LED with its own resistor, straight across what the switch controls. */
function another(board: Board): string {
  const pack = of(board, 'pack')[0]!, withOn = joined(board, isWire);
  const reached = joined(withSwitches(board, false), part => !part.fault && part.kind !== 'pack' && part.kind !== 'switch'); // by any way at all, with every switch off
  const side = (end: PostId) => { const all = POSTS.filter(at => !isEmpty(board, at) && withOn(at) === withOn(end)), after = all.filter(at => reached(at) !== reached(end)); return { all, after }; };
  const plus = side(pack.a), minus = side(pack.b), atPlus = plus.after.length > 0; // whichever side the switch is on, the new loop has to start beyond it
  if (!atPlus && !minus.after.length) return 'The switch sits part of the way round, so another LED beside this one would miss it. Clear the mat, and build it again with the switch next to the battery.';
  const [from, to] = atPlus ? [plus.after, minus.all] : [plus.all, minus.after], next = (at: PostId) => POSTS.filter(q => canPlace({ placed: [], fuse: 'ok' }, LED, at, q) === 'ok');
  const fits = POSTS.some(at => isEmpty(board, at) && next(at).some(a => (isEmpty(board, a) || from.includes(a)) && next(at).some(b => b !== a && (isEmpty(board, b) || to.includes(b)))));
  if (!fits) return "There's no room for another LED like this. Clear the mat, and build it again with the parts closer together.";
  return `Put a 100 ohm resistor and another LED one after the other on some empty posts. Then join them to the loop: ${atPlus ? "resistor end to the far side of the switch, LED end to the battery's minus side" : "resistor end to the battery's plus side, LED end to the far side of the switch"}.`;
}
function brighter(g: Game): Card {
  const { board } = g, m = measured(g), { ids, mA } = lighting(board), dark = of(board, 'led').filter(p => !ids.includes(p.part.id));
  const got = `The LEDs get **${shown(m.led, LIGHT)} mA** between them, and a page needs ${LIGHT}.`;
  const back = dark.find(p => { const turned = lighting(turn(board, p.part.id)); return !turned.harm && turned.mA > mA + 1; });
  if (back) {
    const { name } = back.part;
    return { title: `${name} is facing the wrong way`, body: `${got} ${name} is dark, because an LED only lets current through one way. No harm done.`, nudge: WAY.nudge, hint: WAY.hint(back) };
  }
  const row = inRow(board, dark), old = m.bulb ? ` The bulb takes ${whole(m.bulb)} mA, but only a tenth of that counts, because it mostly makes heat.` : '';
  return row ? { ...row, nudge: 'How are the ones that light joined to the battery?' }
    : { title: 'Not enough to read by yet', body: `${got}${old}`, nudge: 'What happened to the current when the fairy lights got a third string?', hint: another(board) };
}

function longer(g: Game): Card {
  const { board } = g, m = measured(g), holds = isSmall(board) ? SMALL : BIG, title = 'It would run out too soon';
  const sum = `This pack holds **${holds} mAh**: ${holds} mA for one hour, or 1 mA for ${holds} hours. This light takes **${whole(m.out)} mA**, so it lasts ${whole(m.hours)} hours. At 45 minutes a night, that's **${shown(m.nights, NIGHTS)}** nights.`;
  const wasted = (m.out > m.led + 5 ? of(board, 'bulb', 'resistor') : []).map(p => ({ p, then: lighting(lift(board, p.part.id)) })).find(({ then }) => !then.harm && then.mA >= m.led - 1 && then.out < m.out - 5);
  if (wasted) {
    const { p, then } = wasted;
    return { title, body: `${sum} And ${whole(m.out - then.out)} mA of it goes through ${where(p)}, which makes ${p.part.kind === 'bulb' ? 'little light' : 'none'}.`, nudge: 'Does all of the current go through an LED?', hint: `Lift off ${where(p)}.` };
  }
  if (isSmall(board)) {
    return g.did.has('passed:big') // they've come from the bigger pack to try this one, so don't send them back
      ? { title, body: sum, nudge: 'The small pack can give between 40 and 44 mA for a month. How do you get close to that?', hint: 'Two LEDs will do it, each with a 68 ohm resistor of its own. Take any others off.' }
      : { title, body: sum, nudge: 'Less current, or more in the battery.', hint: 'Tap Bigger pack, then tap the pack on the mat.' };
  }
  const changes = [
    ...of(board, 'resistor').flatMap(p => { const up = OHMS.find(ohms => ohms > p.part.ohms); return up ? [{ then: lighting(swap(board, p.part.id, { ...p.part, ohms: up })), hint: `Swap ${where(p)} for a ${up} ohm one.` }] : []; }),
    ...of(board, 'led').map(p => ({ then: lighting(lift(board, p.part.id)), hint: `Lift off ${p.part.name}.` })),
  ].filter(({ then }) => !then.harm && then.mA >= LIGHT && then.out < m.out - 0.3);
  const best = changes.find(({ then }) => holds / then.out / NIGHT >= NIGHTS) ?? changes.sort((a, b) => a.then.out - b.then.out)[0];
  return { title, body: sum, nudge: 'This is the bigger pack already. What else could you change?', hint: best?.hint ?? 'Clear the mat, and build it again with a 100 ohm resistor for each LED.' };
}

/** Lit LEDs that sit side by side with nothing of their own to hold the current back. */
export function sharing(board: Board): Placed[][] {
  const find = joined(board, isWire), { ids } = lighting(board), groups = new Map<string, Placed[]>();
  for (const p of of(board, 'led')) if (ids.includes(p.part.id)) { const key = `${find(p.a)} ${find(p.b)}`; groups.set(key, [...(groups.get(key) ?? []), p]); }
  return [...groups.values()].filter(group => group.length > 1);
}
/** What a design that passes has shown can be done, so nobody is asked to try it again. */
const shows = (board: Board, m: Measured): string[] => (!meets(m) ? [] : [
  'passed', ...(isSmall(board) ? ['passed:small', `passed:small:${lighting(board).ids.length}`] : ['passed:big']), ...(m.nights >= 60 ? ['passed:long'] : []),
]);

/** What's good about this one, and something different to try. There are many right answers, so there's no score. */
function passing(g: Game): Card {
  const board = meets(measured(g)) ? g.board : on(g.board), m = now(board), nights = Math.floor(m.nights), [shared] = sharing(board), done = new Set([...g.did, ...shows(board, m)]);
  const good = isSmall(board) ? `It lasts ${nights} nights on the small pack, which is the hard way: only 40 to 44 mA will do it.`
    : m.nights >= 45 ? `One set of batteries lasts **${nights}** nights, well over a month.`
      : m.light >= 60 ? `It's bright: **${whole(m.light)} mA** of light, when the page needs ${LIGHT}.`
        : m.hottest <= 20 ? `No LED gets more than ${Math.ceil(m.hottest)} mA, so nothing is working hard.` : `It gives **${whole(m.light)} mA** of light and lasts ${nights} nights.`;
  const note = shared ? `${list(shared.map(p => p.part.name))} share what holds their current back. That works here, but real LEDs never match exactly, so one would hog the current.` : '';
  const next = shared ? 'Try giving each LED a resistor of its own.' : m.bulb ? 'Try it without the old bulb.'
    : !done.has('passed:small') ? 'Could it last the month on the small pack?' : !done.has('passed:small:3') ? 'Can you do it with three LEDs on the small pack?'
      : !done.has('passed:small:2') ? 'Can you do it with just two LEDs on the small pack?' : !done.has('passed:long') ? 'Can you make one set last two months?'
        : "You've met this note several ways now. There was never just one right answer.";
  return { title: 'Good night, and good light', body: [good, note, next].filter(Boolean).join(' '), nudge: 'Try it and compare.', hint: "Change anything you like. It's already counted, and nothing here can undo that." };
}

/** Once it has passed, switching it off to test it doesn't lose the card. */
function step(id: string, work: (g: Game) => Card, done: (g: Game) => boolean, choices?: Choice[]): Step {
  const card = once(work);
  return { id, title: g => card(g).title, body: g => card(g).body, hints: [g => card(g).nudge, g => card(g).hint], ...(choices && { choices }), done: g => done(g) || (g.did.has('passed') && fixed(g.board)) };
}

export const book: Gadget = {
  id: 'book',
  name: 'book light',
  note: "I read for 45 minutes every night. I'd love a light that lasts a month on one set of batteries.",
  meter: 'two leads',
  amps: true,
  readouts: [], // the bars take their place
  flips: true,
  labels: {},
  start: [],
  spares: [
    spare('small', 'Small pack', { name: 'Small pack', kind: 'pack', volts: 4.5, mah: SMALL }),
    spare('big', 'Bigger pack', { name: 'Bigger pack', kind: 'pack', volts: 4.5, mah: BIG }),
    spare('led', 'LED', { name: 'LED', kind: 'led' }),
    spare('switch', 'Switch', { name: 'Switch', kind: 'switch', on: false }),
    spare('wire', 'Wire', { name: 'Wire', kind: 'wire' }),
    ...OHMS.map(ohms => spare(`r${ohms}`, `${ohms} ohm resistor`, { name: `${ohms} ohm resistor`, kind: 'resistor', ohms })),
    spare('bulb', 'Lamp bulb', { name: 'Lamp bulb', kind: 'bulb', ohms: 60, volts: 6 }),
  ],
  lit,
  fixed,
  warmth: g => 0.4 * Math.min(1, measured(g).light / LIGHT),
  notice: g => shows(g.board, measured(g)),
  steps: [
    step('light', first, g => { const m = measured(g); return m.hottest >= 0.5 && !m.dead && g.board.fuse === 'ok'; }),
    step('switch', switching, g => stops(measured(g))),
    step('bright', brighter, g => measured(g).light >= LIGHT),
    step('last', longer, g => measured(g).nights >= NIGHTS),
    step('works', passing, () => false, [{ label: 'Build it for real', guide: true }, { label: 'Back to the room', leave: true }]),
  ],
  remark: (g: Game, action: Action) => (action.type === 'measure' ? aboutLeads(g, () => undefined) : action.type === 'test' ? g.tested && aboutTest(action.part, g.tested.text) : action.type === 'current' ? aboutCurrent(g) : null),
};
