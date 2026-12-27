// A wafer seen from above: how many chips fit on it, and which of them a speck of dust has spoilt. It knows nothing about lessons.

export const RADIUS = 16, NEEDS = 8; // the wafer's, and the side of all the circuit that one calculator takes
const LANE = 1, SPECKS = 0.036; // what the saw takes between two chips, and how many specks there are for each square
export const MOST = 8;
export interface Die { x: number; y: number; side: number; good: boolean }
export interface Wafer { dies: Die[]; specks: [x: number, y: number][]; good: number; sets: number }

/** The same numbers every time for the same wafer, so a wafer can be looked at again. */
function dice(seed: number) {
  let s = (seed * 48271 + 11) % 2147483647 || 1;
  for (let i = 0; i < 5; i++) s = (s * 48271) % 2147483647;
  return () => (s = (s * 48271) % 2147483647) / 2147483647;
}

/** One wafer, with each calculator's circuit cut into this many pieces a side. */
export function make(cut: number, seed: number): Wafer {
  const random = dice(seed), side = NEEDS / cut, pitch = side + LANE, specks: [number, number][] = [], dies: Die[] = [];
  let many = 0; // specks fall one at a time, so their number varies as well as their places
  for (let sum = -Math.log(1 - random()); sum < SPECKS * (2 * RADIUS) ** 2; sum -= Math.log(1 - random())) many++;
  for (let i = 0; i < many; i++) { const x = (random() * 2 - 1) * RADIUS, y = (random() * 2 - 1) * RADIUS; if (Math.hypot(x, y) < RADIUS) specks.push([x, y]); }
  const across = Math.floor(RADIUS / pitch) + 1, off = cut === 1 ? pitch / 2 : 0;
  for (let row = -across; row <= across; row++) for (let i = -across; i <= across; i++) {
    const x = i * pitch + off, y = row * pitch, half = side / 2;
    if (Math.hypot(Math.abs(x) + half, Math.abs(y) + half) > RADIUS) continue;
    dies.push({ x, y, side, good: !specks.some(([a, b]) => Math.abs(a - x) <= half && Math.abs(b - y) <= half) });
  }
  const good = dies.filter(d => d.good).length;
  return { dies, specks, good, sets: good / cut ** 2 };
}
/** What to expect, over many wafers. */
export function expect(cut: number, wafers = 200): { chips: number; thrown: number; sets: number } {
  let good = 0, chips = 0;
  for (let seed = 1; seed <= wafers; seed++) { const w = make(cut, seed); good += w.good; chips += w.dies.length; }
  return { chips: chips / wafers, thrown: 1 - good / chips, sets: good / cut ** 2 / wafers };
}
