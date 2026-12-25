// The toy train: a battery gauge that always says full, the cracked resistor that feeds it, and a meter that changes what it measures.
import { meterShows, showOhms, showVolts, type Action, type Gadget, type Game, type Step } from '../game/game';
import { between, canPlace, lift, place, post, set, settle, swap, TRIMMER_MOST, TRIMMER_STEP, turn, withSwitches, type Board, type Part, type Placed, type PostId, type Reading } from '../mat/board';
import { gaugeSays } from './gauge';
import { aboutCurrent, aboutLeads, aboutSwitch, aboutTest, aName, called, extraName, fuseWords, gone, isExtra, lower, once, oneNewPart, onMat, PICK, putRight, sentence, spare, switchless, switchOn, switchWords, wayRound, type Card } from './shared';

const VOLTS = 6, TIRED = 4.4;
const wire = (n: number, a: PostId, b: PostId): Placed => ({ part: { id: `w${n}`, name: 'Wire', kind: 'wire' }, a, b });

const START: Placed[] = [
  { part: { id: 'pack', name: '6 V pack', kind: 'pack', volts: VOLTS }, a: post(1, 0), b: post(2, 0) },
  { part: { id: 'switch', name: 'Switch', kind: 'switch', on: false }, a: post(0, 0), b: post(0, 1) },
  { part: { id: 'motor', name: 'Motor', kind: 'motor', ohms: 30 }, a: post(2, 1), b: post(3, 1) },
  { part: { id: 'upper', name: '10,000 ohm resistor', kind: 'resistor', ohms: 10_000 }, a: post(0, 2), b: post(1, 2) },
  { part: { id: 'lower', name: '6800 ohm resistor', kind: 'resistor', ohms: 6800, fault: 'open' }, a: post(1, 2), b: post(2, 2) },
  { part: { id: 'trimmer', name: 'Trimmer', kind: 'trimmer', ohms: 1000 }, a: post(2, 2), b: post(3, 2) },
  { part: { id: 'gauge', name: 'Gauge', kind: 'gauge' }, a: post(2, 4), b: post(3, 4) },
  wire(1, post(1, 0), post(0, 0)), wire(2, post(0, 1), post(0, 2)), wire(3, post(0, 1), post(1, 1)), wire(4, post(1, 1), post(2, 1)),
  wire(5, post(1, 2), post(1, 3)), wire(6, post(1, 3), post(1, 4)), wire(7, post(1, 4), post(2, 4)),
  wire(8, post(3, 4), post(3, 3)), wire(9, post(3, 3), post(3, 2)), wire(10, post(3, 2), post(3, 1)), wire(11, post(3, 1), post(3, 0)), wire(12, post(3, 0), post(2, 0)),
];
const first = (id: string) => START.find(p => p.part.id === id)!, LOWER = first('lower'), TRIMMER = first('trimmer');
const imagined = (ohms: number): Part => ({ id: 'imagined', name: `${showOhms(ohms)} ohm resistor`, kind: 'resistor', ohms }), GOOD = imagined(6800);

const of = (board: Board, kind: Part['kind']) => board.placed.filter(p => p.part.kind === kind);
const packs = (board: Board) => board.placed.flatMap(({ part }) => (part.kind === 'pack' ? [part.volts] : []));
const allTired = (board: Board) => packs(board).length > 0 && packs(board).every(v => v < VOLTS);
/** The current through each motor, and the push across each gauge from its plus side to its minus side. */
const state = (board: Board, reading: Reading | null = settle(board).reading) => ({
  motors: of(board, 'motor').map(p => reading?.amps(p.part.id) ?? 0), gauges: of(board, 'gauge').map(p => reading?.volts(p.a, p.b) ?? 0),
});
/** As the mat is now, which includes what Grandad's meter does to it while that touches. */
const seen = (g: Game) => state(g.board, g.reading);

