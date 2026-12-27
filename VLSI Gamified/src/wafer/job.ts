// A job at the Foundry: a recipe to put right, and one function that changes it. The other kind of chip is in game.ts.
import type { ChipId, GameEvent } from '../game/game';
import { follow, isMended, say, stepIn, type Choice, type Step, type Story, type Told } from '../game/story';
import { expect, make, MOST, type Wafer } from './pack';
import { bare, describe, parse, run, same, STEPS, timesOf, write, type Card, type Do, type Masks, type Slice } from './wafer';

export type RunAction =
  | { type: 'show'; at: number } | { type: 'add'; does: Do } | { type: 'shift'; by: -1 | 1 } | { type: 'take' } | { type: 'time'; by: -1 | 1 }
  | { type: 'land' } | { type: 'cut'; by: -1 | 1 } | { type: 'wafer' } | { type: 'tap'; x: number }
  | { type: 'undo' } | { type: 'choose'; index: number } | { type: 'stuck' } | { type: 'again' };

/** One line of the table: what was tried, what should have come of it, and what did. */
export interface Outcome { name: string; want: string; is: string; right: boolean | null } // null: neither, only worth knowing
export interface Verdict { word: string; rows: Outcome[] }

export interface Job extends Story<Run> {
  bench: 'wafer';
  id: ChipId;
  district: 3;
  name: string;
  note: string;
  drawing: string; // the recipe
  /** A slice, or a whole wafer from above that only gets cut up. */
  wafer: { wide: number; arrives: string; masks: Masks; slips?: Do; shelf: Do[] } | 'whole';
  judge(finished: Slice[], cards: Card[], cut: number): Verdict; // finished: once for each place that the mask may land
  heads: [tried: string, want: string, is: string];
  instead(word: string): string;
  whatIf: string[];
  notice(g: Run): string[];
}
export interface Run extends Told {
  chip: Job;
  cards: Card[];
  at: number; // which card is picked, counting the wafer that arrived as 0
  slices: Slice[]; // the wafer as it arrived, then after every card
  idle: boolean[]; // the cards that did nothing
  landed: number; // where the mask is shown landing
  rows: Outcome[];
  cut: number; seen: number; wafer: Wafer | null; // for a whole one: pieces a side, and which wafer is on show
  tapped: number | null;
  past: string[];
  say: string;
  hint: 0 | 1 | 2;
  event: GameEvent | null;
}

/** How many columns to one side a mask may land. */
export const LANDS = [-2, 0, 2], TRUE = 1;
const LONGEST_PAST = 60;
export const isWhole = (g: Pick<Run, 'chip'>) => g.chip.wafer === 'whole';
export const runStep = (g: Run): Step<Run> => stepIn(g.chip, g);
export const picked = (g: Run): Card | undefined => g.cards[g.at - 1];

const cutIn = (text: string) => (/^cut:[1-9]$/.test(text) && Number(text[4]) <= MOST ? Number(text[4]) : null);
/** Whether a stored recipe could be this job's. */
export function fitsJob({ wafer, drawing }: Job, text: string): boolean {
  if (wafer === 'whole') return cutIn(text) !== null;
  const known = new Set([...parse(drawing)!.map(c => c.does), ...wafer.shelf]);
  return parse(text)?.every(c => known.has(c.does)) ?? false;
}

const firsts = new Map<Job, Slice>();
/** The wafer as it comes to this job, which may have been worked on already. */
function arrives(job: Job): Slice {
  if (job.wafer === 'whole') return [];
  if (!firsts.has(job)) firsts.set(job, run(bare(job.wafer.wide), parse(job.wafer.arrives)!, job.wafer.masks).at(-1)!);
  return firsts.get(job)!;
}
type Made = Pick<Run, 'drawing' | 'cards' | 'slices' | 'idle' | 'rows' | 'word' | 'cut' | 'wafer' | 'tapped'>;
function process(job: Job, drawing: string, landed: number, seen: number): Made {
  if (job.wafer === 'whole') {
    const cut = cutIn(drawing)!, cards: Card[] = [];
    return { drawing, cards: [], slices: [], idle: [], cut, wafer: make(cut, seen), tapped: null, ...job.judge([], cards, cut) };
  }
  const { masks, slips } = job.wafer, cards = parse(drawing)!, tries = LANDS.map(by => run(arrives(job), cards, masks, slips && { does: slips, by })), slices = tries[landed]!;
  return { drawing, cards, slices, idle: cards.map((_, i) => same(slices[i]!, slices[i + 1]!)), cut: 0, wafer: null, tapped: null, ...job.judge(slips ? tries.map(t => t.at(-1)!) : [tries[TRUE]!.at(-1)!], cards, 0) };
}

