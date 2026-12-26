// One game state and one function that changes it. No drawing, and nothing about any particular gadget.
import type { Trial } from '../bench/trial';
import { between, canPlace, hold, isRail, lift, needsBench, place, press, resetFuse, sense, set, settle, straightThrough, swap, turn, type Board, type Part, type Placed, type PostId, type Reading } from '../mat/board';
import type { SavedGadget } from '../save/record';
import type { Happening, Line } from '../sim/live';

export type Action =
  | { type: 'press'; id: string } | { type: 'lift'; id: string } | { type: 'turn'; id: string }
  | { type: 'place'; part: Part; a: PostId; b: PostId } | { type: 'swap'; id: string; part: Part }
  | { type: 'measure'; post: PostId } | { type: 'test'; part: Part } | { type: 'current'; id: string } | { type: 'choose'; index: number }
  | { type: 'set'; id: string; ohms: number; held?: true } // held: the slider is still under a finger
  | { type: 'meter' } // swaps one meter for the other
  // these are for a mat with rails, where time passes
  | { type: 'hold'; id: string; down: boolean } | { type: 'sense'; id: string; level: number; held?: true }
  | { type: 'blue'; post: PostId | null } // the second pen's lead goes here, or comes off
  | { type: 'walk'; on: boolean } // being shown what to do, one step at a time, or not any more
  | { type: 'happened'; what: readonly Happening[]; board: Board; reading: Reading | null; say: string; event: GameEvent | null } // from the bench, never from a tap
  | { type: 'found'; found: Found }
  | { type: 'stuck' } | { type: 'reset-fuse' } | { type: 'undo' } | { type: 'again' };
/** What trials have found out about the mat as it's wired now, by name. Nothing is here until its answer is in. */
export type Found = Readonly<Record<string, unknown>>;
/** Works out what a changed board reads, and what that has blown. */
export type Settle = (board: Board, leads?: Leads) => { board: Board; reading: Reading | null; popped: boolean; blown: string[] }; // leads: where the meter's are, on a mat with rails, where it's a part of the circuit
export type GameEvent = 'press' | 'place' | 'lift' | 'probe' | 'fuse' | 'blown' | 'lit' | 'wrong';

export type Text = string | ((g: Game) => string);
export const read = (text: Text, g: Game): string => (typeof text === 'function' ? text(g) : text);
export interface Choice {
  label: string; did?: string; reply?: string; again?: true;
  adds?: Placed[]; // parts this choice puts on the mat
  lays?: Placed[]; // clears the mat, and lays these out
  times?: true; // times how fast this device works the mat out; the app handles it
  leave?: true; // back to the room; the app handles it
  remind?: true; // shows circuits to look back at; the app handles it
  evening?: true; // plays an evening in the room; the app handles that too
  guide?: true; // opens the page for building it; the app handles that too
}
/** open: whether its card is only the note and what's been found out so far. After its last hint comes an offer to be walked through the rest. */
export interface Step { id: string; title: Text; body: Text; hints: [Text, Text, ...Text[]]; choices?: Choice[]; done(g: Game): boolean; open?(g: Game): boolean }
export interface Spare { id: string; label: string; make(): Part }
/** How a design measures up to one thing its note asks for. fill runs from 0 to 1, with what's needed in the middle. says is what's on the bar, and full is the whole sentence. */
export interface Bar { id: string; name: string; short: string; is: 'pass' | 'fail' | 'waiting'; fill: number; says: string; full: string; flat?: true; quiet?: true } // flat: there's nothing to fill. quiet: it's only waiting for an answer, so it isn't read out

