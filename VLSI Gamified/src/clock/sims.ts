// Four things that a clock does: keeps a bit, works a row of doors, drives a line of work, and meets another clock. Nothing here knows about lessons.
// Time is in ticks. Each of these hands back a chart, which is what happened, from the first tick to the last.

export type Look = 'high' | 'low' | 'value' | 'muddle'; // muddle: nobody could say what it is
export interface Span { from: number; to: number; look: Look; says: string }
export interface Track { name: string; spans: Span[] }
export const spanAt = (track: Track, t: number): Span => track.spans.find(s => t >= s.from && t < s.to) ?? track.spans.at(-1)!;

/** Turns what something is at every tick into spans. */
function track(name: string, length: number, at: (t: number) => { look: Look; says: string }): Track {
  const spans: Span[] = [];
  for (let t = 0; t < length; t++) {
    const { look, says } = at(t), last = spans.at(-1);
    if (last?.look === look && last.says === says) last.to = t + 1; else spans.push({ from: t, to: t + 1, look, says });
  }
  return { name, spans };
}
const high = (is: boolean, says = '') => ({ look: is ? 'high' as const : 'low' as const, says });

// ---- keeping one bit

/** What holds the bit once the door on it has shut: nothing, somebody who writes it back now and then, or a loop that's smaller or bigger than whatever writes to it. */
export const HOLDERS = ['none', 'again', 'small', 'big'] as const;
export type Holder = (typeof HOLDERS)[number];
export const KEPT = 60; // ticks
const WRITES = [{ at: 4, bit: 1 }, { at: 24, bit: 0 }, { at: 44, bit: 1 }], OPEN = 4, FADES = 8, AGAIN = 5; // a charge is past telling after this many ticks, and is written back this often
export interface Kept { tracks: Track[]; reads: { should: number; is: number | null }[]; level(t: number): number }
export function keep(holder: Holder): Kept {
  const writeAt = (t: number) => WRITES.find(w => t >= w.at && t < w.at + OPEN), lastWrite = (t: number) => WRITES.filter(w => w.at <= t).at(-1);
  /** How full the wire is, from 0 to 1. Halfway is where nobody can tell. */
  function level(t: number): number {
    const w = lastWrite(t);
    if (holder === 'big' || !w) return 0.04; // the loop was holding a 0 to begin with, and nothing has changed its mind
    if (t < w.at + OPEN || holder === 'small') return w.bit ? 1 : 0.04;
    const shut = t - w.at - OPEN, gone = holder === 'again' ? shut % AGAIN : shut;
    return w.bit ? 0.5 ** (gone / FADES) : 0.04 + 0.46 * (1 - 0.5 ** (gone / (FADES / 3))); // a 0 fills up from what leaks in
  }
  const bitAt = (t: number) => { const l = level(t); return l > 0.52 ? 1 : l < 0.42 ? 0 : null; };
  const reads = [22, 42, KEPT - 1].map(t => ({ should: lastWrite(t)!.bit, is: bitAt(t) }));
  return {
    reads, level,
    tracks: [
      track('Door', KEPT, t => high(!!writeAt(t), writeAt(t) ? 'open' : '')), track('Handed in', KEPT, t => { const w = writeAt(t); return w ? { look: 'value', says: String(w.bit) } : { look: 'low', says: '' }; }),
      track('Kept', KEPT, t => { const bit = bitAt(t); return bit === null ? { look: 'muddle', says: '?' } : { look: 'value', says: String(bit) }; }),
    ],
  };
}

// ---- a row of doors

export type Door = 'h' | 'l'; // open while the clock is high, or while it's low
export const STRIDE = 2, PUSHES = 5; // ticks to walk through a door, and how many pushes are watched
export interface Walk { steps: { at: number; to: number }[] } // when somebody sets off, and through which door
export interface Passed { tracks: Track[]; walks: Walk[]; perPush: number[]; length: number }
export const isHigh = (t: number, period: number) => ((t % period) + period) % period < period / 2;
export const isOpenAt = (door: Door, t: number, period: number) => isHigh(t, period) === (door === 'h');

/** A queue in front of some doors. Somebody goes through when the door is open and the place behind it is free. */
export function pass(doors: Door[], period: number): Passed {
  const length = PUSHES * period, places: (number | null)[] = doors.map(() => null), walks: Walk[] = [], busy = doors.map(() => 0), out: number[] = []; // places[i] is behind door i, and the last is the street
  for (let t = 0; t < length; t++) for (let i = doors.length - 1; i >= 0; i--) {
    if (busy[i]! > t || !isOpenAt(doors[i]!, t, period) || !isOpenAt(doors[i]!, t + STRIDE - 1, period)) continue;
    const isLast = i === doors.length - 1;
    if (!isLast && places[i] !== null) continue;
    const who = i ? places[i - 1]! : walks.push({ steps: [] }) - 1;
    if (who === null) continue;
    if (i) places[i - 1] = null;
    if (!isLast) places[i] = who;
    walks[who]!.steps.push({ at: t, to: i });
    busy[i] = t + STRIDE;
    if (i + 1 < doors.length) busy[i + 1] = Math.max(busy[i + 1]!, t + STRIDE); // still walking in
    if (isLast) out.push(t);
  }
  const perPush = Array.from({ length: PUSHES }, (_, n) => out.filter(t => Math.floor(t / period) === n).length);
  return { walks, perPush, length, tracks: [track('Clock', length, t => high(isHigh(t, period))), ...doors.map((d, i) => track(`Door ${i + 1}`, length, t => high(isOpenAt(d, t, period), isOpenAt(d, t, period) ? 'open' : ''))), track('Out', length, t => { const n = out.findIndex(o => t >= o && t < o + STRIDE); return n < 0 ? { look: 'low', says: '' } : { look: 'value', says: String(n + 1) }; })] };
}

