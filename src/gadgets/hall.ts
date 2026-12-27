// What any repair on a mat with rails needs to say: what stops everything, what's different from how it was found, and how to fit a new part. It only ever states what's there, and never blames it.
import { isFixed, type Game, type Gadget, type Step } from '../game/game';
import { between, isBlown, isRail, isShorted, legsOf, lift, PLUS, rowCol, straightThrough, type Part, type Placed, type PostId } from '../mat/board';
import { hasPlus } from '../mat/rails';
import { liftedText, wired } from './parts';
import { aName, called, extraName, lower, once, sentence, type Card } from './shared';

/** What every one of them has in common. Only a trial can say whether one works, so lit and fixed are never asked. */
export const railed = { rails: true, meter: 'two leads', amps: true, readouts: [], flips: true, lit: () => false, fixed: () => false, test: liftedText } satisfies Partial<Gadget>;
/** A step whose title, words and hints all come from one look at the game. */
export function story(card: (g: Game) => Card): Pick<Step, 'title' | 'body' | 'hints'> {
  const made = once(card);
  return { title: g => made(g).title, body: g => made(g).body, hints: [g => made(g).nudge, g => made(g).hint] };
}

/** A number, with as many decimal places as it takes for one that's outside not to look as if it's inside. */
export function honest(value: number, places: number, least: number, most = Infinity): string {
  const out = value < least || value > most;
  let text = value.toFixed(places);
  for (let more = places + 1; out && Number(text) >= least && Number(text) <= most && more < 6; more++) text = value.toFixed(more);
  return text;
}

/** "A", "the plus rail", or "row 2, column 3". */
export const spot = (g: Game, p: PostId): string => { const [row, col] = rowCol(p); return isRail(p) ? `the ${p === PLUS ? 'plus' : 'minus'} rail` : g.gadget.labels[p] ?? `row ${row + 1}, column ${col + 1}`; };
export const ends = (g: Game, { a, b, part }: Placed) => (part.kind === 'transistor' ? `${spot(g, a)} for its middle leg, then ${spot(g, b)}` : part.kind === 'chip' ? `${spot(g, a)} for its leg 1` : `${spot(g, a)}, then ${spot(g, b)}`);
/** "the diode from row 1, column 4 to the plus rail", where there may be two of a kind. */
export const which = (g: Game, { part, a, b }: Placed) => `the ${lower(part.name)}${part.kind === 'transistor' || part.kind === 'chip' ? ` on ${spot(g, a)}` : ` from ${spot(g, a)} to ${spot(g, b)}`}`;
/** "the diode", or which one it is if there's another just like it. */
export const named = (g: Game, p: Placed) => (g.board.placed.filter(q => q.part.name === p.part.name).length < 2 ? `the ${lower(p.part.name)}` : which(g, p));
const ROWS_COUNT = ' Rows count down from the top.';
export const counted = (words: string) => (/row \d/.test(words) ? words + ROWS_COUNT : words);
/** Whether the red lead is on one of these and the black on the other, going by wires. */
export function on(g: Game, red: PostId, black: PostId): boolean {
  const same = wired(g.board), { leads } = g;
  return !!leads.red && !!leads.black && same(leads.red) === same(red) && same(leads.black) === same(black) && same(red) !== same(black);
}

/** Whether a part sits where one of its kind was at the start, either way round. */
export const isHome = (p: Placed, s: Placed): boolean => p.part.kind === s.part.kind && (p.part.kind === 'transistor' ? p.a === s.a && (p.b === s.b || legsOf(p)[2] === s.b) : between(p, s.a, s.b));
export const isTurned = (p: Placed, s: Placed): boolean => (p.part.kind === 'transistor' ? p.b !== s.b : (p.part.kind === 'led' || p.part.kind === 'diode' || hasPlus(p.part)) && p.a !== s.a);
/** Its ohms, farads or volts, wherever it's turned to. Two parts of a kind with the same are as good as each other, whatever they're called. */
export const sizeOf = (part: Part): number => (part.kind === 'trimmer' ? part.most ?? 0 : 'ohms' in part ? part.ohms : part.kind === 'capacitor' ? part.farads : part.kind === 'pack' ? part.volts : 0);
const at = (g: Game, s: Placed) => g.board.placed.find(p => isHome(p, s));
const first = (g: Game, id: string) => g.gadget.start.find(s => s.part.id === id)!;