/** A gadget is a description: its parts, its fault, its spares and its story. */
export interface Gadget {
  id: string;
  name: string; // as in "the reading lamp"
  note: string; // from whoever lives here
  meter: 'one lead' | 'two leads'; // with one, the black lead stays clipped to the battery
  amps: boolean; // whether the meter can take a wire's place, to read the current
  oldMeter?(g: Game): boolean; // whether Grandad's meter is in the tray yet. Gadgets without this never have it
  readouts: ('battery' | 'current' | 'power')[];
  flips: boolean; // whether the mat turns over to show the schematic
  labels: Record<PostId, string>;
  start: Placed[];
  spares: Spare[];
  steps: Step[]; // must include one called "works", reached once the gadget is mended
  early?: Step; // shown when it is mended before the fault was found. A gadget without one is a design brief: nothing is broken, and its card always follows the mat
  fixed(board: Board): boolean;
  lit(board: Board): boolean;
  warmth(g: Game): number;
  /** Things worth remembering about what the learner has just seen. "found" means they've located the fault. One that begins with ! is forgotten again. */
  notice(g: Game): string[];
  remark(g: Game, action: Action): string | null;
  /** Its mat has two rails and a clock, and is worked out by the bench. The rest of these are only for that kind. */
  rails?: true;
  speeds?: number[]; // how fast its clock can go, besides real time: 60, 0.1 or 0.001
  /** The lines its words rely on, which the bench watches for. */
  watch?(g: Game): Line[];
  /** Whether the story wants to be told of this, besides crossed lines and parts that give out. */
  hears?(h: Happening): boolean;
  /** Its own words for something that has just given out, if the usual ones would tell too much too soon. */
  failed?(g: Game, what: readonly Happening[]): string | null;
  /** The levels that a chip is waiting for on the paper, once the learner has met them. */
  dotted?(g: Game): { volts: number; says: string }[];
  /** What the card needs to find out on an imagined copy, by name. One called "mended" says whether it is. Eight at most. */
  trials?(g: Game): Record<string, Trial>; sets?: Part['kind'][]; // sets: what the trials set for themselves, so that a new setting is no new question
  /** How a design brief measures up, if it isn't the book light. */
  bars?(g: Game): Bar[];
  /** A finer meter, with a second pen. */
  fine?: true;
  /** How far the air round its sensor is from what its slider says, in degrees, after so many seconds. */
  air?(seconds: number): number;
  /** Where its sensor's slider begins and ends, if that isn't as far as a sensor can go. */
  slider?: { least: number; most: number; step: number };
  /** Anyone who's lost can be walked through it. */
  walks?: true;
  /** What the learner has found out so far, as it's written in the notebook. */
  notebook?(g: Game): string[];
  /** Circuits worth another look, by name. */
  reminders?: { name: string; says: string; placed: Placed[] }[];
  /** What the meter says of a part that's off the mat. */
  test?(part: Part): string;
}

interface Leads { red: PostId | null; black: PostId | null; blue?: PostId } // blue: the second pen's. It shares the black one
const OFF: Leads = { red: null, black: null };
export const OLD_METER_OHMS = 1e4;

export interface Game {
  gadget: Gadget;
  settle: Settle; // room 1's, or the bench's
  board: Board;
  aside: Part[];
  before: { board: Board; aside: Part[] } | null;
  reading: Reading | null;
  shown: Record<PostId, number>;
  probe: PostId | null; // the last post measured, while its reading still stands
  leads: Leads; // with two free leads, where they are
  meter: 'modern' | 'old'; // which one is out. Grandad's old one changes the reading while both its leads touch
  across: Record<string, number>; // part id -> red minus black, while the reading stands
  tested: { id: string; text: string } | null; // a lifted part on the meter: "15 ohms", "0 ohms", "one way" or "no path"
  through: { id: string; amps: number } | null; // the wire the meter stands in for, while that reading holds
  did: ReadonlySet<string>;
  stepId: string;
  say: string;
  hint: number; // how many have been asked for on this step
  event: GameEvent | null;
  happened: readonly Happening[]; // what has just happened by itself
  found: Found;
  worked?: boolean; // what a trial last said, on a mat with rails. Its answers go with each change, and this stays
  wiped?: boolean; // everything was just cleared away, so offer it back
}
/** What a trial has found when a chip flips so fast that it can't be doing anything useful. */
export const FLAPS = 'flaps';
export const WALKED = 'walked'; // the fact that someone has asked to be walked through