const turns = (amps: number) => Math.abs(amps) >= 0.05, isRight = (volts: number) => volts >= 2.9 && volts <= 3.1;
const runs = (board: Board) => state(board).motors.some(turns);
const lit = (board: Board) => { const { motors, gauges } = state(board); return motors.some(turns) && gauges.length > 0 && gauges.every(isRight); };
/** Every battery as good as new, and the switch on. */
const atItsBest = (board: Board): Board => withSwitches({ ...board, placed: board.placed.map(p => (p.part.kind === 'pack' ? { ...p, part: { ...p.part, volts: VOLTS } } : p)) }, true);
/** Mended means it runs, the gauge is right on a fresh battery, and the switch is what runs it. */
const fixed = (board: Board) => lit(atItsBest(board)) && !runs(withSwitches(board, false));
/** Whether turning a trimmer is all it would take, to one of the places its slider can stop. */
const cured = (board: Board) => fixed(board) || of(board, 'trimmer').some(p => canBeSet(board, p.part.id));
function canBeSet(board: Board, trimmer: string): boolean {
  const best = atItsBest(board), pushes = (step: number) => state(set(best, trimmer, step * TRIMMER_STEP)).gauges, push = (step: number) => pushes(step)[0] ?? 0;
  let low = 0, high = TRIMMER_MOST / TRIMMER_STEP;
  const atLow = pushes(low), atHigh = pushes(high), [first = 0] = atLow, [last = 0] = atHigh;
  if (!atLow.length || atLow.some((v, i) => Math.max(v, atHigh[i]!) < 2.9 || Math.min(v, atHigh[i]!) > 3.1)) return false; // some gauge can't be set right from here
  while (low < high) { // the push only ever rises or only falls on the way round, so close in on where it passes 3 V
    const middle = (low + high) >> 1;
    if (push(middle) < 3 === first < last) low = middle + 1; else high = middle;
  }
  return [low, low - 1].some(step => step >= 0 && fixed(set(board, trimmer, step * TRIMMER_STEP)));
}

/** The old resistor is on the mat, and changing it would cure the train. Only then does a reading prove anything. */
const crack = (board: Board) => board.placed.some(p => p.part.id === 'lower') && !cured(board) && cured(swap(board, 'lower', GOOD));
/** Nearly all of the push from the only battery. */
const nearlyAll = (board: Board, volts: number) => packs(board).length === 1 && volts >= 0.9 * packs(board)[0]!;
/** Behaving as it did when it was found: switched on, it runs, and the gauge gets nearly the whole push. */
const asTold = (board: Board) => { const on = withSwitches(board, true); return crack(board) && runs(on) && state(on).gauges.every(v => nearlyAll(board, v)); };

/** What the gauge itself is getting, when the leads read just that. The posts at the resistors' ends do as well as the gauge's own. */
function atGauge(g: Game): number | null {
  const { reading, leads: { red, black } } = g;
  if (!reading || !red || !black) return null;
  const same = (p: PostId, q: PostId) => Math.abs(reading.volts(p) - reading.volts(q)) < 0.03, read = Math.abs(reading.volts(red, black));
  for (const p of of(g.board, 'gauge')) {
    const own = reading.volts(p.a, p.b);
    if (between(p, red, black)) return own;
    if (read >= 0.05 && Math.abs(read - Math.abs(own)) < 0.06 && ((same(red, p.a) && same(black, p.b)) || (same(red, p.b) && same(black, p.a)))) return own;
  }
  return null;
}

const ROUND = 'Follow the push round from the battery.', FIRST_TIME = 'What did you do the very first time?', PRESS = 'Tap Switch: off.', IN_HAND = "It's in your hand, or in the tray.";
const STRIPES = "The old one's stripes said what it was meant to be.", ENDS = 'Tap the post at each end of the gauge', GONE = 'The switch is gone';
const MOTOR = { what: 'motor', still: 'The train runs even with the switch off.', loose: "The train is running, but there's no switch to stop it." };

