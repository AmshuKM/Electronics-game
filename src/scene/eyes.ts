// How a room is looked at: the whole of it, or nearer to one thing in it, and which thing a tap lands on.
import { MathUtils, Mesh, MeshBasicMaterial, Raycaster, SphereGeometry, Vector2, Vector3, type PerspectiveCamera } from 'three';
import { aim, onScreen, type Look, type Rect } from './camera';

/** label: where its name goes. at and reach: the ball that a tap can land on, which is also what the camera goes up to. */
export interface Spot { label: Vector3; at: Vector3; reach: number }
const { lerp } = MathUtils;

export function createEyes<Id extends string>(camera: PerspectiveCamera, whole: Look, spots: Record<Id, Spot>, by: Id) {
  const ids = Object.keys(spots) as Id[], look: Look = { ...whole, at: new Vector3() }, v = new Vector3(), ray = new Raycaster(), pointer = new Vector2();
  const balls = Object.fromEntries(ids.map(id => { // never drawn, only hit
    const ball = new Mesh(new SphereGeometry(spots[id].reach, 12, 8), new MeshBasicMaterial());
    ball.position.copy(spots[id].at);
    ball.visible = false;
    ball.updateMatrixWorld();
    return [id, ball];
  })) as unknown as Record<Id, Mesh>;
  let near = 0;
  return {
    /** To move one with the thing it's for. */
    balls,
    towards(thing: Id) { by = thing; },
    approach(to: number) { near = to; },
    point(free: Rect) {
      look.at.lerpVectors(whole.at, spots[by].at, near);
      look.halfWidth = lerp(whole.halfWidth, 1.7, near);
      look.halfHeight = lerp(whole.halfHeight, 1.5, near);
      aim(camera, free, look);
    },
    where: (thing: Id) => (thing in spots ? onScreen(v.copy(spots[thing].label), camera) : null), // the labels of the last room stay a moment longer than it does
    pick(x: number, y: number): Id | null {
      ray.setFromCamera(pointer.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), camera);
      const hit = ray.intersectObjects(Object.values<Mesh>(balls))[0]?.object;
      return ids.find(id => balls[id] === hit) ?? null;
    },
  };
}