const FUSE_POPPED = "The fuse popped. Something let the battery's push straight round with nothing to slow it down. Take that away, then press the fuse.";
const FUSE_AGAIN = "It popped again. Whatever lets the push straight round is still on the mat. Take that away first.";
const FUSE_SHARED = 'The fuse popped. Between them, the parts on the mat took too much from the battery. Take some away, then press the fuse.';
const SHARED_AGAIN = 'It popped again. The parts on the mat still take too much between them. Take some away first.';
export const BLEW = 'That was too much push for a bulb, and it blew. Find out what let so much through, then take a new one from the tray.';
export const DIED = (many: number) => (many > 1 ? `${many} LEDs died in a flash. Each can take 30 mA, and more than that went through them.` : 'The LED died in a flash. It can take 30 mA, and more than that went through it.');
const NO_ROOM = "There isn't room for that yet. Clear the posts it needs first.";
export const ONE_PACK = 'One set of batteries at a time. Tap the pack on the mat to swap them.';
const HANGING = "That's already on the mat.";
const NOT_OHMS = 'Measure a battery in volts, not ohms.';
const UNSOLVED = "The mat can't work this circuit out, so it's gone quiet. Undo your last change and try another way.";

/** What the trials found still holds when all that has moved is something they set for themselves. */
const holds = (g: Game, id: string): Found => (g.board.placed.some(p => p.part.id === id && g.gadget.sets?.includes(p.part.kind)) ? g.found : NOTHING);
const NOTHING: Found = {}, QUIET: readonly Happening[] = [];
/** Why the fuse has just popped. */
export const fusePopped = (board: Board): string => (straightThrough(board) || board.placed.filter(p => p.part.kind === 'pack').length > 1 ? FUSE_POPPED : FUSE_SHARED);

const still: Settle = board => settle(board);
export function start(gadget: Gadget, how: Settle = still): Game {
  const board: Board = { placed: gadget.start, fuse: 'ok' };
  return {
    gadget, settle: how, board, aside: [], before: null, reading: how(board).reading, shown: {}, probe: null, leads: OFF, meter: 'modern', across: {}, tested: null, through: null,
    did: new Set(), stepId: gadget.steps[0]!.id, say: '', hint: 0, event: null, happened: QUIET, found: NOTHING,
  };
}

/** Picks up a saved game where it was left. A story that has changed since then starts from the beginning. */
export function resume(gadget: Gadget, saved: SavedGadget, how: Settle = still): Game {
  const fits = gadget.rails ? saved.placed.some(p => p.part.kind === 'pack' && isRail(p.a)) : !saved.placed.some(p => isRail(p.a) || isRail(p.b) || needsBench(p.part)); // on its own kind of mat, with parts that go there
  if (!fits || ![...gadget.steps, gadget.early].some(s => s?.id === saved.step)) return start(gadget, how);
  const fresh = start(gadget, how), { board, reading } = how({ placed: saved.placed, fuse: saved.fuse });
  return { ...fresh, board, reading, worked: saved.fixed, aside: gadget.rails ? saved.aside : saved.aside.filter(p => !needsBench(p)), did: new Set(saved.did), stepId: saved.step };
}