/** What comes before anything else: the fuse, a train the switch can't stop, or no switch at all. */
function before(g: Game): Card | null {
  const { board } = g, fuse = fuseWords(g), loose = switchWords(g, runs, MOTOR), has = of(board, 'switch').length > 0;
  if (fuse) return { ...fuse, nudge: 'Nothing can run until the fuse is pressed.' };
  if (loose) {
    return {
      title: !has ? "It runs, but there's no switch" : wayRound(board, runs) && runs(board) ? "It runs, but the switch doesn't work" : 'It runs with the switch off',
      nudge: has ? 'Where does the push go when the switch is off?' : "There's one in the tray.", ...loose,
    };
  }
  return has ? null : { title: GONE, body: 'The switch is off the mat. Put one back where it was.', nudge: "There's one in the tray.", hint: 'Tap New switch, then tap the two posts where it was.' };
}

/** The battery or the gauge, if turning it is all it would take. Often either would do, but only one that has been moved is lying the wrong way round. */
function backwards(board: Board, good: (board: Board) => boolean): Card | null {
  if (good(board) || !state(atItsBest(board)).gauges.some(v => v <= -0.05)) return null;
  const moved = (p: Placed) => !START.some(s => s.part.kind === p.part.kind && s.a === p.a && s.b === p.b);
  const found = [of(board, 'pack'), of(board, 'gauge')].flatMap(all => (all.length === 1 && moved(all[0]!) ? all : [])).find(p => good(turn(board, p.part.id)));
  if (!found) return null;
  const it = called(found.part);
  return {
    title: `${sentence(it)} is the wrong way round`, nudge: 'A battery has a plus side, and so has a gauge.', hint: `Tap ${it}, then Turn round.`,
    body: found.part.kind === 'gauge' ? "A gauge has a plus side. This way round, its needle can't rise above empty. Tap it and choose Turn round."
      : `The push goes round the other way now, so the gauge's needle can't rise above empty. Tap ${it} and choose Turn round.`,
  };
}

/** Before the fault is found: what comes first, or what has changed, if this isn't how the train was. */
function unlikeBefore(g: Game): Card | null {
  if (asTold(g.board)) return null;
  return before(g) ?? (g.did.has('found') ? mend(g) : null) ?? backwards(g.board, b => cured(b) || asTold(b)) ?? {
    title: 'Something has changed', nudge: gone(g, []).length ? 'The tray has what came off.' : ROUND,
    ...putRight(g, [], runs, { other: { body: "This isn't how the train was when you found it. Put things back, or press Reset.", hint: 'Press Reset to put everything back where it was.' } }, MOTOR),
  };
}

function trying(g: Game): Card {
  const red = { nudge: "It's the red rocker.", hint: PRESS };
  if (cured(g.board)) return { title: 'Did that do it?', body: "You've changed something. Press the switch and see what the gauge says.", ...red };
  const none = g.board.fuse === 'ok' && !runs(g.board) ? switchless(g) : null;
  if (none) return { title: GONE, ...none };
  return unlikeBefore(g) ?? { title: 'It says full whenever it runs', body: 'The motor turns the wheels. Beside it, a gauge shows how full the battery is, fed by three parts in a column. Press the switch.', ...red };
}

function tiring(g: Game): Card {
  const title = 'Full. But is it?', { motors, gauges } = seen(g), isOn = motors.some(turns) && gauges.every(v => v >= 2.9);
  const other = unlikeBefore(g);
  if (other) return other;
  if (allTired(g.board)) return { title, body: 'The tired pack is in. Turn the switch on, and see what the gauge says.', nudge: FIRST_TIME, hint: PRESS };
  return {
    title, nudge: 'What should the gauge say when the battery is nearly flat?', hint: `Tap Tired pack, then tap the pack on the mat.${isOn ? '' : ' Then turn the switch on.'}`,
    body: `${isOn ? 'The train runs, and the gauge says full. ' : ''}The tray has a tired pack that's nearly run down. Swap it for the one on the mat, ${isOn ? '' : 'turn the switch on, '}and see what the gauge says.`,
  };
}

function measuring(g: Game): Card {
  const isOn = seen(g).gauges.every(v => v >= 2.9);
  return unlikeBefore(g) ?? {
    title: 'What is the gauge being told?', nudge: 'One lead goes on each side of the gauge.', hint: `${ENDS}, with the switch on.`,
    body: `A gauge only shows the push it's given, and this one says full at 3 V. ${isOn ? 'Read' : 'Turn the switch back on, then read'} the push across it: tap the post at each end of it.`,
  };
}

