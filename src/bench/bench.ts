// The bench: runs a mat with rails, keeps its clock, holds the pen, and tells the game's story when something happens. No drawing, and nothing about any particular gadget.
import { aboutFailure, EMPTIED } from '../gadgets/parts';
import { FLAPS, inVolts, meterShows, play, resume, showMilliamps, start, stepOf, type Action, type Found, type Gadget, type Game, type Settle } from '../game/game';
import { fail, hold, lift, type Board, type Part, type Reading } from '../mat/board';
import { circuitOf } from '../mat/rails';
import type { SavedGadget } from '../save/record';
import { createLive, type Happening, type Live, type LivePart } from '../sim/live';
import { createPaper, type Paper } from './paper';
import { broke, imagine, type Imagined, type Trial } from './trial';

export interface Bench {
  readonly game: Game;
  /** The mat's own clock, which stops when it's paused. */
  readonly seconds: number;
  readonly now: Reading | null;
  readonly paper: Paper;
  /** The second pen's, for the blue lead. Both lines begin at the same moment. */
  readonly second: Paper;
  /** A few moments from the last tick, for drawing. */
  readonly flow: readonly Reading[];
  /** What to write down about it: averages over the last moments, or a pulsing part would seem on at one look and off at the next. */
  readonly steady: Reading | null;
  paused: boolean;
  speed: number;
  /** How much of the time asked for it's managing, from 0 to 1. */
  readonly pace: number;
  send(action: Action): Game;
  /** A short press of a button, or one push of anything else that's pressed. */
  tap(id: string): Game;
  /** Lets go of every button, whoever was holding it. */
  letGo(): Game;
  /** Moves on by this many seconds on the wall. enough stops it early, and whatever is left of the time goes on trials. It's asked about a share of the time, since some is kept for them. */
  tick(passed: number, enough?: (share?: number) => boolean): Game;
  /** What the meter says now. average: it's pulsing too fast to follow. */
  meter(): Shows;
  /** The same for the blue lead, or null while it isn't measuring anything. */
  blue(): Shows | null;
}
export type Shows = ReturnType<typeof meterShows> & { average: boolean };

const SHORT = 0.1; // seconds of the mat's time that even the quickest press lasts
const LONGEST = 0.1; // seconds on the wall. Any more, and the page was hidden or asleep
const SHOTS = 4; // moments kept from each tick
const WIDE = 16; // seconds the paper shows in real time
const GRAINS = 400; // marks across it
const RECENT = 0.4, TURNS = 6, SWING = 0.1, SWING_AMPS = 5e-4; // seconds on the wall, how often a voltage goes up and down in them, and by how much, before it's too fast to follow
const MOST_TRIALS = 8, SHARE = 0.6, LONGER = 2; // and how much of the time the mat may have while one is waiting for its answer, and how much the two of them may
const SLEPT = 1; // seconds on the wall. Any more, and nobody was watching
const TOGETHER = 2; // seconds on the wall. When one thing breaks this soon after another, both are explained
const OFF_THE_MAT = 1e-3; // seconds of the mat's time between one part coming off and another going in its place
const BREATH = 0.05; // seconds of the mat's time between changes to the air round a sensor

/** The mat with only these buttons held down, and nobody's finger on any other. */
const atRest = (board: Board, held?: ReadonlyMap<string, unknown>): Board => board.placed.reduce((b, { part }) => (part.kind === 'button' && part.down && !held?.has(part.id) ? hold(b, part.id, false) : b), board);

/** The circuit with the meter on it. A real one is a very large resistance, and it's what decides what a post reads when hardly anything else is joined to it. */
const withMeter = (board: Board, { red, black, blue }: Partial<Game['leads']> = {}): LivePart[] => [...circuitOf(board), ...[red, blue].flatMap((lead, i) => (lead && black ? [{ id: ['the meter', 'the second pen'][i]!, kind: 'resistance' as const, legs: [lead, black], ohms: 1e7 }] : []))];

