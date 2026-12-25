// The living room as a scene: dark until things are mended, then lit by what works. The stage draws it.
import { DirectionalLight, HemisphereLight, MathUtils, Mesh, MeshBasicMaterial, PerspectiveCamera, PointLight, Raycaster, Scene, SphereGeometry, SpotLight, Vector2, Vector3 } from 'three';
import type { ThingId } from '../gadgets/house';
import { aim, onScreen, type Look, type Rect, type View } from './camera';
import { buildRoom, WINDOW } from './furniture';
import { glowSprite } from './models';

export interface RoomState { fixed: ThingId[]; on: ThingId[]; next: ThingId | null }
export interface RoomView {
  show(state: RoomState): void;
  /** Where a thing's label goes, in window pixels. */
  where(thing: ThingId): { x: number; y: number } | null;
  pick(x: number, y: number): ThingId | null;
}

const WHOLE: Look = { at: new Vector3(-0.25, 1.95, -0.1), yaw: 0.62, pitch: 0.44, halfWidth: 5.6, halfHeight: 3.7 };
const FRAME = 1 / 30; // the room is never quite still, so its small movements are drawn at half speed to spare a phone's battery
const { lerp } = MathUtils;

// where each label sits, how far a tap reaches, and how big its glow is
const THINGS: Record<ThingId, { up: number; side?: number; reach: number; glow: number }> = {
  lamp: { up: 0.22, reach: 0.95, glow: 3.4 }, lights: { up: 0, side: -0.75, reach: 1.3, glow: 4.6 }, torch: { up: 0.42, reach: 0.42, glow: 1.6 }, train: { up: 0.5, reach: 0.55, glow: 2 },
};
const IDS = Object.keys(THINGS) as ThingId[];

