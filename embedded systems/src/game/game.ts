// One game state and one function that changes it. No drawing, and nothing about any particular machine.
// The chip inside keeps running, so it's the one thing here that changes in place.
import { createChip, type Box, type Chip } from '../chip/chip';
import { compile, type Mistake, type Program } from '../chip/compile';
import type { World } from '../chip/world';

export type MachineId = 'lantern' | 'bell' | 'slipway' | 'foghorn' | 'mooring' | 'tide' | 'signal' | 'clock' | 'counter' | 'egg'
  | 'reading' | 'thermometer' | 'log' | 'wind' | 'station' | 'winch' | 'motor' | 'pump' | 'crane' | 'hoist'
  | 'radio' | 'chart' | 'link' | 'logbook' | 'buoys' | 'desk' | 'ships' | 'harbour' | 'beacon' | 'winter'
  | 'controller' | 'remote' | 'fog' | 'great' | 'own';
export type Action =
  | { type: 'run' } | { type: 'pause' } | { type: 'step' } | { type: 'load' } | { type: 'write'; sheet: string }
  | { type: 'button'; down: boolean } | { type: 'stop at'; line: number } | { type: 'choose'; index: number } | { type: 'stuck' } | { type: 'again' };
export type GameEvent = 'press' | 'place' | 'probe' | 'lit' | 'wrong';

export type Text = string | ((g: Game) => string);
export const read = (text: Text, g: Game): string => (typeof text === 'function' ? text(g) : text);
export interface Choice {
  label: string; did?: string; reply?: string; again?: true;
  adds?: string; // C that this choice writes on the sheet, above main
  sheet?: string; // a whole program that it puts on the sheet instead
  tries?: string; // a whole program that goes straight onto the chip, and leaves the sheet as it is
  leave?: true; // back to the lighthouse; the app handles it
  builds?: true; // opens the page about making it with a real board; the app handles that too
  /** Breaks a part on purpose, and mends it if it's pressed again. "chip" freezes the chip, "plug" takes its power away, and "storm" does that halfway through the next save. */
  breaks?: { part: string; says: string; mend: string };
}
export interface Step { id: string; title: Text; body: Text; hints: [Text, Text]; choices?: Choice[]; done(g: Game): boolean }
export interface Part {
  kind: 'lamp' | 'bell' | 'horn' | 'board' | 'signal' | 'clock' | 'needle' | 'printer' | 'winch' | 'motor' | 'pump' | 'crane' | 'hoist' | 'recorder' | 'screen' | Senses | Pressed;
  name: string;
  pins: number[]; // from left to right, so the biggest bit of a number comes first
  chatters?: true; // a real switch, which bounces as it moves
  verb?: string; // what pressing it is called from outside, if it isn't a button
  states?: [idle: string, held: string]; // what to call it when it's left alone, and when it's held
  scale?: { full: number; unit: string }; // what a needle says when it's hard over
  tells?(chip: Pick<Chip, 'level'>, world: World): [says: string, on: boolean]; // what it's doing, if that takes more than its pins to say
  graph?: { full: number; wants?: number; says: string; reads?(value: number): string }; // the strip draws where the thing it moves has been, and the line it should keep to
}
/** The parts that only tell the chip something, or only feed it: a switch that a machine pushes on, a radio, the sea, another buoy, ships going by, the daylight, a battery, and how hot something is. */
type Senses = 'switch' | 'radio' | 'swell' | 'buoy' | 'channel' | 'daylight' | 'battery' | 'heat';
/** The parts that can be held: a button, a rain bucket, a sensor that can be warmed, a wind sensor that can be blown on, a gauge that can be covered, a lens for the wind to lean on, somebody's remote control, and an eye that can be breathed on. */
type Pressed = 'button' | 'bucket' | 'probe' | 'vane' | 'gauge' | 'lens' | 'remote' | 'eye';

/** How a machine goes wrong again, later on: somebody has improved the program that mended it. */
export interface Back {
  after: MachineId; // it goes wrong once this one has been mended as well
  note: string; // from whoever lives here
  program: string;
  hints: [nudge: string, exact: string];
  was: string; // what the trouble was, and where the same idea is needed next
}

