// @vitest-environment happy-dom
import { HemisphereLight, InstancedMesh, Mesh, SpotLight, Sprite, type Object3D } from 'three';
import { beforeAll, expect, test, vi } from 'vitest';
import { finish } from '../bench/slices';
import { createKitchenView, type KitchenSpot } from './kitchenView';
import type { RoomState } from './roomView';
import { freeScene } from './stage';

beforeAll(() => { // a pretend canvas can't draw
  const nothing: unknown = new Proxy(() => nothing, { get: (_, name) => (name === 'canvas' ? { width: 64, height: 64 } : name === Symbol.toPrimitive ? () => 0 : nothing), set: () => true });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => nothing as never);
});
const count = (scene: Object3D) => { let shapes = 0, triangles = 0; scene.traverse(o => { if (o instanceof Mesh) { shapes++; triangles += ((o.geometry.index?.count ?? o.geometry.attributes.position!.count) / 3) * (o instanceof InstancedMesh ? o.count : 1); } if (o instanceof Sprite) shapes++; }); return { shapes, triangles }; };
const ALL: KitchenSpot[] = ['desk-fan', 'hand-mixer', 'fridge-alarm', 'kitchen-scale', 'cooker-fan'];
const build = (state: Partial<RoomState> = {}, calm = true) => { const view = finish(createKitchenView(calm)); view.show({ on: [], next: 'desk-fan', mended: [], ...state }); view.tick(1 / 30); return view; };
const lights = (state: Partial<RoomState>) => { let all = 0; build(state).scene.traverse(o => { if (o instanceof HemisphereLight || o instanceof SpotLight) all += o.intensity; }); return all; };

test('it fits within the limits for one room', () => { const kitchen = count(build({ mended: ALL, made: true, ready: true }).scene); expect(kitchen.shapes).toBeLessThanOrEqual(250); expect(kitchen.triangles).toBeLessThanOrEqual(100_000); console.log(JSON.stringify(kitchen)); });
test('it is built in many slices', () => { const making = createKitchenView(true); let slices = 0; while (!making.next().done) slices++; expect(slices).toBeGreaterThan(15); });
test('every thing in it, and the way on, can be seen and tapped', () => {
  const view = build(); view.point({ x: 0, y: 0, width: innerWidth, height: innerHeight }); view.scene.updateMatrixWorld();
  for (const id of [...ALL, 'music-door'] as KitchenSpot[]) { const { x, y } = view.where(id)!; expect(x, id).toBeGreaterThan(0); expect(x, id).toBeLessThan(innerWidth); expect(y, id).toBeGreaterThan(0); expect(y, id).toBeLessThan(innerHeight); } expect(view.pick(2, 2)).toBeNull(); expect(view.where('doorbell' as KitchenSpot)).toBeNull();
});
test('each repair brings the morning closer, whichever it is, and whatever is switched on', () => {
  let was = lights({}); for (let i = 1; i <= ALL.length; i++) { const now = lights({ mended: ALL.slice(0, i) }); expect(now, `${i}`).toBeGreaterThan(was); expect(lights({ mended: ALL.slice(-i) })).toBeCloseTo(now, 6); expect(lights({ mended: ALL.slice(0, i), on: ['desk-fan'] })).toBeCloseTo(now, 6); was = now; } expect(lights({ on: ALL })).toBeCloseTo(lights({}), 6);
});
test('nothing glows until it is asked to, and with reduced motion one look is enough', () => {
  const bright = (state: Partial<RoomState>) => { const view = build(state), all: number[] = []; view.scene.traverse(o => { if (o instanceof Mesh && 'emissiveIntensity' in o.material) all.push(o.material.emissiveIntensity); }); expect(view.tick(1)).toBe('still'); return Math.max(...all.filter(i => i !== 1)); };
  expect(bright({ mended: ALL })).toBeLessThan(0.2); expect(bright({ mended: ALL, playing: ['fridge-alarm'] })).toBeGreaterThan(1.5); expect(bright({ mended: ALL, playing: ['cooker-fan'] })).toBeGreaterThan(1.5);
});
test('the fan turns, the needle swings and the whisk goes round, only when they should', () => {
  const moved = (state: Partial<RoomState>) => { const view = build({ mended: ALL, made: true, ...state }, false); const turns = () => { const all: number[] = []; view.scene.traverse(o => all.push(o.rotation.y * 7 + o.rotation.z)); return all; }; for (let i = 0; i < 90; i++) view.tick(1 / 30); const a = turns(); for (let i = 0; i < 10; i++) view.tick(1 / 30); return turns().filter((r, i) => Math.abs(r - a[i]!) > 0.4).length; };
  expect(moved({})).toBe(0); expect(moved({ on: ['desk-fan'] })).toBe(1); expect(moved({ playing: ['hand-mixer'] })).toBe(1); expect(moved({ playing: ['cooker-fan'] })).toBe(1);
});
test('leaving frees every shape', () => { const { scene } = build({ mended: ALL }); let left = 0; scene.traverse(o => { if (o instanceof Mesh) { left++; o.geometry.addEventListener('dispose', () => { left--; }); } }); expect(left).toBeGreaterThan(50); freeScene(scene); expect(left).toBe(0); });
