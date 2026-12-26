// The judge of the truth hunts: random taps at random moments and speeds on a mat with rails. After each, a second opinion works out from the board, and from an engine of its own
// that's finer and never reuses a pulse, whether every sentence, level and reading is true. It shares no code with the words, so it imports nothing from the gadgets. Only tests use this.
import { stepOf, type Action, type Gadget } from '../game/game';
import { canPlace, type Board, type Part, type Placed } from '../mat/board';
import { circuitOf } from '../mat/rails';
import { createLive, type Live } from '../sim/live';
import { pack } from '../save/record';
import { createBench, type Bench } from './bench';
import { anyPlace, dice, POSTS, type Dice } from './random';

// ---- the second opinion
const at = (post: string) => (post.length > 1 ? [Number(post[1]), Number(post[3])] as const : null);
/** Where every leg is, worked out again from the picture: a transistor in a straight line, a chip across the middle. */
export function legs({ part, a, b }: Placed): string[] {
  if (part.kind === 'chip') { const col = at(a)![1]; return [0, 1, 2, 3].map(i => `r2c${col + i}`).concat([3, 2, 1, 0].map(i => `r1c${col + i}`)); }
  if (part.kind !== 'transistor') return [a, b];
  const [r, c] = at(a)!, load = at(b) ?? [b === '+' ? -1 : 4, c], row = 2 * r - load[0]!, col = 2 * c - load[1]!;
  return [b, a, row < 0 ? '+' : row > 3 ? '-' : `r${row}c${col}`];
}
/** Whether anything at all joins two posts, for a meter to see through. An open switch doesn't. */
export function path(board: Board, from: string, to: string, through: (p: Part) => boolean): boolean {
  const seen = new Set([from]);
  for (let was = 0; was !== seen.size;) { was = seen.size; for (const p of board.placed) if (through(p.part)) { const l = legs(p); if (l.some(x => seen.has(x))) l.forEach(x => seen.add(x)); } }
  return seen.has(to);
}
/** Whether the push gets from the plus rail to the minus rail with nothing to slow it: by wires, by whatever is stuck on, and by diodes that lie along the way. besides: one that's left out. */
export function round(board: Board, besides = ''): boolean {
  const reached = new Set(['+']);
  for (let was = 0; was !== reached.size;) { was = reached.size; for (const p of board.placed) { if (p.part.id === besides || p.part.kind === 'pack') continue; const l = legs(p), [a, z] = p.part.kind === 'transistor' ? [l[0]!, l[2]!] : [l[0]!, l[1]!], free = plainWire(p.part) || p.part.fault === 'bridged' || (['switch', 'button', 'door'].includes(p.part.kind) && shut(p.part) && !(p.part.kind === 'switch' && p.part.corroded)); if ((free || (p.part.kind === 'diode' && !p.part.fault)) && reached.has(a)) reached.add(z); if (free && reached.has(z)) reached.add(a); } }
  return reached.has('-');
}
export const shut = (p: Part) => !(p.fault === 'open' || (p.kind === 'switch' && !p.on) || (p.kind === 'button' && !p.down) || (p.kind === 'door' && p.open) || (p.kind === 'pack' && p.off));
export const plainWire = (p: Part) => p.kind === 'wire' && !p.fault;
const micro = (words: string) => Number(words.replace(/,/g, '')) * 1e-6;

