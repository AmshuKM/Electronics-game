// A night at the market: five stalls on one battery, and where the energy goes. It knows nothing about lessons.
import { slowed, type Volts } from './line';

export interface Stall { name: string; opens: number; shuts: number; keeps?: true } // in hours from six in the evening. keeps: it has something to remember
export const STALLS: Stall[] = [
  { name: 'Soup', opens: 0, shuts: 6 }, { name: 'Fish', opens: 0, shuts: 3 }, { name: 'Flowers', opens: 1, shuts: 5 }, { name: 'Books', opens: 3, shuts: 8, keeps: true }, { name: 'Tea', opens: 5, shuts: 12 },
];
export const HOURS = 12, BATTERY = 220, PATIENCE = 2; // how much longer than usual a customer will wait
const WORK = 2, CLOCK = 5, LEAK = 1;

/** What a stall does while it's shut. */
export const WAYS = ['on', 'clock', 'off'] as const;
export type Way = (typeof WAYS)[number];
export interface Night { ways: Way[]; volts: Volts }
export interface Bill { work: number; clocks: number; leaks: number; left: number[]; lasts: number; forgets: boolean; slow: number } // left: in the battery at each hour, from the first

export function parseNight(text: string): Night | null {
  const words = text.split(' '), volts = /^v[234]$/.test(words.at(-1)!) ? (Number(words.pop()![1]) as Volts) : 4;
  return words.length === STALLS.length && words.every(w => (WAYS as readonly string[]).includes(w)) ? { ways: words as Way[], volts } : null;
}
export const writeNight = ({ ways, volts }: Night) => [...ways, ...(volts < 4 ? [`v${volts}`] : [])].join(' ');

export const isOpen = (s: Stall, hour: number) => hour >= s.opens && hour < s.shuts;
export const hasClock = (s: Stall, way: Way, hour: number) => isOpen(s, hour) || way === 'on';
export const hasPower = (s: Stall, way: Way, hour: number) => isOpen(s, hour) || way !== 'off';

export function spend({ ways, volts }: Night): Bill {
  const bill = { work: 0, clocks: 0, leaks: 0 }, less = (volts / 4) ** 2, left = [BATTERY];
  for (let hour = 0; hour < HOURS; hour++) {
    STALLS.forEach((s, i) => {
      if (isOpen(s, hour)) bill.work += WORK * less;
      if (hasClock(s, ways[i]!, hour)) bill.clocks += CLOCK * less;
      if (hasPower(s, ways[i]!, hour)) bill.leaks += LEAK * less;
    });
    left.push(BATTERY - bill.work - bill.clocks - bill.leaks);
  }
  const flat = left.findIndex(l => l < 0), lasts = flat < 0 ? HOURS : flat - 1 + left[flat - 1]! / (left[flat - 1]! - left[flat]!);
  return { ...bill, left: left.map(l => Math.max(0, l)), lasts, forgets: STALLS.some((s, i) => s.keeps && ways[i] === 'off'), slow: slowed(volts) };
}
/** An hour of the night as a clock says it. */
export const clockAt = (hours: number) => { const minutes = Math.floor(hours * 60), h = (18 + Math.floor(minutes / 60)) % 24; return `${h % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; };
