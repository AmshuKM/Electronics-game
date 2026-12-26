// @vitest-environment happy-dom
import { InstancedMesh, Mesh, Sprite, type Object3D } from 'three';
import { beforeAll, expect, test, vi } from 'vitest';
import { finish } from '../bench/slices';
import { createHallwayView, type HallSpot } from './hallwayView';
import { createRoomView, type RoomState } from './roomView';
import { freeScene } from './stage';

beforeAll(() => { // a pretend canvas can't draw
  const nothing: unknown = new Proxy(() => nothing, { get: (_, name) => (name === 'canvas' ? { width: 64, height: 64 } : name === Symbol.toPrimitive ? () => 0 : nothing), set: () => true });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => nothing as never);
});
const count = (scene: Object3D) => { let shapes = 0, triangles = 0; scene.traverse(o => { if (o instanceof Mesh) { shapes++; triangles += ((o.geometry.index?.count ?? o.geometry.attributes.position!.count) / 3) * (o instanceof InstancedMesh ? o.count : 1); } if (o instanceof Sprite) shapes++; }); return { shapes, triangles }; };
const build = (state: Partial<RoomState> = {}, calm = true) => { const view = finish(createHallwayView(calm)); view.show({ on: [], next: 'night-light', ...state }); view.tick(1 / 30); return view; };
const ALL: HallSpot[] = ['night-light', 'doorbell', 'stair-light', 'door-alarm', 'porch-light'];

test('it fits within the limits for one room, and so does the living room', () => {
  const hall = count(build().scene); expect(hall.shapes).toBeLessThanOrEqual(250); expect(hall.triangles).toBeLessThanOrEqual(100_000);
  const living = count(finish(createRoomView(true)).scene); expect(living.shapes).toBeLessThanOrEqual(250); expect(living.triangles).toBeLessThanOrEqual(100_000); console.log(JSON.stringify({ hall, living }));
});
test('it is built in many slices', () => { const making = createHallwayView(true); let slices = 0; while (!making.next().done) slices++; expect(slices).toBeGreaterThan(12); });
test('every thing in it, and the way on, can be seen and tapped', () => {
  const view = build(); view.point({ x: 0, y: 0, width: innerWidth, height: innerHeight }); view.scene.updateMatrixWorld();
  for (const id of [...ALL, 'kitchen-door'] as HallSpot[]) { const { x, y } = view.where(id)!; expect(x, id).toBeGreaterThan(0); expect(x, id).toBeLessThan(innerWidth); expect(y, id).toBeGreaterThan(0); expect(y, id).toBeLessThan(innerHeight); } expect(view.pick(2, 2)).toBeNull();
});
test('it is nowhere for something from another room, whose labels stay a moment longer', () => { expect(build().where('lamp' as HallSpot)).toBeNull(); expect(finish(createRoomView(true)).where('doorbell' as never)).toBeNull(); });
test('nothing glows until it is mended, and with reduced motion one look is enough', () => {
  const bright = (state: Partial<RoomState>) => { const view = build(state), all: number[] = []; view.scene.traverse(o => { if (o instanceof Mesh && 'emissiveIntensity' in o.material) all.push(o.material.emissiveIntensity); }); expect(view.tick(1)).toBe('still'); return Math.max(...all); };
  expect(bright({})).toBeLessThanOrEqual(1); expect(bright({ on: ['stair-light'], next: null })).toBeLessThanOrEqual(1); expect(bright({ on: ALL, playing: ['stair-light'] })).toBeGreaterThan(1.5);
});
test('the porch light waits in the dark, as the note asks, until it is dusk', () => {
  const glass = (state: Partial<RoomState>) => { const view = build({ on: ALL, made: true, ...state }), all: number[] = []; view.scene.traverse(o => { if (o instanceof Mesh && 'emissiveIntensity' in o.material) all.push(o.material.emissiveIntensity); }); return Math.max(...all); };
  expect(glass({})).toBeLessThan(1.5); expect(glass({ playing: ['porch-light'] })).toBeGreaterThan(2);
});
test('leaving frees every shape', () => { const { scene } = build({ on: ALL }); let left = 0; scene.traverse(o => { if (o instanceof Mesh) { left++; o.geometry.addEventListener('dispose', () => { left--; }); } }); expect(left).toBeGreaterThan(50); freeScene(scene); expect(left).toBe(0); });