/** A machine is a description: its parts, its program, how to tell whether it works, and its story. */
export interface Machine {
  id: MachineId;
  name: string; // as in "the door lantern"
  note: string; // from whoever lives here
  program: string;
  parts: Part[];
  /** What's outside the chip, if there's more to it than a button. */
  world?(program?: Program): World; // the program, in case there's another chip out there that runs it too
  canStop?: true; // the program can be told to stop at a line
  through?: true; // its interrupts come too thick and fast to step into, so One line runs through them
  stack?: true; // the sheet shows how much of the stack each function is holding
  shows?: 'letters' | 'chart' | 'messages' | 'flash' | 'jobs'; // something else for the sheet to draw
  message?(bytes: number[]): string; // what to say about a message that was heard, if there's more to it than bytes
  sector?(bytes: Uint8Array): string; // what to say about a part of the flash, if there's more to it than bytes
  adds?: true; // its messages end with what the rest adds up to, so the drawing can say whether they do
  /** A drawing of what the program should do: its states, in the order that their numbers run, and what moves it from one to the next. */
  plan?: { variable: string; states: string[]; arrows: [from: number, to: number, when: string][] };
  seconds: number; // how much time the strip shows
  /** Tries a program on a chip of its own. "works", or a word for what it does instead. */
  trial(program: Program): string;
  /** What to say about each of those words. */
  instead(trial: string): string;
  whatIf: string[]; // the words that the prediction at the end leads to, so they aren't given away
  steps: Step[]; // must include "works", and "mend" if something is broken
  /** The page of the chip's manual that this machine needs: what each thing is called, and what it does. */
  manual?: { about: string; entries: [name: string, does: string][] };
  endsForGood?: true; // its button stops it, and nothing but a restart gets it going again
  early?: Step; // shown when it's mended before the fault was found
  back?: Back;
  /** For a design brief, where nothing is broken: which card fits a trial's word, and a list of what the program does so far. */
  /** `broken` is for one that has a list all the same, but isn't the learner's to design. */
  brief?: { broken?: true; step(trial: string): string; checks(trial: string): { says: string; done: boolean }[] };
  /** Things worth remembering about what the learner has just seen. "found" means they've seen the fault happen. */
  notice(g: Game): string[];
  /** Something to add when a program that works is loaded. */
  remark?(g: Game): string;
}

export interface Game {
  machine: Machine;
  sheet: string; // what's written
  loaded: string; // what the chip has
  mistake: Mistake | null;
  trial: string;
  chip: Chip;
  world: World;
  stops: ReadonlySet<number>; // lines to stop at. Another program has other lines, so loading one clears them
  running: boolean;
  held: boolean; // the button
  broken: string | null; // a part that's been broken on purpose. It stays broken when a program is loaded
  presses: number; // since the program was loaded
  trail: number[]; // lines run one at a time, since the button last moved or the chip was set running
  did: ReadonlySet<string>;
  stepId: string;
  say: string;
  hint: 0 | 1 | 2;
  event: GameEvent | null;
}

type Loaded = Pick<Game, 'loaded' | 'trial' | 'chip' | 'world'> & { notes: Mistake[] };
const at = (m: Mistake) => `Line ${m.line}. ${m.says}`;

/** Puts a program onto a fresh chip. */
function put(machine: Machine, source: string): Loaded | { mistake: Mistake } {
  const got = compile(source);
  if ('mistake' in got) return got;
  const world = machine.world?.(got.program) ?? {};
  return { loaded: source, trial: machine.trial(got.program), world, chip: createChip(got.program, world), notes: got.program.notes };
}
function mustPut(machine: Machine, source: string): Loaded {
  const got = put(machine, source);
  if ('mistake' in got) throw new Error(`${machine.id}: ${at(got.mistake)}`);
  return got;
}

export function start(machine: Machine): Game {
  const { loaded, trial, chip, world } = mustPut(machine, machine.program);
  return {
    machine, sheet: loaded, loaded, trial, chip, world, stops: new Set(), mistake: null, running: false, held: false, broken: null, presses: 0, trail: [],
    did: new Set(), stepId: machine.steps[0]!.id, say: '', hint: 0, event: null,
  };
}

