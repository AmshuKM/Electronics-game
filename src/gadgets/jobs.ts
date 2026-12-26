// What each thing in the hallway has to do, as a trial on an imagined copy of its mat. The answer says what happened as well as whether it works, and every word about "always", "never" or "mended" comes from here.
import { broke, type Imagined, type Trial } from '../bench/trial';
import { FLOWING, type Part, type Placed } from '../mat/board';
import { DAY, DAY_LONG, luxAt } from '../mat/evening';
import type { Happening } from '../sim/live';
import { gaveOut } from './parts';

/** ends: what gave out on the way, as in "the LED has died". */
export interface Job { works: boolean; ends?: string; died?: 'overvolts' | 'overheated' } // died: what a transistor died of, if that's all that gave out
export const LIT = { led: 0.005, bulb: 0.05 }; // amps. Over this it's on, and under half of it it's off
export const HEARD = 0.015, SILENT = 0.005; // amps through a chime or a buzzer: half its volume, and too little to hear
const PRESS = 0.1; // seconds, for a short press

export const kinds = (mat: Imagined, ...all: Part['kind'][]): Placed[] => mat.board.placed.filter(p => all.includes(p.part.kind)), ids = (placed: Placed[]) => placed.map(p => p.part.id);
/** Begins with the battery on and everything empty, keeping note of whatever gives out. */
export function begin(mat: Imagined) {
  mat.battery(true);
  const whole = mat.board.placed, news: Happening[] = [];
  const on = {
    *wait(seconds: number, each?: (passed: number) => void) { news.push(...(yield* mat.wait(seconds, each))); },
    /** Lets time pass, and gives the most that any of these carried by the end of it, in amps. It's an average over the last fifth of a second, or one that flickers would depend on the instant. */
    *carries(seconds: number, which: Placed[]) {
      const TAIL = 0.2, sums = which.map(() => 0);
      yield* on.wait(seconds - TAIL);
      yield* on.wait(TAIL, passed => which.forEach((p, i) => { sums[i]! += passed * Math.abs(mat.amps(p.part.id)); }));
      return Math.max(0, ...sums) / TAIL;
    },
    /** Presses these for a moment. */
    *press(which: Placed[], each?: (passed: number) => void) { for (const id of ids(which)) mat.hold(id, true); yield* on.wait(PRESS, each); for (const id of ids(which)) mat.hold(id, false); },
    /** What a job comes to: it only works if nothing gave out while it did. */
    end<T extends object>(works: boolean, more: T): Job & T { const ends = gaveOut(whole, news), causes = new Set(news.filter(broke).map(h => h.what)), [cause] = causes; return { works: works && !ends, ...more, ...(ends && { ends }), ...(causes.size === 1 && (cause === 'overvolts' || cause === 'overheated') && { died: cause }) }; },
    get gone() { return news.some(broke); },
    noted(h: Happening) { news.push(h); },
  };
  return on;
}

const BRIGHT = 720, DARK = 0.139; // lux: 500 ohms and 200,000 on the light sensor
const ENOUGH = 0.015; // amps. What a night light's LED needs to be some use
/** A day, a night and another day. day and dark: the most that went through any light. */
export const nightJob: Trial = function* (mat) {
  const t = begin(mat), lights = kinds(mat, 'led', 'bulb'), eyes = ids(kinds(mat, 'sensor')), shows = function* (lux: number) { for (const id of eyes) mat.sense(id, lux); return yield* t.carries(2, lights); };
  const first = yield* shows(BRIGHT), dark = yield* shows(DARK), day = Math.max(first, yield* shows(BRIGHT));
  return t.end(day < FLOWING && dark >= ENOUGH, { day, dark });
};

/** One short press. lasts: seconds from letting go until it's down to half its volume. null: it was still going a minute later. */
export const ringJob: Trial = function* (mat) {
  const t = begin(mat), chimes = kinds(mat, 'sounder'), buttons = kinds(mat, 'button'), before = (yield* t.carries(1, chimes)) > SILENT, loud = () => Math.max(0, ...chimes.map(p => Math.abs(mat.amps(p.part.id)))) >= HEARD;
  if (!chimes.length || !buttons.length || before) return t.end(false, { before, lasts: 0 });
  yield* t.press(buttons);
  let past = 0, lasts: number | null = loud() ? null : 0;
  while (lasts === null && past < 60) yield* t.wait(1, passed => { past += passed; if (lasts === null && !loud()) lasts = past; });
  return t.end(lasts !== null && lasts >= 2, { before, lasts });
};

