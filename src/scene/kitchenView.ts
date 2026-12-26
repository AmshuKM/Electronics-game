// The kitchen as a scene, from just before dawn until the sun is up: every repair brings the morning closer. What's mended turns, swings and steams in it. The stage draws it.
import { Color, DirectionalLight, HemisphereLight, MathUtils, PerspectiveCamera, PointLight, Scene, SpotLight, Vector3 } from 'three';
import type { View } from './camera';
import { createEyes } from './eyes';
import { buildKitchen, PAN, PANE, UNDER_HOOD } from './kitchen';
import { glowSprite } from './models';
import { WHOLE, type RoomScene, type RoomState } from './roomView';

export type KitchenSpot = 'desk-fan' | 'hand-mixer' | 'fridge-alarm' | 'kitchen-scale' | 'cooker-fan' | 'music-door';
const at = (x: number, y: number, z: number) => new Vector3(x, y, z);
const SPOTS: Record<KitchenSpot, { label: Vector3; at: Vector3; reach: number; glow: number }> = {
  'desk-fan': { label: at(2.3, 2.42, -2.1), at: at(2.12, 1.7, -2.2), reach: 0.55, glow: 1.9 }, 'hand-mixer': { label: at(0.05, 0.72, 2.1), at: at(-0.1, 1.62, 1), reach: 0.75, glow: 2.2 }, 'fridge-alarm': { label: at(-2.75, 2.72, -1.6), at: at(-2.9, 2, -2.1), reach: 1.05, glow: 3 },
  'kitchen-scale': { label: at(0.2, 0.72, -1.75), at: at(0.08, 1.5, -2.3), reach: 0.42, glow: 1.6 }, 'cooker-fan': { label: at(-0.95, 4.35, -2.2), at: at(-0.95, 3.05, -2.2), reach: 0.8, glow: 2.6 }, 'music-door': { label: at(2.86, 1.2, -2.7), at: at(3.14, 1.7, -2.85), reach: 1, glow: 3.2 },
};
const THINGS = 5; // that bring the morning closer
const FRAME = 1 / 30; // it's never quite still, so its small movements are drawn at half speed to spare a phone's battery
const { lerp, clamp, smoothstep } = MathUtils;
const DUSKY = new Color('#93a9cf'), MORNING = new Color('#ffe9c4'), COLD = new Color('#33404f'), GROUND = new Color('#8a5d3c'), FIRST = new Color('#ff9a5c'), SUNLIGHT = new Color('#ffdf9e');
const FULL = -4.7, STEAM = 2.4; // where the scale's needle points with the flour on it, and seconds for a puff of steam to go up