export function startRun(chip: Job): Run {
  const made = process(chip, chip.drawing, TRUE, 1);
  return { chip, ...made, at: made.cards.length, landed: TRUE, seen: 1, past: [], did: new Set(), stepId: chip.steps[0]!.id, say: '', hint: 0, event: null };
}
export function resumeRun(chip: Job, saved: { drawing: string; did: string[]; step: string }): Run {
  const fresh = startRun(chip);
  if (!fitsJob(chip, saved.drawing) || ![...chip.steps, chip.early].some(s => s?.id === saved.step)) return fresh;
  const made = process(chip, saved.drawing, TRUE, 1);
  return { ...fresh, ...made, at: made.cards.length, did: new Set(saved.did), stepId: saved.step };
}

export function playRun(run: Run, action: RunAction): Run {
  const choice: Choice | undefined = action.type === 'choose' ? runStep(run).choices?.[action.index] : undefined;
  if (action.type === 'again' || choice?.again) return startRun(run.chip);
  if (choice?.leave) return run;
  const g: Run = { ...run, say: '', event: null, tapped: null }, { cards, at } = g;
  switch (action.type) {
    case 'show': return finish({ ...g, at: Math.max(0, Math.min(cards.length, action.at)), event: 'press' });
    case 'tap': {
      const column = g.slices[at]?.[action.x];
      return column ? finish({ ...g, tapped: action.x, say: describe(column), event: 'probe' }) : g;
    }
    case 'add': {
      const text = write([...cards.slice(0, at), { does: action.does, time: 2 }, ...cards.slice(at)]);
      return parse(text) ? change(g, text, at + 1, 'place') : { ...g, say: "That's as long as a recipe can be here.", event: 'wrong' };
    }
    case 'take': return at ? change(g, write(cards.filter((_, i) => i !== at - 1)), Math.min(at, cards.length - 1), 'lift') : g;
    case 'shift': {
      const to = at + action.by;
      if (!at || to < 1 || to > cards.length) return g;
      const next = [...cards], [card] = next.splice(at - 1, 1);
      next.splice(to - 1, 0, card!);
      return change(g, write(next), to, 'place');
    }
    case 'time': {
      const card = picked(g), time = (card?.time ?? 0) + action.by;
      return card && time >= 1 && time <= timesOf(card.does) ? change(g, write(cards.map((c, i) => (i === at - 1 ? { ...c, time } : c))), at, 'press') : g;
    }
    case 'cut': return cutIn(`cut:${g.cut + action.by}`) ? change(g, `cut:${g.cut + action.by}`, 0, 'press') : g;
    case 'land': {
      const landed = (g.landed + 1) % LANDS.length;
      return finish({ ...g, ...process(g.chip, g.drawing, landed, g.seen), landed, event: 'press' });
    }
    case 'wafer': return finish({ ...g, seen: g.seen + 1, wafer: make(g.cut, g.seen + 1), event: 'place' });
    case 'undo': {
      const last = g.past.at(-1);
      return last === undefined ? { ...g, say: "There's nothing to undo." } : change({ ...g, past: g.past.slice(0, -1) }, last, null, 'lift', false);
    }
    case 'choose':
      if (!choice) return run;
      if (choice.draws) return change(g, choice.draws, null, 'place');
      return finish(choice.did ? { ...g, did: new Set(g.did).add(choice.did) } : { ...g, say: choice.reply ?? '', event: 'wrong' });
    case 'stuck': {
      const hint = g.hint === 0 ? 1 : 2;
      return { ...g, hint, say: say(runStep(g).hints[hint - 1]!, g) };
    }
  }
}

/** Runs another recipe, and says so if that has broken something the story is done with. With no card to pick, it shows the finished wafer. */
function change(g: Run, drawing: string, at: number | null, event: GameEvent, remember = true): Run {
  const made = process(g.chip, drawing, g.landed, g.seen), past = remember ? [...g.past, g.drawing].slice(-LONGEST_PAST) : g.past;
  const next = finish({ ...g, ...made, at: at ?? made.cards.length, past, event }), { steps, brief, whatIf } = g.chip;
  const isPast = steps.findIndex(s => s.id === next.stepId) >= steps.findIndex(s => s.id === 'works');
  if (isMended(next) && !isMended(g)) next.event = 'lit';
  return { ...next, say: isPast && !brief && !isMended(next) && !whatIf.includes(next.word) ? g.chip.instead(next.word) : '' };
}
function finish(g: Run): Run {
  const did = new Set(g.did);
  for (const fact of g.chip.notice(g)) did.add(fact);
  const next = { ...g, did: did.size === g.did.size ? g.did : did }, stepId = follow(g.chip, next);
  return stepId === g.stepId ? next : { ...next, stepId, hint: 0 };
}

const averages = new Map<number, ReturnType<typeof expect>>();
/** What cutting it this small comes to, over many wafers. Worked out once. */
export function average(cut: number) {
  if (!averages.has(cut)) averages.set(cut, expect(cut));
  return averages.get(cut)!;
}
/** What a card is called, with its time if it isn't the usual one. */
export const labelOf = ({ does, time }: Card) => `${STEPS[does].name}${timesOf(does) && time !== 2 ? (time === 1 ? ', short' : ', long') : ''}`;