const PULL = 'Tap the 6800 ohm resistor, then Lift off, then Test it.';
function testing(g: Game): Card {
  const { board } = g, title = 'Two parts to check', { a, b, part } = TRIMMER;
  if (asTold(board)) {
    return {
      title, body: `Below that point come the 6800 ohm resistor and the trimmer. One of them lets nothing through. ${switchOn(g) ? 'Switch off, lift' : 'Lift'} them off one at a time, and test each on the meter.`,
      nudge: 'They have to come off the mat first.', hint: PULL,
    };
  }
  const other = before(g);
  if (other) return other;
  if (!onMat(g, 'lower')) {
    return { title: 'Check the old resistor', body: 'The old 6800 ohm resistor is off the mat, so test it on the meter.', nudge: IN_HAND, hint: "If it isn't in your hand, tap Old 6800 ohm resistor in the tray. Then tap Test it." };
  }
  if (!of(board, 'trimmer').length && canPlace(board, part, a, b) === 'ok' && asTold(place(board, part, a, b))) { // the other of the two is off, just as they were asked
    return g.did.has('tested:trimmer')
      ? { title, body: "The trimmer lets current through, so it isn't that one. Now lift off the 6800 ohm resistor, and test it the same way.", nudge: 'It has to come off the mat first.', hint: PULL }
      : { title, body: 'The trimmer is off the mat, so test it on the meter. Then do the same with the 6800 ohm resistor.', nudge: IN_HAND, hint: "If it isn't in your hand, tap Old trimmer in the tray. Then tap Test it." };
  }
  return unlikeBefore(g)!;
}

/** What's needed for a new resistor to cure it, whatever else has happened. The order matters, or good parts get the blame. */
function mend(g: Game): Card {
  const { board } = g, other = before(g) ?? backwards(board, cured) ?? oneTooMany(board) ?? fitting(board);
  if (other) return other;
  const wrong = gone(g, ['lower']).length ? undefined : START.flatMap(({ part, a, b }) => (part.kind === 'resistor' ? board.placed.filter(p => p.part.kind === 'resistor' && between(p, a, b) && cured(swap(board, p.part.id, imagined(part.ohms)))).map(p => anotherSize(board, p.part, part.ohms)) : []))[0];
  return wrong ?? {
    title: 'Put the rest right', nudge: ROUND,
    ...putRight(g, ['lower'], runs, { other: { body: 'Something else is different from how you found it. Put it right, or press Reset.', hint: 'Press Reset to put everything back where it was.' } }, MOTOR),
  };
}

function oneTooMany(board: Board): Card | null {
  const extra = board.placed.find(p => isExtra(p, START) && cured(lift(board, p.part.id)));
  if (!extra) return null;
  const { name, where } = extraName(board, extra), pushes = (b: Board) => state(atItsBest(b)).gauges;
  const without = pushes(lift(board, extra.part.id)), why = extra.part.kind === 'gauge' ? "it isn't given the right push"
    : pushes(board).some((v, i) => Math.abs(v - without[i]!) >= 0.05) ? 'it changes what the gauge gets' : "the train can't work properly with it there";
  return { title: 'One part too many', body: `There's an ${name} on the mat${where}, and ${why}. Lift it off.`, nudge: "What's there now that wasn't at the start?", hint: `Tap the ${name}, then Lift off.` };
}

