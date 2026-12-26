import { expect, test } from 'vitest';
import { steady } from './flash';

const FRAME = 1 / 60;
/** What's shown over this long, for a light whose brightness is this at each moment. */
const show = (level: (t: number) => number, seconds: number) => { const s = steady(), all: number[] = []; for (let t = 0; t < seconds; t += FRAME) all.push(s(level(t), FRAME)); return all; };
const blink = (hertz: number, lit = 0.5) => (t: number) => +((t * hertz) % 1 < lit);
/** How often what's shown goes up by a tenth or more, in the worst second of it. */
const flashes = (all: number[]) => { let low = all[0]!, high = all[0]!, up = false; const at: number[] = []; all.forEach((v, i) => { if (up) { high = Math.max(high, v); if (high - v >= 0.1) { up = false; low = v; } } else { low = Math.min(low, v); if (v - low >= 0.1) { up = true; high = v; at.push(i); } } }); return Math.max(0, ...at.map(a => at.filter(b => b >= a && b < a + 60).length)); };

test('a light switched by hand shows at once', () => { const all = show(t => +(t > 1 && t < 3), 4); expect(all[59]).toBe(0); expect(all[62]).toBe(1); expect(all[182]).toBe(0); });
test('one that blinks twice a second blinks', () => { const all = show(blink(2), 6); expect(flashes(all)).toBe(2); expect(Math.max(...all.slice(-60))).toBe(1); expect(Math.min(...all.slice(-60))).toBe(0); });
test('anything faster is never shown flashing more than three times in a second', () => { for (const hertz of [3.2, 4, 5, 7.3, 12, 25, 29]) for (const lit of [0.1, 0.5, 0.9]) expect(flashes(show(blink(hertz, lit), 12)), `${hertz} a second, lit ${lit}`).toBeLessThanOrEqual(3); });
test('it settles to its average, with hardly any swing', () => { for (const [hertz, lit] of [[4, 0.5], [12, 0.25], [25, 0.8]] as const) { const last = show(blink(hertz, lit), 15).slice(-120), given = Array.from({ length: 600 }, (_, i) => blink(hertz, lit)(i * FRAME)).reduce((a, b) => a + b) / 600; expect(Math.max(...last) - Math.min(...last), `${hertz}`).toBeLessThan(0.1); expect(last.reduce((a, b) => a + b) / 120).toBeCloseTo(given, 1); } });
test('once it has held still for a while, it shows at once again', () => { const all = show(t => (t < 4 ? blink(8)(t) : +(t > 6 && t < 7)), 8); expect(all[Math.round(5.9 / FRAME)]).toBeLessThan(0.05); expect(all[Math.round(6.05 / FRAME)]).toBe(1); });
test('two and a half flashes a second are safe, so they show', () => { const last = show(blink(2.5), 8).slice(-120); expect(Math.max(...last)).toBe(1); expect(Math.min(...last)).toBe(0); });
test('one that slows down to a safe speed blinks again, without having to stop first', () => { const all = show(t => (t < 4 ? blink(8)(t) : blink(2)(t)), 9), last = all.slice(-120); expect(Math.max(...last)).toBe(1); expect(Math.min(...last)).toBe(0); expect(flashes(all)).toBeLessThanOrEqual(3); });
test('two quick flashes in every half second are four a second, so they are steadied', () => { const all = show(t => { const at = t % 0.5; return +(at < 0.05 || (at > 0.1 && at < 0.15)); }, 10); expect(flashes(all)).toBeLessThanOrEqual(3); expect(Math.max(...all.slice(-120)) - Math.min(...all.slice(-120))).toBeLessThan(0.2); });
