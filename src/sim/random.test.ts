// The simulator on circuits nobody chose: against room 1's, and against itself at a much finer step.
import { expect, test } from 'vitest';
import type { Board } from '../mat/board';
import { anyMat, dice, muddled, POSTS } from '../bench/random';
import { broke, imagine } from '../bench/trial';
import { createLive, type LivePart } from './live';
import { solve, type SimPart } from './solve';

test("it agrees with room 1's simulator on thousands of circuits of room 1's parts", () => {
  const d = dice(7), posts = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
  let compared = 0;
  for (let n = 0; n < 3000; n++) {
    const two = (): [string, string] => { const a = d.pick(posts); let b = a; while (b === a) b = d.pick(posts); return [a, b]; };
    const parts: LivePart[] = [{ id: 'pack', kind: 'pack', legs: two(), volts: d.pick([1.5, 3, 4.5, 6]) }];
    if (d.chance(0.2)) parts.push({ id: 'pack2', kind: 'pack', legs: two(), volts: 4.5 });
    for (let i = 0, many = 3 + Math.floor(d.next() * 9); i < many; i++) { const legs = two(), id = `p${i}`; parts.push(d.chance(0.25) ? { id, legs, kind: 'led' } : d.chance(0.08) ? { id, legs, kind: 'open' } : { id, legs, kind: 'resistance', ohms: d.pick([0.01, 0.01, 10, 15, 47, 60, 68, 1000, 6800, 10_000, 1e6]) }); }
    const old = solve(parts.map((p): SimPart => ({ ...p, a: p.legs[0]!, b: p.legs[1]! }) as unknown as SimPart))!, live = createLive(parts); live.go(0.01);
    const most = Math.max(...parts.map(p => Math.abs(old.amps(p.id))));
    if (most > 2) continue; // the fuse would have popped
    compared++;
    const now = live.now, slack = 1 + most * 4; // a wire here has no resistance at all, and there it has a hundredth of an ohm
    const wrong = [...posts.flatMap(a => posts.filter(b => Math.abs(now.volts(a, b) - old.volts(a, b)) > 0.05 * slack).map(b => `${a} ${b}: ${now.volts(a, b)} V for ${old.volts(a, b)}`)), ...parts.filter(p => Math.abs(now.amps(p.id) - old.amps(p.id)) > 0.001 + 0.01 * most).map(p => `${p.id}: ${now.amps(p.id)} A for ${old.amps(p.id)}`)];
    if (wrong.length) expect.fail(`circuit ${n}: ${wrong.join(', ')} ${JSON.stringify(parts)}`);
  }
  expect(compared).toBeGreaterThan(1500);
});

/** Runs a mat for half a second, works everything that can be worked, runs it again, and says what every post averaged, and what gave out. loose: posts that read nothing at some point, as if they weren't joined to anything. */
function life(board: Board, finer: number) {
  const m = imagine(board, { finer, reuse: finer === 1 }), sums = new Map(POSTS.map(p => [p, 0])), done = m.go(0.5), loose = new Set<number>();
  const knobs = m.board.placed.map(p => p.part);
  for (const p of knobs) { if (p.kind === 'button') m.hold(p.id, true); if (p.kind === 'switch' || p.kind === 'door') m.press(p.id); }
  let all = done.concat(m.go(0.25));
  let was = POSTS.map(p => m.volts(p)), t = 0;
  all = all.concat(m.go(0.25, h => { const now = POSTS.map(p => m.volts(p)); now.forEach((v, i) => { if (!v) loose.add(i); }); POSTS.forEach((p, i) => sums.set(p, sums.get(p)! + (h * (now[i]! + was[i]!)) / 2)); was = now; t += h; }));
  return { failed: m.failed, loose, gone: all.filter(broke).map(h => `${h.id} ${h.what}`).sort().join(), mean: POSTS.map(p => sums.get(p)! / t) };
}
function compare(boards: [name: string, board: Board][], finer: number): number {
  let alive = 0;
  for (const [name, board] of boards) {
    if (imagine(board).go(0.02).length > 100) continue; // a chip chasing its own tail would take all day at this
    const rough = life(board, 1);
    expect(rough.failed, `${name} could not be worked out`).toBe(false);
    const fine = life(board, finer);
    expect(rough.gone, name).toBe(fine.gone);
    if (!rough.gone) alive++;
    POSTS.forEach((p, i) => rough.loose.has(i) || fine.loose.has(i) || expect(Math.abs(rough.mean[i]! - fine.mean[i]!), `${name}, ${p}: ${rough.mean[i]} for ${fine.mean[i]}`).toBeLessThan(0.05));
  }
  return alive;
}
const seeds = (many: number) => Array.from({ length: many }, (_, i) => i + 1);
test('it agrees with itself, twenty times finer, on mats of every new part', () => {
  expect(compare(seeds(300).map(n => [`mat ${n}`, anyMat(dice(n), 16)]), 20)).toBeGreaterThan(250);
});
test("and on the ten circuits after a few of a learner's changes, working out every pulse", () => {
  expect(compare(seeds(24).map(n => { const d = dice(n); return [`muddle ${n}`, muddled(d, d.pick([1, 2, 3, 4]))]; }), 5)).toBeGreaterThan(16);
}, 20_000);