export function createRoomView(calm: boolean): RoomView & View & { towards(thing: ThingId): void; approach(near: number): void } {
  const scene = new Scene(), camera = new PerspectiveCamera(24, 1, 1, 300), room = buildRoom(), { cat, strand, anchors } = room;
  scene.add(room.group);

  const sky = new HemisphereLight('#8fc0d6', '#2b3a3a', 0), fill = new DirectionalLight('#8fb8d8', 0);
  fill.position.set(6, 8, 9);
  const moon = new SpotLight('#a9d6f5', 0, 26, 0.34, 0.35, 2);
  moon.position.set(WINDOW.x - 2.4, 8.6, -10.5);
  moon.target.position.set(-0.3, 0, 0.9);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  moon.shadow.bias = -0.0006;
  moon.shadow.camera.near = 3;
  const lamplight = new PointLight('#ffb768', 0, 0, 2), bounce = new PointLight('#ffc98a', 0, 0, 1.4), twinkle = new PointLight('#ffb45e', 0, 0, 2);
  lamplight.position.copy(room.lampBulb);
  lamplight.castShadow = true;
  lamplight.shadow.mapSize.set(1024, 1024);
  lamplight.shadow.bias = -0.004;
  lamplight.shadow.radius = 5;
  lamplight.shadow.camera.near = 0.06;
  bounce.position.set(1.4, 3.6, 2.6);
  twinkle.position.set(WINDOW.x, WINDOW.y + 0.5, -1.7);
  scene.add(sky, fill, moon, moon.target, lamplight, bounce, twinkle);

  const glow = glowSprite(); // draws the eye to the suggested next thing, even through the armchair
  glow.material.depthTest = false;
  glow.renderOrder = 1;
  scene.add(glow);
  const targets = IDS.map(id => { // what a tap can land on: never drawn, only hit
    const ball = new Mesh(new SphereGeometry(THINGS[id].reach, 12, 8), new MeshBasicMaterial());
    ball.position.copy(anchors[id]);
    if (id === 'lamp') ball.position.y -= 0.7;
    if (id === 'lights') ball.position.y += 1;
    ball.visible = false;
    ball.updateMatrixWorld();
    return { id, ball };
  });

  let state: RoomState = { fixed: [], on: [], next: null }, near = 0, by: ThingId = 'lamp', time = 0, saved = 0, first = true, changing = true;
  let lamp = 0, lights = 0, awake = 0, beckon = 0;

  function tick(dt: number): ReturnType<View['tick']> {
    if (!calm) time += dt;
    saved += dt;
    if (calm ? !changing : !changing && saved < FRAME) return 'still';
    const passed = saved, ease = (speed: number) => (calm || first ? 1 : 1 - Math.exp(-passed * speed)), towards = (now: number, goal: number, speed: number) => (Math.abs(goal - now) < 0.002 ? goal : now + (goal - now) * ease(speed));
    saved = 0;
    const lampOn = +state.on.includes('lamp'), lightsOn = +state.on.includes('lights');
    lamp = towards(lamp, lampOn, lamp < lampOn ? 4 : 9);
    lights = towards(lights, lightsOn, 4);
    awake = towards(awake, lampOn, 3);
    beckon = towards(beckon, state.next ? 1 : 0, 4);
    const settled = lamp === lampOn && lights === lightsOn && awake === lampOn && beckon === +!!state.next;
    changing = !settled;
    first = false;

    room.shade.emissiveIntensity = lamp * 1.05;
    lamplight.intensity = lamp * 17;
    bounce.intensity = lamp * 15;
    twinkle.intensity = lights * 3.2;
    sky.intensity = 0.95 + lamp * 0.5 + lights * 0.12;
    fill.intensity = 0.6 + lamp * 0.35;
    moon.intensity = 430 * (1 - lamp * 0.55);
    strand.forEach(({ glass, halo }, i) => {
      const shine = lights * (calm ? 0.9 : 0.78 + 0.22 * Math.sin(time * (0.8 + (i % 5) * 0.13) + i * 2.4)); // slow, and never together
      glass.emissiveIntensity = shine * 2;
      halo.material.opacity = shine * 0.75;
      halo.scale.setScalar(0.45 + shine * 0.35);
    });

    glow.visible = beckon > 0;
    if (state.next) {
      glow.position.copy(anchors[state.next]);
      if (state.next === 'lamp') glow.position.y -= 0.7;
      if (state.next === 'lights') glow.position.y += 1.1;
      glow.scale.setScalar(THINGS[state.next].glow);
    }
    glow.material.opacity = beckon * (calm ? 0.55 : 0.5 + 0.25 * Math.sin(time * 1.7)) * (1 + lamp * 0.35); // it has more to compete with once the lamp is on

    cat.open.visible = awake > 0.5;
    cat.shut.visible = !cat.open.visible;
    cat.head.position.y = lerp(0.3, 0.46, awake);
    cat.head.rotation.y = lerp(0, 0.35, awake);
    cat.body.scale.y = 1 + Math.sin(time * 1.1) * 0.012; // breathing
    cat.tail.rotation.y = Math.sin(time * 2.4) * 0.22 * awake;
    return settled ? 'lively' : 'moving';
  }

  const look: Look = { ...WHOLE, at: new Vector3() };
  function point(free: Rect) {
    look.at.lerpVectors(WHOLE.at, targets.find(t => t.id === by)!.ball.position, near);
    look.halfWidth = lerp(WHOLE.halfWidth, 1.7, near);
    look.halfHeight = lerp(WHOLE.halfHeight, 1.5, near);
    aim(camera, free, look);
  }

  const v = new Vector3(), ray = new Raycaster(), pointer = new Vector2();
  return {
    scene, camera, tick, point,
    show(to) { state = to; changing = true; },
    towards(thing) { by = thing; },
    approach(to) { near = to; },
    where(thing) {
      const { up, side = 0 } = THINGS[thing];
      v.copy(anchors[thing]);
      return onScreen(v.set(v.x + side, v.y + up, v.z), camera);
    },
    pick(x, y) {
      ray.setFromCamera(pointer.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), camera);
      const hit = ray.intersectObjects(targets.map(t => t.ball))[0]?.object;
      return targets.find(t => t.ball === hit)?.id ?? null;
    },
  };
}
