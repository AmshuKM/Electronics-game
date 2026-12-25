// What the mat and the room share: fitting a camera to the free part of the window, and finding where things land on screen.
import type { PerspectiveCamera, Scene, Vector3 } from 'three';

export interface Rect { x: number; y: number; width: number; height: number }

/** A scene the stage can draw. */
export interface View {
  scene: Scene;
  camera: PerspectiveCamera;
  /** Fits what matters into this part of the window. */
  point(free: Rect): void;
  /** Moves things on. "moving" means shapes changed, so their shadows need drawing again too. */
  tick(dt: number): 'still' | 'lively' | 'moving';
}

export interface Look { at: Vector3; yaw: number; pitch: number; halfWidth: number; halfHeight: number }

export function aim(camera: PerspectiveCamera, free: Rect, { at, yaw, pitch, halfWidth, halfHeight }: Look, back = 0) {
  const t = Math.tan((camera.fov * Math.PI) / 360);
  const distance = Math.max((halfWidth * innerHeight) / (free.width * t), (halfHeight * innerHeight) / (free.height * t)) + back;
  camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(distance).add(at);
  camera.lookAt(at);
  camera.aspect = innerWidth / innerHeight;
  camera.setViewOffset(innerWidth, innerHeight, innerWidth / 2 - (free.x + free.width / 2), innerHeight / 2 - (free.y + free.height / 2), innerWidth, innerHeight);
  camera.updateMatrixWorld();
}

/** Turns a point in the scene into window pixels, using the vector itself as scratch space. */
export function onScreen(v: Vector3, camera: PerspectiveCamera): { x: number; y: number } {
  v.project(camera);
  return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight };
}