const SOON = 3, SHORTEST = 5, LONGEST = 60; // seconds that a light gets to come on in, and that it may stay on for
/** A press, and another once it has gone out. lasts: seconds from the press until it was out. null: it was still on after a minute. */
export const stairJob: Trial = function* (mat) {
  const t = begin(mat), lights = kinds(mat, 'led', 'bulb'), buttons = kinds(mat, 'button');
  const seen = lights.map(() => 0), look = (passed: number) => lights.forEach((p, i) => { seen[i]! += (Math.abs(mat.amps(p.part.id)) - seen[i]!) * (1 - Math.exp(-passed / 0.02)); }), level = () => Math.max(0, ...lights.map((p, i) => seen[i]! / LIT[p.part.kind as 'led']));
  /** Seconds from the press until it was out again, false if it never came on, or null if it was still on. */
  const press = function* (most: number): Generator<void, number | false | null> {
    let past = 0, came = false, out: number | null = null;
    const watch = (passed: number) => { look(passed); past += passed; if (level() > 1) came = true; else if (came && out === null && level() < 0.5) out = past; };
    yield* t.press(buttons, watch);
    while (!came && past < SOON) yield* t.wait(0.5, watch);
    while (came && out === null && past <= most) yield* t.wait(1, watch);
    return came ? out !== null && out <= most ? out : null : false;
  };
  yield* t.wait(0.5, look);
  if (!buttons.length || level() > 0.5) return t.end(false, { lit: false, lasts: null, again: false });
  const lasts = yield* press(LONGEST);
  if (!lasts || lasts < SHORTEST) return t.end(false, { lit: lasts !== false, lasts: lasts || null, again: false });
  yield* t.wait(1, look);
  const next = yield* press(SHORTEST), again = next === null; // still on after the least it should be
  return t.end(again, { lit: true, lasts, again });
};

/** The door opens and shuts, and then "quiet" is pressed. Each says whether it was sounding: before anything, with the door open, and once it's shut. quiet: whether that stopped it. */
export const alarmJob: Trial = function* (mat) {
  for (const { part } of kinds(mat, 'door')) if (part.kind === 'door' && part.open) mat.press(part.id);
  const t = begin(mat), sounders = kinds(mat, 'sounder'), doors = kinds(mat, 'door'), buttons = kinds(mat, 'button'), swing = () => { for (const id of ids(doors)) mat.press(id); };
  const before = (yield* t.carries(0.5, sounders)) > SILENT;
  swing(); const open = (yield* t.carries(0.5, sounders)) >= HEARD;
  swing(); const shut = (yield* t.carries(1, sounders)) >= HEARD;
  yield* t.press(buttons); const quiet = (yield* t.carries(0.5, sounders)) <= SILENT;
  return t.end(!before && open && shut && quiet, { before, open, shut, quiet });
};

/** A stretch of light, in seconds since the first afternoon began, and how light it was outside as it came on. to is null if it never went off. */
export interface Spell { from: number; to: number | null; lux: number }
export interface Evenings extends Job {
  spells: Spell[];
  nights: number; waits: number; lights: number; // how long a set of batteries lasts, and mAh a day while it's dark and while it's lit. All 0 if the trial didn't get to the end
  most: number; // the most any light got, where 1 is enough to count as on
  trouble?: { what: 'restarts' | 'blinks' | 'flips'; at: number }; // why the trial was stopped, and when
}
const DAYS = 2, FIRST = 1200; // days that count, and seconds of daylight before them that don't
/** Seconds between looks at the sky while it changes: often while a light might be deciding, since a real dusk doesn't go in steps. */
const every = (lux: number) => (lux < 400 && lux > 3 ? 4 : 15);
const RESTARTS = 5, SPELLS = 12, FLIPS = 500; // more of any of these in two days, and there's no need to see the rest
export const HOLDS = 2000; // mAh in a set of AA cells
const SEEN = 0.02; // seconds: no eye can see a light that's on for less, as one can be for a few millionths of a second when the power comes on

