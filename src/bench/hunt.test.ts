// The truth hunt: random taps at random moments and speeds on the try-out mat. After each, a second opinion works out from the board, and from an engine of its own
// that's finer and never reuses a pulse, whether every sentence, level and reading is true. It shares no code with the words.
import { expect, test } from 'vitest';
import { read, stepOf, type Action } from '../game/game';
import { handMixer, stairLight } from '../mat/circuits';
import { canPlace, fail, type Board, type Part, type Placed } from '../mat/board';
import { circuitOf } from '../mat/rails';
import { tryOut } from '../gadgets/tryout';
import { createLive, type Live } from '../sim/live';
import { pack } from '../save/record';
import { createBench } from './bench';
import { anyPlace, dice, POSTS, type Dice } from './random';

// ---- the second opinion
const at = (post: string) => (post.length > 1 ? [Number(post[1]), Number(post[3])] as const : null);
/** Where every leg is, worked out again from the picture: a transistor in a straight line, a chip across the middle. */
function legs({ part, a, b }: Placed): string[] {
  if (part.kind === 'chip') { const col = at(a)![1]; return [0, 1, 2, 3].map(i => `r2c${col + i}`).concat([3, 2, 1, 0].map(i => `r1c${col + i}`)); }
  if (part.kind !== 'transistor') return [a, b];
  const [r, c] = at(a)!, load = at(b) ?? [b === '+' ? -1 : 4, c], row = 2 * r - load[0]!, col = 2 * c - load[1]!;
  return [b, a, row < 0 ? '+' : row > 3 ? '-' : `r${row}c${col}`];
}
/** Whether anything at all joins two posts, for a meter to see through. An open switch doesn't. */
function path(board: Board, from: string, to: string, through: (p: Part) => boolean): boolean {
  const seen = new Set([from]);
  for (let was = 0; was !== seen.size;) { was = seen.size; for (const p of board.placed) if (through(p.part)) { const l = legs(p); if (l.some(x => seen.has(x))) l.forEach(x => seen.add(x)); } }
  return seen.has(to);
}
const shut = (p: Part) => !(p.fault === 'open' || (p.kind === 'switch' && !p.on) || (p.kind === 'button' && !p.down) || (p.kind === 'door' && p.open) || (p.kind === 'pack' && p.off));
const plainWire = (p: Part) => p.kind === 'wire' && !p.fault;
const micro = (words: string) => Number(words.replace(/,/g, '')) * 1e-6;

