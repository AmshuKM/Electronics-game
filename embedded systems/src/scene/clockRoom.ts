// The clock room: the tower's first floor, behind a wall that slides away. Its machines are small copies of the ones on the mat.
import { CylinderGeometry, DoubleSide, Group, LatheGeometry, MeshStandardMaterial, Vector2, Vector3, type Material, type Object3D } from 'three';
import { add, ball, brass, canvasTexture, paint, rod, softBox, steel, strokes, turned } from '../../../src/scene/paint';
import type { Chip } from '../chip/chip';
import type { MachineId, Part } from '../game/game';
import { machine } from '../machines/lighthouse';
import { deviceFor } from './models';

export type Show = (power: number[], time: number, chip?: Chip) => void;
export type ClockRoomId = Extract<MachineId, 'tide' | 'signal' | 'clock' | 'counter' | 'egg'>;

/** The room, in the tower's own measurements: its floor, how tall it is, and how wide at the bottom and the top. */
export const ROOM = { floor: 0.27, tall: 0.83, wide: 1.12, top: 1.04 };
export const FACING = -0.2; // the side it opens on, away from the boathouse
const OPENING = { from: FACING - 1.35, wide: 2.7 }, ALL = Math.PI * 2;

/** Part of the tower's wall, going round from one angle to another. */
export function wall(parent: Object3D, material: Material, low: number, high: number, [wideLow, wideHigh]: [number, number], from: number, wide: number) {
  return add(parent, new LatheGeometry([new Vector2(wideLow, low), new Vector2(wideHigh, high)], 40, from, wide), material);
}
const between = (h: number) => ROOM.wide + ((ROOM.top - ROOM.wide) * (h - ROOM.floor)) / ROOM.tall;

