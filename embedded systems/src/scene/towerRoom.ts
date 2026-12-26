// A room in the tower: one painted band, with a wall that slides away to show what's inside. What's in it is up to each floor.
import { CylinderGeometry, DoubleSide, Group, LatheGeometry, MeshStandardMaterial, Vector2, Vector3, type Material, type Object3D } from 'three';
import { add, canvasTexture, paint, softBox, strokes } from '../../../src/scene/paint';
import type { Chip } from '../chip/chip';
import type { World } from '../chip/world';
import type { Part } from '../game/game';
import { deviceFor, type Device } from './models';

export type Show = (power: number[], time: number, chip?: Chip, world?: World) => void;
export interface Shape {
  floor: number; tall: number; // in the tower's own measurements
  wide: number; top: number; // how far out the wall is, at the bottom and the top
  thick: number;
  facing: number; // the side it opens on
  window: number; // the side its window is on
  outside: Material; frame: Material;
  walls: string; panels: string; rug: string; // colours
}
export type Room = ReturnType<typeof towerRoom>;

const ALL = Math.PI * 2, OPEN = 2.7; // how far round the opening goes

/** Part of the tower's wall, going round from one angle to another. */
const curve = (parent: Object3D, material: Material, low: number, high: number, wideLow: number, wideHigh: number, from: number, wide: number) =>
  add(parent, new LatheGeometry([new Vector2(wideLow, low), new Vector2(wideHigh, high)], 40, from, wide), material);

export function towerRoom(tower: Group, { floor, tall, wide, top, thick, facing, window: windowAt, outside, frame, walls, panels, rug }: Shape) {
  const high = floor + tall, inside = new Group(), front = new Group(), from = facing - OPEN / 2, back = from + OPEN, rest = ALL - OPEN, out = (y: number) => wide + ((top - wide) * (y - floor)) / tall;
  tower.add(inside, front);
  curve(tower, outside, floor - 0.02, high + 0.01, wide, top, back, rest);
  curve(front, outside, floor - 0.02, high + 0.01, wide, top, from, OPEN);

  // the window goes round with the wall it's in, and glows when the room is awake
  const pane = new MeshStandardMaterial({ color: '#16272b', emissive: '#ffb45e', emissiveIntensity: 0, roughness: 0.15 }), window = new Group(), middle = floor + tall * 0.52;
  window.position.y = middle;
  window.rotation.y = windowAt;
  front.add(window);
  add(window, softBox(0.36, 0.48, 0.12, 0.03, 0.12), frame, 0, 0, out(middle));
  add(window, softBox(0.24, 0.35, 0.05, 0.02, 0.09), pane, 0, 0, out(middle) + 0.06).castShadow = false;

  const both = (colour: string) => Object.assign(paint(colour, { contrast: 0.04 }).clone(), { side: DoubleSide }), white = both('#f4ead6'), dark = paint('#7a4a27', { angle: 0, wobble: 0.2 }), rail = floor + 0.24;
  curve(inside, both(panels), floor, rail, wide - thick, out(rail) - thick, back, rest);
  curve(inside, both(walls), rail, high, out(rail) - thick, top - thick, back, rest);
  curve(inside, white, rail - 0.015, rail + 0.02, out(rail) - thick - 0.015, out(rail) - thick - 0.015, back, rest);
  const boards = new MeshStandardMaterial({ roughness: 0.8, map: canvasTexture(512, 512, g => {
    strokes(g, '#a8683a', { count: 500, angle: 0, wobble: 0.06, contrast: 0.05, length: 130 });
    g.fillStyle = 'rgba(60,32,14,.45)';
    for (let i = 0; i < 9; i++) g.fillRect(0, (i * 512) / 9, 512, 4);
  }) }), disc = (parent: Object3D, r: number, high_: number, material: Material | Material[], x: number, y: number, z: number) => add(parent, new CylinderGeometry(r, r, high_, 56), material, x, y, z);
  disc(inside, wide - thick + 0.01, 0.04, [dark, boards, boards], 0, floor, 0);
  disc(tower, top - 0.01, 0.03, dark, 0, high, 0);
  for (const a of [from, back]) add(inside, softBox(0.09, tall, thick + 0.035, 0.02), white, Math.sin(a) * (wide - thick / 2 - 0.0175), floor + tall / 2, Math.cos(a) * (wide - thick / 2 - 0.0175)).rotation.y = a;
  disc(inside, 0.5 * wide / 1.12, 0.012, paint(rug, { contrast: 0.05 }), 0.12, floor + 0.026, 0.2);
  disc(inside, 0.4 * wide / 1.12, 0.014, paint('#f0b93a', { contrast: 0.05 }), 0.12, floor + 0.028, 0.2);

  /** Puts one of the mat's parts in the room, much smaller. */
  function small(place: Object3D, part: Part, size: number, tip = 0): Device {
    const device = deviceFor(part);
    device.group.scale.setScalar(size);
    device.group.rotation.x = tip;
    place.add(device.group);
    return device;
  }
  return {
    inside, floor, small,
    /** A place on the back wall, this far round from the middle of it, with its front towards the middle of the room. */
    onWall(round: number, y: number): Group {
      const a = facing + Math.PI + round, r = out(floor + y) - thick - 0.02, g = new Group();
      g.position.set(Math.sin(a) * r, floor + y, Math.cos(a) * r);
      g.rotation.y = a + Math.PI;
      inside.add(g);
      return g;
    },
    /** Somewhere to stand things, turned to face whoever is looking in. */
    onFloor(x: number, z: number): Group {
      const g = new Group(), turn = facing + 0.2; // the rooms were laid out from where the clock room is seen
      g.position.set(x * Math.cos(turn) + z * Math.sin(turn), floor + 0.02, z * Math.cos(turn) - x * Math.sin(turn));
      g.rotation.y = facing;
      inside.add(g);
      return g;
    },
    /** Stands one of the mat's parts up against a wall. */
    hang: (place: Group, part: Part, size: number) => small(place, part, size, Math.PI / 2),
    whereabouts(of: Object3D): Vector3 { return of.getWorldPosition(new Vector3()); },
    /** 0 is shut and 1 is open. The wall slides round to the back. */
    open(how: number) {
      front.rotation.y = how * Math.PI;
      front.scale.set(1 + how * 0.012, 1, 1 + how * 0.012);
      inside.visible = how > 0.01;
    },
    glow(warm: number) { pane.emissiveIntensity = warm * 1.1; },
  };
}