/** Mended things can still be taken apart, and then a card saying they work would be untrue. */
const CHANGED: Step = {
  id: 'changed',
  title: "It isn't working properly now",
  body: "Something on the mat has changed since you mended it. It's still mended in the room, so experiment as much as you like. Make it work again, or press Reset to go back to how you first found it.",
  hints: ['Follow the push round from the battery, and look for what changed.', 'Press Reset to put everything back as you first found it.'],
  choices: [{ label: 'Back to the room', leave: true }],
  done: () => false,
};
/** On a mat with rails, until the trial has answered. */
const TRYING: Step = {
  id: 'trying',
  title: 'Does it do its job like this?',
  body: "It's being tried out on an imagined copy of the mat, to find out.",
  hints: ['', ''],
  choices: [{ label: 'Back to the room', leave: true }],
  done: () => false,
};
/** Whether the trial called "mended" says yes. Its answer can be a plain yes, or everything it saw, with whether it works among that. */
const works = ({ mended }: Found): boolean => mended === true || (typeof mended === 'object' && !!mended && (mended as { works?: unknown }).works === true);
/** Whether it's mended as it is now. On a mat with rails only a trial can say, so it isn't until the answer is in. */
export const isFixed = (g: Game): boolean => (g.gadget.rails ? works(g.found) : g.gadget.fixed(g.board));
export const isLit = (g: Game): boolean => (g.gadget.rails ? works(g.found) : g.gadget.lit(g.board));
/** Whether a trial has said that it isn't mended. While nobody knows, a card mustn't say either. */
const isBroken = (g: Game): boolean => (g.gadget.rails ? 'mended' in g.found && !works(g.found) : !g.gadget.fixed(g.board));
export const stepOf = (g: Game): Step =>
  (g.stepId === 'works' || g.stepId === 'end') && isBroken(g) ? CHANGED : (g.stepId === 'works' || g.stepId === 'end') && g.gadget.rails && !isFixed(g) ? TRYING : g.gadget.steps.find(s => s.id === g.stepId) ?? g.gadget.early ?? g.gadget.steps[0]!;

/** What stands beside "Stuck?": an offer to be walked through the rest, or a way out of that again. Nothing, if it's neither the time nor the place. */
export function helpFor(g: Game): { walk: boolean; says: string } {
  const { steps } = g.gadget, step = stepOf(g), i = steps.indexOf(step), walked = g.did.has(WALKED), before = i >= 0 && i < steps.findIndex(s => s.id === 'works');
  return walked ? { walk: false, says: before ? "I'll take it from here" : '' } : { walk: true, says: before && g.gadget.walks && g.hint >= step.hints.length ? 'Walk me through the rest' : '' };
}

