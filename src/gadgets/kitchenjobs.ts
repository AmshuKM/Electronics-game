// What each thing in the kitchen has to do, as a trial on an imagined copy of its mat. As in the hallway, the answer says what happened as well as whether it works.
import type { Imagined, Trial } from '../bench/trial';
import { legsOf } from '../mat/board';
import { begin, HEARD, ids, kinds, SILENT, type Job } from './jobs';

const speeds = (mat: Imagined) => { const motors = ids(kinds(mat, 'motor')); return () => Math.max(0, ...motors.map(id => Math.abs(mat.speed(id)))); }; // of the fastest, in radians a second
/** Lets time pass, and gives the average of something over it. It goes by both ends of each step, since a motor's current is always rising while a pulse is on. */
function* average(t: ReturnType<typeof begin>, seconds: number, of: () => number): Generator<void, number> { let sum = 0, time = 0, was = of(); yield* t.wait(seconds, passed => { const now = of(); sum += (passed * (now + was)) / 2; was = now; time += passed; }); return time ? sum / time : 0; }

const RUNS = 100, STOPPED = 10; // radians a second: half as fast as a fan on its own battery, and hardly turning
const ROUNDS = 3;
export interface FanJob extends Job { runs: boolean; stops: boolean }
/** On and off three times. runs: it got going each time. stops: it had all but stopped three seconds after each time it was switched off, and before the first. */
export const fanJob: Trial = function* (mat) {
  for (const { part } of kinds(mat, 'switch')) if (part.kind === 'switch' && part.on) mat.press(part.id);
  const t = begin(mat), speed = speeds(mat), switches = ids(kinds(mat, 'switch')), press = () => { for (const id of switches) mat.press(id); };
  yield* t.wait(3);
  let runs = switches.length > 0, stops = speed() < STOPPED;
  for (let i = 0; i < ROUNDS && !t.gone; i++) {
    press(); yield* t.wait(1.5); runs &&= speed() >= RUNS;
    press(); yield* t.wait(3); stops &&= speed() < STOPPED;
  }
  return t.end(runs && stops, { runs, stops });
};

export const FLAT_OUT = 208.4; // radians a second: the mixer's motor with nothing holding it back but its transistor
export interface MixerJob extends Job { slow: number; fast: number } // radians a second, at the slower end of the dial and at the faster
export const mixerJob: Trial = function* (mat) {
  const t = begin(mat), speed = speeds(mat), dials = kinds(mat, 'trimmer'), ends: number[] = [];
  for (const end of [0, 1]) {
    for (const { part } of dials) mat.set(part.id, end * (part.kind === 'trimmer' ? part.most ?? 0 : 0));
    yield* t.wait(1.2); ends.push(yield* average(t, 0.3, speed));
  }
  const slow = Math.min(...ends), fast = Math.max(...ends);
  return t.end(dials.length > 0 && fast - slow >= FLAT_OUT / 2, { slow, fast });
};
export interface Takes { turns: number; mA: number } // turns a minute, and from the battery
/** What it takes as it's set now, once it has got going. */
export const takesJob: Trial = function* (mat) {
  const t = begin(mat), speed = speeds(mat), packs = ids(kinds(mat, 'pack'));
  yield* t.wait(3.5); // with a resistor in its way it takes a good while to get going
  let turns = 0;
  const amps = yield* average(t, 0.25, () => { turns = speed(); return packs.reduce((sum, id) => sum + Math.abs(mat.amps(id)), 0); });
  return { turns: (turns * 60) / (2 * Math.PI), mA: amps * 1000 } satisfies Takes;
};