/** The place where the old resistor was, on the mat as it is, and with the battery or the gauge turned round. */
function fitting(board: Board): Card | null {
  const isThere = (p: Placed) => p.part.id === 'lower' || (p.part.kind === 'resistor' && between(p, LOWER.a, LOWER.b)), there = board.placed.find(p => p.part.id === 'lower') ?? board.placed.find(isThere);
  const title = 'Fit a new resistor', join = 'Tap 6800 ohm resistor, then tap the post on each side of the gap.';
  for (const now of [board, ...[...of(board, 'pack'), ...of(board, 'gauge')].map(p => turn(board, p.part.id))]) {
    const fit = oneNewPart(now, { start: [LOWER], fixed: cured }, there?.part.id ?? '', GOOD, there ? [there] : []); // swapping any other isn't this card's business
    if (fit?.how === 'join') return { title, body: 'Take a resistor from the tray, then tap the two posts in the gap. The old one was 6800 ohms.', nudge: STRIPES, hint: join };
    const wrong = now.placed.find(p => p.part.kind !== 'resistor' && between(p, LOWER.a, LOWER.b)), clear = wrong && lift(now, wrong.part.id);
    if (clear && canPlace(clear, GOOD, LOWER.a, LOWER.b) === 'ok' && cured(place(clear, GOOD, LOWER.a, LOWER.b))) return { title, body: `There's ${aName(wrong.part)} where a resistor should be. Lift it off, then fit a resistor from the tray.`, nudge: STRIPES, hint: `Tap the ${lower(wrong.part.name)} in the gap, then Lift off. Then: ${lower(join)}` };
    if (fit?.how !== 'swap' || fit.part.id !== there?.part.id || fit.part.kind !== 'resistor') continue;
    if (!fit.part.fault && fit.part.ohms === 6800) continue; // it's what's been turned that needs putting right, not this
    return fit.part.fault ? { title, body: 'Nothing gets through the old resistor. Its stripes say 6800 ohms, so swap it for a new one from the tray.', nudge: STRIPES, hint: 'Tap 6800 ohm resistor, then tap the old one.' }
      : anotherSize(board, fit.part, 6800);
  }
  return null;
}
function anotherSize(board: Board, part: Part, meant: number): Card {
  const name = lower(part.name), bigger = 'ohms' in part && part.ohms < meant;
  return {
    title: 'Try another resistor', nudge: STRIPES, hint: `Tap ${showOhms(meant)} ohm resistor, then tap the ${name}.`,
    body: `With the ${name} there, the gauge can't be set to 3 V${of(board, 'trimmer').length ? ', however far you turn the trimmer' : ''}. Try a ${bigger ? 'bigger' : 'smaller'} one.`,
  };
}

/** Turning the trimmer, once that's all that is left to do. */
function setting(g: Game): Card {
  const title = 'Set it to full', follows = 'The gauge can follow the battery now.', slide = { nudge: 'Turn it one way, then the other, and watch the meter.', hint: `${ENDS}. Then tap the trimmer, and slide it until the meter says 3.0 V.` };
  if (packs(g.board).some(v => v < VOLTS)) return { title: 'Put a fresh pack in', body: `${follows} Full should mean a fresh battery, so swap the 6 V pack back in before you set it.`, nudge: 'What should a fresh battery read?', hint: 'Tap 6 V pack, then tap the tired pack.' };
  if (!runs(g.board) && of(g.board, 'switch').some(p => p.part.kind === 'switch' && !p.part.on)) return { title, body: `${follows} Turn the switch on, and you can set it.`, nudge: FIRST_TIME, hint: PRESS };
  if (g.meter === 'old') {
    return {
      title, body: "Grandad's meter changes what the gauge gets, so swap back to the modern one first. Then put that across the gauge, and turn the trimmer until it says 3.0 V.",
      nudge: 'Which of the two meters changes what it measures?', hint: `Tap Modern meter at the start of the tray. ${slide.hint}`,
    };
  }
  if (seen(g).gauges.some(v => v > 3.1)) return { title: 'More than full', body: 'The needle stops at full. With this much push, it would go on saying full while the battery ran down. Turn the trimmer until the gauge gets 3.0 V.', ...slide };
  return { title, body: 'A fresh pack should read full, and full is 3.0 V. Put the meter across the gauge, then tap the trimmer and turn it until the meter says 3.0 V.', ...slide };
}
/** Later cards only make sense on a train that works. */
const unmended = (g: Game): Card | null => (fixed(g.board) ? null : cured(g.board) ? setting(g) : mend(g));