/** What a meter makes of a voltage or a current over the last few ticks: its average, and whether it goes up and down too fast to follow. */
function follower() {
  let shifts: { passed: number; time: number; sum: number; turns: number }[] = [], heading = 0, peak = 0; // heading: which way it's going
  const all = (of: 'time' | 'sum' | 'turns') => shifts.reduce((sum, s) => sum + s[of], 0);
  return {
    clear() { shifts = []; heading = 0; },
    begin() { shifts.push({ passed: 0, time: 0, sum: 0, turns: 0 }); },
    add(passed: number, value: number, swing: number) {
      const s = shifts.at(-1)!;
      s.time += passed; s.sum += value * passed;
      if (heading > 0 ? value > peak : value < peak) peak = value;
      else if (Math.abs(value - peak) > swing) { heading = heading > 0 ? -1 : 1; peak = value; s.turns++; }
    },
    /** That was one tick, and this many seconds on the wall. */
    end(passed: number) {
      if (shifts.length) shifts.at(-1)!.passed = passed;
      while (shifts.length > 1 && shifts.slice(1).reduce((sum, s) => sum + s.passed, 0) > RECENT) shifts.shift();
    },
    get pulsing() { return all('turns') >= TURNS && all('time') > 0; }, get mean() { return all('sum') / all('time'); },
  };
}

/** Several moments as one. A current is how much flowed, whichever way it mostly went. */
const together = (shots: readonly Reading[]): Reading => {
  const mean = (of: (r: Reading) => number) => shots.reduce((sum, r) => sum + of(r), 0) / shots.length;
  return { volts: (a, b) => mean(r => r.volts(a, b)), amps: (id, leg) => mean(r => Math.abs(r.amps(id, leg))) * (mean(r => r.amps(id, leg)) < 0 ? -1 : 1), speed: id => shots.at(-1)!.speed?.(id) ?? 0 };
};

