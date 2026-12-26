// @vitest-environment happy-dom
// Whether a finger can get at every wire on the hallway's mats, on a phone held either way up.
import { beforeAll, expect, test, vi } from 'vitest';
import { nightLight } from '../gadgets/nightlight';
import { start } from '../game/game';
import * as circuits from '../mat/circuits';
import type { Placed } from '../mat/board';
import { createMatView, GRID } from './matView';
import { RAILS } from './railMat';

beforeAll(() => { // a pretend canvas can't draw
  const nothing: unknown = new Proxy(() => nothing, { get: (_, name) => (name === 'canvas' ? { width: 64, height: 64 } : name === Symbol.toPrimitive ? () => 0 : nothing), set: () => true });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => nothing as never);
});
const { found } = circuits, MATS: [string, Placed[]][] = [['night light', found.nightLight], ['doorbell', found.doorbell], ['stair light', found.stairLight], ['door alarm', found.doorAlarm], ['door alarm, mended', circuits.doorAlarm], ['porch light', circuits.porchLight]];
const SIZES: [string, [number, number], { x: number; y: number; width: number; height: number }][] = [['upright', [360, 740], { x: 10, y: 118, width: 340, height: 312 }], ['sideways', [812, 375], { x: 10, y: 92, width: 494, height: 196 }]];
for (const [size, [w, h], free] of SIZES) for (const [name, placed] of MATS) test(`every wire of the ${name} can be picked, ${size}`, () => {
  Object.assign(window, { innerWidth: w, innerHeight: h });
  const view = createMatView(true, RAILS), game = start({ ...nightLight, start: placed }, board => ({ board, reading: null, popped: false, blown: [] })); view.show(game); view.tick(1 / 30); view.point(free); view.scene.updateMatrixWorld();
  const posts = GRID.map(p => view.where({ post: p })!), off = size === 'upright' ? 14 : 10, got = new Map<string, number>(); // as far as a tap has to be from the middle of a post
  for (let y = free.y; y < free.y + free.height; y += 3) for (let x = free.x; x < free.x + free.width; x += 3) { const id = view.wireAt(x, y); if (id && posts.every(p => Math.hypot(p.x - x, p.y - y) >= off)) got.set(id, (got.get(id) ?? 0) + 9); }
  for (const { part } of placed) if (part.kind === 'wire') expect(got.get(part.id) ?? 0, part.id).toBeGreaterThan(size === 'upright' ? 150 : 90); // square pixels to aim at. Zooming in gives more
  expect(view.wireAt(1, 1)).toBeNull();
});