/** How the push is shared, with the numbers from this mat when it's laid out as it was. */
function explaining({ board }: Game): string {
  const place = (id: string) => { const { a, b, part } = first(id); return board.placed.find(p => p.part.kind === part.kind && between(p, a, b))?.part; };
  const ohms = (id: string) => { const part = place(id); return part && 'ohms' in part ? part.ohms : 0; }, isOn = runs(board), sole = packs(board).length === 1;
  const shares = board.placed.length === START.length && START.every(s => place(s.part.id))
    ? `There are ${showOhms(ohms('upper'))} ohms above the gauge's wire and ${showOhms(ohms('lower') + ohms('trimmer'))} below it, so the push splits about in half: ${isOn ? '' : 'with the switch on, '}the gauge gets ${showVolts(state(withSwitches(board, true)).gauges[0]!)} V of the ${packs(board)[0]} V.`
    : `The parts share the push out, and the gauge gets ${sole ? 'about half' : 'just its share'}.`;
  const next = !allTired(board) ? 'Now the gauge follows the battery. Swap in the tired pack and see.' : isOn ? 'This pack is tired, and now the gauge says so.' : 'This pack is tired. Turn the switch on, and the gauge will say so.';
  return `${shares} That's a **voltage divider**. ${next}`;
}

function comparing(g: Game): Card {
  const title = 'Now find out', other = unmended(g);
  if (other) return other;
  if (!runs(g.board)) return { title, body: 'Turn the switch on first, so there is something to read.', nudge: FIRST_TIME, hint: PRESS };
  if (g.meter === 'old') return { title, body: "Grandad's meter is ready. Read the push across the gauge: tap the post at each end of it.", nudge: 'Its red lead goes on the plus side.', hint: `${ENDS}. If the needle goes below 0, swap the two leads round.` };
  return { title, body: "Tap Grandad's meter in the tray to swap meters. Then read the push across the gauge again.", nudge: "It's at the start of the tray.", hint: "Tap Grandad's meter, then tap the post at each end of the gauge." };
}

/** What the two meters say across the gauge, with the switch on. */
function answering(g: Game): Card {
  const other = unmended(g);
  if (other) return other;
  const on = withSwitches(g.board, true), { a, b } = of(on, 'gauge')[0]!, probe: Placed = { part: { ...imagined(1e4), id: 'probe' }, a, b };
  const [modern, old] = [on, { ...on, placed: [...on.placed, probe] }].map(board => showVolts(state(board).gauges[0]!));
  const both = { nudge: 'Try both meters and watch the gauge.', hint: PICK }, there = runs(g.board) ? '' : 'With the switch on, ';
  if (modern === old) { // parts with very few ohms, which another 10,000 can hardly change
    return { ...both, title: 'Here, it says the same', body: `${there}${there ? 'both' : 'Both'} meters say ${modern} V there. Grandad's is only 10,000 ohms inside, so it does give the current another way down. But the parts here have so few ohms that it hardly changes the push. With the train's own resistors, it would say less.` };
  }
  return {
    ...both, title: g.did.has('guess:right') ? 'Less. You called it.' : 'It says less',
    body: `${there}${there ? 'the' : 'The'} modern meter says ${modern} V there, and Grandad's says ${old}. Neither is wrong. Grandad's is only 10,000 ohms inside, so it gives the current another way down, and the push really does drop while it's touching. The gauge drops with it. The modern one is 10 million ohms, so it changes almost nothing.`,
  };
}

/** Steps that end once the old resistor is off the mat, or the train is one turn of the trimmer from mended. */
const past = (g: Game) => g.did.has('found') || !onMat(g, 'lower') || cured(g.board);
function card(of: (g: Game) => Card): Pick<Step, 'title' | 'body' | 'hints'> {
  const made = once(of);
  return { title: g => made(g).title, body: g => made(g).body, hints: [g => made(g).nudge, g => made(g).hint] };
}
const resistor = (ohms: number) => spare(`r${ohms}`, `${showOhms(ohms)} ohm resistor`, { name: `${showOhms(ohms)} ohm resistor`, kind: 'resistor', ohms });