export function createBench(gadget: Gadget, saved?: SavedGadget): Bench {
  let live: Live = createLive([]), before = 0, off: boolean | null = null, fresh = true; // before: what the clock said when this one was switched on
  const paper = createPaper(), second = createPaper(), main = follower(), other = follower(); // main: the voltage or the current on the meter. other: the blue lead's
  let paused = false, speed = 1, pace = 1, flow: Reading[] = [];
  let stir = gadget.air?.(0) ?? 0, breath = 0; // how far the air is from what the slider says, and when it last changed
  let recent: { passed: number; shots: Reading[] }[] = [], lived = 0, told = { at: -TOGETHER, words: '' }; // told: why something last broke, and when on the wall
  let pressed = new Map<string, { until: number; up: boolean }>();

  /** The mat as the simulator gets it. The slider of a sensor stays where it was put, whatever the air does. */
  const circuit = (board: Board, leads?: Game['leads']) => withMeter(stir ? { ...board, placed: board.placed.map(p => (p.part.kind === 'sensor' ? { ...p, part: { ...p.part, level: p.part.level + stir } } : p)) } : board, leads);
  /** Puts a board to the simulator. Switching the battery box off or on empties everything, so that starts a new one. */
  const settle: Settle = (given, leads) => {
    const board = atRest(given, pressed); // after an undo a button can say it's down with nobody holding it. A chip would notice even for an instant
    const isOff = board.placed.some(p => p.part.kind === 'pack' && !!p.part.off);
    if (fresh || isOff !== off) { before += live.seconds; live = createLive(circuit(board, leads)); fresh = false; off = isOff; }
    else live.change(circuit(board, leads));
    return { board, reading: live.failed ? null : live.now, popped: false, blown: [] };
  };
  const anew: Settle = (board, leads) => { fresh = true; return settle(board, leads); }; // resuming lays out the starting mat first, and the saved one mustn't remember it
  let game = saved ? { ...resume(gadget, { ...saved, placed: atRest({ placed: saved.placed, fuse: 'ok' }).placed }, anew), settle } : start(gadget, settle);
  live.watch(gadget.watch?.(game) ?? []);

  const now = () => (live.failed ? null : live.now), clock = () => before + live.seconds;
  /** Everything the game changes comes through here. */
  function tell(action: Action): Game {
    const was = game;
    game = play({ ...game, reading: now() }, action); // the story sees things as they are at this moment
    if (game.leads.red !== was.leads.red || game.leads.black !== was.leads.black || game.leads.blue !== was.leads.blue) newLine();
    else if (game.board !== was.board || game.through?.id !== was.through?.id) { main.clear(); other.clear(); } // an average of how it was before says nothing about how it is
    if (game.board !== was.board) recent = [];
    live.watch(gadget.watch?.(game) ?? []);
    return game;
  }
  function newLine() { paper.clear(); second.clear(); main.clear(); other.clear(); }

  function send(action: Action): Game {
    const choice = action.type === 'choose' ? stepOf(game).choices?.[action.index] : undefined;
    if (action.type === 'hold') {
      const held = pressed.get(action.id);
      if (action.down) { if (held) { held.up = false; return game; } pressed.set(action.id, { until: clock() + SHORT, up: false }); return tell(action); }
      if (!held) return game;
      if (clock() < held.until) { held.up = true; return game; } // it stays down a moment longer, or a quick tap on a slow clock would do nothing
      pressed.delete(action.id);
      return tell(action);
    }
    if (action.type === 'again' || choice?.again || choice?.lays) { fresh = true; pressed = new Map(); newLine(); }
    // swapping is taking one off and then putting the other on, so a motor's current has stopped by the time a new part gets there
    const between = action.type === 'swap' && game.board.placed.some(p => p.part.kind === 'motor') && !live.failed ? (live.change(circuit(lift(game.board, action.id), game.leads)), live.go(OFF_THE_MAT)) : [];
    const lifting = action.type === 'lift' ? game.board.placed.find(p => p.part.id === action.id) : undefined, full = lifting?.part.kind === 'capacitor' && !lifting.part.fault && Math.abs(now()?.volts(lifting.a, lifting.b) ?? 0) > 0.5;
    tell(action);
    if (between.length) report(between);
    if (full && !game.did.has('emptied')) game = { ...game, did: new Set(game.did).add('emptied'), say: [EMPTIED, game.say].filter(Boolean).join(' ') };
    for (const id of pressed.keys()) if (!game.board.placed.some(p => p.part.id === id)) pressed.delete(id);
    return game;
  }

  /** Lets the mat run on. It gets as far as it can before enough says to stop. */
  function run(seconds: number, enough?: () => boolean): { done: number; news: Happening[] } {
    const { red, black, blue } = game.leads, from = clock(), wire = game.through && live.through(game.through.id), swing = wire ? SWING_AMPS : SWING;
    const read = wire ?? (red && black ? live.probe(red, black) : null), also = blue && black && !wire ? live.probe(blue, black) : null;
    if (read) main.begin();
    if (also) other.begin();
    const news = live.go(seconds, passed => {
      if (!read) return;
      const value = read();
      if (!wire) paper.add(passed, value);
      main.add(passed, value, swing);
      if (also) { const volts = also(); second.add(passed, volts); other.add(passed, volts, SWING); }
    }, enough);
    return { done: clock() - from, news };
  }

  /** What's just happened, in one go. Parts that gave out are already broken in the simulator, so the board catches up. */
  function report(news: Happening[]) {
    const broken = news.filter(broke), lines = new Set((gadget.watch?.(game) ?? []).map(l => l.id)), what = news.filter(h => broke(h) || lines.has(h.id) || gadget.hears?.(h));
    if (!what.length) return;
    let board: Board = game.board;
    for (const h of broken) board = fail(board, h.id, h.what);
    if (broken.length) live.change(circuit(board, game.leads));
    const fuse = board.fuse !== game.board.fuse;
    let say = broken.length ? gadget.failed?.({ ...game, board }, broken) ?? aboutFailure(broken, board) : '';
    if (say && lived - told.at < TOGETHER && game.say.includes(told.words)) say = told.words.includes(say) ? told.words : `${told.words} ${say}`;
    if (say) told = { at: lived, words: say };
    tell({ type: 'happened', what, board, reading: now(), say, event: fuse ? 'fuse' : broken.length ? 'blown' : null });
  }

  // ---- trials, a slice at a time
  const known = new Map<string, Record<string, unknown>>(); // by how the mat is wired
  let trying: { key: string; name: string; mat: Imagined; slices: Generator<void, unknown> } | null = null;
  let restFor: Board | null = null, restKey = '';
  function think(enough?: () => boolean) {
    if (!gadget.trials) return;
    if (game.board !== restFor) { restFor = game.board; restKey = JSON.stringify(atRest(gadget.sets ? { ...game.board, placed: game.board.placed.map(p => (gadget.sets!.includes(p.part.kind) ? { ...p, part: { ...p.part, level: 0, on: false, ohms: 0 } as unknown as Part } : p)) } : game.board)); }
    const key = restKey, wanted: [string, Trial][] = Object.entries(gadget.trials(game)).slice(0, MOST_TRIALS);
    let answers = known.get(key);
    if (!answers) known.set(key, (answers = {}));
    if (trying && (trying.key !== key || !wanted.some(([name]) => name === trying!.name))) trying = null; // the mat has moved on
    for (const [name, trial] of wanted) {
      if (name in answers) continue;
      if (trying?.name !== name) { const mat = imagine(atRest(game.board)); trying = { key, name, mat, slices: trial(mat) }; }
      for (;;) {
        const { done, value } = trying.slices.next();
        if (done || trying.mat.flapping || trying.mat.failed) { answers[name] = trying.mat.flapping ? FLAPS : trying.mat.failed ? undefined : value; trying = null; break; } // working out every flip could take minutes, and the answer would be no
        if (enough?.()) break;
      }
      if (trying || enough?.()) break;
    }
    const found: Found = Object.fromEntries(wanted.flatMap(([name]) => (answers[name] === undefined ? [] : [[name, answers[name]]])));
    if (Object.keys(found).length !== Object.keys(game.found).length || Object.keys(found).some(name => !Object.is(found[name], game.found[name]))) tell({ type: 'found', found });
  }

  return {
    get game() { return game; }, get seconds() { return clock(); }, get now() { return now(); }, get flow() { return flow; }, get steady() { return live.failed ? null : recent.length ? together(recent.flatMap(r => r.shots)) : live.now; }, get pace() { return pace; }, paper, second,
    get paused() { return paused; }, set paused(is) { paused = is; },
    get speed() { return speed; }, set speed(to) { speed = to; paper.grain = second.grain = (WIDE * to) / GRAINS; main.clear(); other.clear(); },
    send,
    tap(id) {
      if (!game.board.placed.some(p => p.part.id === id && p.part.kind === 'button')) return send({ type: 'press', id });
      send({ type: 'hold', id, down: true });
      return send({ type: 'hold', id, down: false });
    },
    letGo() { for (const id of [...pressed.keys()]) send({ type: 'hold', id, down: false }); return game; },
    tick(passed, enough) {
      const wall = Math.min(passed, LONGEST), asked = paused ? 0 : wall * speed, due = passed > SLEPT ? asked : (asked * passed) / (wall || 1), waiting = !!gadget.trials && Object.keys(gadget.trials(game)).slice(0, MOST_TRIALS).some(name => !(name in game.found)), full = enough && (() => enough(waiting ? SHARE : 1));
      let left = asked, stopped = false;
      lived += wall;
      flow = [];
      for (let shot = SHOTS; left > 1e-12 && !stopped && !live.failed;) {
        const next = Math.min(...[...pressed.values()].filter(h => h.up).map(h => h.until - clock()), Infinity); // a finger that has gone already, on a button that hasn't come up yet
        if (next <= 1e-12) { for (const [id, h] of [...pressed]) if (h.up && h.until - clock() <= 1e-12) { pressed.delete(id); tell({ type: 'hold', id, down: false }); } continue; }
        const calm = gadget.air ? (breath + 1) * BREATH - clock() : Infinity; // until the air moves again
        if (calm <= 1e-9) { breath = Math.floor(clock() / BREATH + 1e-6); stir = gadget.air!(breath * BREATH); live.change(circuit(game.board, game.leads)); continue; }
        const { done, news } = run(Math.min(left, next, calm, left / shot), full);
        if (shot > 1) shot--;
        left -= done;
        flow.push(live.now);
        report(news);
        stopped = !!full?.();
      }
      if (!flow.length && !live.failed) flow.push(live.now); // paused: how things stand
      if (asked) {
        const ratio = Math.min(1, (asked - Math.max(0, left)) / due); // a slow page moves the mat less than the clock on the wall, and that counts too
        recent.push({ passed: wall, shots: flow });
        while (recent.length > 1 && recent.slice(1).reduce((sum, r) => sum + r.passed, 0) > RECENT) recent.shift();
        pace = ratio > 0.999 && pace > 0.98 ? 1 : pace + (ratio - pace) * 0.1;
        main.end(wall); other.end(wall);
      }
      think(enough && (() => enough(waiting ? LONGER : 1)));
      return game;
    },
    blue() {
      const { black, blue } = game.leads, reading = now(), { pulsing, mean } = other;
      return blue && black && reading && !game.tested && !game.through ? { ...inVolts(pulsing ? mean : reading.volts(blue, black), gadget.fine), average: pulsing } : null;
    },
    meter() {
      const { red, black } = game.leads, reading = now(), still = { ...meterShows({ ...game, reading }), average: false };
      if (game.tested) return still;
      const { through } = game;
      if (!reading || (!through && (!red || !black))) return still;
      const { pulsing, mean } = main;
      if (through) return { text: showMilliamps(Math.abs(pulsing ? mean : reading.amps(through.id))), unit: 'mA', average: pulsing };
      return pulsing ? { ...inVolts(mean, gadget.fine), average: true } : still;
    },
  };
}
/** How many seconds of the mat's time the paper shows at this speed. */
export const paperShows = (speed: number): number => WIDE * speed;
