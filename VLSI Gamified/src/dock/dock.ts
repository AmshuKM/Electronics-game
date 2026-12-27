// A job at the Harbour: some of a chip's last checks, and one function that changes what they look at.
import type { ChipId, GameEvent } from '../game/game';
import { changed, finish, stepIn, tell, type Outcome, type Playing, type Step, type Tale, type TellAction } from '../game/story';
import { BLOCKS, clockIt, FAULTS, light, missed, place, SIDE } from './sims';

export type Check = 'order' | 'straps' | 'time' | 'tests';
export interface Plans { order?: number[]; straps?: boolean[]; beat?: number; pads?: number; tests?: boolean[] }
export type DockAction = { type: 'pick'; at: number } | { type: 'strap'; at: number } | { type: 'beat'; by: -1 | 1 } | { type: 'pads'; by: -1 | 1 } | { type: 'test'; at: number } | { type: 'show'; check: Check } | { type: 'send' } | TellAction;
export interface DockJob extends Tale<Dock> { bench: 'dock'; id: ChipId; district: 7; found?(g: Dock): boolean }
export interface Dock extends Playing<Dock>, Plans { chip: DockJob; at: number; show: Check; fails: Check[]; sent: number } // at: the place whose block is in hand, or -1. show: the check that's on the mat
export const LIMITS = { wire: 20, straps: 3, light: 0.92, beat: 16, tests: 4 }, MOST_PADS = 5;
const BEATS = [12, 18] as const, names: Record<Check, RegExp> = { order: /^o[0-5]{6}$/, straps: /^s[01]{10}$/, time: /^t1[2-8],[0-5]$/, tests: /^p[01]{8}$/ };
export const partsIn = (g: Plans): Check[] => (['order', 'straps', 'time', 'tests'] as const).filter(c => (c === 'time' ? g.beat : g[c]) !== undefined);
export const dockStep = (g: Dock): Step<Dock> => stepIn(g.chip, g);

function read(text: string): Plans | null {
  const all: Plans = {};
  for (const w of text.split(' ')) {
    if (names.order.test(w) && new Set(w.slice(1)).size === BLOCKS.length) all.order = [...w.slice(1)].map(Number);
    else if (names.straps.test(w)) all.straps = [...w.slice(1)].map(c => c === '1');
    else if (names.time.test(w)) [all.beat, all.pads] = w.slice(1).split(',').map(Number);
    else if (names.tests.test(w)) all.tests = [...w.slice(1)].map(c => c === '1');
    else return null;
  }
  return all;
}
const bits = (b: boolean[]) => b.map(Number).join('');
const write = (p: Plans) => [p.order && `o${p.order.join('')}`, p.straps && `s${bits(p.straps)}`, p.beat && `t${p.beat},${p.pads}`, p.tests && `p${bits(p.tests)}`].filter(Boolean).join(' ');
const partsOf = (text: string) => text.split(' ').map(w => w[0]).join('');
export const fitsDock = ({ drawing }: DockJob, text: string) => read(text) !== null && partsOf(text) === partsOf(drawing);
const count = (b: boolean[]) => b.filter(Boolean).length, percent = (n: number) => `${Math.floor(n * 100)}%`;
export const patternsOf = (tests: boolean[]) => tests.flatMap((on, i) => (on ? [i] : []));

