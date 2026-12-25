// One game state and one function that changes it. No drawing, and nothing about any particular machine.
// The chip inside keeps running, so it's the one thing here that changes in place.
import { createChip, type Chip } from '../chip/chip';
import { compile, type Mistake, type Program } from '../chip/compile';

export type MachineId = 'lantern' | 'bell' | 'slipway' | 'foghorn' | 'mooring' | 'tide' | 'signal' | 'clock' | 'counter' | 'egg';
export type Action =
  | { type: 'run' } | { type: 'pause' } | { type: 'step' } | { type: 'load' } | { type: 'write'; sheet: string }
  | { type: 'button'; down: boolean } | { type: 'choose'; index: number } | { type: 'stuck' } | { type: 'again' };
export type GameEvent = 'press' | 'place' | 'probe' | 'lit' | 'wrong';

export type Text = string | ((g: Game) => string);
export const read = (text: Text, g: Game): string => (typeof text === 'function' ? text(g) : text);
export interface Choice {
  label: string; did?: string; reply?: string; again?: true;
  adds?: string; // C that this choice writes on the sheet, above main
  sheet?: string; // a whole program that it puts on the sheet instead
  leave?: true; // back to the lighthouse; the app handles it
}
export interface Step { id: string; title: Text; body: Text; hints: [Text, Text]; choices?: Choice[]; done(g: Game): boolean }
export interface Part {
  kind: 'lamp' | 'bell' | 'horn' | 'button' | 'board' | 'signal' | 'clock';
  name: string;
  pins: number[]; // from left to right, so the biggest bit of a number comes first
  chatters?: true; // a real switch, which bounces as it moves
}

/** A machine is a description: its parts, its program, how to tell whether it works, and its story. */
export interface Machine {
  id: MachineId;
  name: string; // as in "the door lantern"
  note: string; // from whoever lives here
  program: string;
  parts: Part[];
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
  /** For a design brief, where nothing is broken: which card fits a trial's word, and a list of what the program does so far. */
  brief?: { step(trial: string): string; checks(trial: string): { says: string; done: boolean }[] };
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
  running: boolean;
  held: boolean; // the button
  presses: number; // since the program was loaded
  trail: number[]; // lines run one at a time, since the button last moved or the chip was set running
  did: ReadonlySet<string>;
  stepId: string;
  say: string;
  hint: 0 | 1 | 2;
  event: GameEvent | null;
}

type Loaded = Pick<Game, 'loaded' | 'trial' | 'chip'> & { notes: Mistake[] };
const at = (m: Mistake) => `Line ${m.line}. ${m.says}`;

/** Puts a program onto a fresh chip. */
function put(machine: Machine, source: string): Loaded | { mistake: Mistake } {
  const got = compile(source);
  return 'mistake' in got ? got : { loaded: source, trial: machine.trial(got.program), chip: createChip(got.program), notes: got.program.notes };
}
function mustPut(machine: Machine, source: string): Loaded {
  const got = put(machine, source);
  if ('mistake' in got) throw new Error(`${machine.id}: ${at(got.mistake)}`);
  return got;
}

export function start(machine: Machine): Game {
  const { loaded, trial, chip } = mustPut(machine, machine.program);
  return {
    machine, sheet: loaded, loaded, trial, chip, mistake: null, running: false, held: false, presses: 0, trail: [],
    did: new Set(), stepId: machine.steps[0]!.id, say: '', hint: 0, event: null,
  };
}

/** Picks up a saved machine where it was left, with the chip paused at the top. A story that has changed since then starts from the beginning. */
export function resume(machine: Machine, saved: { sheet: string; loaded: string; did: string[]; step: string }): Game {
  const fresh = start(machine), got = put(machine, saved.loaded);
  if ('mistake' in got || ![...machine.steps, machine.early].some(s => s?.id === saved.step)) return fresh;
  return { ...fresh, sheet: saved.sheet, loaded: got.loaded, trial: got.trial, chip: got.chip, did: new Set(saved.did), stepId: saved.step };
}

export const stepOf = (g: Game): Step => g.machine.steps.find(s => s.id === g.stepId) ?? g.machine.early ?? g.machine.steps[0]!;
export const buttonOf = (m: Machine) => m.parts.find(p => p.kind === 'button');
export const outputsOf = (m: Machine) => m.parts.filter(p => p.kind !== 'button');
/** Whether the sheet says something the chip hasn't been given yet. */
export const isEdited = (g: Game) => g.sheet !== g.loaded;
export const isMended = (g: Game) => g.trial === 'works';