const died: Partial<Record<Part['kind'], { title: string; body: string }>> = {
  led: { title: 'An LED has died', body: 'More than 30 mA went through it, which is more than it can take. Make sure something will hold the current back. Then swap it for a new one from the tray.' },
  transistor: { title: 'The transistor has died, stuck on', body: 'It got too hot. Once what did it has been put right, swap it for a new one from the tray.' },
  capacitor: { title: 'The capacitor has burst', body: 'It was in backwards, so it warmed up until it burst. Lift it off, and fit a new one the other way round.' },
};
const KICKED = "A motor's current was cut off with nowhere to go, and the push across this shot past 45 V. Once that current has a way round, swap this for a new one from the tray.";
/** What comes before anything else: a popped fuse, a battery that's switched off, or something that has given out. told: a kind of part whose end the story tells for itself. */
export function blocked(g: Game, told?: Part['kind']): Card | null {
  const { board } = g, { start } = g.gadget;
  if (board.fuse === 'popped') {
    const title = 'The fuse has popped', nudge = 'Nothing can work until the fuse is pressed.';
    if (!isShorted(board)) {
      const way = straightThrough(board), name = (p: Placed) => (g.gadget.early ? named(g, p) : which(g, p)), diode = way?.find(p => p.part.kind === 'diode'); // with no short, there's one in any such way
      if (!way || !diode) return { title, nudge, body: 'Nothing can work until you press it.', hint: 'Tap Press the fuse.' };
      return { title, nudge: 'It would only pop again as things are.', body: counted(`The battery's push goes straight through ${way.map(name).join(' and ')}, with nothing to slow it down. Turn the diode round, then press the fuse.`), hint: counted(`Tap ${name(diode)}, then Turn round. Then tap Press the fuse.`) };
    }
    const one = [...board.placed].reverse().find(p => !start.some(s => isHome(p, s)) && !isShorted(lift(board, p.part.id)));
    const name = one && (g.gadget.early ? `extra ${lower(one.part.name)}` : `${lower(one.part.name)} from ${spot(g, one.a)} to ${spot(g, one.b)}`); // on a design brief nothing is extra
    return name ? { title, nudge, body: `The ${name} lets the battery's push straight round. Lift it off, then press the fuse.`, hint: `Tap the ${name}, then Lift off. Then tap Press the fuse.` }
      : { title, nudge, body: "Something lets the battery's push straight round. Take that away, then press the fuse.", hint: 'Look for a way from the plus rail to the minus rail with nothing in it to slow the push down.' };
  }
  const pack = board.placed.find(p => p.part.kind === 'pack')?.part;
  if (pack?.kind === 'pack' && pack.off) return { title: 'The battery box is switched off', nudge: "It's at the top of the mat.", body: "Nothing will happen until it's switched back on.", hint: 'Tap Battery: off.' };
  const dead = board.placed.find(p => isBlown(p.part) && p.part.kind !== told), said = dead && died[dead.part.kind], home = dead && start.find(s => s.part.kind === dead.part.kind);
  return said ? { ...said, ...(g.did.has(`kicked:${dead.part.id}`) && { body: KICKED }), nudge: 'The tray never runs out.', hint: dead.part.kind === 'capacitor' ? counted(`Lift the burst one off. Take a new one from the tray, then tap ${home ? ends(g, home) : `${spot(g, dead.b)}, then ${spot(g, dead.a)}`}.`) : `Tap a new one in the tray, then tap the dead one.` } : null;
}