/** Two whole days and nights. */
export const eveningJob: Trial = function* (mat) {
  const t = begin(mat), lights = kinds(mat, 'led', 'bulb'), eyes = ids(kinds(mat, 'sensor')), packs = kinds(mat, 'pack').flatMap(({ part }) => (part.kind === 'pack' ? [part] : [])), spells: Spell[] = [];
  const level = () => Math.max(0, ...lights.map(p => Math.abs(mat.amps(p.part.id)) / LIT[p.part.kind as 'led'])), sky = (lux: number) => { for (const id of eyes) mat.sense(id, lux); };
  if (!packs.length || !lights.length) return t.end(false, { spells, nights: 0, waits: 0, lights: 0, most: 0 });
  let clock = -FIRST, on = false, most = 0, was = 0, waits = 0, burns = 0, starts = 0, flips = 0, calm = false, trouble: Evenings['trouble']; // waits and burns: amp seconds. calm: no chip has just flipped
  const draws = () => packs.reduce((sum, p) => sum + Math.abs(mat.amps(p.id)), 0);
  const look = (passed: number) => {
    const now = level(), all = draws(), used = (passed * (all + was)) / 2;
    clock += passed; most = Math.max(most, now); was = all;
    if (on) burns += used; else waits += used;
    if (!on && now > 1) { on = true; spells.push({ from: clock, to: null, lux: luxAt(Math.max(0, clock)) }); } else if (on && now < 0.5) { on = false; if (clock - spells.at(-1)!.from < SEEN) spells.pop(); else spells.at(-1)!.to = clock; }
  };
  const go = function* (seconds: number) {
    was = draws(); calm = true;
    for (const h of yield* mat.wait(seconds, look)) { if (h.what === 'started') starts++; else if (h.what === 'high') { flips++; calm = false; } else if (broke(h)) t.noted(h); }
    if (starts > RESTARTS) trouble = { what: 'restarts', at: clock }; else if (spells.length > SPELLS) trouble = { what: 'blinks', at: clock }; else if (flips > FLIPS) trouble = { what: 'flips', at: clock };
  };
  /** From one moment of a day to another. While the sky or a chip is changing it goes in short steps, so that trouble is found out soon. */
  const pass = function* (from: number, to: number, changes: boolean) {
    for (let at = from; at < to && !trouble && !t.gone;) { const step = Math.min(changes ? every(luxAt(at)) : calm ? 600 : 15, to - at); sky(luxAt(Math.max(0, at + step / 2))); yield* go(step); at += step; }
  };
  yield* pass(-FIRST, 0, false);
  if (!trouble && !t.gone) { spells.length = 0; most = waits = burns = starts = 0; on = level() > 1; if (on) spells.push({ from: 0, to: null, lux: luxAt(0) }); }
  for (let day = 0; day < DAYS; day++) for (let i = 1; i < DAY.length; i++) yield* pass(DAY[i - 1]![0], DAY[i]![0], DAY[i - 1]![1] !== DAY[i]![1]);
  if (trouble || t.gone) return t.end(false, { spells, nights: 0, waits: 0, lights: 0, most, ...(trouble && { trouble }) });
  const a_day = (ampSeconds: number) => ampSeconds / 3.6 / DAYS, e = { spells, nights: HOLDS / a_day(waits + burns), waits: a_day(waits), lights: a_day(burns), most }, { dusk, minutes, dark, winter } = verdict(e);
  return t.end(dusk && minutes && dark && winter, e);
};

export const DUSK = { most: 100, least: 10 }, MINUTES = { least: 4, most: 6 }, NIGHTS = 150; // lux, minutes, and nights
/** Each evening's own light: the first to come on before the next dawn. */
export const evenings = ({ spells }: Pick<Evenings, 'spells'>): (Spell | undefined)[] => Array.from({ length: DAYS }, (_, day) => spells.find(s => s.from >= day * DAY_LONG && s.from < day * DAY_LONG + DAY[4]![0]));
/** Whether one of those was still on when the dawn after it began. */
export const intoDawn = (s: Spell): boolean => s.to === null || s.to > Math.floor(s.from / DAY_LONG) * DAY_LONG + DAY[4]![0];
export const minutesOf = (s: Spell): number => (s.to === null ? Infinity : (s.to - s.from) / 60);
/** Each of the four things that the note asks for. */
export function verdict(e: Pick<Evenings, 'spells' | 'nights'>): { dusk: boolean; minutes: boolean; dark: boolean; winter: boolean } {
  const each = evenings(e), both = (fits: (s: Spell) => boolean) => each.every(s => s && fits(s));
  return { dusk: both(s => s.lux <= DUSK.most && s.lux >= DUSK.least), minutes: both(s => minutesOf(s) >= MINUTES.least && minutesOf(s) <= MINUTES.most), dark: both(s => !intoDawn(s)) && e.spells.length === DAYS, winter: e.nights >= NIGHTS };
}
