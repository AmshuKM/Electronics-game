// What's in the radio room: a wireless on its desk, a chart on the wall, a dial for the waves, the visitors' book, and two buoys to practise on.
import { Group } from 'three';
import { add, brass, paint, rod, softBox } from '../../../src/scene/paint';
import type { MachineId, Part } from '../game/game';
import { machine } from '../machines/lighthouse';
import type { Room, Show } from './towerRoom';

type Id = Extract<MachineId, 'radio' | 'chart' | 'link' | 'logbook' | 'buoys'>;

export function radioRoom({ onWall, onFloor, hang, small, whereabouts }: Room) {
  const wood = paint('#93592e', { angle: 0, wobble: 0.1 }), dark = paint('#7a4a27', { angle: 0, wobble: 0.2 }), teal = paint('#1f6d6a', { contrast: 0.05 }), partOf = (id: Id, kind: Part['kind']) => machine(id).parts.find(p => p.kind === kind)!;

  const desk = onFloor(0, -0.36);
  add(desk, softBox(0.54, 0.03, 0.28, 0.01), wood, 0, 0.24, 0);
  for (const x of [-0.23, 0.23]) add(desk, softBox(0.04, 0.24, 0.24, 0.01), dark, x, 0.12, 0);
  const set = small(desk, partOf('radio', 'radio'), 0.32), paper = small(desk, partOf('radio', 'printer'), 0.2), light = small(desk, partOf('radio', 'lamp'), 0.16);
  set.group.position.set(-0.06, 0.255, -0.01);
  paper.group.position.set(0.18, 0.255, 0.03);
  light.group.position.set(-0.23, 0.255, 0.05);

  const chart = onWall(0.6, 0.5), sheet = small(chart, partOf('chart', 'recorder'), 0.4);
  add(chart, softBox(0.42, 0.025, 0.22, 0.008), wood, 0, -0.06, 0.11);
  for (const x of [-0.16, 0.16]) add(chart, softBox(0.02, 0.08, 0.15, 0.006), brass, x, -0.11, 0.08);
  sheet.group.position.set(0, -0.045, 0.11);

  const waves = onWall(-0.6, 0.52), height = hang(waves, partOf('link', 'needle'), 0.33);

  const stand = onFloor(-0.42, 0.2), book = new Group();
  add(stand, rod(0.025, 0.035, 0.24, 14), dark, 0, 0.12, 0);
  add(stand, rod(0.11, 0.12, 0.02, 28), dark, 0, 0.01, 0);
  book.position.set(0, 0.27, 0.02);
  book.rotation.x = 0.55;
  stand.add(book);
  add(book, softBox(0.36, 0.035, 0.24, 0.008), wood, 0, -0.02, 0);
  for (const s of [-1, 1]) add(book, softBox(0.15, 0.012, 0.19, 0.004), paint('#fffdf4', { contrast: 0.02 }), s * 0.078, 0.004, -0.01).rotation.z = s * 0.05;
  const visitors = small(book, partOf('logbook', 'board'), 0.17);
  visitors.group.position.set(0, 0.012, 0.03);

  const pond = onFloor(0.4, 0.2), here = small(pond, partOf('buoys', 'lamp'), 0.2), there = small(pond, partOf('buoys', 'buoy'), 0.26);
  add(pond, rod(0.25, 0.27, 0.1, 40), teal, 0, 0.05, 0);
  add(pond, rod(0.235, 0.235, 0.012, 40), paint('#3b8fa3', { contrast: 0.06, wobble: 2 }), 0, 0.1, 0);
  here.group.position.set(-0.11, 0.09, 0.04);
  there.group.position.set(0.09, 0.09, -0.02);

  const show: Record<Id, Show> = {
    radio: ([sent, lit], time, chip, world) => { set.show([], time, chip, world); paper.show([sent!], time, chip, world); light.show([lit!], time); },
    chart: sheet.show, link: height.show, logbook: visitors.show,
    buoys: ([lit], time, chip, world) => { here.show([lit!], time); there.show([], time, chip, world); },
  };
  return { show, at: { radio: whereabouts(set.group), chart: whereabouts(sheet.group), link: whereabouts(waves), logbook: whereabouts(book), buoys: whereabouts(there.group) } };
}