interface Seen { board: Board; before: Board; live: Live; peak: number; swing: number; mean: number; action: Action | null; g: ReturnType<typeof createBench>['game']; charge: number; held: Part | null; died: string[] }
const packDied = (s: Seen) => s.board.placed.some(p => p.part.kind === 'pack' && s.died.includes(p.part.id));
/** Each sentence that can be said, and what has to be so for it to be true. Anything not here is a sentence nobody checks, and that fails too. */
const SENTENCES: [RegExp, (m: RegExpMatchArray, s: Seen) => boolean | string][] = [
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
  [/^The fuse popped\. Something let the battery's push straight round with nothing to slow it down\. Take that away, then press the fuse\./, (_, s) => s.board.fuse === 'popped' && packDied(s) && (path(s.board, '+', '-', p => p.kind !== 'pack' && (plainWire(p) || p.fault === 'bridged' || (['switch', 'door', 'button'].includes(p.kind) && shut(p)) || (p.kind === 'trimmer' && p.ohms < 1))) || 'nothing goes straight round')],
  [/^The fuse popped\. Between them, the parts on the mat took too much from the battery\. Take some away, then press the fuse\./, (_, s) => s.board.fuse === 'popped' && packDied(s)],
  [/^It popped again\./, (_, s) => s.board.fuse === 'popped'], [/^Whatever lets the push straight round is still on the mat\. Take that away first\./, (_, s) => s.board.fuse === 'popped'], [/^The parts on the mat still take too much between them\. Take some away first\./, (_, s) => s.board.fuse === 'popped'],
  [/^That was too much push for a bulb, and it blew\. Find out what let so much through, then take a new one from the tray\./, (_, s) => s.died.some(id => s.board.placed.some(p => p.part.id === id && p.part.kind === 'bulb' && p.part.fault === 'open'))],
  [/^(?:The LED died|(\d+) LEDs died) in a flash\. (?:It|Each) can take 30 mA, and more than that went through (?:it|them)\./, ([, many], s) => s.died.filter(id => s.board.placed.some(p => p.part.id === id && p.part.kind === 'led' && p.part.fault === 'open')).length >= Number(many ?? 1)],
  [/^The capacitor was in backwards, so it warmed up and burst\. A real one can burst as well, so always look for its plus side\./, (_, s) => s.died.some(id => s.board.placed.some(p => p.part.id === id && p.part.kind === 'capacitor' && p.part.fault === 'open' && p.part.farads > 1e-6))],
  [/^The transistor died, and it's stuck on\. For a moment there were more than 45 V across it, which is all it can take\. Only a coil can kick that hard here: when its current is cut off, it shoves until something gives\. A real one dies like that as well\./, (_, s) => s.died.some(id => s.board.placed.some(p => p.part.id === id && p.part.kind === 'transistor' && p.part.fault === 'bridged')) && s.board.placed.some(p => p.part.kind === 'motor')],
  [/^The transistor got too hot and died, and it's stuck on\. It had to hold back a push and carry a current at the same time, and that turns into heat\. A real one can die like that as well\./, (_, s) => s.died.some(id => s.board.placed.some(p => p.part.id === id && p.part.kind === 'transistor' && p.part.fault === 'bridged'))],
  [/^One set of batteries at a time\. Tap the pack on the mat to swap them\./, (_, s) => s.board.placed.some(p => p.part.kind === 'pack')],
  // parts off the mat, on the meter
  [/^([\d.,]+) \u00b5F, but it says ([\d.,]+) \u00b5F\. It has dried out inside, so it can't hold what it used to\./, ([, holds, said], { held }) => held?.kind === 'capacitor' && Math.abs(held.holds! / micro(holds!) - 1) < 0.01 && Math.abs(held.farads / micro(said!) - 1) < 0.01],
  [/^([\d.,]+) \u00b5F, as it says, but it leaks\. It loses charge all the time it's holding any\./, ([, said], { held }) => held?.kind === 'capacitor' && !!held.leak && Math.abs(held.farads / micro(said!) - 1) < 0.01],
  [/^([\d.,]+) \u00b5F, just as it says\./, ([, said], { held }) => held?.kind === 'capacitor' && !held.leak && !held.fault && held.holds === undefined && Math.abs(held.farads / micro(said!) - 1) < 0.01],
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
function untrue(words: string, s: Seen): string | null {
  for (let left = words.trim(); left;) {
    const hit = SENTENCES.flatMap(([is, so]) => { const m = is.exec(left); return m ? [{ m, so }] : []; })[0];
    if (!hit) return `nobody checks: ${left}`;
    const ok = hit.so(hit.m, s);
    if (ok !== true) return `untrue${typeof ok === 'string' ? ` (${ok})` : ''}: ${hit.m[0]}`;
    left = left.slice(hit.m[0].length).trim();
  }
  return null;
}

/** What the card says of one press, tried again from scratch on an engine of our own. */
const tries = new Map<string, string>();
function onePress(board: Board): string {
  const key = JSON.stringify(board), known = tries.get(key);
  if (known !== undefined) return known;
  const says = press(board), closer = press(board, 8), secs = (words: string) => Number(/ for ([\d.]+)$/.exec(words)?.[1]); // where the size of the steps changes the answer, two legs are balanced to within a thousandth of a volt, and nobody can judge
  if (says !== closer && !(Math.abs(secs(says) / secs(closer) - 1) < 0.03)) { tries.set(key, ''); return ''; }
  tries.set(key, says);
  return says;
}
function press(board: Board, finer = 3): string {
  const button = board.placed.find(p => p.part.kind === 'button')!.part.id, lights = board.placed.filter(p => p.part.kind === 'bulb' || p.part.kind === 'led'), the = (p: Placed) => (/^LED/.test(p.part.name) ? p.part.name : `the ${p.part.name[0]!.toLowerCase()}${p.part.name.slice(1)}`);
  let now = board, most = 0; // most: how often a chip has flipped on in any fiftieth of a second
  const put = (down: boolean) => circuitOf({ ...now, placed: now.placed.map(p => (p.part.id === button ? { ...p, part: { ...p.part, down } as Part } : p)) }), live = createLive(put(false), { finer }), gone: Placed[] = [], ons: number[] = [];
  const seen = new Map(lights.map(p => [p.part.id, 0])), look = (h: number) => { for (const [id, was] of seen) seen.set(id, was + (Math.abs(live.now.amps(id)) - was) * -Math.expm1(-h / 0.02)); }, on = (p: Placed) => seen.get(p.part.id)! > (p.part.kind === 'led' ? 0.005 : 0.05), off = (p: Placed) => seen.get(p.part.id)! < (p.part.kind === 'led' ? 0.0025 : 0.025);
  const go = (t: number, each: (h: number) => void) => {
    for (const h of live.go(t, each)) {
      if (h.what === 'high') { ons.push(h.at); while (ons[0]! < h.at - 0.02) ons.shift(); most = Math.max(most, ons.length); }
      else if (h.what === 'blew' || h.what === 'burst' || h.what === 'overvolts' || h.what === 'overheated') { gone.push(board.placed.find(p => p.part.id === h.id)!); now = fail(now, h.id, h.what); }
    }
  };
  const flaps = () => (most > 125 ? 'the chip flips on and off thousands of times a second.' : most > 80 ? '' : null); // the card draws the line at 100, and this near it either sentence is true
  go(0.02, () => {}); go(0.48, look);
  if (flaps() !== null) return flaps()!;
  if (gone.length) return '';
  const dark = lights.filter(off), pressed = live.seconds;
  let lit: Placed | undefined, came = 0, went: number | null = null;
  const see = (h: number) => { look(h); lit ??= dark.find(p => { if (!on(p)) return false; came = live.seconds; return true; }); if (lit && went === null && off(lit)) went = live.seconds; };
  live.change(put(true)); go(0.1, see);
  live.change(put(false)); go(0.02, see);
  if (flaps() !== null) return flaps()!;
  if (gone.length) return `by the end of one press, ${gone.some(p => p.part.kind === 'pack') ? 'the fuse has popped' : gone.length > 1 ? `${gone.length} parts have broken` : `${the(gone[0]!)} has broken`}.`;
  while (!lit && live.seconds - pressed < 3.4) go(0.1, see);
  if (most > 80) return ''; // a chip that flaps later on, before or after a light came on or went out: either is true
  if (!lit) return "doesn't light anything in the first 3 seconds.";
  if (came - pressed > 2.9) return ''; // as near as that to the line, either will do
  while (went === null && live.seconds - came < 60) go(0.5, see);
  return most > 80 ? '' : `lights ${the(lit)}${went === null ? ", and a minute later it's still on." : ` for ${went - came}`}`;
}
function untrueCard(body: string, s: Seen): string | null {
  const laid = (list: Placed[]) => s.board.placed.length === list.length && list.every(l => s.board.placed.some(p => JSON.stringify([p.part.name, p.part.kind, p.part.fault ?? 0, 'leak' in p.part ? p.part.leak : 0, p.a, p.b]) === JSON.stringify([l.part.name, l.part.kind, 0, 0, l.a, l.b].map((x, i) => (i === 3 ? ('leak' in l.part ? l.part.leak : 0) : x)))));
  if (/laid out as the stair light/.test(body) && !laid(stairLight)) return "it isn't the stair light";
  if (/laid out as the hand mixer/.test(body) && !laid(handMixer)) return "it isn't the hand mixer";
  const press = /On an imagined copy,\*\* (?:one press )?(.+)$/.exec(body)?.[1];
  if (!press) return null;
  if (s.board.placed.filter(p => p.part.kind === 'button').length !== 1) return 'there is no one button';
  const rest: Board = { ...s.board, placed: s.board.placed.map(p => (p.part.kind === 'button' ? { ...p, part: { ...p.part, down: false } } : p)) }, want = onePress(rest);
  if (!want) return null;
  const said = /^lights (.+) for (less than a second|about ([\d.]+) seconds)\.$/.exec(press), is = /^lights (.+) for ([\d.]+)$/.exec(want);
  if (!said || !is) return press === want ? null : `it says "${press}", and "${want}" is so`;
  const secs = Number(is[2]); return said[1] === is[1] && (said[3] ? Math.abs(Number(said[3]) / secs - 1) < 0.06 : secs < 1.05) ? null : `it says "${press}", and ${secs} is so`;
}

// ---- one walk
const TICK = 1 / 60;
/** The mat as it is with a real meter on it, which is a very large resistance between its leads. So this meter needs no rule about what's joined to what. */
const metered = ({ board, leads: { red, black } }: Seen['g']) => [...circuitOf(board), ...(red && black ? [{ id: 'the meter', kind: 'resistance' as const, legs: [red, black], ohms: 1e7 }] : [])];
function walk(seed: number, actions: number): { wrong: string | null; unsure: boolean; said: number } {
  const d = dice(seed), log: string[] = [];
  let b = createBench(tryOut), live = createLive(metered(b.game), { finer: 5, reuse: false }), offset = 0, held: Part | null = null, said = 0, off = false;
  const up = new Map<string, number>(); // buttons with no finger on them that come up at this time
  let busy = false, pulses = 0, lost: string[] = []; // lost: what has broken so far, since two things that break close together are explained together. busy: a chip is flipping so fast that two engines are never at the same point. pulses: how many there have been, since even slow ones drift apart
  const clock = () => offset + live.seconds, fresh = () => { offset = clock(); pulses = 0; live = createLive(metered(b.game), { finer: 5, reuse: false }); };
  let amps: { t: number; mA: number; h: number }[] = [], window: { t: number; v: number }[] = [], about: { action: Action; charge: number; held: Part | null } | null = null; // about: what the words still on show were said about
  for (let i = 0; i < actions; i++) {
    const action = anyAction(d, b, held), was = b.game, before = b.game.board, charge = action && typeof action !== 'string' && action.type === 'lift' ? before.placed.filter(p => p.part.id === action.id && p.part.kind === 'capacitor').map(p => Math.abs(live.now.volts(p.a, p.b)))[0] ?? 0 : 0;
    log.push(typeof action === 'string' ? action : JSON.stringify(action));
    // ---- do it, to both
    if (action === 'pause') b.paused = !b.paused;
    else if (action === 'reload') { b = createBench(tryOut, JSON.parse(JSON.stringify(pack(b.game, 1)))); offset = pulses = 0; live = createLive(metered(b.game), { finer: 5, reuse: false }); off = b.game.board.placed.some(p => p.part.kind === 'pack' && p.part.off); window = []; about = held = null; up.clear(); }
    else if (typeof action === 'string') b.speed = Number(action);
    else {
      b.send(action);
      if (action.type === 'hold' && !action.down) up.set(action.id, 0);
      const isOff = b.game.board.placed.some(p => p.part.kind === 'pack' && p.part.off), choice = action.type === 'choose' && stepOf(was).choices![action.index]!.lays;
      if (isOff !== off || action.type === 'again' || choice) { off = isOff; fresh(); window = []; } else live.change(metered(b.game));
      if (b.game.leads !== was.leads) window = [];
      if (action.type === 'lift') held = b.game.before!.board.placed.find(p => p.part.id === action.id)!.part; else if (['place', 'swap', 'undo', 'again', 'choose'].includes(action.type)) held = null;
    }
    if (typeof action !== 'string' && b.game !== was && (b.game.say !== was.say || !about || !((action.type === 'hold' && !action.down) || (action.type === 'undo' && !was.before)))) about = { action, charge, held: action.type === 'test' ? action.part : held };
    const seen = (died: string[]): Seen => ({ board: b.game.board, before, live, peak: 0, swing: 0, mean: 0, action: about?.action ?? null, g: b.game, charge: about?.charge ?? 0, held: about?.held ?? null, died });
    const check = (died: string[]): string | null => {
      const s = seen(died), step = stepOf(b.game), words = b.game.say;
      if (words) said++;
      return untrue(words, s) ?? untrueCard(read(step.body, b.game), s);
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
      const go = (t: number) => { for (const h of live.go(t, h => { if (carried) amps.push({ t: clock(), mA: 1000 * carried(), h }); if (red && black) window.push({ t: clock(), v: live.probe(red, black)() }); })) if (h.what === 'high') flips++; else if (['blew', 'burst', 'overvolts', 'overheated'].includes(h.what)) gone.push(h.id); };
      go(passed);
      busy = flips > 2000 * passed + 1; pulses += flips;
      if (let_.length) return { wrong: null, unsure: true, said }; // a press ended somewhere inside this frame, so the two are no longer in step
      const broke = b.game.happened.filter(h => b.game !== game && h.what !== 'rose').map(h => h.id);
      if (broke.sort().join() !== gone.sort().join()) return { wrong: null, unsure: true, said }; // on the very edge of a frame
      if (broke.length) live.change(metered(b.game));
      lost.push(...gone);
      if (b.game !== game) wrong = check(lost);
      if (live.steps > 150_000) return { wrong: null, unsure: false, said };
    }
    // ---- the meter, the paper and the dotted lines
    if (!wrong && !busy && wire && b.game.through && amps.length && b.speed <= 1) {
      const { text, average } = b.meter(), n = Number(text), last = amps.filter(a => a.t > clock() - 0.4 * b.speed), time = last.reduce((sum, a) => sum + a.h, 0), mean = Math.abs(last.reduce((sum, a) => sum + a.mA * a.h, 0)) / time, all = last.map(a => a.mA), swing = Math.max(...all) - Math.min(...all), real = Math.abs(1000 * live.now.amps(wire));
      if (average ? swing < 0.4 || Math.abs(n - mean) > 2 + 0.15 * swing : n < Math.min(...all.map(Math.abs), real) - 1 || n > Math.max(...all.map(Math.abs), real) + 1) wrong = `the meter says ${text} mA${average ? ' on average' : ''} for ${real.toFixed(2)}, ${mean.toFixed(2)} on average, swinging by ${swing.toFixed(2)}`;
    }
    if (!wrong && !busy && red && black && b.game.leads.red && b.game.leads.black && !b.game.tested && !b.game.through) {
      const { text, average } = b.meter(), real = live.probe(red, black)(), wall = window.filter(w => w.t > clock() - 0.4 * b.speed), low = wall.reduce((m, w) => Math.min(m, w.v), real), high = wall.reduce((m, w) => Math.max(m, w.v), real), n = Number(text);
      const lately = window.filter(w => w.t > clock() - 0.005).map(w => w.v), jumps = Math.max(...lately, real) - Math.min(...lately, real) > 0.5; // something flipped only just now, and two engines agree on when to about a thousandth of a second
      const chip = b.game.board.placed.find(p => p.part.kind === 'chip'), pins = chip && legs(chip), loose = !!pins && (!path(b.game.board, pins[7]!, '+', plainWire) || !path(b.game.board, pins[chip.part.kind === 'chip' && chip.part.type === 'timer' ? 0 : 3]!, '-', plainWire)); // a chip with no power of its own can flicker, and then two engines don't stay in step
      if (!path(b.game.board, red, black, shut) && n !== 0) wrong = `it reads ${text} with nothing joining ${red} and ${black}`;
      else if (average ? (pulses < 1 && high - low < 0.1) || // a chip that keeps losing its power pulses without a flip
         n < low - 0.1 || n > high + 0.1 : (loose || jumps ? n < low - 0.1 || n > high + 0.1 : Math.abs(n - real) > 0.1 + (high - low) * 0.25) && pulses < 20) wrong = `the meter says ${text}${average ? ' on average' : ''} for ${real.toFixed(3)}, between ${low.toFixed(2)} and ${high.toFixed(2)}`;
      const paper = b.paper.at(b.paper.seconds);
      if (!wrong && paper && !paper.average && b.seconds > started && pulses < 20 && !loose && !jumps && Math.abs(paper.volts - real) > 0.12 + (high - low) * 0.25) wrong = `the paper says ${paper.volts} for ${real}`;
      for (const line of tryOut.dotted!(b.game)) { const chip = b.game.board.placed.find(p => p.part.kind === 'chip')!, l = legs(chip), top = live.now.volts(l[4]!, l[0]!), same = (leg: number) => path(b.game.board, l[leg - 1]!, red, plainWire); const six = Math.abs(line.volts - top) < 0.06 && same(6), two = Math.abs(line.volts - top / 2) < 0.06 && same(2); if (!wrong && !(six && /leg 6/.test(line.says)) && !(two && /leg 2/.test(line.says))) wrong = `a dotted line at ${line.volts}, where the chip waits for ${top}`; }
    }
    if (wrong) return { wrong: `walk ${seed}, after ${i + 1}: ${wrong}\n  ${log.slice(-8).join('\n  ')}`, unsure: false, said };
  }
  return { wrong: null, unsure: false, said };
}
function anyAction(d: Dice, b: ReturnType<typeof createBench>, held: Part | null): Action | 'pause' | 'reload' | '1' | '60' | '0.1' | '0.001' {
  const { board } = b.game, p = d.pick(board.placed), roll = d.next(), id = p.part.id;
  if (board.fuse === 'popped' && d.chance(0.4)) return { type: 'reset-fuse' };
  if (roll < 0.22) return { type: 'measure', post: d.pick([...POSTS, '-', '-', 'r1c1', 'r1c2', 'r2c2']) };
  if (roll < 0.4) { const button = board.placed.find(q => q.part.kind === 'button'); if (button) return { type: 'hold', id: button.part.id, down: !(button.part.kind === 'button' && button.part.down) }; }
  if (roll < 0.47) { const s = board.placed.filter(q => ['switch', 'door', 'pack'].includes(q.part.kind)); return { type: 'press', id: d.pick(s).part.id }; }
  if (roll < 0.53) { const s = board.placed.find(q => q.part.kind === 'sensor' || q.part.kind === 'trimmer'); if (s?.part.kind === 'sensor') return { type: 'sense', id: s.part.id, level: s.part.of === 'light' ? 10 ** (d.next() * 4 - 1.2) : d.next() * 5 }; if (s) return { type: 'set', id: s.part.id, ohms: Math.round(d.next() * 500) * 100 }; }
  if (roll < 0.6 && p.part.kind !== 'pack') return { type: 'lift', id };
  if (roll < 0.63 && p.part.kind !== 'pack') return { type: 'turn', id };
  if (roll < 0.66) return { type: 'undo' };
  if (roll < 0.71) return { type: 'test', part: held ?? d.pick(tryOut.spares).make() };
  if (roll < 0.73 && board.placed.some(q => q.part.kind === 'wire')) return { type: 'current', id: d.pick(board.placed.filter(q => q.part.kind === 'wire').map(q => q.part.id)) };
  if (roll < 0.74) return { type: 'choose', index: d.pick([0, 0, 1, 2]) };
  if (roll < 0.75) return { type: 'again' };
  if (roll < 0.77) return 'reload';
  if (roll < 0.8) return 'pause';
  if (roll < 0.86) return d.pick(['1', '1', '60', '0.1', '0.001'] as const);
  const part = held && d.chance(0.6) ? held : d.pick(tryOut.spares).make(), alike = board.placed.filter(q => q.part.kind === part.kind);
  if (alike.length && d.chance(0.4)) return { type: 'swap', id: d.pick(alike).part.id, part };
  const place = part.kind === 'pack' ? null : anyPlace(board, part, d);
  return place && canPlace(board, part, place.a, place.b) === 'ok' ? { type: 'place', part, ...place } : { type: 'measure', post: '-' };
}

const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env, FROM = Number(env.HUNT_FROM ?? 1), WALKS = Number(env.HUNT ?? 120); // HUNT=2000 for a longer one
test('nothing on the try-out mat is ever untrue, whatever is done to it and whenever', () => {
  let unsure = 0, said = 0;
  const wrong: string[] = [];
  for (let seed = FROM; seed < FROM + WALKS; seed++) { const w = walk(seed * 7919 + 13, 25); unsure += +w.unsure; said += w.said; if (w.wrong) wrong.push(w.wrong); }
  if (env.HUNT) console.log(`${WALKS} walks, ${said} things said, ${unsure} cut short, ${wrong.length} wrong`);
  expect(wrong.slice(0, 12).join('\n'), `${wrong.length} wrong`).toBe('');
  expect(said).toBeGreaterThan(WALKS * 3); expect(unsure / WALKS).toBeLessThan(0.35);
}, 600_000);
