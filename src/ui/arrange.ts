// Finds room for labels on a mat the learner laid out, where no fixed rule can know what's next to what.

export interface Box { x: number; y: number; w: number; h: number } // x and y are its middle

/** How much of each other two boxes cover. */
export const overlap = (a: Box, b: Box): number => {
  const wide = (a.w + b.w) / 2 - Math.abs(a.x - b.x), tall = (a.h + b.h) / 2 - Math.abs(a.y - b.y);
  return wide > 0 && tall > 0 ? wide * tall : 0;
};

/** Whether a finger on the middle of either of two labels would find the other. What can be touched reaches 4 pixels above and below a label, and 2 to each side, and there's one more to spare. */
export const hides = (a: Box, b: Box): boolean => { const x = Math.abs(a.x - b.x) - 3, y = Math.abs(a.y - b.y) - 5; return (x < a.w / 2 && y < a.h / 2) || (x < b.w / 2 && y < b.h / 2); };
const WORST = 1e6; // for hiding a label, or a finger meant for one part would lift another off. Nothing else that a label can cover comes near it

/** For each label, which of its spots to use: the first that's clear of those before it, or else the one that covers least. Then each may think again, this many times, now that it knows where the others went, and two that still hide each other think again together. */
export function arrange(labels: Box[][], taken: Box[] = [], again = 0): number[] {
  const there = [...taken];
  const chosen = labels.map(spots => {
    const covers = spots.map(spot => there.reduce((sum, box) => sum + overlap(spot, box), 0)), best = covers.indexOf(Math.min(...covers));
    there.push(spots[best]!);
    return best;
  });
  if (!again) return chosen;
  const fixed = labels.map(spots => spots.map(spot => taken.reduce((sum, box) => sum + overlap(spot, box), 0))), at = (n: number) => labels[n]![chosen[n]!]!, between = (a: Box, b: Box) => overlap(a, b) + (hides(a, b) ? WORST : 0);
  const cost = (n: number, spot: number, besides = n) => labels.reduce((sum, _, m) => (m === n || m === besides ? sum : sum + between(labels[n]![spot]!, at(m))), fixed[n]![spot]!);
  const rethink = () => { for (let i = 0; i < again; i++) labels.forEach((spots, n) => { const costs = spots.map((_, spot) => cost(n, spot)); chosen[n] = costs.indexOf(Math.min(...costs)); }); };
  rethink();
  for (let i = 0; i < again; i++) {
    const pairs = labels.flatMap((_, n) => labels.flatMap((_, m) => (n < m && hides(at(n), at(m)) ? [[n, m] as const] : [])));
    if (!pairs.length) break;
    for (const [n, m] of pairs) {
      let least = Infinity; const own = labels[n]!.map((_, spot) => cost(n, spot, m)), its = labels[m]!.map((_, spot) => cost(m, spot, n));
      own.forEach((a, x) => its.forEach((b, y) => { const both = a + b + between(labels[n]![x]!, labels[m]![y]!); if (both < least) { least = both; chosen[n] = x; chosen[m] = y; } }));
    }
    rethink();
  }
  return chosen;
}