export function* createKitchenView(calm: boolean): Generator<void, RoomScene<KitchenSpot>> {
  const scene = new Scene(), camera = new PerspectiveCamera(24, 1, 1, 300), room = yield* buildKitchen(), { cat, seat, music, night, sun, curtain, fan, mixer, mess, cake, fridge, scale, hood, ring, steam, robin } = room;
  scene.add(room.group);
  const ambient = new HemisphereLight('#93a9cf', '#33404f', 0), fill = new DirectionalLight('#a9c0dc', 0), beam = new SpotLight('#ff9a5c', 0, 26, 0.24, 0.3, 1.1), bounce = new PointLight('#ffc98a', 0, 0, 1.4), hot = new PointLight('#ff7a3a', 0, 0, 1.8), cold = new PointLight('#cfe8ff', 0, 0, 1.7);
  fill.position.set(6, 8, 9);
  beam.position.set(PANE.x - 1.2, 8.2, -11); beam.target.position.set(1.5, 0, 1.9); // through the window, so it throws the window's shape on the floor
  beam.castShadow = true;
  beam.shadow.mapSize.set(1024, 1024); beam.shadow.bias = -0.0008; beam.shadow.camera.near = 4;
  bounce.position.set(1.2, 3.4, 1.6);
  hot.position.copy(PAN).add(at(0, 0.1, 0.3));
  cold.position.set(-2.9, 1.5, -1.5);
  scene.add(ambient, fill, beam, beam.target, bounce, hot, cold);
  const glow = glowSprite(); // draws the eye to what's next
  glow.material.depthTest = false;
  glow.renderOrder = 1;
  scene.add(glow);
  yield;

  const eyes = createEyes<KitchenSpot>(camera, WHOLE, SPOTS, 'desk-fan'), sat = seat.position.clone(), moved = at(2.3, 0.02, 0.75), turned = seat.rotation.y; // where the cat waits by the fridge, and where it goes once that's no use
  let state: RoomState = { on: [], next: 'desk-fan' }, wide = 0, time = 0, saved = 0, first = true, changing = true, spun = 0, whisked = 0, drawn = 0; // how far each wheel has gone round
  let dawn = 0, blows = 0, mixes = 0, open = 0, rings = 0, weighs = 0, cooks = 0, ajar = 0, beckon = 0, left = 0;

  function tick(dt: number): ReturnType<View['tick']> {
    if (!calm) time += dt;
    saved += dt;
    if (calm ? !changing : !changing && saved < FRAME) return 'still';
    const passed = saved, still: boolean[] = [], towards = (now: number, goal: number, speed: number) => { const to = calm || first || Math.abs(goal - now) < 0.002 ? goal : now + (goal - now) * (1 - Math.exp(-passed * speed)); still.push(to === goal); return to; };
    saved = 0;
    const mended = state.mended ?? [], is = (id: KitchenSpot) => +mended.includes(id), plays = (id: KitchenSpot) => +!!state.playing?.includes(id), next = (state.next as KitchenSpot | null) ?? (state.ready ? 'music-door' : null);
    dawn = towards(dawn, Math.min(1, mended.length / THINGS), 1.2);
    blows = towards(blows, +state.on.includes('desk-fan'), 2.2);
    mixes = towards(mixes, plays('hand-mixer'), 4);
    open = towards(open, plays('fridge-alarm'), open < plays('fridge-alarm') ? 4 : 7);
    rings = towards(rings, +(open > 0.9), 14);
    weighs = towards(weighs, plays('kitchen-scale'), 3);
    cooks = towards(cooks, plays('cooker-fan'), 1.1);
    left = towards(left, is('fridge-alarm'), 1.6);
    ajar = towards(ajar, +!!state.ready, 2.5);
    beckon = towards(beckon, +!!next, 4);
    changing = !!wide || still.some(s => !s);
    first = false;
    if (!calm) { spun += passed * blows * 17; whisked += passed * mixes * 13; drawn += passed * cooks * lerp(3, 15, cooks); }

    // the sky, and what comes through the window
    const up = smoothstep(dawn, 0.35, 1);
    night.opacity = 1 - smoothstep(dawn, 0.02, 0.75);
    sun.material.opacity = up; sun.scale.setScalar(0.001 + 1.7 * up);
    ambient.color.lerpColors(DUSKY, MORNING, dawn); ambient.groundColor.lerpColors(COLD, GROUND, dawn);
    ambient.intensity = lerp(1.35, 2.15, dawn);
    fill.color.lerpColors(DUSKY, MORNING, dawn); fill.intensity = lerp(0.85, 1.25, dawn);
    beam.color.lerpColors(FIRST, SUNLIGHT, up); beam.intensity = 260 * up;
    bounce.intensity = 9 * up;

    fan.blades.rotation.z = -spun;
    curtain.rotation.z = blows * (0.26 + (calm ? 0 : Math.sin(time * 1.9) * 0.05)); curtain.rotation.x = -blows * (0.34 + (calm ? 0 : Math.sin(time * 2.7) * 0.05));
    mess.visible = !is('hand-mixer'); cake.visible = !mess.visible;
    mixer.whisk.rotation.y = whisked;
    mixer.group.position.x = -0.2 + (calm ? 0 : Math.sin(time * 1.3) * 0.05 * mixes); mixer.group.position.z = 0.05 + (calm ? 0 : Math.cos(time * 1.3) * 0.05 * mixes);

    fridge.door.rotation.y = -1.25 * open;
    fridge.inside.color.setRGB(0.16, 0.16, 0.15).lerp(MORNING, open);
    cold.intensity = 7 * open;
    for (const g of fridge.alarm.glass) g.emissiveIntensity = rings * 1.8; // one steady beep, so it doesn't blink
    fridge.alarm.halo.material.opacity = rings * 0.7; fridge.alarm.halo.scale.setScalar(0.001 + 0.8 * rings);

    scale.flour.visible = weighs > 0.02;
    scale.flour.position.y = 0.45 + (1 - weighs) * 0.5;
    scale.needle.rotation.z = FULL * smoothstep(weighs, 0.35, 1) * (1 + (calm ? 0 : Math.sin(time * 7) * 0.03 * (1 - weighs)));

    hood.added.visible = !!state.made;
    hood.blades.rotation.z = -drawn;
    for (const g of ring.glass) g.emissiveIntensity = 0.12 + cooks * 1.6;
    ring.halo.material.opacity = cooks * 0.6; ring.halo.scale.setScalar(0.001 + 0.9 * cooks);
    hot.intensity = cooks * 5;
    steam.forEach((s, i) => { // straight up on a low ring, and drawn into the hood as the fan gets going
      const far = calm ? (i + 0.5) / steam.length : (time / STEAM + i / steam.length) % 1, pull = cooks * far;
      s.position.set(lerp(PAN.x, UNDER_HOOD.x, pull) + Math.sin(far * 6 + i) * 0.06 * (1 - cooks), PAN.y + far * (UNDER_HOOD.y - PAN.y), lerp(PAN.z, UNDER_HOOD.z, pull));
      s.scale.setScalar(0.25 + far * 0.35);
      s.material.opacity = is('cooker-fan') * Math.sin(far * Math.PI) * lerp(0.14, 0.34, cooks);
    });

    robin.visible = !!state.ready;
    robin.rotation.y = 0.5 + (calm ? 0 : Math.round(Math.sin(time * 0.7)) * 0.5);
    seat.position.lerpVectors(sat, moved, left); seat.position.y = sat.y + Math.sin(clamp(left, 0, 1) * Math.PI) * 0.05;
    seat.rotation.y = lerp(turned, -0.35, left);
    cat.body.scale.set(0.72, 0.72 * (1 + Math.sin(time * 1.1) * 0.012), 0.72); // breathing
    cat.head.rotation.y = lerp(lerp(-0.55, -1.1, left), 0.5, open);
    cat.tail.rotation.y = Math.sin(time * 2.4) * 0.22;

    music.open(Math.max(ajar, wide * 4));
    glow.visible = beckon > 0;
    if (next) { glow.position.copy(SPOTS[next].at); glow.scale.setScalar(SPOTS[next].glow); }
    glow.material.opacity = beckon * (calm ? 0.55 : 0.5 + 0.25 * Math.sin(time * 1.7)) * (1 + dawn * 0.35);
    return changing ? 'moving' : 'lively';
  }
  return {
    scene, camera, tick, ...eyes,
    show(to) { state = to; changing = true; },
    swing(to) { wide = to; changing = true; },
  };
}