export function play(game: Game, action: Action): Game {
  const next = act(game, action);
  // one step of a design brief has many cards, and each new one starts with its nudge
  return next.hint && !game.gadget.early && read(stepOf(next).title, next) !== read(stepOf(game).title, game) ? { ...next, hint: 0 } : next;
}
function act(game: Game, action: Action): Game {
  const choice = action.type === 'choose' ? stepOf(game).choices?.[action.index] : undefined;
  if (action.type === 'again' || choice?.again) return game.gadget.early ? start(game.gadget, game.settle) : cleared(game);
  if (choice?.leave || choice?.guide || choice?.times || choice?.remind || choice?.evening) return game;

  const g: Game = { ...game, say: '', event: null, happened: QUIET };
  switch (action.type) {
    case 'press': {
      const next = { ...change(g, press(g.board, action.id), 'press'), found: holds(g, action.id) };
      const on = next.board.placed.some(p => p.part.id === action.id && p.part.kind === 'switch' && p.part.on);
      return finish(on ? did(next, 'switched-on') : next, action);
    }
    case 'turn': return finish(change(g, turn(g.board, action.id), 'place'), action);
    case 'lift': return finish(change(g, lift(g.board, action.id), 'lift', withOff(g, action.id)), action);
    case 'place': return tooMany(g, action.part) ? { ...g, say: ONE_PACK, event: 'wrong' }
      : finish(change(g, place(g.board, numbered(g, action.part), action.a, action.b), 'place', without(g.aside, action.part)), action);
    case 'swap': return finish(change(g, swap(g.board, action.id, numbered(g, action.part, action.id)), 'place', without(withOff(g, action.id), action.part)), action);
    case 'reset-fuse': {
      const next = change(g, resetFuse(g.board), 'press');
      return finish({ ...next, say: next.say.replace(FUSE_POPPED, FUSE_AGAIN).replace(FUSE_SHARED, SHARED_AGAIN) }, action);
    }
    case 'undo': return g.before ? finish({ ...change(g, g.before.board, 'place', g.before.aside), before: null }, action) : game;
    case 'measure': return finish(measure(g, action.post), action);
    case 'test': return g.board.placed.some(p => p.part.id === action.part.id) ? game : finish(testPart(g, action.part), action);
    case 'current': {
      const there = g.gadget.amps && g.board.placed.some(p => p.part.id === action.id && p.part.kind === 'wire');
      return there ? finish(readCurrent(g, action.id), action) : game;
    }
    case 'hold': {
      const { board, reading } = g.settle(hold(g.board, action.id, action.down), g.leads), next: Game = { ...g, board, reading, event: action.down ? 'press' : null };
      return finish(action.down ? did(next, 'pressed') : { ...next, say: game.say }, action);
    }
    case 'sense': {
      const { board, reading } = g.settle(sense(g.board, action.id, action.level), g.leads), next: Game = { ...g, board, reading, found: holds(g, action.id) };
      return action.held ? { ...next, say: game.say } : finish(next, action);
    }
    case 'happened': { const kicked = action.what.filter(h => h.what === 'overvolts').map(h => `kicked:${h.id}`); // what killed it is still to be told long after the message has gone
      return finish({ ...g, board: action.board, reading: action.reading, happened: action.what, say: action.say || game.say, event: action.event, ...(action.board !== game.board && { found: NOTHING }), ...(kicked.length && { did: new Set([...g.did, ...kicked]) }) }, action); }
    case 'found': {
      const next: Game = { ...g, found: action.found, say: game.say }, known = 'mended' in action.found;
      return finish({ ...next, ...(known && { worked: isFixed(next) }), event: known && isFixed(next) && !game.worked ? 'lit' : null }, action);
    }
    case 'set': {
      const { board } = g.settle(set(g.board, action.id, action.ohms), g.leads), before = { board: g.board, aside: g.aside };
      const next = connect({ ...g, board, before, wiped: false, found: holds(g, action.id), across: {}, through: g.through && { ...g.through, amps: currentIn({ ...g, board }, g.through.id) } }, g.leads);
      if (action.held) return { ...next, say: game.say };
      const done = finish(next, action);
      return done.stepId !== g.stepId && isLit(done) ? { ...done, event: 'lit' } : done;
    }
    case 'meter':
      return g.gadget.oldMeter?.(g) ? finish(connect({ ...g, across: {}, tested: null, through: null, event: 'place' }, OFF, g.meter === 'old' ? 'modern' : 'old'), action) : game;
    case 'choose':
      if (!choice) return game;
      if (choice.adds) return finish(addAll(g, choice.adds), action);
      if (choice.lays) { const laid: Game = { ...change(g, { placed: choice.lays, fuse: 'ok' }, 'place', []), wiped: true }; return finish(choice.did ? did(laid, choice.did) : laid, action); }
      return finish(choice.did ? did(g, choice.did) : { ...g, say: choice.reply ?? '', event: 'wrong' }, action);
    case 'blue': return g.gadget.fine && g.reading ? finish({ ...connect(g, { red: g.leads.red, black: g.leads.black, ...(action.post && { blue: action.post }) }), tested: null, through: null, event: 'probe' }, action) : game;
    case 'walk': return finish((action.on ? did : undid)(g, WALKED), action);
    case 'stuck': {
      const hint = Math.min(g.hint + 1, stepOf(g).hints.length);
      return finish({ ...g, hint, say: read(stepOf(g).hints[hint - 1]!, g) }, action);
    }
  }
}

