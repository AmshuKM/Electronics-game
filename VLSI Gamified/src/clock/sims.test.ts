import { expect, test } from 'vitest';
import { beatsOf, between, cross, HOLDERS, isOpenAt, keep, needs, pass, slips, work, type Door, type Piece } from './sims';

const read = (h: (typeof HOLDERS)[number]) => keep(h).reads.map(r => r.is);
test('a bit fades away unless something holds it, and a loop that is too strong never lets go', () => {
  expect(keep('none').reads.map(r => r.should)).toEqual([1, 0, 1]); expect(read('none')).toEqual([0, null, 0]); expect(read('again')).toEqual([1, 0, 1]); expect(read('small')).toEqual([1, 0, 1]); expect(read('big')).toEqual([0, 0, 0]);
});
const flow = (doors: string, period = 12) => pass([...doors] as Door[], period).perPush.slice(1);
test('doors that open together let a stream through, and doors that take turns let one', () => {
  expect(flow('h')).toEqual([3, 3, 3, 3]); expect(flow('hhh')).toEqual([3, 3, 3, 3]); for (const d of ['hlh', 'hl', 'lh', 'hhl', 'llh']) expect(flow(d)).toEqual([1, 1, 1, 1]);
});
test('a slower clock lets more through, not fewer', () => { expect(flow('hhh', 24)).toEqual([6, 6, 6, 6]); expect(flow('hlh', 24)).toEqual([1, 1, 1, 1]); });
test('nobody walks through a shut door, or into somebody else', () => {
  for (const d of ['hhh', 'hlh', 'llh', 'lhl']) for (const p of [12, 16]) {
    const { walks } = pass([...d] as Door[], p), inside = new Map<string, number>();
    walks.forEach((w, who) => w.steps.forEach((s, i) => { expect(s.to).toBe(i); expect(isOpenAt(d[s.to] as Door, s.at, p)).toBe(true); expect(isOpenAt(d[s.to] as Door, s.at + 1, p)).toBe(true); const until = w.steps[i + 1]?.at ?? 1e9; if (s.to < d.length - 1) for (let t = s.at; t < Math.min(until, 200); t++) { expect(inside.get(`${s.to} ${t}`)).toBeUndefined(); inside.set(`${s.to} ${t}`, who); } }));
  }
});
test('a line is right exactly when the beat leaves time for its slowest stretch', () => {
  const lines: Piece[][] = [['f', 2, 4, 4, 2, 'f'], ['f', 2, 4, 'f', 4, 2, 'f'], ['f', 2, 'f', 4, 'f', 4, 'f', 2, 'f'], ['f', 'f'], ['f', 3, 5, 'f', 2, 6, 'f', 4, 4, 'f']];
  expect(lines.map(needs)).toEqual([14, 8, 6, 2, 10]); expect(lines.map(beatsOf)).toEqual([1, 2, 4, 1, 3]);
  for (const l of lines) for (let p = 4; p <= 20; p += 2) expect(work(l, p).right, `${l} at ${p}`).toBe(p >= needs(l));
});
test('when it is right, the answers are the ones that went in, in order', () => {
  const { answers, joints } = work(['f', 2, 4, 'f', 4, 2, 'f'], 8); expect(answers).toEqual([1, 2, 3, 4, 5, 6, 7].map(n => n + answers[0]! - 1)); expect(joints).toHaveLength(7); expect(joints[0]).toHaveLength(56);
});
test('each flip-flop makes a slip far rarer, but never impossible', () => {
  expect([1, 2, 3].map(between)).toEqual(['6 hours', '800 years', 'a billion years']); for (let n = 1; n < 6; n++) { expect(slips(n + 1)).toBeLessThan(slips(n) / 1000); expect(slips(n)).toBeGreaterThan(0); }
  expect(cross(2).tracks).toHaveLength(4); expect(cross(1).wobbles(0, 15)).toBe(true); expect(cross(2).wobbles(1, 27)).toBe(false);
});