/** The tile for a new one, if what was here has given out and is off the mat. There's no use in putting that one back. */
const instead = (g: Game, s: Placed): string | null => (g.aside.some(p => p.id === s.part.id && isBlown(p)) ? g.gadget.spares.find(x => { const p = x.make(); return p.kind === s.part.kind && sizeOf(p) === sizeOf(s.part); })?.label ?? null : null);
/** The first thing that's different from how it was found, leaving out these parts. Null if nothing is. */
export function changed(g: Game, besides: string[] = []): Card | null {
  const { start } = g.gadget, { placed } = g.board, title = 'Something has changed', reset = 'or press Reset', homes = start.filter(s => !besides.includes(s.part.id)), off = homes.filter(s => !at(g, s));
  if (off.length) {
    const here = off.filter(s => placed.some(p => p.part.id === s.part.id)).length, nudge = here < off.length ? 'The tray has what came off.' : 'Look for what has moved.';
    if (off.length > 1) return { title, nudge, body: `${off.length} parts ${here ? "aren't where they were" : 'are off the mat'}. Put them back where they were, ${reset}.`, hint: 'Press Reset to put everything back where it was.' };
    const [one] = off as [Placed], name = one.part.kind === 'wire' ? 'one of the wires' : called(one.part);
    const fresh = instead(g, one);
    if (fresh) return { title, nudge: 'The tray never runs out.', body: `${sentence(name)} is off the mat, and it won't work again. Put a new one where it was, ${reset}.`, hint: counted(`Tap ${fresh}, then tap ${ends(g, one)}.`) };
    return { title, nudge, body: `${sentence(name)} ${here ? "isn't where it was" : 'is off the mat'}. Put it back, ${reset}.`, hint: counted(`${here ? 'Lift it off.' : `If it isn't in your hand, tap Old ${lower(one.part.name)} in the tray.`} Then tap ${ends(g, one)}.`) };
  }
  for (const s of homes) {
    const now = at(g, s)!;
    const fresh = instead(g, s);
    if (sizeOf(now.part) !== sizeOf(s.part) && fresh) return { title, nudge: "It's a different size.", body: `There's ${aName(now.part)} where ${called(s.part)} was. Swap it for a new one like that, ${reset}.`, hint: `Tap ${fresh}, then tap the ${lower(now.part.name)}.` };
    if (sizeOf(now.part) !== sizeOf(s.part)) return { title, nudge: "It's a different size.", body: `There's ${aName(now.part)} where ${called(s.part)} was. Swap them back, ${reset}.`, hint: `Tap Old ${lower(s.part.name)} in the tray, then tap the ${lower(now.part.name)}.` };
    if (isTurned(now, s)) return { title, nudge: 'It has a right way round.', body: `${sentence(called(now.part))} lies the other way round from how you found it. Turn it back, ${reset}.`, hint: `Tap ${called(now.part)}, then Turn round.` };
  }
  const extra = placed.find(p => !start.some(s => isHome(p, s)));
  if (!extra) return null;
  const { name, where } = extraName(g.board, extra);
  return { title, nudge: "What's there now that wasn't at the start?", body: `There's an ${name} on the mat${where}. Lift it off, ${reset}.`, hint: `Tap the ${name}, then Lift off.` };
}
/** Laid out just as it was found, but with a good part in place of the old one. */
export const usual = (g: Game, old: string): boolean => { const s = first(g, old), now = at(g, s); return !!now && now.part.id !== old && !now.part.fault && !isTurned(now, s) && !changed(g, [old]); };
/** Laid out just as it was found, old part and all. */
export const untouched = (g: Game): boolean => !changed(g) && g.gadget.start.every(s => g.board.placed.some(p => p.part.id === s.part.id));

export const TRYING_OUT = "It's being tried out on an imagined copy of the mat, to see.";
/** Fitting a new part where the old one was, however far they've got. fails: what to say of one that's in, the right way round, and still won't do. */
export function fitting(g: Game, old: string, say: { name: string; why: string; tray?: string; fails?(g: Game): Partial<Card> | null }): Card {
  const s = first(g, old), now = at(g, s), title = `Fit a new ${say.name}`, tap = `Tap ${say.tray ?? `New ${say.name}`}`;
  if (!now) return { title, nudge: 'The tray has one.', body: `${say.why} Take a new one from the tray, and put it where the old one was.`, hint: counted(`${tap}, then tap ${ends(g, s)}.`) };
  if (now.part.id === old) return { title, nudge: 'The tray has one.', body: `${say.why} Swap it for a new one from the tray.`, hint: `${tap}, then tap the old one.` };
  if (isTurned(now, s)) return { title: `The ${say.name} is the other way round`, nudge: 'It has a right way round.', body: 'The old one lay the other way. Tap the new one and choose Turn round.', hint: `Tap the ${say.name}, then Turn round.` };
  return tried(g, say.fails);
}
/** What a trial saw, if it has answered. A chip that flaps gives no answer. */
export const saw = <T>(g: Game, name = 'mended'): Partial<T> => { const found = g.found[name]; return typeof found === 'object' && found ? (found as Partial<T>) : {}; };
/** A new part is in where the old one was, and nobody has asked for it yet. */
const fitted = (g: Game): Card => ({ title: 'Did that do it?', nudge: 'Try it and see.', hint: 'Press Reset to go back to how you found it.', body: 'mended' in g.found && !isFixed(g) ? "Not yet. It isn't doing its job like this." : TRYING_OUT });
/** The same, with what the trial saw of it if it won't do. */
const tried = (g: Game, fails?: (g: Game) => Partial<Card> | null): Card => ({ ...fitted(g), ...('mended' in g.found && !isFixed(g) && fails?.(g)) });
/** A step's words on a mat that has a part missing, or something extra, are about that. old: the broken part, for steps that speak of it as if it's still in. fails: what to say of another in its place that won't do. */
export const or = (besides: string[], card: (g: Game) => Card, old?: string, fails?: (g: Game) => Partial<Card> | null) => (g: Game): Card => blocked(g) ?? changed(g, besides) ?? (old && !g.board.placed.some(p => p.part.id === old) ? tried(g, fails) : card(g));
/** Lifting the old part off, and putting it on the meter. */
export const testing = (g: Game, old: string, title: string, name: string, says: string): Card => (g.board.placed.some(p => p.part.id === old)
  ? { title, body: `Lift the ${name} off, and test it on the meter. ${says}`, nudge: 'It has to come off the mat first.', hint: `Tap the ${name}, then Lift off. Then tap Test it.` }
  : { title, body: `The old ${name} is off the mat, so test it on the meter. ${says}`, nudge: "It's in your hand, or in the tray.", hint: `If it isn't in your hand, tap it in the tray. It's the tile that says Old. Then tap Test it.` });
/** The same, for anyone who mended it before they knew. */
export const seeing = (g: Game, old: string, name: string): string => `To see what was wrong, ${g.board.placed.some(p => p.part.id === old) ? 'lift off' : 'test'} the old ${name}${g.board.placed.some(p => p.part.id === old) ? ' and test it' : ''} on the meter.`;
/** Mended things that were mended before anyone knew what was wrong. how: the way to see what it was. */
export const early = (how: (g: Game) => string): Step => ({
  id: 'early', title: 'That fixed it. How did you know?', body: g => `It works, and it counts. ${how(g)}`, hints: ['Try it and compare.', "Pick an answer below when you're ready."],
  choices: [{ label: 'Carry on', did: 'early-seen' }, { label: 'Let me see', again: true }], done: g => g.did.has('early-seen'),
});
/** The last card of a repair. */
export const ending = (title: string, body: string): Step => ({ id: 'end', title, body, hints: ['Try it and compare.', "Pick an answer below when you're ready."], choices: [{ label: 'Back to the room', leave: true }, { label: 'Break it again', again: true }], done: () => false });
/** Its guess, in three answers. */
export const guess = (title: string, body: string, wrong: [string, string], right: string, nudge: string, order: [0 | 1 | 2, 0 | 1 | 2, 0 | 1 | 2], also: (g: Game) => boolean): Step => ({
  id: 'guess', title, body, hints: [nudge, "Pick any answer. You'll find out either way."],
  choices: order.map(i => (i === 2 ? { label: right, did: 'guess:right' } : { label: wrong[i]!, did: 'guess:wrong' })), done: g => g.did.has('guess:right') || g.did.has('guess:wrong') || also(g),
});
