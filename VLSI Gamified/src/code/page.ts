// A job at the Town Hall: some Verilog, the tests that it has to pass, and one function that changes it.
import type { Track } from '../clock/sims';
import type { ChipId, GameEvent } from '../game/game';
import { changed, finish, stepIn, tell, type Outcome, type Playing, type Step, type Tale, type TellAction } from '../game/story';
import { compile, isTrouble, type Beat, type Module, type Step as Clock, type Trouble } from './verilog';

export type PageAction = { type: 'code'; text: string } | { type: 'pick'; at: number } | { type: 'send' } | TellAction;
/** One test: what goes in, and what's the matter with what comes out, if anything is. */
export interface Exam { name: string; says: string; steps: Clock[]; fill?: 0 | 1; check(beats: Beat[]): { beat: number; says: string } | null }
export interface CodeJob extends Tale<Page> {
  bench: 'code';
  id: ChipId;
  district: 6;
  shows: string[]; // the signals on the chart and the mat, in order. The module has to have them all
  exams: Exam[];
  /** A word for how it goes wrong, where the story needs a finer one. */
  word?(r: Results): string | undefined;
}
export interface Results { made: Module | null; trouble: Trouble | null; runs: Beat[][]; faults: ({ beat: number; says: string } | null)[] }
export interface Page extends Playing<Page>, Results { chip: CodeJob; at: number; sent: number }

const LONGEST = 4000;
export const pageStep = (g: Page): Step<Page> => stepIn(g.chip, g);
export const fitsPage = (_: CodeJob, text: string) => text.length > 0 && text.length <= LONGEST;

function put(g: Omit<Page, 'rows' | 'word' | keyof Results>, drawing: string, event: GameEvent | null): Page {
  const { exams, shows, word, drawing: found } = g.chip, got = compile(drawing);
  let trouble = isTrouble(got) ? got : null;
  const made = isTrouble(got) ? null : got, missing = made && shows.find(n => !made.signals.some(s => s.name === n && s.is !== 'inside'));
  if (missing) trouble = { line: 1, says: `The module has to have "${missing}" going in or coming out.` };
  const runs = made && !trouble ? exams.map(e => made.run(e.steps, { fill: e.fill })) : [], faults = runs.map((r, i) => exams[i]!.check(r)), results: Results = { made, trouble, runs, faults };
  const rows = exams.map((e, i): Outcome => ({ name: e.name, want: 'pass', is: trouble ? "can't run" : faults[i] ? `fails, beat ${faults[i].beat + 1}` : 'pass', right: !trouble && !faults[i] }));
  return { ...g, drawing, ...results, rows, word: trouble ? 'typo' : faults.every(f => !f) ? 'works' : word?.(results) ?? (drawing === found ? 'found' : 'wrong'), event };
}
export const startPage = (chip: CodeJob): Page => put({ chip, drawing: chip.drawing, at: 0, sent: 0, past: [], did: new Set(), stepId: chip.steps[0]!.id, say: '', hint: 0, event: null }, chip.drawing, null);
export function resumePage(chip: CodeJob, saved: { drawing: string; did: string[]; step: string }): Page {
  const fresh = startPage(chip);
  if (!fitsPage(chip, saved.drawing) || ![...chip.steps, chip.early].some(s => s?.id === saved.step)) return fresh;
  return { ...put(fresh, saved.drawing, null), did: new Set(saved.did), stepId: saved.step };
}
export function playPage(was: Page, action: PageAction): Page {
  const g: Page = { ...was, say: '', event: null };
  switch (action.type) {
    case 'code': return action.text === g.drawing || !fitsPage(g.chip, action.text) ? was : changed(g, { ...put(g, action.text, null), sent: g.sent + 1 });
    case 'pick': return finish({ ...g, at: Math.max(0, Math.min(g.chip.exams.length - 1, action.at)), sent: g.sent + 1, event: 'press' });
    case 'send': return finish({ ...g, sent: g.sent + 1, event: 'press' });
    default: return tell(was, g, action, () => startPage(g.chip), (g, drawing, event) => ({ ...put(g, drawing, event), sent: g.sent + 1 }));
  }
}

/** The test that's picked, as a chart: one beat is one tick. */
export function tracksOf({ chip, runs, made, at }: Page): { tracks: Track[]; length: number } {
  const run = runs[at];
  if (!run || !made) return { tracks: [], length: 1 };
  const tracks = chip.shows.map((name): Track => {
    const wide = made.signals.find(s => s.name === name)!.wide, spans: Track['spans'] = [];
    run.forEach((beat, t) => {
      const v = beat[name] ?? null, look = v === null ? 'muddle' : wide > 1 ? 'value' : v ? 'high' : 'low', says = v === null ? '?' : wide > 1 ? String(v) : '', last = spans.at(-1);
      if (last?.look === look && last.says === says) last.to = t + 1; else spans.push({ from: t, to: t + 1, look, says });
    });
    return { name, spans };
  });
  return { tracks, length: run.length };
}