const did = (g: Game, what: string): Game => ({ ...g, did: new Set(g.did).add(what) }), undid = (g: Game, what: string): Game => (g.did.has(what) ? { ...g, did: new Set([...g.did].filter(w => w !== what)) } : g);

/** On a design brief, a second pack has to take the first one's place. On a mat with rails there's only the one box. */
export const tooMany = (g: Game, part: Part): boolean => (!g.gadget.early || !!g.gadget.rails) && part.kind === 'pack' && g.board.placed.some(p => p.part.kind === 'pack');
/** On a design brief, LEDs are numbered as they go on, so a card can say which one it means. One swapped in keeps the old one's number. */
function numbered(g: Game, part: Part, swappedFor?: string): Part {
  if (g.gadget.early || part.kind !== 'led') return part;
  const numbers = new Map(g.board.placed.flatMap(p => (p.part.kind === 'led' ? [[p.part.id, Number(/\d+$/.exec(p.part.name)?.[0])] as const] : [])));
  let n = numbers.get(swappedFor ?? '') ?? 1;
  if (!swappedFor) while ([...numbers.values()].includes(n)) n++;
  return { ...part, name: `${part.fault ? 'Dead LED' : 'LED'} ${n}` }; // a dead one that's put back is still dead
}
/** Empties a design brief's mat. What was on it can still be brought back, and what has been done isn't forgotten. */
function cleared(g: Game): Game {
  return { ...start(g.gadget, g.settle), did: g.did, before: g.board.placed.length ? { board: g.board, aside: g.aside } : g.before, wiped: !!g.gadget.rails };
}

/** Original parts are kept to one side when they come off. Spares just go back to the tray. */
const withOff = (g: Game, id: string): Part[] => {
  const part = g.board.placed.find(p => p.part.id === id)?.part;
  return part && g.gadget.start.some(p => p.part.id === id) ? [...g.aside, part] : g.aside;
};
const without = (aside: Part[], part: Part): Part[] => aside.filter(p => p.id !== part.id);

/** Settles a changed board. Old meter readings no longer describe it, so they go. */
function change(g: Game, board: Board, event: GameEvent, aside = g.aside): Game {
  const settled = g.settle(board, g.leads), rails = g.gadget.rails, died = settled.board.placed.filter(p => settled.blown.includes(p.part.id)), leds = died.filter(p => p.part.kind === 'led').length;
  const lights = !rails && !g.gadget.lit(g.board) && g.gadget.lit(settled.board), still = rails && settled.board.placed.some(p => p.part.id === g.through?.id);
  return {
    ...g, aside, board: settled.board, reading: settled.reading, shown: {}, probe: null, leads: rails ? g.leads : OFF, across: {}, tested: null, through: still ? g.through : null, found: NOTHING, // on a mat with rails the meter goes on reading, so its leads stay where they are
    before: { board: g.board, aside: g.aside }, wiped: false,
    event: settled.popped ? 'fuse' : settled.blown.length ? 'blown' : lights ? 'lit' : event,
    say: [died.length > leds ? BLEW : '', leds ? DIED(leds) : '', settled.popped ? fusePopped(settled.board) : ''].filter(Boolean).join(' '),
  };
}

/** Puts the leads somewhere, and works out what the meter reads. Grandad's is one more resistor in the circuit for as long as both its leads touch. */
function connect(g: Game, leads: Leads, meter = g.meter): Game {
  const { red, black } = leads;
  if (!red || !black) return { ...g, leads, meter, reading: g.settle(g.board, leads).reading };
  const old: Placed[] = meter === 'old' ? [{ part: { id: 'old-meter', name: "Grandad's meter", kind: 'resistor', ohms: OLD_METER_OHMS }, a: red, b: black }] : [];
  const { reading } = g.settle(old.length ? { ...g.board, placed: [...g.board.placed, ...old] } : g.board, leads), volts = reading?.volts(red, black) ?? 0;
  return { ...g, leads, meter, reading, across: { ...g.across, ...Object.fromEntries(g.board.placed.filter(p => between(p, red, black)).map(p => [p.part.id, volts])) } };
}

