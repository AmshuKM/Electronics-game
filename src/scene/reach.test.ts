// @vitest-environment happy-dom
// Whether a finger can get at every wire on the mats of the hallway and the kitchen, on a phone held either way up.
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
const { found } = circuits, MATS: [string, Placed[]][] = [['night light', found.nightLight], ['doorbell', found.doorbell], ['stair light', found.stairLight], ['door alarm', found.doorAlarm], ['door alarm, mended', circuits.doorAlarm], ['porch light', circuits.porchLight], ['desk fan', found.deskFan], ['hand mixer', found.handMixer], ['fridge alarm', found.fridgeAlarm], ['kitchen scale', found.kitchenScale], ['cooker fan', circuits.cookerFan], ['cooker fan with two comparators', circuits.rampFan]];
const SIZES: [string, [number, number], { x: number; y: number; width: number; height: number }][] = [['upright', [360, 740], { x: 10, y: 118, width: 340, height: 312 }], ['sideways', [812, 375], { x: 10, y: 92, width: 494, height: 196 }]];
for (const [size, [w, h], free] of SIZES) for (const [name, placed] of MATS) test(`every wire of the ${name} can be picked, ${size}`, () => {
  Object.assign(window, { innerWidth: w, innerHeight: h });
  const view = createMatView(true, RAILS), game = start({ ...nightLight, start: placed }, board => ({ board, reading: null, popped: false, blown: [] })); view.show(game); view.tick(1 / 30); view.point(free); view.scene.updateMatrixWorld();
  const posts = GRID.map(p => view.where({ post: p })!), off = size === 'upright' ? 14 : 10, got = new Map<string, number>(); // as far as a tap has to be from the middle of a post
  for (let y = free.y; y < free.y + free.height; y += 3) for (let x = free.x; x < free.x + free.width; x += 3) { const id = view.wireAt(x, y); if (id && posts.every(p => Math.hypot(p.x - x, p.y - y) >= off)) got.set(id, (got.get(id) ?? 0) + 9); }
  for (const { part } of placed) if (part.kind === 'wire') expect(got.get(part.id) ?? 0, part.id).toBeGreaterThan(name === 'fridge alarm' ? 20 : size === 'upright' ? 150 : 90); // square pixels to aim at. Zooming in gives more. The fridge's busiest wire, which no step asks for, passes close to three posts
  expect(view.wireAt(1, 1)).toBeNull();
}, 60_000);
test('on the smallest screen with bars, the mat is still near enough to be drawn', () => {
  Object.assign(window, { innerWidth: 320, innerHeight: 568 });
  const view = createMatView(true, RAILS); view.point({ x: 10, y: 160, width: 300, height: 70 }); view.scene.updateMatrixWorld();
  expect(view.camera.position.length()).toBeGreaterThan(60); expect(view.camera.far).toBeGreaterThan(view.camera.position.length() + 20);
});
