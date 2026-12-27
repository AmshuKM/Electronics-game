// A job at the Clock Tower: something with a clock in it, and one function that changes it.
import type { ChipId, GameEvent } from '../game/game';
import { changed, finish, stepIn, tell, type Outcome, type Playing, type Step, type Tale, type TellAction } from '../game/story';
import { HOLDERS, jointTrack, keep, pass, work, cross, type Door, type Holder, type Kept, type Passed, type Piece, type Track, type Worked } from './sims';

export type TurnAction = { type: 'pick'; at: number } | { type: 'flip' } | { type: 'add' } | { type: 'remove' } | { type: 'beat'; by: -1 | 1 } | { type: 'send' } | TellAction;

/** What kind of thing it is: a bit to keep, a row of doors, a line of work, or a signal from another clock. */
export type Works = { kind: 'keep' } | { kind: 'doors'; beats: number[] } | { kind: 'line'; beats: number[]; says(n: number, done: boolean): string } | { kind: 'cross' }; // beats: how many ticks there may be from one to the next
export interface ClockJob extends Tale<Turn> {
  bench: 'clock';
  id: ChipId;
  district: 5;
  works: Works;
  judge(r: Ran): { word: string; rows: Outcome[] };
}
/** What it's made of, and what came of running it. Only the one that fits the job is there. */
export interface Ran { pieces: string[]; beat: number; kept?: Kept; passed?: Passed; worked?: Worked }
export interface Turn extends Playing<Turn>, Ran {
  chip: ClockJob;
  at: number; // which piece is picked
  sent: number; // how many times it has been set going
}

const MANY = 5; // flip-flops added to a line, or in a row between two clocks
export const turnStep = (g: Turn): Step<Turn> => stepIn(g.chip, g);
export const piecesOf = (pieces: string[]): Piece[] => pieces.map(p => (p === 'f' ? 'f' : Number(p.slice(1))));

/** The pieces and the beat, from text such as "f g2 g4 f p8". */
function read(text: string): { pieces: string[]; beat: number } {
  const pieces = text.split(' '), beat = /^p\d{1,2}$/.test(pieces.at(-1)!) ? Number(pieces.pop()!.slice(1)) : 0;
  return { pieces, beat };
}
const write = (pieces: string[], beat: number) => [...pieces, ...(beat ? [`p${beat}`] : [])].join(' ');
/** Whether stored text could be this job's. */
export function fitsTurn({ works, drawing }: ClockJob, text: string): boolean {
  const { pieces, beat } = read(text), was = read(drawing).pieces, all = (ok: (p: string) => boolean) => pieces.every(ok);
  switch (works.kind) {
    case 'keep': return !beat && pieces.length === 1 && (HOLDERS as readonly string[]).includes(pieces[0]!);
    case 'cross': return !beat && pieces.length <= MANY && all(p => p === 'f');
    case 'doors': return works.beats.includes(beat) && pieces.length === was.length && all(p => p === 'h' || p === 'l');
    case 'line': return works.beats.includes(beat) && pieces[0] === 'f' && pieces.length > 1 && pieces.at(-1) === 'f' && pieces.length <= was.length + MANY && pieces.filter(p => p !== 'f').join() === was.filter(p => p !== 'f').join();
  }
}
function put(g: Omit<Turn, 'rows' | 'word' | keyof Ran>, drawing: string, at: number, event: GameEvent | null): Turn {
  const { works, judge } = g.chip, { pieces, beat } = read(drawing);
  const ran: Ran = { pieces, beat, kept: works.kind === 'keep' ? keep(pieces[0] as Holder) : undefined, passed: works.kind === 'doors' ? pass(pieces as Door[], beat) : undefined, worked: works.kind === 'line' ? work(piecesOf(pieces), beat) : undefined };
  return { ...g, drawing, ...ran, ...judge(ran), at: works.kind === 'keep' ? HOLDERS.indexOf(pieces[0] as Holder) : Math.max(0, Math.min(at, pieces.length - 1)), event };
}
export const startTurn = (chip: ClockJob): Turn => put({ chip, drawing: chip.drawing, at: 0, sent: 0, past: [], did: new Set(), stepId: chip.steps[0]!.id, say: '', hint: 0, event: null }, chip.drawing, 0, null);
export function resumeTurn(chip: ClockJob, saved: { drawing: string; did: string[]; step: string }): Turn {
  const fresh = startTurn(chip);
  if (!fitsTurn(chip, saved.drawing) || ![...chip.steps, chip.early].some(s => s?.id === saved.step)) return fresh;
  return { ...put(fresh, saved.drawing, 0, null), did: new Set(saved.did), stepId: saved.step };
}
/** Whether a piece can be taken out: a flip-flop, though never the ones that a line starts and ends with. */
export const canTake = ({ chip, pieces, at }: Turn) => pieces[at] === 'f' && (chip.works.kind === 'cross' ? pieces.length > 1 : at > 0 && at < pieces.length - 1);
export const canAdd = ({ chip, pieces, at }: Turn) => (chip.works.kind === 'cross' || (chip.works.kind === 'line' && at < pieces.length - 1));

