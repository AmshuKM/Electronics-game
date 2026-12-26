// What more than one gadget's story needs to know about the mat, and remarks that are true of any of them.
import { showMilliamps, showOhms, showVolts, type Action, type Gadget, type Game, type Spare } from '../game/game';
import { between, canPlace, isBlown, lift, place, resetFuse, settle, swap, TRICKLE, TRIMMER_MOST, withSwitches, type Board, type Part, type Placed, type PostId } from '../mat/board';

export const PICK = "Pick an answer below when you're ready.";

export const onMat = (g: Game, id: string): boolean => g.board.placed.some(p => p.part.id === id);
export const switchOn = (g: Game): boolean => g.board.placed.some(p => p.part.kind === 'switch' && p.part.on);
export const anyBlown = (g: Game): boolean => g.board.placed.some(p => isBlown(p.part));
/** Every part where it was at the start and nothing added, blown or cured. Only the switch may have changed. */
export const asFound = (board: Board, start: Placed[]): boolean => board.placed.length === start.length
  && start.every(s => board.placed.some(p => p.part.id === s.part.id && p.part.fault === s.part.fault && p.part.name === s.part.name && p.a === s.a && p.b === s.b));

/** Original parts that are off the mat, as long as everything else is where it was. */
export const lifted = (g: Game): Part[] => {
  const { start } = g.gadget, off = start.filter(s => !onMat(g, s.part.id));
  return asFound(g.board, start.filter(s => !off.includes(s))) ? off.map(s => s.part) : [];
};

/** "bulb 6" from "Bulb 6", but an LED stays an LED. */
export const lower = (name: string): string => (/^[A-Z]{2}/.test(name) ? name : name[0]!.toLowerCase() + name.slice(1));

// Not crypto.randomUUID(): browsers hide it when a phone opens the dev server over the home network.
type Fresh = Part extends infer P ? (P extends Part ? Omit<P, 'id'> : never) : never;
export const spare = (id: string, label: string, part: Fresh): Spare =>
  ({ id, label, make: () => ({ ...part, id: `${id}-${Math.random().toString(36).slice(2, 8)}` }) as Part });

/** A card's words for the way the mat is now. */
export interface Words { title: string; body: string; hint: string }
/** A card with both its hints, since a first hint for one state is no help in another. */
export interface Card extends Words { nudge: string }

/** Works something out once for each state of the game. States never change once made. */
export function once<T extends object>(work: (g: Game) => T): (g: Game) => T {
  const known = new WeakMap<Game, T>();
  return g => {
    let made = known.get(g);
    if (!made) known.set(g, (made = work(g)));
    return made;
  };
}

/** Whether a part isn't one of a kind that lay there at the start. */
export const isExtra = (p: Placed, start: Placed[]): boolean => !start.some(s => s.part.kind === p.part.kind && between(p, s.a, s.b));
/** "extra wire, across the trimmer", so it can be told from the others. */
export function extraName(board: Board, p: Placed): { name: string; where: string } {
  const over = board.placed.find(q => q !== p && q.part.kind !== 'wire' && between(q, p.a, p.b));
  return { name: `extra ${lower(p.part.name)}`, where: over ? `, across ${called(over.part)}` : '' };
}
/** "bulb 6", "an LED" or "a 6 V pack". */
export const aName = (part: Part): string => (/\d$/.test(part.name) ? lower(part.name) : `${/^(LED|[aeiou])/i.test(part.name) ? 'an' : 'a'} ${lower(part.name)}`);

/** The first card's words when pressing the switch can't work yet: the fuse has popped, or there's no switch. */
export function unready(g: Game): Partial<Card> | null {
  const fuse = fuseWords(g);
  return fuse ? { ...fuse, nudge: 'Nothing can work until the fuse is pressed.' } : switchless(g);
}
/** The first card's words when there's no switch to press. */
export const switchless = ({ board }: Game): Omit<Card, 'title'> | null => (board.placed.some(p => p.part.kind === 'switch') ? null
  : { body: "There's no switch on the mat. Put one back where it was, then press it.", nudge: "There's one in the tray.", hint: 'Tap New switch, then tap the two posts where it was.' });

