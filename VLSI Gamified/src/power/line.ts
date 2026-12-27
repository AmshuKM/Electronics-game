// A line of gates from start to end: how long a change takes to get along it, and what that costs. It knows nothing about lessons.

/** A gate and its size, or a street of wire. */
export type Part = number | 'street';
export type Volts = 4 | 3 | 2; // in quarters of full
export interface Line { parts: Part[]; volts: Volts }
/** One gate's stretch: how many streets it has to fill, what's at the end of them, and when it starts and stops. */
export interface Stage { size: number; streets: number; next: number; from: number; ticks: number }
export interface Timing { stages: Stage[]; ticks: number; energy: number }

const HOLDS = 2, RESISTS = 0.125; // what one street of wire holds, and how hard it is to push through
export const BIGGEST = 256;
/** How many times longer everything takes at a lower voltage. */
export function slowed(volts: Volts): number {
  const raw = (v: number) => v / (v - 0.3) ** 1.3; // a switch only starts to open at about a third of full
  return raw(volts / 4) / raw(1);
}

/** A line from its text, such as "g1 w w g4 v3", or null if it isn't one. It has to begin with a gate. */
export function parse(text: string): Line | null {
  const words = text.split(' '), volts = /^v[234]$/.test(words.at(-1)!) ? (Number(words.pop()![1]) as Volts) : 4;
  const parts = words.map((word): Part | null => {
    if (word === 'w') return 'street';
    const size = /^g\d{1,3}$/.test(word) ? Number(word.slice(1)) : 0;
    return size >= 1 && size <= BIGGEST && Number.isInteger(Math.log2(size)) ? size : null;
  });
  return parts.length <= 60 && typeof parts[0] === 'number' && parts.every(p => p !== null) ? { parts, volts } : null;
}
export const write = ({ parts, volts }: Line) => [...parts.map(p => (p === 'street' ? 'w' : `g${p}`)), ...(volts < 4 ? [`v${volts}`] : [])].join(' ');

export function time({ parts, volts }: Line, load: number): Timing {
  const slow = slowed(volts), stages: Stage[] = [];
  let ticks = 0, energy = load;
  for (let i = 0; i < parts.length;) {
    const size = parts[i] as number;
    let to = i + 1;
    while (parts[to] === 'street') to++;
    const streets = to - i - 1, next = (parts[to] as number | undefined) ?? load, wire = streets * HOLDS;
    const takes = ((size + wire + next) / size + RESISTS * streets * (wire / 2 + next)) * slow;
    stages.push({ size, streets, next, from: ticks, ticks: takes });
    ticks += takes;
    energy += 2 * size + wire; // a gate has its own insides to fill, as well as being filled by the one before
    i = to;
  }
  return { stages, ticks, energy: energy * (volts / 4) ** 2 };
}

/** How full a wire is, so many streets along a stretch, at some moment. The next gate notices when it's half full. */
export function level({ size, streets, next, from, ticks }: Stage, along: number, at: number): number {
  if (at <= from) return 0;
  const wire = streets * HOLDS, whole = (size + wire + next) / size + RESISTS * streets * (wire / 2 + next), here = (size + wire + next) / size + RESISTS * (along * (wire + next) - (HOLDS * along * along) / 2);
  return 1 - 2 ** (-(at - from) / ((ticks * here) / whole));
}