export interface Seen { board: Board; before: Board; live: Live; peak: number; swing: number; mean: number; action: Action | null; g: ReturnType<typeof createBench>['game']; charge: number; held: Part | null; died: string[]; causes: Map<string, string>; notes: Map<string, number> } // notes: what this judge has seen for itself, and when, for whatever is said about the past
const packDied = (s: Seen) => s.board.placed.some(p => p.part.kind === 'pack' && s.died.includes(p.part.id));
/** Each sentence that can be said, and what has to be so for it to be true. Anything not here is a sentence nobody checks, and that fails too. */
/** What a sentence looks like, and whether it's so. Words instead of false say what's wrong. */
export type Sentence = [RegExp, (m: RegExpMatchArray, s: Seen) => boolean | string];
export const SENTENCES: Sentence[] = [
  [/^Red lead on\. Now tap where the black lead goes\./, (_, { g }) => !!g.leads.red && !g.leads.black],
  [/^Leg (\d): ([^.]*(?:\.\d[^.]*)*)\.(?: Leg (\d) pulls down while this is lower than leg (\d)\.| It can only pull down(?:, so something else has to pull it up)?\.| Most circuits leave it alone\.)?/, ([, leg, job], s) => {
    const chip = s.board.placed.find(p => p.part.kind === 'chip'), post = s.action?.type === 'measure' ? s.action.post : '';
    if (!chip || chip.part.kind !== 'chip' || legs(chip)[Number(leg) - 1] !== post) return 'not that leg';
    const volts = /(\d+\.\d) V/.exec(job!)?.[1], l = legs(chip), pack = s.board.placed.find(p => p.part.kind === 'pack')!.part, top = pack.kind === 'pack' ? (pack.volts * 2) / 3 : 0;
    if (chip.part.type === 'timer' && volts && (!path(s.board, l[7]!, '+', plainWire) || !path(s.board, l[0]!, '-', plainWire) || path(s.board, '+', '-', plainWire) || s.board.placed.some(p => p !== chip && legs(p).includes(l[4]!)))) return 'something else can move that level';
    if (chip.part.type === 'timer' && volts && Math.abs(Number(volts) - (leg === '2' ? top / 2 : top)) > 0.1) return `it waits for ${top}`;
    const jobs = { timer: ['minus side', 'switches leg 3 on when', 'output', 'holds leg 3 off', 'sets the level', 'waits for', 'joined to the minus side while leg 3 is off', 'plus side'], comparator: ['first output', 'first minus input', 'first plus input', 'minus side', 'second plus input', 'second minus input', 'second output', 'plus side'], 'op-amp': ['first output', 'first minus input', 'first plus input', 'minus side', 'second plus input', 'second minus input', 'second output', 'plus side'] };
    return job!.includes(jobs[chip.part.type][Number(leg) - 1]!);
  }],
  [/^The capacitor was still holding a charge, so you emptied it as you lifted it off\. It's a safe habit with real ones too\./, (_, s) => s.action?.type === 'lift' && s.charge > 0.4 && !s.held?.fault],
  [/^Nothing anywhere: the battery box is switched off\./, (_, s) => s.board.placed.some(p => p.part.kind === 'pack' && p.part.off) && Math.abs(s.live.now.volts('+', '-')) < 0.05],
  [/^The fuse has popped, so the battery isn't pushing\./, (_, s) => s.board.fuse === 'popped' && Math.abs(s.live.now.amps('pack')) < 1e-6],
  [/^The fuse popped\. Something let the battery's push straight round with nothing to slow it down\. Take that away, then press the fuse\./, (_, s) => s.board.fuse === 'popped' && packDied(s) && (path(s.board, '+', '-', p => p.kind !== 'pack' && (plainWire(p) || p.fault === 'bridged' || p.kind === 'button' || (['switch', 'door'].includes(p.kind) && shut(p)) || (p.kind === 'trimmer' && p.ohms < 1))) || round(s.board) || 'nothing goes straight round')], // the finger that was on a button may have gone since
  [/^The fuse popped\. Between them, the parts on the mat took too much from the battery\. Take some away, then press the fuse\./, (_, s) => s.board.fuse === 'popped' && packDied(s)],
  [/^It popped again\./, (_, s) => s.board.fuse === 'popped'], [/^Whatever lets the push straight round is still on the mat\. Take that away first\./, (_, s) => s.board.fuse === 'popped'], [/^The parts on the mat still take too much between them\. Take some away first\./, (_, s) => s.board.fuse === 'popped'],
  [/^That was too much push for a bulb, and it blew\. Find out what let so much through, then take a new one from the tray\./, (_, s) => s.died.some(id => s.board.placed.some(p => p.part.id === id && p.part.kind === 'bulb' && p.part.fault === 'open'))],
  [/^(?:The LED died|(\d+) LEDs died) in a flash\. (?:It|Each) can take 30 mA, and more than that went through (?:it|them)\./, ([, many], s) => s.died.filter(id => s.board.placed.some(p => p.part.id === id && p.part.kind === 'led' && p.part.fault === 'open')).length >= Number(many ?? 1)],
  [/^The capacitor was in backwards, so it warmed up and burst\. A real one can burst as well, so always look for its plus side\./, (_, s) => s.died.some(id => s.board.placed.some(p => p.part.id === id && p.part.kind === 'capacitor' && p.part.fault === 'open' && p.part.farads > 1e-6))],
  [/^The transistor died, and it's stuck on\. For a moment there were more than 45 V across it, which is all it can take\. Only a coil can kick that hard here: when its current is cut off, it shoves until something gives\. A real one dies like that as well\./, (_, s) => s.died.some(id => s.board.placed.some(p => p.part.id === id && p.part.kind === 'transistor' && p.part.fault === 'bridged')) && s.board.placed.some(p => p.part.kind === 'motor') && s.died.some(id => s.causes.get(id) === 'overvolts')],
  [/^The transistor got too hot and died, and it's stuck on\. It had to hold back a push and carry a current at the same time, and that turns into heat\. A real one can die like that as well\./, (_, s) => s.died.some(id => s.causes.get(id) === 'overheated' && s.board.placed.some(p => p.part.id === id && p.part.kind === 'transistor' && p.part.fault === 'bridged'))],
  [/^One set of batteries at a time\. Tap the pack on the mat to swap them\./, (_, s) => s.board.placed.some(p => p.part.kind === 'pack')],
  // parts off the mat, on the meter
  [/^([\d.,]+) \u00b5F, but it says ([\d.,]+) \u00b5F\. It has dried out inside, so it can't hold what it used to\./, ([, holds, said], { held }) => held?.kind === 'capacitor' && Math.abs(held.holds! / micro(holds!) - 1) < 0.01 && Math.abs(held.farads / micro(said!) - 1) < 0.01],
  [/^([\d.,]+) \u00b5F, as it says, but it leaks\. It loses charge all the time it's holding any\./, ([, said], { held }) => held?.kind === 'capacitor' && !!held.leak && Math.abs(held.farads / micro(said!) - 1) < 0.01],
  [/^([\d.,]+) \u00b5F, just as it says\./, ([, said], { held }) => held?.kind === 'capacitor' && !held.leak && !held.fault && held.holds === undefined && Math.abs(held.farads / micro(said!) - 1) < 0.01],
  [/^0 ohms\. Current goes straight through, so it can't hold anything\. It has shorted inside\./, (_, { held }) => held?.kind === 'capacitor' && held.fault === 'bridged'], [/^No path, either way round\. It's broken inside\./, (_, { held }) => held?.kind === 'diode' && held.fault === 'open'],
  [/^No path\. It has burst, so it can't hold anything now\./, (_, { held }) => held?.kind === 'capacitor' && held.fault === 'open' && held.name.startsWith('Burst')],
  [/^Stuck on\. Current goes straight through, whatever its middle leg is told\./, (_, { held }) => held?.kind === 'transistor' && held.fault === 'bridged'],
  [/^It passes current when its middle leg is pushed, and not when it isn't\. That's just what a transistor should do\./, (_, { held }) => held?.kind === 'transistor' && !held.fault],
  [/^It lets current through one way only, which is just what (a diode|an LED) should do\./, ([, what], { held }) => !held?.fault && held?.kind === (what === 'a diode' ? 'diode' : 'led')],
  [/^No path, either way round\. This LED is dead\./, (_, { held }) => held?.kind === 'led' && held.fault === 'open'],
  [/^A meter can't test a chip off the mat\. Put it in, and see what its legs do\./, (_, { held }) => held?.kind === 'chip'],
  [/^No path, because nobody's pressing it\. That's how a button should be\./, (_, { held }) => held?.kind === 'button'],
  [/^No path, because its door is open\./, (_, { held }) => held?.kind === 'door' && held.open], [/^0 ohms, because its door is shut\./, (_, { held }) => held?.kind === 'door' && !held.open],
  [/^No path, because it's switched off\. That's how a switch stops the current\./, (_, { held }) => held?.kind === 'switch' && !held.on],
  [/^([\d.,]+) ohms, with the (light|warmth|weight) it has now\./, ([, n, of], { held }) => { if (held?.kind !== 'sensor' || held.of !== of) return false; const want = { light: 1e4 * Math.pow(10 / held.level, 0.7), warmth: 1e4 * Math.exp(3950 / (held.level + 273.15) - 3950 / 298.15), weight: 350 + 0.28 * held.level }[held.of]; return Math.abs(Number(n!.replace(/,/g, '')) - Math.min(1e6, want)) <= 0.5 + want * 1e-6; }],
  [/^([\d.,]+) ohms, the way it's turned now\. It goes from 0 to 50,000, so this one's fine\./, ([, n], { held }) => held?.kind === 'trimmer' && held.most === 50_000 && Number(n!.replace(/,/g, '')) === held.ohms],
  [/^([\d.,]+) ohms, just as its stripes say\./, ([, n], { held }) => held?.kind === 'resistor' && !held.fault && Number(n!.replace(/,/g, '')) === held.ohms],
  [/^1 million ohms\. It takes almost no current, which is just what a gauge should do\. This one's fine\./, (_, { held }) => held?.kind === 'gauge'],
  [/^([\d.,]+) ohms\. Current can get through, so this one's fine\./, ([, n], { held }) => !!held && !held.fault && ['wire', 'bulb', 'motor', 'sounder', 'switch'].includes(held.kind) && Number(n!.replace(/,/g, '')) === ('ohms' in held ? held.ohms : 0)],
  [/^No path\. Current can't get through .+?, so it's broken\./, (_, { held }) => held?.fault === 'open'],
  [/^Measure a battery in volts, not ohms\./, (_, s) => s.action?.type === 'test' && s.action.part.kind === 'pack'],
  [/^Tap two posts to put the meter's leads on them, and watch the paper\./, () => true], [/^Pick an answer below when you're ready\./, () => true],
];
export function untrue(words: string, s: Seen, sentences: Sentence[] = SENTENCES): string | null {
  for (let left = words.trim(); left;) {
    const hit = sentences.flatMap(([is, so]) => { const m = is.exec(left); return m ? [{ m, so }] : []; })[0];
    if (!hit) return `nobody checks: ${left}`;
    const ok = hit.so(hit.m, s);
    if (ok !== true) return `untrue${typeof ok === 'string' ? ` (${ok})` : ''}: ${hit.m[0]}`;
    left = left.slice(hit.m[0].length).trim();
  }
  return null;
}

// ---- one walk
export type Move = Action | 'pause' | 'reload' | '1' | '60' | '0.1' | '0.001';
const TICK = 1 / 60, LINES = Number((globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env.HUNT_LINES ?? 8); // how much of a walk to show when something's wrong
/** The mat as it is with a real meter on it, which is a very large resistance between its leads. So this meter needs no rule about what's joined to what. A second pen is one more. stir: how far the air is from what a sensor's slider says. */
const metered = ({ board, leads: { red, black, blue } }: Seen['g'], stir = 0) => [...circuitOf(stir ? { ...board, placed: board.placed.map(p => (p.part.kind === 'sensor' ? { ...p, part: { ...p.part, level: p.part.level + stir } } : p)) } : board), ...[red, blue].flatMap((lead, i) => (lead && black ? [{ id: `meter ${i}`, kind: 'resistance' as const, legs: [lead, black], ohms: 1e7 }] : []))];
const GUST = 0.05; // seconds between changes to the air
/** What's being hunted on. card: what's wrong with the card, if anything is. sentences: what can be said on this one besides. next: what someone following the card might do now. first: what every walk begins with. choices: which of a card's choices may be picked. */
export interface Ground { gadget: Gadget; card(s: Seen): string | null; sentences?: Sentence[]; next?(b: Bench, d: Dice): Move | null; first?: ((b: Bench) => Move | null)[]; choices?: number[]; note?(s: Seen, clock: number): void; air?(clock: number): number; levels?: [least: number, most: number] } // air: how far it is from what the slider says. levels: what a sensor can be set to
export function walk({ gadget, card, sentences = [], next, first = [], choices = [0, 1, 2], note, air = () => 0, levels }: Ground, seed: number, actions: number): { wrong: string | null; unsure: boolean; said: number } {
  const d = dice(seed), log: string[] = [], all = [...sentences, ...SENTENCES], notes = new Map<string, number>();
  let stir = air(0), gusts = 0; // gusts: how often the air has changed
  let b = createBench(gadget), live = createLive(metered(b.game, stir), { finer: 5, reuse: false }), offset = 0, held: Part | null = null, said = 0, off = false;
  const up = new Map<string, number>(); // buttons with no finger on them that come up at this time
  let busy = false, pulses = 0, lost: string[] = []; const causes = new Map<string, string>(); // causes: what each of them broke of. lost: what has broken so far, since two things that break close together are explained together. busy: a chip is flipping so fast that two engines are never at the same point. pulses: how many there have been, since even slow ones drift apart
  const clock = () => offset + live.seconds, fresh = () => { offset = clock(); pulses = 0; live = createLive(metered(b.game, stir), { finer: 5, reuse: false }); };
  let amps: { t: number; mA: number; h: number }[] = [], window: { t: number; v: number; blue: number }[] = [], about: { action: Action; charge: number; held: Part | null } | null = null; // about: what the words still on show were said about
  for (let i = 0; i < actions; i++) {
    const wish: Move = first[i]?.(b) || (next && d.chance(0.55) && next(b, d)) || anyAction(d, b, held, gadget, choices, levels), action: Move = typeof wish !== 'string' && wish.type === 'place' && canPlace(b.game.board, wish.part, wish.a, wish.b) !== 'ok' ? { type: 'measure', post: '-' } : wish, was = b.game, before = b.game.board, charge = action && typeof action !== 'string' && action.type === 'lift' ? before.placed.filter(p => p.part.id === action.id && p.part.kind === 'capacitor').map(p => Math.abs(live.now.volts(p.a, p.b)))[0] ?? 0 : 0;
    log.push(typeof action === 'string' ? action : JSON.stringify(action));
    // ---- do it, to both
    if (action === 'pause') b.paused = !b.paused;
    else if (action === 'reload') { b = createBench(gadget, JSON.parse(JSON.stringify(pack(b.game, 1)))); offset = pulses = gusts = 0; stir = air(0); live = createLive(metered(b.game, stir), { finer: 5, reuse: false }); off = b.game.board.placed.some(p => p.part.kind === 'pack' && p.part.off); window = []; about = held = null; up.clear(); }
    else if (typeof action === 'string') b.speed = Number(action);
    else {
      if (action.type === 'swap' && before.placed.some(p => p.part.kind === 'motor')) { live.change(metered({ ...was, board: { ...before, placed: before.placed.filter(p => p.part.id !== action.id) } }, stir)); for (const h of live.go(1e-3)) if (['blew', 'burst', 'overvolts', 'overheated'].includes(h.what)) { lost.push(h.id); causes.set(h.id, h.what); } } // the old one comes off first, and a motor's current stops
      b.send(action);
      if (action.type === 'hold' && !action.down) up.set(action.id, 0);
      const isOff = b.game.board.placed.some(p => p.part.kind === 'pack' && p.part.off), choice = action.type === 'choose' && (stepOf(was).choices?.[action.index]?.lays || stepOf(was).choices?.[action.index]?.again);
      if (isOff !== off || action.type === 'again' || choice) { off = isOff; fresh(); window = []; } else live.change(metered(b.game, stir));
      if (b.game.leads !== was.leads) window = [];
      if (action.type === 'lift') held = b.game.before!.board.placed.find(p => p.part.id === action.id)!.part; else if (['place', 'swap', 'undo', 'again', 'choose'].includes(action.type)) held = null;
    }
    const picked = typeof action !== 'string' && action.type === 'choose' ? stepOf(was).choices?.[action.index] : undefined, idle = typeof action !== 'string' && action.type === 'choose' && (!picked || picked.leave || picked.guide || picked.times || picked.remind || picked.evening); // nothing was done, so the words on show are still about what was done before
    if (typeof action !== 'string' && !idle && b.game !== was && (b.game.say !== was.say || !about || !((action.type === 'hold' && !action.down) || (action.type === 'undo' && !was.before)))) about = { action, charge, held: action.type === 'test' ? action.part : held };
    const seen = (died: string[]): Seen => ({ board: b.game.board, before, live, peak: 0, swing: 0, mean: 0, action: about?.action ?? null, g: b.game, charge: about?.charge ?? 0, held: about?.held ?? null, died, causes, notes });
    note?.(seen(lost), clock());
    const check = (died: string[], again = false): string | null => {
      const s = seen(died), words = b.game.say;
      if (words && !again) said++;
      return untrue(words, s, all) ?? card(s);
    };
    amps = []; // what the wire carried since this
    let wrong = typeof action === 'string' && action !== 'reload' ? null : check(lost);
    if (b.game.tested && action && typeof action !== 'string' && action.type === 'test' && 'ohms' in action.part && !action.part.fault && parseFloat(b.meter().text) !== action.part.ohms) wrong = `the meter says ${b.meter().text} for ${action.part.ohms} ohms`;
    for (const { part } of b.game.board.placed) if (Number.isNaN(b.now?.amps(part.id) ?? 0)) wrong = `the current through ${part.name} isn't a number`;
    // ---- let time pass, a frame at a time, and look again whenever the story has moved
    const { red, black } = b.game.leads, wire = b.game.through?.id, started = b.seconds;
    for (let frames = d.pick([0, 1, 5, 20, 60]); frames > 0 && !wrong; frames--) {
      const from = b.seconds, game = b.game, down = new Set(b.game.board.placed.filter(p => p.part.kind === 'button' && p.part.down).map(p => p.part.id));
      b.tick(TICK);
      let flips = 0;
      const gone: string[] = [], passed = b.seconds - from, let_ = [...down].filter(id => !b.game.board.placed.some(p => p.part.id === id && p.part.kind === 'button' && p.part.down));
      const carried = wire && live.through(wire);
      const run = (t: number) => { for (const h of live.go(t, h => { if (carried) amps.push({ t: clock(), mA: 1000 * carried(), h }); if (red && black) window.push({ t: clock(), v: live.probe(red, black)(), blue: b.game.leads.blue ? live.probe(b.game.leads.blue, black)() : 0 }); })) if (h.what === 'high') flips++; else if (['blew', 'burst', 'overvolts', 'overheated'].includes(h.what)) { gone.push(h.id); causes.set(h.id, h.what); } };
      for (let left_ = passed; left_ > 1e-12;) { const calm = gadget.air ? (gusts + 1) * GUST - clock() : Infinity; if (calm <= 1e-9) { gusts = Math.floor(clock() / GUST + 1e-6); stir = air(gusts * GUST); live.change(metered(b.game, stir)); continue; } const t = Math.min(left_, calm); run(t); left_ -= t; }
      busy = flips > 2000 * passed + 1; pulses += flips;
      if (let_.length) return { wrong: null, unsure: true, said }; // a press ended somewhere inside this frame, so the two are no longer in step
      const broken = ({ board }: Seen['g']) => [...board.placed.filter(p => p.part.fault).map(p => p.part.id), ...(board.fuse === 'popped' ? [board.placed.find(p => p.part.kind === 'pack')!.part.id] : [])], before = broken(game), broke = broken(b.game).filter(id => !before.includes(id)); // from the mat itself: the news of it is gone again if a trial ends in the same frame
      if (broke.sort().join() !== gone.sort().join()) return { wrong: null, unsure: true, said }; // on the very edge of a frame
      if (broke.length) live.change(metered(b.game, stir));
      lost.push(...gone);
      note?.(seen(lost), clock());
      if (b.game !== game) wrong = check(lost);
      if (live.steps > 150_000) return { wrong: null, unsure: false, said };
    }
    // ---- what is still on show, now that time has gone by. Nothing takes a remark away but the next thing that's done
    if (!wrong && !busy && b.seconds > started) wrong = check(lost, true);
    // ---- the meter, the paper and the dotted lines
    if (!wrong && !busy && wire && b.game.through && amps.length && b.speed <= 1) {
      const { text, average } = b.meter(), n = Number(text), last = amps.filter(a => a.t > clock() - 0.4 * b.speed), time = last.reduce((sum, a) => sum + a.h, 0), mean = Math.abs(last.reduce((sum, a) => sum + a.mA * a.h, 0)) / time, all = last.map(a => a.mA), swing = Math.max(...all) - Math.min(...all), real = Math.abs(1000 * live.now.amps(wire));
      if (average ? swing < 0.4 || Math.abs(n - mean) > 2 + 0.15 * swing : n < Math.min(...all.map(Math.abs), real) - 1 - 0.02 * swing || n > Math.max(...all.map(Math.abs), real) + 1 + 0.02 * swing) wrong = `the meter says ${text} mA${average ? ' on average' : ''} for ${real.toFixed(2)}, ${mean.toFixed(2)} on average, swinging by ${swing.toFixed(2)}`;
    }
    if (!wrong && !busy && red && black && b.game.leads.red && b.game.leads.black && !b.game.tested && !b.game.through) {
      const kind_ = (kind: Part['kind']) => b.game.board.placed.some(p => p.part.kind === kind); // a motor's speed runs a little ahead in the coarser of two engines
      const swing_ = () => { const all = window.filter(w => w.t > clock() - 0.4 * b.speed).map(w => w.v); return all.length ? (Math.max(...all) - Math.min(...all)) * 0.1 : 0; };
      const { text, average, unit } = b.meter(), small = unit === 'mV', blue = b.game.leads.blue, near = !gadget.fine || (gadget.id === 'kitchen-scale' && [red, black].some(p => ['r1c1', 'r1c2', 'r1c3'].includes(p))) /* the half of the op-amp that nothing is joined to, which could settle anywhere */ ? 0.1 : small ? Math.max(kind_('motor') && kind_('chip') ? 6e-3 : 4e-4, swing_(), kind_('motor') ? 0.06 * Math.abs(live.probe(red, black)()) : 0) : 0.05, real = live.probe(red, black)(), wall = window.filter(w => w.t > clock() - 0.4 * b.speed), low = wall.reduce((m, w) => Math.min(m, w.v), real), high = wall.reduce((m, w) => Math.max(m, w.v), real), n = Number(text) / (small ? 1000 : 1);
      const lately = window.filter(w => w.t > clock() - 0.005).map(w => w.v), jumps = Math.max(...lately, real) - Math.min(...lately, real) > 0.3; // something flipped only just now, and two engines agree on when to about a thousandth of a second
      const chip = b.game.board.placed.find(p => p.part.kind === 'chip'), pins = chip && legs(chip), loose = !!pins && (!path(b.game.board, pins[7]!, '+', plainWire) || !path(b.game.board, pins[chip.part.kind === 'chip' && chip.part.type === 'timer' ? 0 : 3]!, '-', plainWire)); // a chip with no power of its own can flicker, and then two engines don't stay in step
      if (!path(b.game.board, red, black, shut) && !(blue && path(b.game.board, blue, red, shut)) && Math.abs(n) > 3e-4 /* a real one's last digit wanders too */ && (b.seconds > started || !b.game.board.placed.some(p => p.part.kind === 'motor'))) wrong = `it reads ${text} ${unit} with nothing joining ${red} and ${black}`;
      else if (average ? (pulses < 1 && high - low < 0.1) || // a chip that keeps losing its power pulses without a flip
         n < low - near || n > high + near : (loose || jumps ? n < low - near || n > high + near : Math.abs(n - real) > near + (high - low) * 0.25) && pulses < 20) wrong = `the meter says ${text}${average ? ' on average' : ''} for ${real.toFixed(3)}, between ${low.toFixed(2)} and ${high.toFixed(2)}`;
      const second = b.blue(); // the other pen, whose own line hasn't been kept, so it's only held to what's there now
      if (!wrong && blue && !second) wrong = 'the blue lead shows nothing';
      if (!wrong && blue && second && !second.average && !pulses && !loose && !jumps) { const its = live.probe(blue, black)(), says = Number(second.text) / (second.unit === 'mV' ? 1000 : 1), was_ = wall.map(w => w.blue); if (Math.abs(says - its) > 0.03 + (Math.max(its, ...was_) - Math.min(its, ...was_)) * 0.3 + (gadget.air ? 0.02 : 0)) wrong = `the blue lead says ${second.text} ${second.unit} for ${its}`; }
      const paper = b.paper.at(b.paper.seconds);
      if (!wrong && paper && !paper.average && b.seconds > started && pulses < 20 && !loose && !jumps && Math.abs(paper.volts - real) > 0.12 + (high - low) * 0.25) wrong = `the paper says ${paper.volts} for ${real}`;
      for (const line of gadget.dotted?.({ ...b.game, reading: b.speed < 1 ? b.now : b.steady }) ?? []) { const chip = b.game.board.placed.find(p => p.part.kind === 'chip')!, l = legs(chip), top = live.now.volts(l[4]!, l[0]!), same = (leg: number) => path(b.game.board, l[leg - 1]!, red, plainWire); const six = Math.abs(line.volts - top) < 0.06 && same(6), two = Math.abs(line.volts - top / 2) < 0.06 && same(2); if (!wrong && !(six && /leg 6/.test(line.says)) && !(two && /leg 2/.test(line.says))) wrong = `a dotted line at ${line.volts}, where the chip waits for ${top}`; }
    }
    // two transistors that hold each other off, or a timer as its power dips, can settle either way, and then the two engines are two different mats. Told by a part that's on in one and off in the other
    if (wrong && gadget.fine && b.now && b.game.board.placed.some(p => p.part.kind === 'chip' && legs(p).some(l => Math.abs(b.now!.volts(l, '-') - live.now.volts(l, '-')) > 1))) return { wrong: null, unsure: true, said }; // a chip that's right on its line has flipped in one and not yet in the other
    if (wrong && b.now && b.game.board.placed.some(({ part }) => { if (!['sounder', 'bulb', 'led'].includes(part.kind)) return false; const [mine, its] = [b.now!, live.now].map(r => Math.abs(r.amps(part.id))); return Math.max(mine!, its!) > 0.004 && Math.min(mine!, its!) < Math.max(mine!, its!) / 20; })) return { wrong: null, unsure: true, said };
    if (wrong) return { wrong: `walk ${seed}, after ${i + 1}: ${wrong}\n  ${log.slice(-LINES).join('\n  ')}`, unsure: false, said };
  }
  return { wrong: null, unsure: false, said };
}
function anyAction(d: Dice, b: Bench, held: Part | null, gadget: Gadget, choices: number[], levels?: [number, number]): Move {
  if (gadget.fine && d.chance(0.16)) return d.pick<Move>([{ type: 'stuck' }, { type: 'stuck' }, { type: 'stuck' }, { type: 'walk', on: d.chance(0.6) }, { type: 'blue', post: d.pick([...POSTS, 'r2c1', 'r2c2', 'r3c0', null]) }, { type: 'blue', post: d.pick(['r2c1', 'r2c2', 'r3c0']) }]);
  const { board } = b.game, p = d.pick(board.placed), roll = d.next(), id = p.part.id;
  if (board.fuse === 'popped' && d.chance(0.4)) return { type: 'reset-fuse' };
  if (roll < 0.22) return { type: 'measure', post: d.pick([...POSTS, '-', '-', 'r1c1', 'r1c2', 'r2c2']) };
  if (roll < 0.4) { const button = board.placed.find(q => q.part.kind === 'button'); if (button) return { type: 'hold', id: button.part.id, down: !(button.part.kind === 'button' && button.part.down) }; }
  if (roll < 0.47) { const s = board.placed.filter(q => ['switch', 'door', 'pack'].includes(q.part.kind)); return { type: 'press', id: d.pick(s).part.id }; }
  if (roll < 0.53) { const s = board.placed.find(q => q.part.kind === 'sensor' || q.part.kind === 'trimmer'); if (s?.part.kind === 'sensor') return { type: 'sense', id: s.part.id, level: s.part.of === 'light' ? 10 ** (d.next() * 4 - 1.2) : levels ? levels[0] + Math.round(d.next() * 20) / 20 * (levels[1] - levels[0]) : d.next() * 5 }; if (s) return { type: 'set', id: s.part.id, ohms: Math.round(d.next() * 500) * 100 }; }
  if (roll < 0.6 && p.part.kind !== 'pack') return { type: 'lift', id };
  if (roll < 0.63 && p.part.kind !== 'pack') return { type: 'turn', id };
  if (roll < 0.66) return { type: 'undo' };
  if (roll < 0.71) return { type: 'test', part: held ?? d.pick(gadget.spares).make() };
  if (roll < 0.73 && board.placed.some(q => q.part.kind === 'wire')) return { type: 'current', id: d.pick(board.placed.filter(q => q.part.kind === 'wire').map(q => q.part.id)) };
  if (roll < 0.74) return { type: 'choose', index: d.pick(choices) };
  if (roll < 0.75) return { type: 'again' };
  if (roll < 0.77) return 'reload';
  if (roll < 0.8) return 'pause';
  if (roll < 0.86) return gadget.fine ? d.pick(['1', ...(gadget.speeds ?? []).map(String)]) as Move : d.pick(['1', '1', '60', '0.1', '0.001'] as const);
  const part = held && d.chance(0.6) ? held : d.pick(gadget.spares).make(), alike = board.placed.filter(q => q.part.kind === part.kind);
  if (alike.length && d.chance(0.4)) return { type: 'swap', id: d.pick(alike).part.id, part };
  const place = part.kind === 'pack' ? null : anyPlace(board, part, d);
  return place && canPlace(board, part, place.a, place.b) === 'ok' ? { type: 'place', part, ...place } : { type: 'measure', post: '-' };
}