/** Picks up a saved machine where it was left, with the chip paused at the top. A story that has changed since then starts from the beginning. */
export function resume(machine: Machine, saved: { sheet: string; loaded: string; did: string[]; step: string }): Game {
  const fresh = start(machine), got = put(machine, saved.loaded);
  if ('mistake' in got || ![...machine.steps, machine.early].some(s => s?.id === saved.step)) return fresh;
  return { ...fresh, sheet: saved.sheet, loaded: got.loaded, trial: got.trial, chip: got.chip, world: got.world, did: new Set(saved.did), stepId: saved.step };
}

export const stepOf = (g: Game): Step => g.machine.steps.find(s => s.id === g.stepId) ?? g.machine.early ?? g.machine.steps[0]!;
const PRESSED: Part['kind'][] = ['button', 'bucket', 'probe', 'vane', 'gauge', 'lens', 'remote', 'eye'];
const MOVERS: Part['kind'][] = ['winch', 'motor', 'pump', 'crane', 'hoist'];
export const canPress = ({ kind }: Part) => PRESSED.includes(kind);
/** The part that can be held, if there is one. */
export const buttonOf = (m: Machine) => m.parts.find(canPress);
const SENSES: Part['kind'][] = ['switch', 'radio', 'swell', 'buoy', 'channel', 'daylight', 'battery', 'heat'];
export const outputsOf = (m: Machine) => m.parts.filter(p => !canPress(p) && !SENSES.includes(p.kind));
/** Holds a part, or lets it go. Only a switch does that to a pin. The rest is up to the world outside. */
export function press({ kind, pins, chatters }: Part, chip: Chip, down: boolean) {
  if (kind === 'button' || kind === 'bucket') chip.hold(pins[0]!, down, chatters);
}
/** Whether it's the learner's to design, and not to mend. */
export const isDesign = ({ brief }: Machine) => !!brief && !brief.broken;
/** Whether the sheet says something the chip hasn't been given yet. */
export const isEdited = (g: Game) => g.sheet !== g.loaded;
/** Whether the chip is only trying something out, while the learner's program waits on the sheet. */
export const isTrying = (g: Game) => g.machine.steps.some(s => s.choices?.some(c => c.tries === g.loaded));
export const isMended = (g: Game) => g.trial === 'works';

export function play(game: Game, action: Action): Game {
  const choice = action.type === 'choose' ? stepOf(game).choices?.[action.index] : undefined;
  if (action.type === 'again' || choice?.again) return start(game.machine);
  if (choice?.leave || choice?.builds) return game;

  const g: Game = { ...game, say: '', event: null };
  switch (action.type) {
    case 'write': return { ...game, sheet: action.sheet, mistake: null, say: game.mistake ? '' : game.say, event: null };
    case 'run': g.chip.carryOn(); return g.chip.stopped && !g.chip.guarded && g.chip.powered ? load(g, g.loaded) : finish({ ...g, running: true, trail: [], event: 'press' });
    case 'pause': return finish({ ...g, running: false, event: 'press' });
    case 'load': return load(g, g.sheet);
    case 'step': return finish(step(g));
    case 'button': {
      const button = buttonOf(g.machine);
      if (!button || action.down === g.held || g.broken === 'button') return game;
      press(button, g.chip, action.down);
      return finish({ ...g, say: game.say, held: action.down, presses: g.presses + +action.down, trail: [], event: action.down ? 'press' : null });
    }
    case 'stop at': {
      if (isEdited(g)) return { ...g, say: "Load the sheet first. Its lines aren't on the chip yet." };
      const line = runsFrom(g.loaded, action.line), stops = new Set(g.stops);
      if (!line) return { ...g, say: `Nothing runs on line ${action.line}, or after it.` };
      if (!stops.delete(line)) stops.add(line);
      const says = stops.has(line) ? `It will stop when it gets to line ${line}.` : `It won't stop at line ${line} any more.`;
      return { ...g, stops, say: line === action.line ? says : `Nothing runs on line ${action.line}. ${says}` };
    }
    case 'choose':
      if (!choice) return game;
      if (choice.breaks) return finish(smash(g, choice.breaks));
      if (choice.adds) return write(g, choice.adds);
      if (choice.tries) return load(g, choice.tries);
      if (choice.sheet) return { ...g, sheet: choice.sheet, mistake: null, say: "It's on your sheet. Read it through, then press Load.", event: 'place' };
      if (choice.did === 'finish') g.world.broken = g.broken = null;
      return finish(choice.did ? { ...g, did: new Set(g.did).add(choice.did) } : { ...g, say: choice.reply ?? '', event: 'wrong' });
    case 'stuck': {
      const hint = g.hint === 0 ? 1 : 2;
      return { ...g, hint, say: read(stepOf(g).hints[hint - 1]!, g) };
    }
  }
}