function judge(p: Plans): { rows: Outcome[]; fails: Check[] } {
  const rows: Outcome[] = [], fails: Check[] = [], row = (check: Check, name: string, want: string, is: string, right: boolean) => { rows.push({ name, want, is, right }); if (!right && !fails.includes(check)) fails.push(check); };
  if (p.order) { const { wire, jams } = place(p.order); row('order', 'Length of wire', `up to ${LIMITS.wire}`, String(wire), wire <= LIMITS.wire); row('order', 'Jammed streets', 'none', String(jams || 'none'), !jams); }
  if (p.straps) { const least = Math.min(...light(p.straps)), n = count(p.straps); row('straps', 'The dimmest corner gets', `${LIMITS.light * 100}%`, percent(least), least >= LIMITS.light); row('straps', 'Wide straps', `up to ${LIMITS.straps}`, String(n), n <= LIMITS.straps); }
  if (p.beat) { for (const [i, t] of clockIt(p.beat, p.pads!).entries()) row('time', ['Hot and slow', 'As planned', 'Cold and fast'][i]!, 'right', t.inTime && t.holds ? 'right' : !t.inTime ? 'too late' : 'too early', t.inTime && t.holds); row('time', 'Ticks in a beat', `up to ${LIMITS.beat}`, String(p.beat), p.beat <= LIMITS.beat); }
  if (p.tests) { const left = missed(patternsOf(p.tests)).length, n = count(p.tests); row('tests', 'Broken chips let through', 'none', left ? `${left} kinds of ${FAULTS.length}` : 'none', !left); row('tests', 'Tests on each chip', `up to ${LIMITS.tests}`, String(n), n <= LIMITS.tests); }
  return { rows, fails };
}
function put(g: Omit<Dock, 'rows' | 'word' | 'fails'>, drawing: string, event: GameEvent | null): Dock {
  const plans = read(drawing)!, { rows, fails } = judge(plans);
  return { ...g, ...plans, drawing, rows, fails, word: fails[0] ?? 'works', at: -1, event };
}
export const startDock = (chip: DockJob): Dock => put({ chip, drawing: chip.drawing, at: -1, show: partsIn(read(chip.drawing)!)[0]!, sent: 0, past: [], did: new Set(), stepId: chip.steps[0]!.id, say: '', hint: 0, event: null }, chip.drawing, null);
export function resumeDock(chip: DockJob, saved: { drawing: string; did: string[]; step: string }): Dock {
  const fresh = startDock(chip);
  if (!fitsDock(chip, saved.drawing) || ![...chip.steps, chip.early].some(s => s?.id === saved.step)) return fresh;
  return { ...put(fresh, saved.drawing, null), did: new Set(saved.did), stepId: saved.step };
}
export function playDock(was: Dock, action: DockAction): Dock {
  const g: Dock = { ...was, say: '', event: null }, flip = (b: boolean[], at: number) => b.map((v, i) => (i === at ? !v : v));
  const change = (to: Plans, event: GameEvent = 'press') => { const text = write({ order: g.order, straps: g.straps, beat: g.beat, pads: g.pads, tests: g.tests, ...to }); return text === g.drawing || !fitsDock(g.chip, text) ? g : changed(g, { ...put(g, text, event), sent: g.sent + 1 }); };
  switch (action.type) {
    case 'pick': { // the first press takes a block, and the second changes it with another
      if (!g.order || !BLOCKS[action.at]) return g;
      if (g.at < 0) return finish({ ...g, at: action.at, event: 'lift' });
      return action.at === g.at ? { ...g, at: -1, event: 'place' } : change({ order: g.order.map((b, i) => (i === g.at ? g.order![action.at]! : i === action.at ? g.order![g.at]! : b)) }, 'place');
    }
    case 'strap': return g.straps && action.at < SIDE * 2 ? change({ straps: flip(g.straps, action.at) }, 'place') : g;
    case 'test': return g.tests && action.at < 8 ? change({ tests: flip(g.tests, action.at) }) : g;
    case 'beat': return g.beat && g.beat + action.by >= BEATS[0] && g.beat + action.by <= BEATS[1] ? change({ beat: g.beat + action.by }) : g;
    case 'pads': return g.beat && g.pads! + action.by >= 0 && g.pads! + action.by <= MOST_PADS ? change({ pads: g.pads! + action.by }) : g;
    case 'show': return partsIn(g).includes(action.check) ? { ...g, show: action.check, at: -1, event: 'press' } : g;
    case 'send': return finish({ ...g, sent: g.sent + 1, event: 'press' });
    default: return tell(was, g, action, () => startDock(g.chip), (g, drawing, event) => ({ ...put(g, drawing, event), sent: g.sent + 1 }));
  }
}