/** A popped fuse comes before anything else, since nothing can work until it's reset. */
export function fuseWords(g: Game): Words | null {
  const { board } = g;
  if (board.fuse === 'ok') return null;
  const title = 'The fuse has popped';
  const ready = resetFuse(board), pops = (b: Board) => settle(b).popped || settle(withSwitches(b, true)).popped;
  const extra = pops(ready) ? [...board.placed].reverse().find(p => isExtra(p, g.gadget.start) && !pops(lift(ready, p.part.id))) : undefined;
  if (extra) {
    const { name, where } = extraName(board, extra);
    return { title, body: `The ${name}${where && `${where},`} lets too much current through. Lift it off, then press the fuse.`, hint: `Tap the ${name}, then Lift off. Then tap Press the fuse.` };
  }
  const packs = board.placed.filter(p => p.part.kind === 'pack' && isExtra(p, g.gadget.start));
  if (packs.length > 1 && pops(ready) && !pops(packs.reduce((b, p) => lift(b, p.part.id), ready))) {
    const names = [...new Set(packs.map(p => lower(p.part.name)))];
    return { title, body: `There are ${packs.length} extra batteries on the mat, and together they let too much current through. Lift them off, then press the fuse.`, hint: `Tap each extra ${names.length > 1 ? 'battery' : names[0]}, then Lift off. Then tap Press the fuse.` };
  }
  return pops(ready)
    ? { title, body: "Something lets the battery's push straight round. Take that away, then press the fuse.", hint: 'Look for a way round with nothing in it to slow the push down. Lift a wire out of it, then tap Press the fuse.' }
    : { title, body: 'The fuse has popped, so nothing can work until you press it.', hint: 'Tap Press the fuse.' };
}

/** Words for whatever it is that comes on. */
interface Comes { what: string; still: string; loose: string }
const LIGHT: Comes = { what: 'light', still: 'Something here lights even with the switch off.', loose: "There's a light on, but no switch to turn it off." };
/** Whether one part takes the push past the switch: lift it off, and the light goes out with the switch. */
export function wayRound(board: Board, glows: (board: Board) => boolean): boolean {
  const off = withSwitches(board, false), plain = off.placed.filter(p => p.part.kind === 'wire' || p.part.kind === 'resistor'); // a light or a battery is a loop of its own
  const joined = ({ a, b }: Placed, by: Placed[]) => {
    const found = new Set([a]);
    for (let before = 0; before !== found.size;) { before = found.size; for (const p of by) if (found.has(p.a) || found.has(p.b)) found.add(p.a).add(p.b); }
    return found.has(b);
  };
  return off.placed.some(s => s.part.kind === 'switch' && joined(s, plain) && plain.some(p => !joined(s, plain.filter(q => q !== p)) && !glows(lift(off, p.part.id))));
}

/** Something that comes on whatever the switch says. */
export function switchWords({ board }: Game, glows: (board: Board) => boolean, { what, still, loose } = LIGHT): Omit<Words, 'title'> | null {
  if (!glows(withSwitches(board, false))) return null;
  if (!wayRound(board, glows) && board.placed.some(p => p.part.kind === 'switch')) {
    return { body: `${still} The switch has to sit in the loop, between the battery and the ${what}.`, hint: `Follow the push from the battery to the ${what}, and put the switch in its way. Or press Reset.` };
  }
  return board.placed.some(p => p.part.kind === 'switch')
    ? { body: "The push has found a way round the switch, so it can't turn everything off. Take that way round off the mat.", hint: 'Look for what joins one side of the switch to the other, and lift it off.' }
    : { body: `${loose} Put one back where it was.`, hint: 'Tap New switch, then tap the two posts where it was.' };
}