/** Breaks a part, or mends it if it's broken already. Only one is ever broken at a time. */
function smash(g: Game, { part, says }: NonNullable<Choice['breaks']>): Game {
  if (part === 'chip' || part === 'storm') {
    if (part === 'chip') g.chip.freeze(); else g.chip.cut('erase');
    return { ...g, running: true, trail: [], say: says, event: 'wrong' };
  }
  const broken = g.broken === part ? null : part, button = buttonOf(g.machine), stuck = broken === 'button';
  g.world.broken = broken;
  if (part === 'plug') {
    if (broken) g.chip.cut(); else g.chip.power();
    return { ...g, broken, running: true, trail: [], say: broken ? says : BACK, event: broken ? 'wrong' : 'place' };
  }
  if (button && (stuck || g.broken === 'button')) press(button, g.chip, stuck);
  return { ...g, broken, held: stuck || (g.held && g.broken !== 'button'), say: broken ? says : 'Good as new.', event: broken ? 'wrong' : 'place' };
}

/** The first line from here on that the chip can stop at. Notes, blanks and brackets don't do anything. */
function runsFrom(source: string, line: number): number | undefined {
  const got = compile(source);
  return 'program' in got ? got.program.code.flatMap(o => (o.op === 'line' && o.n >= line ? [o.n] : [])).sort((a, b) => a - b)[0] : undefined;
}

function load(g: Game, source: string): Game {
  const got = put(g.machine, source);
  if ('mistake' in got) return { ...g, mistake: got.mistake, say: at(got.mistake), event: 'wrong' };
  const { notes, ...onChip } = got, button = buttonOf(g.machine);
  const broken = g.broken === 'plug' ? null : g.broken; // it has to be plugged in to be given a program
  got.world.broken = broken;
  if (g.held && button) press({ ...button, chatters: undefined }, got.chip, true);
  const next = finish({ ...g, ...onChip, broken, stops: source === g.loaded ? g.stops : new Set(), mistake: null, running: true, presses: 0, trail: [], event: got.trial === 'works' && !isMended(g) ? 'lit' : 'place' });
  // the card already says what a program does, until the machine has been mended
  const { steps } = g.machine, told = steps.findIndex(s => s.id === next.stepId) < steps.findIndex(s => s.id === 'works');
  const quiet = told || got.trial === 'works' || g.machine.whatIf.includes(got.trial);
  const says = [...notes.map(at), quiet ? '' : g.machine.instead(got.trial), got.trial === 'works' ? g.machine.remark?.(next) ?? '' : ''];
  return { ...next, say: says.filter(Boolean).join(' ') };
}

/** Puts some ready-made C on the sheet, above main, for the learner to use. */
function write(g: Game, adds: string): Game {
  const main = g.sheet.search(/^[ \t]*int\s+main\b/m);
  if (g.sheet.includes(adds)) return { ...g, say: "That's already on your sheet, above main." };
  if (main < 0) return { ...g, say: "There's no main on your sheet to put it above.", event: 'wrong' };
  return { ...g, sheet: `${g.sheet.slice(0, main)}${adds}\n\n${g.sheet.slice(main)}`, mistake: null, say: "It's on your sheet, above main. Read it through, then use it.", event: 'place' };
}

/** Whether a line gives a variable a new value, so that a change in it is that line's doing. */
const puts = (line: string, name: string) => new RegExp(`\\b${name}\\b(\\[.*?\\])?\\s*[-+*/|&^]?=[^=]`).test(line);
const inWords = (level: number) => (level === 0 ? 'off' : level === 1 ? 'on' : `on for ${Math.round(level * 100)}% of the time`);
const hex = (n: number) => `0x${n.toString(16).padStart(2, '0')}`;
/** What a line said, on the bus or to the printer. */
function spoke(line: number, chip: Chip, was: { times: number; messages: number }): string {
  if (chip.said.times > was.times) return `Line ${line} printed ${chip.said.text.trim() || 'an empty line'}`.replace(/[^.]$/, '$&.');
  const m = chip.messages.at(-1);
  if (!m || chip.messages.length === was.messages) return '';
  if (!m.answered) return `Line ${line} asked for ${hex(m.address)} on the bus, and nobody answered.`;
  return m.reads ? `Line ${line} read ${m.bytes.join(' and ')} from ${hex(m.address)}.` : `Line ${line} sent ${m.bytes.join(' and ')} to ${hex(m.address)}, and it answered.`;
}