export const train: Gadget = {
  id: 'train',
  name: 'toy train',
  note: 'The gauge said full yesterday too, right up until the train stopped dead.',
  meter: 'two leads',
  amps: true,
  oldMeter: g => g.did.has('carry-on'),
  readouts: [],
  flips: true,
  labels: {},
  start: START,
  spares: [
    spare('pack', '6 V pack', { name: '6 V pack', kind: 'pack', volts: VOLTS }),
    spare('tired', 'Tired pack', { name: 'Tired pack', kind: 'pack', volts: TIRED }),
    resistor(680), resistor(6800), resistor(10_000),
    spare('trimmer', 'New trimmer', { name: 'Trimmer', kind: 'trimmer', ohms: 0 }),
    spare('gauge', 'New gauge', { name: 'Gauge', kind: 'gauge' }),
    spare('wire', 'New wire', { name: 'Wire', kind: 'wire' }),
    spare('switch', 'New switch', { name: 'Switch', kind: 'switch', on: false }),
  ],
  lit,
  fixed,
  warmth: () => 0,
  notice: g => {
    const read = atGauge(g), stuck = Math.abs(g.across.lower ?? 0), { motors, gauges } = seen(g);
    const facts = g.tested?.id === 'lower' ? ['found'] : [];
    if (nearlyAll(g.board, stuck) && crack(g.board)) facts.push('found');
    if (read !== null && nearlyAll(g.board, read) && crack(g.board)) facts.push('overfull');
    if (allTired(g.board) && motors.some(turns) && gauges.some(v => v >= 2.9) && crack(g.board)) facts.push('fooled');
    if (g.meter === 'old' && read !== null && g.reading!.volts(g.leads.red!, g.leads.black!) >= 0.05 && fixed(g.board)) facts.push('swayed');
    return facts;
  },
  steps: [
    { id: 'try', ...card(trying), done: g => g.did.has('switched-on') },
    { id: 'tired', ...card(tiring), done: g => g.did.has('fooled') || g.did.has('overfull') || past(g) },
    { id: 'measure', ...card(measuring), done: g => g.did.has('blamed') || past(g) || (g.did.has('overfull') && asTold(g.board)) }, // the question after it is about this circuit
    {
      id: 'share',
      title: 'Far more than full',
      body: g => `Full is 3 V, and with the switch on the gauge gets ${showVolts(state(withSwitches(g.board, true)).gauges[0] ?? 0)} V: nearly the battery's whole push. Its wire comes from the point between the two resistors. The push should be shared out all the way down that column, so what would leave nearly all of it there?`,
      hints: ['The push gets as far as that point. Does it get any further?', 'Nothing gets through below that point.'],
      choices: [
        { label: 'The battery is too strong', reply: 'Not the battery. This train is made for 6 V.' },
        { label: 'The gauge is broken', reply: "Not the gauge. Your meter read the same push, so it's only showing what it's given." },
        { label: 'Nothing gets through above that point', reply: 'Not above. That is the way the push reaches the gauge.' },
        { label: 'Nothing gets through below that point', did: 'blamed' },
      ],
      done: g => g.did.has('blamed') || past(g),
    },
    { id: 'test', ...card(testing), done: g => g.did.has('found') || cured(g.board) },
    { id: 'mend', ...card(mend), done: g => cured(g.board) },
    { id: 'set', ...card(setting), done: g => fixed(g.board) && packs(g.board).every(v => v === VOLTS) },
    { id: 'power', title: 'Try the switch', body: 'The gauge is set. Turn the switch on and see.', hints: [FIRST_TIME, PRESS], done: g => lit(g.board) },
    {
      id: 'works',
      title: 'Now full means full',
      body: explaining,
      hints: ['Try it and compare.', PICK],
      choices: [{ label: "What would Grandad's old meter say?", did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    {
      id: 'guess',
      title: 'Would an old meter agree?',
      body: "Grandad's meter has a needle, and it's older than the train. If you read the push across the gauge with that one, what will it say?",
      hints: ['Where does a meter get what it needs to move its needle?', "Pick any answer. You'll find out either way."],
      choices: [{ label: 'The same', did: 'guess:wrong' }, { label: 'More', did: 'guess:wrong' }, { label: 'Less', did: 'guess:right' }],
      done: g => g.did.has('guess:right') || g.did.has('guess:wrong') || g.did.has('swayed'),
    },
    { id: 'old', ...card(comparing), done: g => g.did.has('swayed') },
    { id: 'answer', ...card(answering), choices: [{ label: 'Finish', did: 'finish' }], done: g => g.did.has('finish') },
    {
      id: 'end',
      title: 'The train works again',
      body: "The gauge was never broken. It only showed the push it was given. When a reading looks wrong, check what feeds it, and what you're measuring it with.",
      hints: ['Try it and compare.', PICK],
      choices: [{ label: 'Back to the room', leave: true }, { label: 'Break it again', again: true }],
      done: () => false,
    },
  ],
  early: {
    id: 'early',
    title: 'That fixed it. How did you know?',
    body: g => `It works, and it counts. To see what was wrong, ${onMat(g, 'lower') ? `${switchOn(g) ? 'switch off, lift' : 'lift'} the old 6800 ohm resistor off, and test it on the meter.` : 'test the old 6800 ohm resistor on the meter.'}`,
    hints: ['Try it and compare.', PICK],
    choices: [{ label: 'Carry on', did: 'early-seen' }, { label: 'Let me see', again: true }],
    done: g => g.did.has('early-seen'),
  },
  remark,
};

function remark(g: Game, action: Action): string | null {
  if (action.type === 'measure') return aboutReading(g);
  if (action.type === 'test') return g.tested && aboutTest(action.part, g.tested.text);
  if (action.type === 'current') return aboutCurrent(g);
  if (action.type === 'set' && ignored(g.board, action.id)) return 'The gauge takes no notice of the trimmer.';
  return crawling(g) ?? (runsBackwards(g) ? 'The train is running backwards, because current is going through the motor the other way.' : aboutSwitch(g, action, runs, {
    round: "It runs, but the switch can't stop it any more. The push has found a way round it.",
    none: "It runs, but there's no switch to stop it.",
  }, MOTOR));
}

function aboutReading(g: Game): string | null {
  const { text } = meterShows(g);
  if (text === 'below 0') return 'The needle is pushing against its stop, below 0. This meter needs its red lead on the plus side, so swap the leads round.';
  if (text === 'past 10') return 'The needle is pushing against its stop, past 10. This meter only goes up to 10 V.';
  return aboutLeads(g, (volts, red, black) => {
    if (g.meter === 'old') {
      const was = state(g.board).gauges, dropped = seen(g).gauges.some((v, i) => was[i]! - v >= 0.3);
      return `Grandad's meter says ${volts} V${dropped ? ', and the gauge has dropped too' : ''}.`;
    }
    if (nearlyAll(g.board, Math.abs(g.across.lower ?? 0)) && g.board.placed.some(p => p.part.id === 'lower' && between(p, red, black)) && crack(g.board)) return `${volts} V across the 6800 ohm resistor. Nearly the whole push is stuck here.`;
    const own = atGauge(g);
    if (own === null) return undefined;
    return own <= -0.05 ? `${volts} V, but the wrong way round for the gauge, so its needle stays at empty.`
      : own > 3.1 ? `${volts} V. The gauge says full at 3, so its needle is hard against the stop.` : `${volts} V, so the gauge says ${gaugeSays(own)}.`;
  });
}

/** The train is running, and the gauge gets the same whichever end the trimmer is at. */
function ignored(board: Board, trimmer: string): boolean {
  const [low, high] = [0, TRIMMER_MOST].map(ohms => state(set(board, trimmer, ohms)).gauges) as [number[], number[]];
  return runs(board) && low.length > 0 && low.every((v, i) => Math.abs(v - high[i]!) < 0.01);
}

/** On the tired pack: whether the gauge owns up to it. */
function crawling(g: Game): string | null {
  const { motors, gauges: [volts, another] } = seen(g);
  if (packs(g.board).length !== 1 || !allTired(g.board) || !motors.some(turns) || volts === undefined || another !== undefined) return null;
  return volts >= 2.9 ? 'The train crawls, but the gauge still says full.' : fixed(g.board) ? `The train crawls, and now the gauge says so: ${gaugeSays(volts)}.` : null;
}

const runsBackwards = (g: Game) => { const busy = seen(g).motors.filter(turns); return busy.length > 0 && busy.every(amps => amps < 0); };
