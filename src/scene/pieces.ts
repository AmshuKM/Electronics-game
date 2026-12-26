// What the rooms after the first are built with. Pieces of one colour are joined into one shape, since every shape costs a phone something.
import { Euler, Matrix4, MeshStandardMaterial, Quaternion, Vector3, type BufferGeometry, type Material, type Mesh, type Object3D, type Sprite } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { glowSprite } from './models';
import { add } from './paint';

export const glowing = (colour: string, glow: string) => new MeshStandardMaterial({ color: colour, emissive: glow, emissiveIntensity: 0, roughness: 0.3 });

export type Piece = [shape: BufferGeometry, x?: number, y?: number, z?: number, turn?: [x: number, y: number, z: number]];
const move = new Matrix4(), spin = new Quaternion(), one = new Vector3(1, 1, 1);
/** Several pieces of one colour as one shape. */
export function join(parent: Object3D, material: Material, pieces: Piece[]): Mesh {
  const all = pieces.map(([shape, x = 0, y = 0, z = 0, turn = [0, 0, 0]]) => { const flat = shape.index ? shape.toNonIndexed() : shape; return flat.applyMatrix4(move.compose(new Vector3(x, y, z), spin.setFromEuler(new Euler(...turn)), one)); });
  return add(parent, mergeGeometries(all), material);
}
export function halo(parent: Object3D, x: number, y: number, z: number, colour: string): Sprite { const s = glowSprite(); s.position.set(x, y, z); s.material.color.set(colour); s.material.opacity = 0; s.scale.setScalar(0.001); parent.add(s); return s; }

/** Something that lights up: its glass, and the glow round it. */
export interface Lit { glass: MeshStandardMaterial[]; halo: Sprite }