/** Whether a line changes a variable at all. */
const alters = (line: string, name: string) => puts(line, name) || new RegExp(`\\b${name}\\b\\s*(\\+\\+|--)`).test(line);
/** The job that the first core is doing, if there are several. */
const doing = (chip: Chip) => chip.jobs().find(j => j.core === 0 && j.is === 'running')?.name;
const otherProgram = (chip: Chip) => chip.handed; // asked afresh each time, because a step can change it
/** Who's waiting for whom, when nobody can go on. */
const jam = (chip: Chip) => chip.jobs().flatMap(j => { const { name, owner } = j.on ? chip.holder(j.on) : { name: '', owner: null }; return owner ? [`${j.name} is waiting for ${name}, and ${owner} has it.`] : []; }).join(' ');

const BITTEN = "The watchdog ran out, and started the chip again from the top.", BACK = 'The power is back, and the program has started again from the top.';
/** Runs one line, and says what it changed. */
function step(g: Game): Game {
  const { chip } = g, paused: Game = { ...g, running: false };
  if (!chip.powered) {
    chip.step();
    return { ...paused, say: chip.powered ? BACK : `${chip.stopped!.says} Plug it back in.` };
  }
  if (chip.stopped && !chip.guarded) return { ...paused, say: `${chip.stopped.says} Press Restart to begin again.` };
  const now = otherProgram(chip);
  if (now) {
    chip.step();
    return { ...paused, say: `This program is over. The chip is running version ${now.version} now, until something makes it start again.` };
  }
  const pins = g.machine.parts.flatMap(p => (p.kind === 'gauge' ? p.pins.slice(0, 1) : !['printer', 'recorder', 'screen'].includes(p.kind) && outputsOf(g.machine).includes(p) ? p.pins : [])), line = chip.line!; // a gauge is asked on one pin, and answers on the other
  const was = { levels: pins.map(chip.level), now: chip.now, lines: chip.lines, inside: chip.inside, deep: chip.calls().length, memory: chip.memory(), times: chip.said.times, messages: chip.messages.length, restarts: chip.restarts, job: doing(chip), jobs: chip.jobs().length };
  chip.step(g.machine.through);
  g.world.tick?.(g.held, chip.now - was.now);
  if (chip.restarts > was.restarts) return { ...paused, trail: [], say: BITTEN, event: 'wrong' };
  if (!chip.powered) return { ...paused, trail: [], say: chip.stopped!.says, event: 'wrong' };
  const other = otherProgram(chip);
  if (other) return { ...paused, trail: [...g.trail, line], say: `Line ${line} handed the chip over to version ${other.version}. This program is over.`, event: 'probe' };
  const many = was.jobs > 1, job = doing(chip);
  if (many && !job && !chip.stopped && jam(chip)) return { ...paused, trail: [...g.trail, line], say: `Nobody can go on. ${jam(chip)}`, event: 'probe' };
  if (chip.lines === was.lines && chip.inside !== was.inside) { // no line has run: something else took over
    return { ...paused, say: `Pin ${buttonOf(g.machine)?.pins[0]} changed, so the chip left line ${line} and went into ${chip.inside}.`, event: 'probe' };
  }
  const stopped = chip.stopped as Chip['stopped'], turned = pins.filter((pin, i) => chip.level(pin) !== was.levels[i]);
  const text = g.loaded.split('\n')[line - 1]!, box = chip.memory().find(m => { if (many && !alters(text, m.name)) return false; const before = was.memory.find(b => b.name === m.name); return !before || before.shows !== m.shows; });
  const waited = (chip.now - was.now) / 1000, decides = /\b(if|while|for)\b/.test(text);
  const next = many && job && job !== was.job ? job : null; // somebody else has the chip now
  const back = chip.inside !== was.inside && was.memory.find(b => { const m = chip.memory().find(m => m.name === b.name); return m && m.shows !== b.shows; }), shows = (name: string) => (chip.memory().find(m => m.name === name) as Box).shows; // something it changed on its way out
  const words = stopped ? '' : spoke(line, chip, was);
  const say = stopped ? stopped.says
    : words ? words
    : next ? `Line ${line} ${turned.length ? `turned ${turned.map(pin => `pin ${pin} ${inWords(chip.level(pin))}`).join(' and ')}` : box ? `put ${box.shows} in ${box.name}` : 'ran'}, and then it was ${next}'s turn.`
    : chip.inside === was.inside && chip.calls().length > was.deep ? `Line ${line} went into ${chip.inside} again, before the last one had finished.`
    : turned.length ? `Line ${line} turned ${turned.map(pin => `pin ${pin} ${inWords(chip.level(pin))}`).join(' and ')}.`
    : waited > 0.1 ? `Line ${line} waited ${waited < 1 ? waited.toFixed(2) : Math.round(waited)} ms${box && puts(text, box.name) ? `, then put ${box.shows} in ${box.name}` : ''}.`
    : back ? `Line ${line} put ${shows(back.name)} in ${back.name}, and the chip went back to ${chip.inside}.`
    : chip.inside !== was.inside ? (was.inside === 'main' ? `Line ${line} went into ${chip.inside}.` : `Line ${line} finished ${was.inside}, and went back to ${chip.inside}.`)
    : box ? `Line ${line} put ${box.shows} in ${box.name}.`
    : decides ? `Line ${line} sent the chip to line ${chip.line}.`
    : `Line ${line} ran, and nothing changed.`;
  return { ...paused, trail: [...g.trail, line], say, event: 'probe' };
}

