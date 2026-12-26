// What's in the weather room: a chair to read in, two dials on the wall, the log on its desk, and the station by the door.
import { Group } from 'three';
import { add, brass, paint, rod, softBox, turned } from '../../../src/scene/paint';
import type { MachineId, Part } from '../game/game';
import { machine } from '../machines/lighthouse';
import { glowing } from './models';
import type { Room, Show } from './towerRoom';

type Id = Extract<MachineId, 'reading' | 'thermometer' | 'log' | 'wind' | 'station'>;

export function weatherRoom({ onWall, onFloor, hang, small, whereabouts }: Room) {
  const teal = paint('#1f6d6a', { contrast: 0.05 }), wood = paint('#93592e', { angle: 0, wobble: 0.1 }), dark = paint('#7a4a27', { angle: 0, wobble: 0.2 }), partOf = (id: Id, kind: Part['kind']) => machine(id).parts.find(p => p.kind === kind)!;

  const warmth = onWall(0.52, 0.56), degrees = hang(warmth, partOf('thermometer', 'needle'), 0.36);
  const gale = onWall(-0.5, 0.5), knots = hang(gale, partOf('wind', 'needle'), 0.36), cups = new Group();
  cups.position.set(0, 0.17, 0.09);
  gale.add(cups);
  const blowing = small(cups, partOf('wind', 'vane'), 0.17);

  const desk = onFloor(0, -0.5), paper = new Group();
  add(desk, softBox(0.56, 0.035, 0.3, 0.012), wood, 0, 0.27, 0);
  for (const x of [-0.24, 0.24]) add(desk, softBox(0.05, 0.27, 0.26, 0.012), dark, x, 0.13, 0);
  paper.position.set(0, 0.29, 0.02);
  desk.add(paper);
  const log = small(paper, partOf('log', 'printer'), 0.34);

  const chair = onFloor(-0.5, 0.24), shade = new Group();
  chair.rotation.y += 0.7;
  add(chair, softBox(0.3, 0.11, 0.28, 0.035), teal, 0, 0.12, 0);
  add(chair, softBox(0.3, 0.32, 0.08, 0.035), teal, 0, 0.27, -0.13).rotation.x = -0.12;
  for (const x of [-0.16, 0.16]) add(chair, softBox(0.06, 0.2, 0.28, 0.025), teal, x, 0.17, 0);
  shade.position.set(-0.16, 0.5, -0.24); // behind it, over one shoulder
  chair.add(shade);
  add(shade, rod(0.008, 0.008, 0.49, 8), brass, 0, -0.24, 0);
  add(shade, rod(0.07, 0.08, 0.015, 24), brass, 0, -0.49, 0);
  const light = glowing(shade, turned([[0.09, -0.05], [0.055, 0.07], [0, 0.07]], 28), 0, 0, 0, 0.62);

  const stand = onFloor(0.5, 0.18), signal = new Group();
  add(stand, rod(0.17, 0.17, 0.025, 32), wood, 0, 0.2, 0);
  add(stand, rod(0.025, 0.035, 0.2, 14), dark, 0, 0.1, 0);
  add(stand, rod(0.09, 0.1, 0.02, 24), dark, 0, 0.01, 0);
  signal.position.set(0, 0.21, 0);
  stand.add(signal);
  const lit = small(signal, partOf('station', 'lamp'), 0.24), outside = small(signal, partOf('station', 'vane'), 0.15);
  lit.group.position.x = -0.07;
  outside.group.position.set(0.1, 0, 0.02);

  const show: Record<Id, Show> = {
    reading: ([power]) => light(power!), thermometer: degrees.show, log: log.show,
    wind: (power, time, chip, world) => { knots.show(power, time); blowing.show([], time, chip, world); },
    station: ([, lamp], time, chip, world) => { lit.show([lamp!], time); outside.show([], time, chip, world); },
  };
  return { show, at: { reading: whereabouts(shade), thermometer: whereabouts(warmth), log: whereabouts(paper), wind: whereabouts(gale), station: whereabouts(signal) } };
}
