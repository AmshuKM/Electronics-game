// What's in the clock room. Its machines are small copies of the ones on the mat.
import { Group } from 'three';
import { add, ball, brass, paint, rod, softBox, steel, turned } from '../../../src/scene/paint';
import type { MachineId, Part } from '../game/game';
import { machine } from '../machines/lighthouse';
import type { Room, Show } from './towerRoom';

type Id = Extract<MachineId, 'tide' | 'signal' | 'clock' | 'counter' | 'egg'>;

export function clockRoom({ inside, floor, onWall, hang, small, whereabouts }: Room) {
  const white = paint('#f4ead6', { contrast: 0.03 }), wood = paint('#93592e', { angle: 0, wobble: 0.1 }), dark = paint('#7a4a27', { angle: 0, wobble: 0.2 }), partOf = (id: Id, kind: Part['kind']) => machine(id).parts.find(p => p.kind === kind)!;

  const clock = onWall(0, 0.47), hands = hang(clock, partOf('clock', 'clock'), 0.46), gong = new Group();
  gong.position.set(0, 0.29, 0.1);
  clock.add(gong);
  add(gong, turned([[0.09, -0.04], [0.09, -0.035], [0.07, 0], [0.035, 0.035], [0, 0.04]], 24), brass);

  const tide = onWall(0.62, 0.55), depth = hang(tide, partOf('tide', 'board'), 0.3);
  add(tide, softBox(0.035, 0.34, 0.02, 0.005), white, 0.32, 0, 0.02); // the pole that the water climbs
  for (let i = 0; i < 6; i++) add(tide, softBox(0.05, 0.012, 0.025, 0.003), dark, 0.32, -0.14 + i * 0.055, 0.024);
  const signal = onWall(-0.52, 0.55), lamps = hang(signal, partOf('signal', 'signal'), 0.28);

  const door = onWall(-1.03, 0), count = new Group();
  add(door, softBox(0.4, 0.58, 0.06, 0.02), white, 0, 0.3, 0);
  add(door, softBox(0.32, 0.54, 0.05, 0.015), dark, 0, 0.28, 0.02);
  add(door, ball(0.022, 14), brass, 0.11, 0.27, 0.06);
  count.position.set(0, 0.68, 0.02);
  door.add(count);
  const visitors = hang(count, partOf('counter', 'board'), 0.22);

  const table = new Group(), shell = new Group();
  table.position.set(-0.4, floor + 0.02, 0.36);
  inside.add(table);
  add(table, rod(0.24, 0.24, 0.03, 36), wood, 0, 0.16, 0);
  for (const a of [0.5, 2.6, 4.7]) add(table, rod(0.018, 0.022, 0.16, 10), dark, Math.cos(a) * 0.17, 0.08, Math.sin(a) * 0.17);
  const timer = small(table, partOf('egg', 'board'), 0.16, 0.5);
  timer.group.rotation.y = -0.2;
  timer.group.position.set(0.02, 0.19, 0.12);
  shell.position.set(-0.01, 0.28, -0.04);
  table.add(shell);
  add(shell, ball(0.095, 24), paint('#fff3d6', { contrast: 0.02 }, 0.4)).scale.set(1, 1.22, 1);
  add(shell, rod(0.098, 0.098, 0.022, 32), steel, 0, -0.01, 0);
  add(shell, rod(0.045, 0.06, 0.03, 20), brass, 0, -0.1, 0);

  const show: Record<Id, Show> = {
    tide: depth.show, signal: lamps.show, counter: visitors.show,
    clock: ([hand, bell], time, chip) => { hands.show([hand!], time, chip); gong.rotation.z = bell! * Math.sin(time * 46) * 0.14; },
    egg: (power, time) => { timer.show(power.slice(0, 4), time); shell.rotation.z = power[4]! * Math.sin(time * 50) * 0.12; },
  };
  return { show, at: { tide: whereabouts(tide), signal: whereabouts(signal), clock: whereabouts(clock), counter: whereabouts(count), egg: whereabouts(shell) } };
}