/** The air in a fridge never holds still: this many degrees above or below what it is on the whole. */
export const wobble = (seconds: number): number => 0.25 * Math.sin((seconds * 2 * Math.PI) / 2.3) + 0.12 * Math.sin((seconds * 2 * Math.PI) / 0.7 + 1);
export const BY = 11; // degrees. Any warmer before it sounds, and the milk has had it
export const WARMEST = 20; // degrees, as far as the trial goes
const COLD = 4, SLOWLY = 0.06, QUICKLY = 0.5, LOOK = 0.05; // degrees, degrees a second while it matters and once it's too late, and seconds between changes to the air
export interface FridgeJob extends Job { cold: boolean; starts: number | null; times: number } // cold: it kept quiet while the fridge was cold. starts: how warm it was, on the whole, when it first sounded. times: how often it began
export const fridgeJob: Trial = function* (mat) {
  const t = begin(mat), sounders = ids(kinds(mat, 'sounder')), sensors = ids(kinds(mat, 'sensor')), loud = () => Math.max(0, ...sounders.map(id => Math.abs(mat.amps(id))));
  let past = 0, level = COLD, on = false, times = 0, starts: number | null = null;
  const air = () => { for (const id of sensors) mat.sense(id, level + wobble(past)); }, look = () => { const now = loud(); if (!on && now >= HEARD) { on = true; times++; starts ??= level; } else if (on && now <= SILENT) on = false; };
  air(); yield* t.wait(0.5);
  const cold = loud() <= SILENT;
  for (let i = 0; cold && level < WARMEST && !t.gone && times < 6; i++, level += LOOK * (level < BY + 2 ? SLOWLY : QUICKLY), past += LOOK) { air(); yield* t.wait(LOOK, look); if (i % 20 === 0) yield; } // each wait is too short to hand back control by itself
  return t.end(cold && on && times === 1 && starts !== null && starts <= BY, { cold, starts, times });
};

export const HEAVY = 2, NEAR = 0.05; // the gauge's volts for 5 kg, and how far off it may be
export interface ScaleJob extends Job { empty: number; half: number; full: number } // volts on the gauge, with nothing, 2.5 kg and 5 kg on the pan
export const scaleJob: Trial = function* (mat) {
  const t = begin(mat), beams = ids(kinds(mat, 'sensor')), gauge = kinds(mat, 'gauge')[0], reads: number[] = [];
  for (const kg of [0, 2.5, 5]) { for (const id of beams) mat.sense(id, kg); yield* t.wait(2); reads.push(gauge ? mat.volts(gauge.a, gauge.b) : 0); }
  const [empty, half, full] = reads as [number, number, number];
  return t.end(Math.abs(empty) <= NEAR && Math.abs(full - HEAVY) <= NEAR * HEAVY && Math.abs(half - HEAVY / 2) <= 0.2, { empty, half, full });
};

export const FULL_SPEED = 190.3; // radians a second: the cooker fan's motor with its transistor fully on
export const QUIET = 0.55, STRONG = 0.7, BETWEEN = 0.1, WATTS = 0.4; // shares of full speed, and what a transistor in warm air can shed
const HOB = [20, 35, 45, 50, 55, 65, 75, 80]; // degrees. A little step before each of the three that are measured, so that the motor has got there. A transistor that's half on is hottest near 55
export interface CookerJob extends Job { shares: [cold: number, warm: number, hot: number]; watts: number; at: number } // shares: of full speed, at 20, 50 and 80 degrees. watts: the most that any transistor took, and at: how warm the hob was then
export const cookerJob: Trial = function* (mat) {
  const t = begin(mat), speed = speeds(mat), sensors = ids(kinds(mat, 'sensor')), transistors = kinds(mat, 'transistor'), shares: number[] = [];
  const legs = transistors.map(legsOf), heat = transistors.map(() => 0), warms = (passed: number) => transistors.forEach((p, i) => { heat[i]! += passed * Math.abs(mat.volts(legs[i]![0]!, legs[i]![2]!) * mat.amps(p.part.id)); });
  let watts = 0, at = HOB[0]!;
  for (const level of HOB) {
    for (const id of sensors) mat.sense(id, level);
    yield* t.wait(level === HOB[0] ? 1.1 : 0.35);
    if (t.gone) break;
    heat.fill(0);
    let sum = 0, time = 0;
    yield* t.wait(0.15, passed => { warms(passed); sum += passed * speed(); time += passed; });
    const hottest = Math.max(0, ...heat) / (time || 1);
    if (hottest > watts) { watts = hottest; at = level; }
    if ([20, 50, 80].includes(level)) shares.push(time ? sum / time / FULL_SPEED : 0);
  }
  while (shares.length < 3) shares.push(0);
  const e = { shares: shares as CookerJob['shares'], watts, at }, { quiet, strong, follows, cool } = verdict(e);
  return t.end(quiet && strong && follows && cool, e);
};
/** Each of the four things that the note asks for. */
export const verdict = ({ shares: [cold, warm, hot], watts }: Pick<CookerJob, 'shares' | 'watts'>) => ({ quiet: cold <= QUIET, strong: hot >= STRONG, follows: warm >= cold + BETWEEN && warm <= hot - BETWEEN, cool: watts <= WATTS });
