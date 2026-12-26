// The layout of a mat with rails: the same grid of posts, a brass bar above and below it, and the battery box and the fuse along the top.
import { BoxGeometry, Group, Vector3 } from 'three';
import { COLS, isRail, PLUS, rowCol, type PostId } from '../mat/board';
import { GRID, type Layout } from './matView';
import { REACH } from './models';
import { add, ball, brass, paint, rod } from './paint';
import { railModel } from './railParts';

const ACROSS = (COLS - 1) * REACH, EVERY = (COLS - 1) / 2;
const x = (col: number) => (col - EVERY) * REACH, z = (row: number) => (row - 1.5) * REACH;
const LONG = ACROSS + 0.86, ASIDE = 0.3; // how long a rail is, and how far a wire lands from the part in the same column

function rails(): Group {
  const group = new Group();
  for (const [row, colour, plus] of [[-1, '#c7362b', true], [4, '#20292c', false]] as const) {
    const at = z(row), out = plus ? -0.15 : 0.15;
    add(group, new BoxGeometry(LONG, 0.03, 0.16), paint(colour, { contrast: 0.04 }), 0, 0, at + out).castShadow = false;
    add(group, rod(0.055, 0.055, LONG), brass, 0, 0.13, at).rotation.z = Math.PI / 2;
    for (const side of [-1, 1]) {
      add(group, ball(0.1), brass, (side * LONG) / 2, 0.13, at);
      add(group, rod(0.05, 0.07, 0.12), brass, (side * LONG) / 2, 0.06, at);
      const cream = paint('#f6e9c8', { contrast: 0.02 });
      add(group, new BoxGeometry(0.12, 0.02, 0.03), cream, side * (LONG / 2 - 0.12), 0.02, at + out);
      if (plus) add(group, new BoxGeometry(0.03, 0.02, 0.12), cream, side * (LONG / 2 - 0.12), 0.02, at + out);
    }
  }
  return group;
}

export const RAILS: Layout = {
  width: 5.5, depth: 6.75, middle: -0.32, pitch: 1.1, edge: 0.3,
  posts: GRID,
  /** The end of a part on a rail is straight above or below its other end. A wire lands beside that, clear of a part in the same place. A meter's lead goes between two columns. */
  at(p: PostId, other?: PostId, wire = false): Vector3 {
    const [row, col] = rowCol(p);
    if (!isRail(p)) return new Vector3(x(col), 0, z(row));
    if (!other) return new Vector3(x(p === PLUS ? 2.5 : 0.5), 0, z(row));
    if (isRail(other)) return new Vector3(LONG / 2 - 0.06, 0, z(row));
    const over = rowCol(other)[1];
    return new Vector3(x(over) + (wire ? (over === COLS - 1 ? -ASIDE : ASIDE) : 0), 0, z(row));
  },
  fuse: new Vector3(1.35, 0, -3.27),
  meter: null,
  scenery: rails,
  models: railModel,
  bars: [-1, 4].flatMap(row => Array.from({ length: COLS * 2 + 1 }, (_, i) => ({ post: row < 0 ? PLUS : '-', at: new Vector3(x((i - 1) / 2), 0.13, z(row)) }))),
};
