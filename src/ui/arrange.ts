// Finds room for labels on a mat the learner laid out, where no fixed rule can know what's next to what.

export interface Box { x: number; y: number; w: number; h: number } // x and y are its middle

const overlap = (a: Box, b: Box): number => {
  const wide = (a.w + b.w) / 2 - Math.abs(a.x - b.x), tall = (a.h + b.h) / 2 - Math.abs(a.y - b.y);
  return wide > 0 && tall > 0 ? wide * tall : 0;
};

/** For each label, which of its spots to use: the first that's clear of those before it, or else the one that covers least. */
export function arrange(labels: Box[][], taken: Box[] = []): number[] {
  const there = [...taken];
  return labels.map(spots => {
    const covers = spots.map(spot => there.reduce((sum, box) => sum + overlap(spot, box), 0)), best = covers.indexOf(Math.min(...covers));
    there.push(spots[best]!);
    return best;
  });
}
