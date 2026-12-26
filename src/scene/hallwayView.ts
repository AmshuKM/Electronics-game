// The hallway as a scene, in the middle of the night: what's mended glows, rings and moves in it. The stage draws it.
import { Color, DirectionalLight, HemisphereLight, MathUtils, PerspectiveCamera, PointLight, Scene, SpotLight, Vector3 } from 'three';
import type { View } from './camera';
import { createEyes } from './eyes';
import { buildHallway, HOLE, OUT, PANE } from './hallway';
import { glowSprite } from './models';
import type { Lit } from './pieces';
import { WHOLE, type RoomScene, type RoomState } from './roomView';

export type HallSpot = 'night-light' | 'doorbell' | 'stair-light' | 'door-alarm' | 'porch-light' | 'kitchen-door';
const at = (x: number, y: number, z: number) => new Vector3(x, y, z);
const SPOTS: Record<HallSpot, { label: Vector3; at: Vector3; reach: number; glow: number }> = {
  'night-light': { label: at(-1.05, 0.05, 2.75), at: at(-1.72, 0.32, 2.3), reach: 0.6, glow: 1.9 }, doorbell: { label: at(2.12, 4.5, -2.9), at: at(2.12, 3.7, -2.85), reach: 0.7, glow: 2 }, 'stair-light': { label: at(-3.3, 4.75, 1), at: at(-3.42, 4.1, 0.55), reach: 0.7, glow: 2 },
  'door-alarm': { label: at(-1.7, 0.3, -0.5), at: at(-2.35, 1.3, -1.55), reach: 1.1, glow: 3 }, 'porch-light': { label: at(PANE.x, 1.02, -2.85), at: at(PANE.x, PANE.y + 0.1, -2.95), reach: 0.8, glow: 2.4 }, 'kitchen-door': { label: at(3.14, 1.2, -2.7), at: at(3.14, 1.7, -2.85), reach: 1, glow: 3.2 },
};
const FRAME = 1 / 30; // it's never quite still, so its small movements are drawn at half speed to spare a phone's battery
const FLOOR = at(0.98, 0.075, -2.35), SLOT = at(0.75, 1.33, -2.72); // where the card lies, and the letterbox
const SMALL = 0.66, { lerp, clamp, smoothstep } = MathUtils;
const MOON = new Color('#9fc3e6'), AMBER = new Color('#ffc983'), DAYLIGHT = new Color('#fff3dc');
/** How light it looks, from 0 in the dark to 1 in full daylight. */
const dayness = (lux: number) => clamp((Math.log10(lux) + 1.3) / 4.3, 0, 1), DUSK = 26; // lux, about when a good porch light comes on