function measure(g: Game, at: PostId): Game {
  if (!g.reading) return g;
  const next: Game = { ...g, tested: null, through: null, event: 'probe' };
  if (g.gadget.meter === 'one lead') return { ...next, shown: { ...g.shown, [at]: g.reading.volts(at) }, probe: at };
  const { red, black } = g.leads;
  const { blue } = g.leads, both = red === null || black !== null ? { red: at, black: null } : red === at ? OFF : { red, black: at };
  return connect(next, blue ? { ...both, blue } : both);
}

/** Puts a lifted part on the meter. Its leads come off the mat to do it, and only the modern one reads ohms. */
function testPart(g: Game, part: Part): Game {
  const free: Game = { ...connect(g, OFF, 'modern'), probe: null, tested: null, through: null };
  if (part.kind === 'pack') return { ...free, say: NOT_OHMS };
  const said = g.gadget.test?.(part);
  if (said) return did({ ...free, tested: { id: part.id, text: said }, event: 'probe' }, `tested:${part.id}`);
  const open = part.fault === 'open' || (part.kind === 'switch' && !part.on);
  const text = open ? 'no path' : part.kind === 'led' ? 'one way' : part.kind === 'gauge' ? '1 million ohms' : `${showOhms(part.fault ? 0 : 'ohms' in part ? part.ohms : part.kind === 'switch' ? part.corroded ?? 0 : 0)} ohms`;
  return did({ ...free, tested: { id: part.id, text }, event: 'probe' }, `tested:${part.id}`);
}

/** Lets the meter take a wire's place in the loop. The mat itself doesn't change. Only the modern one reads current. */
function readCurrent(g: Game, id: string): Game {
  if (!g.reading) return g;
  return { ...connect(g, OFF, 'modern'), probe: null, across: {}, tested: null, through: { id, amps: currentIn(g, id) }, event: 'probe' };
}
function currentIn({ gadget, board, reading }: Game, id: string): number {
  if (gadget.rails) return Math.abs(reading?.amps(id) ?? 0);
  const { fault: _, ...whole } = board.placed.find(p => p.part.id === id)!.part; // it's the meter that's in the loop, so the wire's own fault doesn't count
  return Math.abs(settle(swap(board, id, whole)).reading?.amps(id) ?? 0);
}

function addAll(g: Game, parts: Placed[]): Game {
  if (parts.every(p => g.board.placed.some(q => q.part.kind === p.part.kind && between(q, p.a, p.b)))) return { ...g, say: HANGING };
  let board = g.board;
  for (const { part, a, b } of parts) {
    if (canPlace(board, part, a, b) !== 'ok') return { ...g, say: NO_ROOM, event: 'wrong' };
    let id = part.id;
    while (board.placed.some(p => p.part.id === id)) id += '+'; // the first one is in use somewhere else on the mat
    board = place(board, { ...part, id }, a, b);
  }
  return change(g, board, 'place');
}

/** What the meter's screen says. */
export function meterShows(g: Game): { text: string; unit: 'V' | 'mV' | 'mA' | 'ohm' | '' } {
  if (g.tested && g.gadget.rails && !/^[\d,.]+ ohms$/.test(g.tested.text)) return { text: g.tested.text, unit: '' };
  if (g.tested) {
    const ohms = parseFloat(g.tested.text.replaceAll(',', ''));
    if (g.tested.text.includes('million')) return { text: g.tested.text.replace(' ohms', ''), unit: 'ohm' };
    return Number.isNaN(ohms) ? { text: g.tested.text, unit: '' } : { text: ohms.toFixed(ohms < 1000 ? 1 : 0), unit: 'ohm' };
  }
  if (g.through) return { text: showMilliamps(g.through.amps), unit: 'mA' };
  const { red, black } = g.leads, volts = g.probe ? g.shown[g.probe] : red && black ? g.reading?.volts(red, black) : undefined;
  const stuck = g.meter === 'old' && volts !== undefined ? (volts <= -0.05 ? 'below 0' : volts > 10 ? 'past 10' : '') : ''; // a needle stops at each end of its dial
  return volts === undefined ? { text: '--', unit: '' } : stuck ? { text: stuck, unit: '' } : inVolts(volts, g.gadget.fine);
}

