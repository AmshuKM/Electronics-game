// A job at the Power House: a line of gates or a night at the market, and one function that changes it.
import type { ChipId, GameEvent } from '../game/game';
import { changed, finish, stepIn, tell, type Outcome, type Playing, type Step, type Tale, type TellAction } from '../game/story';
import { parse, time, write, type Line, type Part, type Timing, type Volts } from './line';
import { parseNight, spend, STALLS, writeNight, type Bill, type Night, type Way } from './market';

export type PlanAction =
  | { type: 'pick'; at: number } | { type: 'size'; by: -1 | 1 } | { type: 'add' } | { type: 'remove' } | { type: 'volts'; by: -1 | 1 } | { type: 'way'; way: Way } | { type: 'send' }
  | TellAction;

export interface PowerJob extends Tale<Plan> {
  bench: 'power';
  id: ChipId;
  district: 4;
  /** A line's load, the sizes its gates may have, and its limits. Or a whole night at the market. */
  works: { load: number; sizes: number[]; within: number; allowance?: number; first: number; pace: number } | 'market'; // first: the place that's picked to begin with. pace: ticks shown in a second
  judge(p: Sums): { word: string; rows: Outcome[] };
}
/** What there is to judge: one or the other. */
export interface Sums { line: Line | null; timing: Timing | null; night: Night | null; bill: Bill | null }
/** Something that can be picked: a gate, or a street corner with none. token is where it is, or would go, in the line. */
export type Place = { kind: 'gate'; token: number; size: number; stage: number; fixed: boolean } | { kind: 'corner'; token: number; number: number };
export interface Plan extends Playing<Plan>, Sums {
  chip: PowerJob;
  places: Place[]; // for a line
  at: number; // which place is picked, or which stall
  sent: number; // how many times it has been set going, so the mat knows when to begin again
}

const MANY = 16; // gates on one line
export const planStep = (g: Plan): Step<Plan> => stepIn(g.chip, g);
export const gatesIn = (g: Plan) => g.places.filter(p => p.kind === 'gate').length;

/** Whether stored text could be this job's. */
export function fitsPlan({ works, drawing }: PowerJob, text: string): boolean {
  if (works === 'market') return parseNight(text) !== null;
  const line = parse(text), was = parse(drawing)!, streets = (parts: Part[]) => parts.filter(p => p === 'street').length;
  return !!line && line.parts[0] === was.parts[0] && streets(line.parts) === streets(was.parts) && (line.volts === 4 || works.allowance !== undefined)
    && line.parts.length - streets(line.parts) <= MANY && line.parts.slice(1).every(p => p === 'street' || works.sizes.includes(p));
}

/** The gates, and the corners between two streets where one could go. */
function placesIn(parts: Part[]): Place[] {
  const places: Place[] = [];
  let stage = 0, streets = 0;
  parts.forEach((part, token) => {
    if (part !== 'street') { places.push({ kind: 'gate', token, size: part, stage, fixed: token === 0 }); stage++; return; }
    if (parts[token - 1] === 'street') places.push({ kind: 'corner', token, number: streets });
    streets++;
  });
  return places;
}
function put(g: Omit<Plan, 'rows' | 'word' | 'places' | keyof Sums>, drawing: string, at: number, event: GameEvent | null): Plan {
  const { works, judge } = g.chip;
  if (works === 'market') {
    const night = parseNight(drawing)!, sums = { line: null, timing: null, night, bill: spend(night) };
    return { ...g, drawing, ...sums, ...judge(sums), places: [], at: Math.min(at, STALLS.length - 1), event };
  }
  const line = parse(drawing)!, places = placesIn(line.parts), sums = { line, timing: time(line, works.load), night: null, bill: null };
  return { ...g, drawing, ...sums, ...judge(sums), places, at: Math.max(0, Math.min(at, places.length - 1)), event };
}

export function startPlan(chip: PowerJob): Plan {
  return put({ chip, drawing: chip.drawing, at: 0, sent: 0, past: [], did: new Set(), stepId: chip.steps[0]!.id, say: '', hint: 0, event: null }, chip.drawing, chip.works === 'market' ? 0 : chip.works.first, null);
}
export function resumePlan(chip: PowerJob, saved: { drawing: string; did: string[]; step: string }): Plan {
  const fresh = startPlan(chip);
  if (!fitsPlan(chip, saved.drawing) || ![...chip.steps, chip.early].some(s => s?.id === saved.step)) return fresh;
  return { ...put(fresh, saved.drawing, fresh.at, null), did: new Set(saved.did), stepId: saved.step };
}

export function playPlan(was: Plan, action: PlanAction): Plan {
  const g: Plan = { ...was, say: '', event: null }, { works } = g.chip, place = g.places[g.at], { line, night } = g;
  /** Another drawing, set going at once so that it can be watched. */
  const change = (to: string, at: number, event: GameEvent) => (to === g.drawing ? g : changed(g, { ...put(g, to, at, event), sent: g.sent + 1 }));
  const swap = (parts: Part[], at: number, event: GameEvent) => change(write({ ...line!, parts }), at, event);
  switch (action.type) {
    case 'pick': return finish({ ...g, at: Math.max(0, Math.min((night ? STALLS : g.places).length - 1, action.at)), event: 'press' });
    case 'send': return finish({ ...g, sent: g.sent + 1, event: 'press' });
    case 'size': {
      if (works === 'market' || place?.kind !== 'gate' || place.fixed) return g;
      const size = works.sizes[works.sizes.indexOf(place.size) + action.by];
      return size ? swap(line!.parts.map((p, i) => (i === place.token ? size : p)), g.at, 'press') : g;
    }
    case 'add': {
      if (works === 'market' || !place) return g;
      if (gatesIn(g) >= MANY) return { ...g, say: "That's as many gates as there's room for.", event: 'wrong' };
      const isGate = place.kind === 'gate', size = isGate && works.sizes.includes(place.size) ? place.size : works.sizes.includes(4) ? 4 : works.sizes[0]!; // one like it, to be changed from there
      const parts = [...line!.parts];
      parts.splice(place.token + +isGate, 0, size);
      return swap(parts, g.at + +isGate, 'place');
    }
    case 'remove': return place?.kind === 'gate' && !place.fixed ? swap(line!.parts.filter((_, i) => i !== place.token), g.at, 'lift') : g;
    case 'volts': {
      const from = (line ?? night)!.volts, volts = (from + action.by) as Volts;
      if (volts < 2 || volts > 4 || (works !== 'market' && works.allowance === undefined)) return g;
      return change(line ? write({ ...line, volts }) : writeNight({ ...night!, volts }), g.at, 'press');
    }
    case 'way': return night ? change(writeNight({ ...night, ways: night.ways.map((w, i) => (i === g.at ? action.way : w)) }), g.at, 'press') : g;
    default: return tell(was, g, action, () => startPlan(g.chip), (g, drawing, event) => ({ ...put(g, drawing, g.at, event), sent: g.sent + 1 }));
  }
}

export const VOLTS: Record<Volts, string> = { 4: 'full', 3: 'three quarters', 2: 'half' };