export function* createHallwayView(calm: boolean): Generator<void, RoomScene<HallSpot>> {
  const scene = new Scene(), camera = new PerspectiveCamera(24, 1, 1, 300), hall = yield* buildHallway(), { cat, kitchen, toadstool, stair, lantern, alarm, chime, card, mouse, sky } = hall, seat = cat.body.parent!;
  scene.add(hall.group);
  const ambient = new HemisphereLight('#a6bfd8', '#3a4240', 0), fill = new DirectionalLight('#a9c0dc', 0), low = new PointLight('#ffb98a', 0, 0, 1.6), lamp = new PointLight('#ffbe78', 0, 0, 2), bounce = new PointLight('#ffc98a', 0, 0, 1.4), porch = new SpotLight('#9fc3e6', 0, 14, 0.62, 0.5, 1.6);
  fill.position.set(6, 8, 9);
  low.position.copy(toadstool.at).add(at(0, 0.24, 0.45));
  lamp.position.copy(stair.at).add(at(0.12, -0.05, 0));
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(1024, 1024); lamp.shadow.bias = -0.004; lamp.shadow.radius = 5; lamp.shadow.camera.near = 0.32;
  bounce.position.set(0.6, 3.6, 2.4);
  porch.position.set(-1.3, 3.5, -6); porch.target.position.set(0.1, 0, 0.4); // through the window, so it throws the window's shape on the floor
  porch.castShadow = true;
  porch.shadow.mapSize.set(1024, 1024); porch.shadow.bias = -0.001;
  scene.add(ambient, fill, low, lamp, bounce, porch, porch.target);
  const glow = glowSprite(); // draws the eye to what's next
  glow.material.depthTest = false;
  glow.renderOrder = 1;
  scene.add(glow);
  yield;

  const eyes = createEyes<HallSpot>(camera, WHOLE, SPOTS, 'night-light'), sat = seat.position.clone();
  let state: RoomState = { on: [], next: 'night-light' }, sky_: { lux: number; lit: boolean } | null = null, wide = 0, time = 0, saved = 0, first = true, changing = true;
  let night = 0, lit = 0, outside = 0, sounding = 0, ringing = 0, fled = 0, posted = 0, ajar = 0, beckon = 0, day = 0, open = 0;

  const shine = ({ glass, halo }: Lit, by: number, bright: number, size: number) => { for (const g of glass) g.emissiveIntensity = by * bright; halo.material.opacity = by * 0.7; halo.scale.setScalar(0.001 + size * by); };
  function tick(dt: number): ReturnType<View['tick']> {
    if (!calm) time += dt;
    saved += dt;
    if (calm ? !changing : !changing && saved < FRAME) return 'still';
    const passed = saved, still: boolean[] = [], towards = (now: number, goal: number, speed: number) => { const to = calm || first || Math.abs(goal - now) < 0.002 ? goal : now + (goal - now) * (1 - Math.exp(-passed * speed)); still.push(to === goal); return to; };
    saved = 0;
    const is = (id: HallSpot) => +state.on.includes(id), plays = (id: HallSpot) => +!!state.playing?.includes(id), next = (state.next as HallSpot | null) ?? (state.ready ? 'kitchen-door' : null); // once everything works, the door is what's next
    night = towards(night, is('night-light') * +!(sky_ && sky_.lux > 90), 3); // off by day, when an evening is run
    lit = towards(lit, plays('stair-light'), lit < plays('stair-light') ? 6 : 9);
    outside = towards(outside, sky_ ? +sky_.lit : plays('porch-light'), 5); // dark until it's dusk, or it wouldn't be doing its job
    day = towards(day, sky_ ? dayness(sky_.lux) : plays('porch-light') * dayness(DUSK), 8);
    sounding = towards(sounding, plays('door-alarm'), 9);
    open = towards(open, plays('door-alarm'), 6);
    fled = towards(fled, plays('door-alarm'), fled < plays('door-alarm') ? 2.6 : 1.4);
    ringing = towards(ringing, plays('doorbell'), 5);
    posted = towards(posted, is('doorbell'), 2.4);
    ajar = towards(ajar, +!!state.ready, 2.5);
    beckon = towards(beckon, +!!next, 4);
    changing = !!wide || still.some(s => !s);
    first = false;

    shine(toadstool, night, 0.85, 1.5);
    low.intensity = night * 1.8;
    shine(stair, lit, 1.7, 2);
    lamp.intensity = lit * 17;
    bounce.intensity = lit * 13;
    lantern.group.visible = !!state.made || !!sky_;
    shine(lantern, outside, 2.6, 2);
    ambient.intensity = 1.55 + lit * 0.35 + night * 0.12 + outside * 0.15 + day * 0.7;
    fill.intensity = 0.95 + lit * 0.15 + day * 0.5;
    porch.color.copy(MOON).lerp(AMBER, outside).lerp(DAYLIGHT, day * (1 - outside));
    porch.intensity = 16 + outside * 48 + day * 70;
    sky.opacity = day;

    shine(alarm, sounding * (calm ? 0.8 : 0.65 + 0.35 * Math.sin(time * 5)), 1.8, 0.8); // less than once a second
    alarm.group.position.x = calm ? 0 : Math.sin(time * 9) * 0.012 * sounding;
    alarm.leaf.rotation.y = -0.95 * open;
    alarm.shelf.visible = open > 0.1;
    chime.tubes.forEach((t, i) => { t.rotation.z = calm ? 0 : Math.sin(time * (3.1 + i * 0.7)) * 0.13 * ringing; });
    card.visible = posted > 0.01;
    card.position.lerpVectors(SLOT, FLOOR, posted);
    card.rotation.set((1 - posted) * 1.2, 0.5 * posted, 0);

    mouse.position.lerpVectors(HOLE, OUT, night);
    mouse.visible = night > 0.05;
    mouse.position.y = calm ? 0 : Math.max(0, Math.sin(time * 1.3)) * 0.006 * night;
    seat.position.set(sat.x, sat.y + fled * 2.1 + Math.abs(Math.sin(fled * 12)) * 0.12 * (1 - fled), sat.z - fled * 3); // up the stairs, and off
    cat.body.visible = fled < 0.97;
    cat.body.scale.set(SMALL, SMALL * (1 + Math.sin(time * 1.1) * 0.012), SMALL); // breathing
    cat.head.rotation.y = lerp(-0.35, 0.45, night); // it has seen the mouse
    cat.tail.rotation.y = Math.sin(time * 2.4) * 0.22;

    kitchen.open(Math.max(ajar, wide * 4));
    glow.visible = beckon > 0;
    if (next) { glow.position.copy(SPOTS[next].at); glow.scale.setScalar(SPOTS[next].glow); }
    glow.material.opacity = beckon * (calm ? 0.55 : 0.5 + 0.25 * Math.sin(time * 1.7)) * (1 + smoothstep(lit + day, 0, 1) * 0.35);
    return changing ? 'moving' : 'lively';
  }
  return {
    scene, camera, tick, ...eyes,
    show(to) { state = to; changing = true; },
    swing(to) { wide = to; changing = true; },
    evening(as) { sky_ = as; changing = true; },
  };
}