/** Moves the story on, then decides what to say. */
function finish(g: Game, action: Action): Game {
  const next = advance(g.gadget.notice(g).reduce((now, fact) => (fact[0] === '!' ? undid(now, fact.slice(1)) : did(now, fact)), g));
  const say = !next.reading ? UNSOLVED : next.say || next.gadget.remark(next, action) || '';
  return { ...next, say, hint: next.stepId === g.stepId ? next.hint : 0 };
}

/**
 * Until the gadget has been mended and seen working, the card follows the mat, so it may step back.
 * From "works" onwards it only moves forwards. On a design brief it follows the mat all the way.
 */
function advance(g: Game): Game {
  const { steps, early } = g.gadget;
  if (!early) return { ...g, stepId: (steps.find(s => !s.done(g)) ?? steps.at(-1)!).id };
  const works = steps.findIndex(s => s.id === 'works');
  let i = steps.findIndex(s => s.id === g.stepId);
  if (i < works) {
    const isEarly = g.stepId === early.id;
    if (isEarly && early.done(g)) i = works;
    else {
      if (!g.did.has('found') && isFixed(g) && (isEarly || isLit(g))) return { ...g, stepId: early.id };
      i = 0;
      while (i < works && steps[i]!.done(g)) i++;
    }
  }
  while (i >= works && i < steps.length - 1 && steps[i]!.done(g)) i++;
  return { ...g, stepId: steps[i]!.id };
}

export const bulbWatts = (g: Game): number =>
  g.board.placed.reduce((sum, { part }) => sum + (part.kind === 'bulb' ? (g.reading?.amps(part.id) ?? 0) ** 2 * part.ohms : 0), 0);

/** The numbers along the top. Current is the most flowing anywhere, so extra packs can't hide it. */
export function readouts(g: Game): { battery: string; current: string; power: string } {
  const packs = g.board.placed.flatMap(({ part }) => (part.kind === 'pack' ? [part.volts] : []));
  const most = Math.max(0, ...g.board.placed.map(({ part }) => Math.abs(g.reading?.amps(part.id) ?? 0)));
  return {
    battery: packs.length > 1 ? `${packs.length} packs` : packs.length ? `${packs[0]} V` : 'None',
    current: g.reading ? `${showMilliamps(most)} mA` : '--',
    power: g.reading ? `${bulbWatts(g).toFixed(2)} W` : '--',
  };
}

/** One decimal place, and never "-0.0". */
export const showVolts = (volts: number): string => (Math.abs(volts) < 0.05 ? 0 : volts).toFixed(1);
/** As this gadget's meter shows it. The finer one has two decimal places, and goes over to thousandths of a volt below a tenth of one. */
export function inVolts(volts: number, fine?: true): { text: string; unit: 'V' | 'mV' } {
  if (!fine) return { text: showVolts(volts), unit: 'V' };
  const small = (volts * 1000).toFixed(1), none = Math.abs(volts) < 2e-4; // about what the simulator's own leaks come to
  return none || Math.abs(Number(small)) >= 100 ? { text: (none ? 0 : volts).toFixed(2), unit: 'V' } : { text: small, unit: 'mV' };
}
/** "6800", then "10,000". */
export const showOhms = (ohms: number): string => (ohms < 10_000 ? String(ohms) : ohms.toLocaleString('en'));
export const showMilliamps = (amps: number): string => String(Math.round(Math.abs(amps) * 1000));