/** Builds the tower's first band with the room inside it. `outside` is its paint. Returns the machines, and how to open the wall. */
export function clockRoom(tower: Group, outside: Material, frame: Material) {
  const { floor, tall, wide, top } = ROOM, high = floor + tall, inside = new Group(), front = new Group(), back = OPENING.from + OPENING.wide, rest = ALL - OPENING.wide;
  tower.add(inside, front);
  wall(tower, outside, floor - 0.02, high + 0.01, [wide, top], back, rest);
  wall(front, outside, floor - 0.02, high + 0.01, [wide, top], OPENING.from, OPENING.wide);

  // the window goes round with the wall it's in, and glows when the room is awake
  const pane = new MeshStandardMaterial({ color: '#16272b', emissive: '#ffb45e', emissiveIntensity: 0, roughness: 0.15 }), window = new Group();
  window.position.y = floor + tall * 0.52;
  window.rotation.y = 0.15;
  front.add(window);
  add(window, softBox(0.36, 0.48, 0.12, 0.03, 0.12), frame, 0, 0, between(window.position.y));
  add(window, softBox(0.24, 0.35, 0.05, 0.02, 0.09), pane, 0, 0, between(window.position.y) + 0.06).castShadow = false;

  const plaster = paint('#ecd9ae', { contrast: 0.03 }).clone(), panels = paint('#1f6d6a', { contrast: 0.05 }).clone(), white = paint('#f4ead6', { contrast: 0.03 }), wood = paint('#93592e', { angle: 0, wobble: 0.1 }), dark = paint('#7a4a27', { angle: 0, wobble: 0.2 });
  plaster.side = panels.side = DoubleSide;
  const rail = floor + 0.24, IN = 0.135; // thick enough to hide the corner of the boathouse, which cuts into the tower
  wall(inside, panels, floor, rail, [wide - IN, between(rail) - IN], back, rest);
  wall(inside, plaster, rail, high, [between(rail) - IN, top - IN], back, rest);
  wall(inside, white, rail - 0.015, rail + 0.02, [between(rail) - IN - 0.015, between(rail) - IN - 0.015], back, rest).material = Object.assign(white.clone(), { side: DoubleSide });
  const boards = new MeshStandardMaterial({ roughness: 0.8, map: canvasTexture(512, 512, g => {
    strokes(g, '#a8683a', { count: 500, angle: 0, wobble: 0.06, contrast: 0.05, length: 130 });
    g.fillStyle = 'rgba(60,32,14,.45)';
    for (let i = 0; i < 9; i++) g.fillRect(0, (i * 512) / 9, 512, 4);
  }) });
  add(inside, new CylinderGeometry(wide - IN + 0.01, wide - IN + 0.01, 0.04, 56), [dark, boards, boards], 0, floor, 0);
  add(tower, new CylinderGeometry(top - 0.01, top - 0.01, 0.03, 56), dark, 0, high, 0);
  for (const a of [OPENING.from, back]) add(inside, softBox(0.09, tall, 0.17, 0.02), white, Math.sin(a) * (wide - 0.085), floor + tall / 2, Math.cos(a) * (wide - 0.085)).rotation.y = a;
  add(inside, new CylinderGeometry(0.5, 0.5, 0.012, 48), paint('#d63f2b', { contrast: 0.05 }), 0.12, floor + 0.026, 0.2);
  add(inside, new CylinderGeometry(0.4, 0.4, 0.014, 48), paint('#f0b93a', { contrast: 0.05 }), 0.12, floor + 0.028, 0.2);

  const show = {} as Record<ClockRoomId, Show>, at = {} as Record<ClockRoomId, Vector3>;
  const partOf = (id: ClockRoomId, kind: Part['kind']) => machine(id).parts.find(p => p.kind === kind)!;
  /** A place on the back wall, this far round from the middle of it, with its front towards the middle of the room. */
  function onWall(round: number, y: number): Group {
    const a = FACING + Math.PI + round, r = between(y) - IN - 0.02, g = new Group();
    g.position.set(Math.sin(a) * r, y, Math.cos(a) * r);
    g.rotation.y = a + Math.PI;
    inside.add(g);
    return g;
  }
  /** Stands one of the mat's parts up against a wall. */
  function hang(place: Group, part: Part, size: number, y = 0) {
    const device = deviceFor(part);
    device.group.scale.setScalar(size);
    device.group.rotation.x = Math.PI / 2;
    device.group.position.set(0, y, 0);
    place.add(device.group);
    return device.show;
  }

  const clock = onWall(0, floor + 0.47), hands = hang(clock, partOf('clock', 'clock'), 0.46), gong = new Group();
  gong.position.set(0, 0.29, 0.1);
  clock.add(gong);
  add(gong, turned([[0.09, -0.04], [0.09, -0.035], [0.07, 0], [0.035, 0.035], [0, 0.04]], 24), brass);
  show.clock = ([hand, bell], time, chip) => { hands([hand!], time, chip); gong.rotation.z = bell! * Math.sin(time * 46) * 0.14; };

  const tide = onWall(0.62, floor + 0.55);
  show.tide = hang(tide, partOf('tide', 'board'), 0.3);
  add(tide, softBox(0.035, 0.34, 0.02, 0.005), white, 0.32, 0, 0.02); // the pole that the water climbs
  for (let i = 0; i < 6; i++) add(tide, softBox(0.05, 0.012, 0.025, 0.003), dark, 0.32, -0.14 + i * 0.055, 0.024);
  const signal = onWall(-0.52, floor + 0.55);
  show.signal = hang(signal, partOf('signal', 'signal'), 0.28);

  const door = onWall(-1.03, floor);
  add(door, softBox(0.4, 0.58, 0.06, 0.02), white, 0, 0.3, 0);
  add(door, softBox(0.32, 0.54, 0.05, 0.015), dark, 0, 0.28, 0.02);
  add(door, ball(0.022, 14), brass, 0.11, 0.27, 0.06);
  const count = new Group();
  count.position.set(0, 0.68, 0.02);
  door.add(count);
  show.counter = hang(count, partOf('counter', 'board'), 0.22);

  const table = new Group();
  table.position.set(-0.4, floor + 0.02, 0.36);
  inside.add(table);
  add(table, rod(0.24, 0.24, 0.03, 36), wood, 0, 0.16, 0);
  for (const a of [0.5, 2.6, 4.7]) add(table, rod(0.018, 0.022, 0.16, 10), dark, Math.cos(a) * 0.17, 0.08, Math.sin(a) * 0.17);
  const timer = deviceFor(partOf('egg', 'board')), shell = new Group();
  timer.group.scale.setScalar(0.16);
  timer.group.rotation.set(0.5, FACING, 0);
  timer.group.position.set(0.02, 0.19, 0.12);
  shell.position.set(-0.01, 0.28, -0.04);
  table.add(timer.group, shell);
  add(shell, ball(0.095, 24), paint('#fff3d6', { contrast: 0.02 }, 0.4)).scale.set(1, 1.22, 1);
  add(shell, rod(0.098, 0.098, 0.022, 32), steel, 0, -0.01, 0);
  add(shell, rod(0.045, 0.06, 0.03, 20), brass, 0, -0.1, 0);
  show.egg = (power, time) => { timer.show(power.slice(0, 4), time); shell.rotation.z = power[4]! * Math.sin(time * 50) * 0.12; };

  tower.updateMatrixWorld(true);
  for (const [id, g] of Object.entries({ clock, tide, signal, counter: count, egg: shell }) as [ClockRoomId, Group][]) at[id] = g.getWorldPosition(new Vector3());

  return {
    show, at,
    /** 0 is shut and 1 is open. The wall slides round to the back. */
    open(how: number) {
      front.rotation.y = how * Math.PI;
      front.scale.set(1 + how * 0.012, 1, 1 + how * 0.012);
      inside.visible = how > 0.01;
    },
    glow(warm: number) { pane.emissiveIntensity = warm * 1.1; },
  };
}