/** Time going by. Gives the same object back if the story hasn't moved. */
export function pass(g: Game, micros: number): Game {
  if (!g.running) return g;
  const { chip, world } = g, was = { stopped: chip.stopped, restarts: chip.restarts, powered: chip.powered };
  world.tick?.(g.held, micros);
  if (chip.run(micros, g.stops)) return finish({ ...g, running: false, trail: [], say: `It has stopped at line ${chip.line}, as you asked.`, event: 'press' });
  // the strip only looks back so far, so older changes can go
  const oldest = chip.now - g.machine.seconds * 1.2e6;
  if (chip.edges.length > 2000 && chip.edges[1000]!.at < oldest) chip.edges.splice(0, chip.edges.findIndex(e => e.at >= oldest) - 1);
  if (chip.restarts > was.restarts && g.say !== BITTEN) return finish({ ...g, trail: [], say: BITTEN, event: null });
  if (chip.powered && !was.powered) return finish({ ...g, trail: [], say: BACK, event: null });
  if (chip.stopped) {
    // a motor that was left on doesn't care that the chip has stopped, and a watchdog is there for just this
    const goesOn = chip.guarded || !chip.powered || g.machine.parts.some(p => MOVERS.includes(p.kind) && chip.level(p.pins[0]!) > 0);
    if (!goesOn || !was.stopped) return finish({ ...g, running: !!goesOn, say: chip.stopped.says, event: chip.stopped.crashed ? 'wrong' : null });
  }
  const next = finish(g);
  return next.did.size === g.did.size && next.stepId === g.stepId ? g : { ...next, event: null };
}

/** Moves the story on. */
function finish(g: Game): Game {
  const did = new Set(g.did);
  for (const fact of g.machine.notice(g)) did.add(fact);
  const next = { ...g, did: did.size === g.did.size ? g.did : did }, stepId = follow(next);
  return stepId === g.stepId ? next : { ...next, stepId, hint: 0 };
}

/**
 * Until the machine has been mended, the card follows the program on the chip, so it may step back.
 * From "works" onwards it only moves forwards.
 */
function follow(g: Game): string {
  const { steps, early, brief, program } = g.machine, works = steps.findIndex(s => s.id === 'works');
  let i = steps.findIndex(s => s.id === g.stepId);
  if (i < works) {
    if (isMended(g)) {
      if (early && !g.did.has('found') && !(g.stepId === early.id && early.done(g))) return early.id;
      i = works;
    } else if (brief) return brief.step(g.trial);
    else if (g.loaded !== program) return 'mend';
    else {
      i = 0;
      while (i < works - 1 && steps[i]!.done(g)) i++;
    }
  }
  while (i >= works && i < steps.length - 1 && steps[i]!.done(g)) i++;
  return steps[i]!.id;
}