// ---- a line of work, between flip-flops

export type Piece = 'f' | number; // a flip-flop, or something that takes this many ticks to work out
export const SETUP = 1, AFTER = 1, SHOWN = 7; // a flip-flop needs its input to have settled for this long, and shows it this long after the beat. And how many beats are on the chart
/** The least time between two beats that every stretch of this line could keep up with. */
export function needs(pieces: Piece[]): number {
  let most = 0, sum = 0;
  for (const p of pieces.slice(1)) if (p === 'f') { most = Math.max(most, sum); sum = 0; } else sum += p;
  return most + SETUP + AFTER;
}
export const beatsOf = (pieces: Piece[]) => pieces.filter(p => p === 'f').length - 1;
export interface Worked { joints: (number | null)[][]; answers: (number | null)[]; right: boolean; length: number; clock: Track }
/** Sends one thing after another down the line, one for each beat, and sees what comes out at the end. It has to start and finish with a flip-flop. */
export function work(pieces: Piece[], period: number): Worked {
  const warm = beatsOf(pieces) + 3, beats = warm + SHOWN, length = beats * period, joints: (number | null)[][] = []; // joints[i] is what's after piece i, at every tick
  let into: (number | null)[] = Array.from({ length }, (_, t) => Math.floor((t - AFTER) / period)); // a new one just after each beat
  for (const piece of pieces) {
    const before = into;
    if (piece === 'f') {
      const caught = Array.from({ length: beats }, (_, n) => { const at = n * period; return at < SETUP ? null : before[at - SETUP] === before[at - 1] && before[at] === before[at - 1] ? before[at - 1]! : null; });
      into = before.map((_, t) => (t < AFTER ? null : caught[Math.floor((t - AFTER) / period)]!));
    } else into = before.map((_, t) => { // it's a muddle until everything that went in has stopped changing
      for (let back = 0; back <= piece; back++) if (t - back < 0 || before[t - back] !== before[t]) return null;
      return before[t]!;
    });
    joints.push(into);
  }
  const cut = joints.map(j => j.slice((warm) * period)), answers = Array.from({ length: SHOWN }, (_, n) => cut.at(-1)![n * period + period - 1]!), first = warm - beatsOf(pieces) - 1;
  return { joints: cut.map(j => j.map(v => (v === null ? null : v - first + beatsOf(pieces)))), answers: answers.map(v => (v === null ? null : v - first + beatsOf(pieces))), right: answers.every((v, n) => v !== null && (n === 0 || v === answers[n - 1]! + 1)), length: SHOWN * period, clock: track('Clock', SHOWN * period, t => high(isHigh(t, period))) };
}
/** One joint of the line as a track. "says" puts a name to each thing that goes by. */
export const jointTrack = (name: string, joint: (number | null)[], says: (n: number) => string): Track => track(name, joint.length, t => { const v = joint[t]!; return v === null ? { look: 'muddle', says: '?' } : { look: 'value', says: says(v) }; });

// ---- two clocks that don't agree

const DAILY = 4, GAIN = 14; // how often one flip-flop is caught out in a day, and how much better each beat of waiting makes it, as a power of e
/** How many times a day the wrong thing gets through, with this many flip-flops in a row. */
export const slips = (many: number) => DAILY * Math.exp(-GAIN * (many - 1));
/** How long it goes between two mistakes, in words. */
export function between(many: number): string {
  const days = 1 / slips(many), years = days / 365;
  if (days < 1) return `${Math.round(days * 24)} hours`;
  const round = Number(years.toPrecision(1)), [much, word] = round >= 1e9 ? [1e9, 'billion '] : round >= 1e6 ? [1e6, 'million '] : [1, ''];
  return round > 1e12 ? 'over a million million years' : `${round === much && word ? 'a' : (round / much).toLocaleString('en-GB')} ${word}years`;
}
export const CROSSING = 48, BEAT = 12;
/** One unlucky meeting: the first tower's bell changes just as the second one looks. */
export function cross(many: number): { tracks: Track[]; wobbles(i: number, t: number): boolean; value(i: number, t: number): 0 | 1 } {
  const looks = BEAT, settles = looks + 9; // it takes most of a beat to make up its mind, this time
  const value = (i: number, t: number): 0 | 1 => (t >= looks + i * BEAT + AFTER ? 1 : 0), wobbles = (i: number, t: number) => i === 0 && t >= looks + AFTER && t < settles;
  const names = Array.from({ length: many }, (_, i) => i);
  return {
    value, wobbles,
    tracks: [
      track('Tower', CROSSING, t => ({ look: 'value', says: t >= looks ? '1' : '0' })), track('Clock', CROSSING, t => high(isHigh(t, BEAT))),
      ...names.map(i => track(many === 1 ? 'Station' : i === many - 1 ? 'Station' : `Flip-flop ${i + 1}`, CROSSING, t => (wobbles(i, t) ? { look: 'muddle', says: '?' } : { look: 'value', says: String(value(i, t)) }))),
    ],
  };
}
