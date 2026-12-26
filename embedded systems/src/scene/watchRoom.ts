// What's in the watch room: a desk with a screen and an alarm, the ships on the wall, the harbour's lamp and horn, a beacon with its battery, and a buoy that's ready for the winter.
import { add, brass, paint, rod, softBox } from '../../../src/scene/paint';
import type { MachineId, Part } from '../game/game';
import { machine } from '../machines/lighthouse';
import type { Room, Show } from './towerRoom';

type Id = Extract<MachineId, 'desk' | 'ships' | 'harbour' | 'beacon' | 'winter'>;

export function watchRoom({ onWall, onFloor, small, whereabouts }: Room) {
  const wood = paint('#93592e', { angle: 0, wobble: 0.1 }), dark = paint('#7a4a27', { angle: 0, wobble: 0.2 }), partOf = (id: Id, kind: Part['kind']) => machine(id).parts.find(p => p.kind === kind)!;
  /** Two of a machine's parts side by side on a shelf. */
  function shelf(id: Id, round: number, y: number, left: Part['kind'], right: Part['kind'], size: number) {
    const place = onWall(round, y), parts = [small(place, partOf(id, left), size), small(place, partOf(id, right), size)];
    add(place, softBox(0.4, 0.022, 0.2, 0.008), wood, 0, -0.012, 0.1);
    for (const x of [-0.15, 0.15]) add(place, softBox(0.02, 0.07, 0.13, 0.006), brass, x, -0.055, 0.07);
    parts.forEach((p, i) => p.group.position.set(i ? 0.1 : -0.1, 0, 0.1));
    return { place, parts };
  }

  const desk = onFloor(0, -0.32);
  add(desk, softBox(0.48, 0.03, 0.26, 0.01), wood, 0, 0.23, 0);
  for (const x of [-0.2, 0.2]) add(desk, softBox(0.04, 0.23, 0.22, 0.01), dark, x, 0.115, 0);
  const glass = small(desk, partOf('desk', 'screen'), 0.3), bell = small(desk, partOf('desk', 'bell'), 0.15);
  glass.group.position.set(-0.05, 0.245, -0.01);
  bell.group.position.set(0.17, 0.245, 0.04);

  const ships = shelf('ships', 0.72, 0.5, 'channel', 'printer', 0.17), harbour = shelf('harbour', -0.62, 0.5, 'lamp', 'horn', 0.16);

  const stand = onFloor(-0.36, 0.18), pond = onFloor(0.34, 0.18);
  add(stand, softBox(0.3, 0.14, 0.2, 0.02), dark, 0, 0.07, 0);
  const light = small(stand, partOf('beacon', 'lamp'), 0.15), cell = small(stand, partOf('beacon', 'battery'), 0.15);
  light.group.position.set(-0.075, 0.14, 0);
  cell.group.position.set(0.08, 0.14, 0);

  add(pond, rod(0.2, 0.22, 0.1, 40), paint('#1f6d6a', { contrast: 0.05 }), 0, 0.05, 0);
  add(pond, rod(0.187, 0.187, 0.012, 40), paint('#3b8fa3', { contrast: 0.06, wobble: 2 }), 0, 0.1, 0);
  const float = small(pond, partOf('winter', 'lamp'), 0.18), sky = small(pond, partOf('winter', 'daylight'), 0.13);
  float.group.position.set(0.05, 0.09, 0.02);
  sky.group.position.set(-0.1, 0.1, -0.02);

  const show: Record<Id, Show> = {
    desk: ([sent, rings], time, chip, world) => { glass.show([sent!], time, chip, world); bell.show([rings!], time, chip, world); },
    ships: ([sent], time, chip, world) => { ships.parts[0]!.show([], time, chip, world); ships.parts[1]!.show([sent!], time, chip, world); },
    harbour: ([lit, sounds], time, chip, world) => { harbour.parts[0]!.show([lit!], time, chip, world); harbour.parts[1]!.show([sounds!], time, chip, world); },
    beacon: ([lit], time, chip, world) => { light.show([lit!], time, chip, world); cell.show([], time, chip, world); },
    winter: ([lit], time, chip, world) => { float.show([lit!], time, chip, world); sky.show([], time, chip, world); },
  };
  return { show, at: { desk: whereabouts(glass.group), ships: whereabouts(ships.place), harbour: whereabouts(harbour.place), beacon: whereabouts(light.group), winter: whereabouts(float.group) } };
}