export type Mend = Omit<Words, 'title'>;
export type NewPart = { how: 'swap'; part: Part } | { how: 'join'; a: PostId; b: PostId } | { how: 'unbridge' };
/** Where one new part like this would finish the repair. "unbridge" means a wire is in its place and has to come off first. among: the only parts worth swapping, when the caller knows, since trying them all is slow on a crowded mat. */
export function oneNewPart(board: Board, { start, fixed }: Pick<Gadget, 'start' | 'fixed'>, broken: string, good: Part, among: Placed[] = board.placed): NewPart | null {
  const brokenFirst = (p: Placed, q: Placed) => +(q.part.id === broken) - +(p.part.id === broken);
  const swapped = among.filter(p => p.part.kind === good.kind).sort(brokenFirst).find(p => fixed(swap(board, p.part.id, good)));
  if (swapped) return { how: 'swap', part: swapped.part };

  const places = start.filter(p => p.part.kind === good.kind).sort(brokenFirst);
  const fits = (on: Board, { a, b }: Placed) => canPlace(on, good, a, b) === 'ok' && fixed(place(on, good, a, b));
  const gap = places.find(p => fits(board, p));
  if (gap) return { how: 'join', a: gap.a, b: gap.b };
  const bridged = (p: Placed) => { const wire = board.placed.find(q => q.part.kind === 'wire' && between(q, p.a, p.b)); return !!wire && fits(lift(board, wire.part.id), p); };
  return places.some(bridged) ? { how: 'unbridge' } : null;
}

/** Original parts whose place is empty, besides these. A spare of the same kind there will do instead. */
export const gone = (g: Game, besides: string[]): Placed[] => g.gadget.start.filter(s => !besides.includes(s.part.id) && !onMat(g, s.part.id)
  && !g.board.placed.some(p => p.part.kind === s.part.kind && between(p, s.a, s.b)));

/** What to put right when one new part wouldn't be enough: a way round the switch, blown bulbs, or parts that are off the mat. */
export function putRight(g: Game, broken: string[], glows: (board: Board) => boolean, say: { blown?: Mend; other: Mend }, comes = LIGHT): Mend {
  const loose = switchWords(g, glows, comes);
  if (loose) return loose;
  if (say.blown && anyBlown(g)) return say.blown;
  const missing = gone(g, broken);
  if (missing.length === 1) {
    const { part, a, b } = missing[0]!, it = called(part), there = g.board.placed.find(p => between(p, a, b)), GAP = 'tap the post on each side of the gap. Or press Reset.';
    if (g.aside.some(p => p.id === part.id && isBlown(p))) return { body: `${sentence(it)} is off the mat, and it has blown. Fit a new one from the tray where it was, or press Reset.`, hint: `Take a new one from the tray, then ${GAP}` };
    if (there) return { body: `${sentence(aName(there.part))} is where ${it} was. Lift it off and put ${it} back, or press Reset.`, hint: `Lift it off. Then tap Old ${lower(part.name)} in the tray, and ${GAP}` };
    return { body: `${sentence(it)} is off the mat. Put it back where it was, or press Reset.`, hint: `If it isn't in your hand, tap Old ${lower(part.name)} in the tray. Then ${GAP}` };
  }
  if (missing.length) return { body: `${missing.length} parts are off the mat. Put them back where they were, or press Reset.`, hint: 'Press Reset to put everything back where it was.' };
  return say.other;
}

/** What to do next at the mending step, so the instructions always fit the mat. It never claims that one new part isn't enough. */
export function mending(g: Game, broken: string, good: Part, glows: (board: Board) => boolean,
  say: { swap(part: Part): Mend; join(a: PostId, b: PostId): Mend; unbridge?: Mend; blown: Mend; other: Mend }): Mend {
  const fuse = fuseWords(g);
  if (fuse) return fuse;
  const fit = oneNewPart(g.board, g.gadget, broken, good);
  if (fit?.how === 'swap') return say.swap(fit.part);
  if (fit?.how === 'join') return say.join(fit.a, fit.b);
  return (fit && say.unbridge) || putRight(g, [broken], glows, say);
}

export const sentence = (words: string): string => words[0]!.toUpperCase() + words.slice(1);
/** "bulb 6", or "the lamp bulb" for one without a number. */
export const called = (part: Part): string => (/\d$/.test(part.name) ? lower(part.name) : `the ${lower(part.name)}`);