export function playTurn(was: Turn, action: TurnAction): Turn {
  const g: Turn = { ...was, say: '', event: null }, { works } = g.chip, { pieces, beat, at } = g;
  /** Something else, set going at once so that it can be watched. */
  const change = (to: string, at: number, event: GameEvent) => (to === g.drawing ? { ...g, sent: g.sent + 1, event: 'press' as const } : changed(g, { ...put(g, to, at, event), sent: g.sent + 1 }));
  switch (action.type) {
    case 'pick': return works.kind === 'keep' ? (HOLDERS[action.at] ? change(HOLDERS[action.at]!, 0, 'place') : g) : finish({ ...g, at: Math.max(0, Math.min(pieces.length - 1, action.at)), event: 'press' });
    case 'send': return finish({ ...g, sent: g.sent + 1, event: 'press' });
    case 'flip': return works.kind === 'doors' ? change(write(pieces.map((p, i) => (i === at ? (p === 'h' ? 'l' : 'h') : p)), beat), at, 'press') : g;
    case 'add': {
      if (!canAdd(g)) return g;
      const next = write([...pieces.slice(0, at + 1), 'f', ...pieces.slice(at + 1)], beat);
      return fitsTurn(g.chip, next) ? change(next, at + 1, 'place') : { ...g, say: "That's as many flip-flops as there's room for.", event: 'wrong' };
    }
    case 'remove': return canTake(g) ? change(write(pieces.filter((_, i) => i !== at), beat), at - (works.kind === 'line' ? 1 : 0), 'lift') : g;
    case 'beat': {
      const next = 'beats' in works ? works.beats[works.beats.indexOf(beat) + action.by] : undefined;
      return next ? change(write(pieces, next), at, 'press') : g;
    }
    default: return tell(was, g, action, () => startTurn(g.chip), (g, drawing, event) => ({ ...put(g, drawing, g.at, event), sent: g.sent + 1 }));
  }
}

/** What the chart shows, for the piece that's picked. */
export function chartOf({ chip: { works }, kept, passed, worked, pieces, at }: Turn): { tracks: Track[]; length: number } {
  if (kept) return { tracks: kept.tracks, length: kept.tracks[0]!.spans.at(-1)!.to };
  if (passed) return { tracks: passed.tracks, length: passed.length };
  if (worked && works.kind === 'line') {
    const { joints, clock, length } = worked, end = joints.length - 1, on = (name: string, i: number) => jointTrack(name, joints[i]!, n => works.says(n, i === end));
    return { tracks: [clock, ...(at > 0 ? [on('Goes in', at - 1)] : []), on('Comes out', at), ...(at < end ? [on('At the end', end)] : [])], length };
  }
  const { tracks } = cross(pieces.length);
  return { tracks, length: tracks[0]!.spans.at(-1)!.to };
}