export function play(game: Game, action: Action): Game {
  const choice = action.type === 'choose' ? stepOf(game).choices?.[action.index] : undefined;
  if (action.type === 'again' || choice?.again) return start(game.machine);
  if (choice?.leave) return game;

  const g: Game = { ...game, say: '', event: null };
  switch (action.type) {
    case 'write': return { ...game, sheet: action.sheet, mistake: null, say: game.mistake ? '' : game.say, event: null };
    case 'run': return g.chip.stopped ? load(g, g.loaded) : finish({ ...g, running: true, trail: [], event: 'press' });
    case 'pause': return finish({ ...g, running: false, event: 'press' });
    case 'load': return load(g, g.sheet);
    case 'step': return finish(step(g));
    case 'button': {
      const button = buttonOf(g.machine);
      if (!button || action.down === g.held) return game;
      g.chip.hold(button.pins[0]!, action.down, button.chatters);
      return finish({ ...g, say: game.say, held: action.down, presses: g.presses + +action.down, trail: [], event: action.down ? 'press' : null });
    }
    case 'choose':
      if (!choice) return game;
      if (choice.adds) return write(g, choice.adds);
      if (choice.sheet) return { ...g, sheet: choice.sheet, mistake: null, say: "It's on your sheet. Read it through, then press Load.", event: 'place' };
      return finish(choice.did ? { ...g, did: new Set(g.did).add(choice.did) } : { ...g, say: choice.reply ?? '', event: 'wrong' });
    case 'stuck': {
      const hint = g.hint === 0 ? 1 : 2;
      return { ...g, hint, say: read(stepOf(g).hints[hint - 1]!, g) };
    }
  }
}

function load(g: Game, source: string): Game {
  const got = put(g.machine, source);
  if ('mistake' in got) return { ...g, mistake: got.mistake, say: at(got.mistake), event: 'wrong' };
  const { notes, ...onChip } = got, button = buttonOf(g.machine);
  if (g.held && button) got.chip.hold(button.pins[0]!, true);
  const next = finish({ ...g, ...onChip, mistake: null, running: true, presses: 0, trail: [], event: got.trial === 'works' && !isMended(g) ? 'lit' : 'place' });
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

const showValue = ({ type, value }: { type: string; value: number }) => (type === 'bool' ? String(value !== 0) : String(value));

/** Runs one line, and says what it changed. */
function step(g: Game): Game {
  const { chip } = g, paused: Game = { ...g, running: false };
  if (chip.stopped) return { ...paused, say: `${chip.stopped.says} Press Restart to begin again.` };
  const pins = outputsOf(g.machine).flatMap(p => p.pins), line = chip.line!, was = { levels: pins.map(chip.level), now: chip.now, lines: chip.lines, inside: chip.inside, memory: chip.memory() };
  chip.step();
  if (chip.lines === was.lines && chip.inside !== was.inside) { // no line has run: something else took over
    return { ...paused, say: `Pin ${buttonOf(g.machine)?.pins[0]} changed, so the chip left line ${line} and went into ${chip.inside}.`, event: 'probe' };
  }
  const stopped = chip.stopped as Chip['stopped'], turned = pins.filter((pin, i) => chip.level(pin) !== was.levels[i]);
  const box = chip.memory().find(m => { const before = was.memory.find(b => b.name === m.name); return !before || before.value !== m.value; });
  const waited = (chip.now - was.now) / 1000, decides = /\b(if|while|for)\b/.test(g.loaded.split('\n')[line - 1]!);
  const back = chip.inside !== was.inside && was.memory.find(b => { const m = chip.memory().find(m => m.name === b.name); return m && m.value !== b.value; }); // something it changed on its way out
  const say = stopped ? stopped.says
    : turned.length ? `Line ${line} turned ${turned.map(pin => `pin ${pin} ${chip.level(pin) ? 'on' : 'off'}`).join(' and ')}.`
    : waited > 0.1 ? `Line ${line} waited ${waited < 1 ? waited.toFixed(2) : Math.round(waited)} ms.`
    : back ? `Line ${line} put ${showValue(chip.memory().find(m => m.name === back.name)!)} in ${back.name}, and the chip went back to ${chip.inside}.`
    : chip.inside !== was.inside ? (was.inside === 'main' ? `Line ${line} went into ${chip.inside}.` : `Line ${line} finished ${was.inside}, and went back to ${chip.inside}.`)
    : box ? `Line ${line} put ${showValue(box)} in ${box.name}.`
    : decides ? `Line ${line} sent the chip to line ${chip.line}.`
    : `Line ${line} ran, and nothing changed.`;
  return { ...paused, trail: [...g.trail, line], say, event: 'probe' };
}

/** Time going by. Gives the same object back if the story hasn't moved. */
export function pass(g: Game, micros: number): Game {
  if (!g.running) return g;
  const { chip } = g;
  chip.run(micros);
  // the strip only looks back so far, so older changes can go
  const oldest = chip.now - g.machine.seconds * 1.2e6;
  if (chip.edges.length > 2000 && chip.edges[1000]!.at < oldest) chip.edges.splice(0, chip.edges.findIndex(e => e.at >= oldest) - 1);
  if (chip.stopped) return finish({ ...g, running: false, say: chip.stopped.says, event: chip.stopped.crashed ? 'wrong' : null });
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