/** Why the meter reads nothing anywhere, if that's how it is. */
export const deadMat = (g: Game): string | null =>
  g.board.fuse === 'popped' ? (g.gadget.rails ? "The fuse has popped, so the battery isn't pushing." : 'Nothing anywhere: the fuse has popped.') // on a mat with rails a capacitor can still be holding a charge
    : g.board.placed.some(p => p.part.kind === 'pack') ? null : "Nothing anywhere: there's no battery.";

/** Remarks about light that the switch doesn't control, and about working on something while it's lit. */
export function aboutSwitch(g: Game, action: Action, glows: (board: Board) => boolean, say: { round: string; none: string }, { still } = LIGHT): string | null {
  const alwaysOn = (board: Board) => glows(withSwitches(board, false));
  if (alwaysOn(g.board)) return !g.board.placed.some(p => p.part.kind === 'switch') ? say.none : wayRound(g.board, glows) && glows(g.board) ? say.round : still;
  const was = g.before?.board;
  return ['lift', 'swap', 'turn'].includes(action.type) && was && glows(was) && !alwaysOn(was)
    ? "Next time, switch off first. It's a good habit for any repair." : null;
}

/** What two free leads read. It only explains a reading when the explanation is certain to be true, and otherwise just says the number. */
export function aboutLeads(g: Game, known: (volts: string, red: PostId, black: PostId) => string | undefined): string | null {
  const { red, black } = g.leads;
  if (!g.reading || !red) return null;
  if (!black) return 'Red lead on. Now tap where the black lead goes.';
  const dead = deadMat(g);
  if (dead) return dead;
  const volts = showVolts(g.reading.volts(red, black)), withSwitchOn = settle(withSwitches(g.board, true)).reading?.volts(red, black) ?? 0;
  if (volts === '0.0' && !switchOn(g) && (asFound(g.board, g.gadget.start) || showVolts(withSwitchOn) !== '0.0')) return '0 V, but the switch is off. Turn it on and try again.';
  return (known(volts.replace('-', ''), red, black) ?? `${volts} V between those posts.`) + (volts.startsWith('-') ? ' The minus sign only means the leads are the other way round.' : '');
}

/** What the meter reads in a wire's place. It only says it's the same everywhere when it is. */
export function aboutCurrent(g: Game): string | null {
  if (!g.through) return null;
  const { amps } = g.through, flowing = g.board.placed.map(p => Math.abs(g.reading?.amps(p.part.id) ?? 0)).filter(a => a > TRICKLE), shown = showMilliamps(amps);
  if (amps <= TRICKLE) return `0 mA. Nothing is flowing${flowing.length ? ' through this wire' : ''}.`;
  if (shown === '0') return 'Less than 1 mA through this wire.';
  return `${shown} mA through this wire.${flowing.every(a => Math.abs(a - amps) < amps * 0.01) ? " It's the same all the way round the loop." : ''}`;
}

/** What a lifted part's reading on the meter means. */
export function aboutTest(part: Part, text: string): string {
  if (part.kind === 'resistor' && part.fault === 'open') return `No path. Its stripes say ${showOhms(part.ohms)} ohms, but nothing gets through. It's cracked inside.`;
  if (part.kind === 'resistor') return part.fault === 'bridged' ? `0 ohms, but its stripes say ${part.ohms}. Current is going straight past it, through that blob of solder.` : `${text}, just as its stripes say.`;
  if (part.kind === 'led') return part.fault ? 'No path, either way round. This LED is dead.' : 'It lets current through one way only, which is just what an LED should do.';
  if (part.kind === 'trimmer' && !part.fault) return `${text}, the way it's turned now. It goes from 0 to ${TRIMMER_MOST}, so this one's fine.`;
  if (part.kind === 'gauge' && !part.fault) return `${text}. It takes almost no current, which is just what a gauge should do. This one's fine.`;
  const it = /\d$/.test(part.name) ? lower(part.name) : `this ${part.kind}`;
  if (part.fault) return `No path. Current can't get through ${it}, so it's broken.`;
  if (part.kind === 'switch' && part.on && part.corroded) return `${text}, even though it's switched on. There should be next to none. It has corroded inside, so it holds current back like a resistor.`;
  if (text === 'no path') return "No path, because it's switched off. That's how a switch stops the current.";
  return `${text}. Current can get through, so this one's fine.`;
}
