// What's in the engine room. Its machines are small copies of the ones on the mat, on shelves and benches.
import type { Group } from 'three';
import { add, brass, paint, rod, softBox } from '../../../src/scene/paint';
import type { MachineId, Part } from '../game/game';
import { machine } from '../machines/lighthouse';
import type { Room, Show } from './towerRoom';

type Id = Extract<MachineId, 'winch' | 'motor' | 'pump' | 'crane' | 'hoist'>;

export function engineRoom({ onWall, onFloor, small, whereabouts }: Room) {
  const wood = paint('#93592e', { angle: 0, wobble: 0.1 }), dark = paint('#26363a', { contrast: 0.03 }), partOf = (id: Id, kind: Part['kind']) => machine(id).parts.find(p => p.kind === kind)!;
  const shelf = (place: Group, wide: number) => { // a board on two brackets
    add(place, softBox(wide, 0.025, 0.24, 0.008), wood, 0, 0, 0.12);
    for (const x of [-wide / 2 + 0.05, wide / 2 - 0.05]) add(place, softBox(0.02, 0.09, 0.16, 0.006), brass, x, -0.055, 0.09);
  };
  const bench = (place: Group, wide: number, high: number) => {
    add(place, softBox(wide, 0.03, 0.28, 0.01), wood, 0, high, 0);
    for (const x of [-wide / 2 + 0.03, wide / 2 - 0.03]) add(place, softBox(0.03, high, 0.24, 0.008), dark, x, high / 2, 0);
  };

  const slope = onWall(0.6, 0.44), davit = onWall(-0.62, 0.42);
  shelf(slope, 0.5);
  shelf(davit, 0.32);
  const boat = small(slope, partOf('winch', 'winch'), 0.25), lifeboat = small(davit, partOf('hoist', 'hoist'), 0.27);
  for (const { group } of [boat, lifeboat]) group.position.set(0, 0, 0.13);

  const middle = onFloor(0, -0.36);
  bench(middle, 0.52, 0.2);
  const lens = small(middle, partOf('motor', 'lens'), 0.36), turns = small(middle, partOf('motor', 'motor'), 0.2);
  lens.group.position.set(0.05, 0.18, 0);
  turns.group.position.set(-0.17, 0.2, 0.04);

  const oil = onFloor(-0.4, 0.2), tank = small(oil, partOf('pump', 'pump'), 0.34);
  add(oil, rod(0.2, 0.22, 0.05, 32), dark, 0, 0.02, 0);
  tank.group.position.y = 0.02;

  const crates = onFloor(0.4, 0.2), jib = small(crates, partOf('crane', 'crane'), 0.34);
  add(crates, softBox(0.4, 0.04, 0.36, 0.012), wood, 0, 0.02, 0);
  jib.group.position.y = 0.02;

  const show: Record<Id, Show> = {
    winch: boat.show, hoist: lifeboat.show, pump: tank.show, crane: jib.show,
    motor: (power, time, chip, world) => { lens.show(power, time, chip, world); turns.show(power, time, chip, world); },
  };
  return { show, at: { winch: whereabouts(boat.group), motor: whereabouts(lens.group), pump: whereabouts(tank.group), crane: whereabouts(jib.group), hoist: whereabouts(lifeboat.group) } };
}
