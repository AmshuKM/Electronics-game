// The living room as a scene: dark until things are mended, then lit by what works. The stage draws it.
import { AdditiveBlending, CylinderGeometry, DirectionalLight, DoubleSide, HemisphereLight, MathUtils, Mesh, MeshBasicMaterial, PerspectiveCamera, PointLight, Raycaster, Scene, SphereGeometry, SpotLight, Vector2, Vector3 } from 'three';
import type { ThingId } from '../gadgets/house';
import { aim, onScreen, type Look, type Rect, type View } from './camera';
import { buildRoom, STATION, WINDOW } from './furniture';
import { glowSprite } from './models';
import { canvasTexture } from './paint';

/** next: null once the room is finished. made: what its commission asked for has been designed, so it's there to see. ready: its door stands ajar. playing: what has been asked to do its thing, and is still doing it. */
export interface RoomState { on: string[]; next: string | null; made?: true; ready?: true; playing?: string[] }
/** Any room as a scene. Each has names of its own for its things. */
export interface RoomView<Id extends string = ThingId> {
  show(state: RoomState): void;
  /** Where a thing's label goes, in window pixels. */
  where(thing: Id): { x: number; y: number } | null;
  pick(x: number, y: number): Id | null;
}
/** What the stage needs of a room as well: something to move towards, how near it is, and a door that swings, from 0 for as it was to 1 for wide open. */
export type RoomScene<Id extends string = ThingId> = RoomView<Id> & View & { towards(thing: Id): void; approach(near: number): void; swing?(by: number): void };
type Spot = ThingId | 'door';

const WHOLE: Look = { at: new Vector3(-0.25, 1.95, -0.1), yaw: 0.62, pitch: 0.44, halfWidth: 5.6, halfHeight: 3.7 };
const FRAME = 1 / 30; // the room is never quite still, so its small movements are drawn at half speed to spare a phone's battery
const { lerp } = MathUtils;
const LAP = 14; // seconds for the train to go round
const BY_CAT = 0.181, TURN = 1.25; // how far round the track is right in front of the cat, and how far its head turns to each side
const BEAM = 0.62, REACHES = 2.6; // how wide the torch's beam opens, as an angle to each side, and how far it can be seen in the air

// where each label sits, how far a tap reaches, and how big its glow is
const THINGS: Record<Spot, { up: number; beside?: [x: number, z: number]; reach: number; glow: number }> = {
  lamp: { up: 0.22, reach: 0.95, glow: 3.4 }, lights: { up: 1.6, reach: 1.3, glow: 4.6 }, torch: { up: 0.42, reach: 0.42, glow: 1.6 }, book: { up: -0.8, reach: 0.5, glow: 1.7 }, train: { up: -0.35, beside: [0.8, -1.4], reach: 0.55, glow: 2 }, // beside the track, clear of the cat
  door: { up: -0.5, reach: 1, glow: 3.2 },
};
const IDS = Object.keys(THINGS) as Spot[], DOOR = new Vector3(3.14, 1.75, -2.85);

export function* createRoomView(calm: boolean): Generator<void, RoomScene<Spot>> {
  const scene = new Scene(), camera = new PerspectiveCamera(24, 1, 1, 300), room = yield* buildRoom(), { cat, strand, train, book, door } = room, anchors: Record<Spot, Vector3> = { ...room.anchors, door: DOOR };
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

  // the torch: a light that throws shadows, and the beam you can see on its way there
  const { from, towards: way, glass: lens } = room.torch, beam = new SpotLight('#dcebff', 0, 0, BEAM, 0.45, 1.2), flare = glowSprite();
  beam.position.copy(from);
  beam.target.position.copy(from).add(way);
  beam.castShadow = true;
  beam.shadow.mapSize.set(1024, 1024);
  beam.shadow.bias = -0.002;
  beam.shadow.radius = 3;
  beam.shadow.camera.near = 0.1;
  const haze = new Mesh(new CylinderGeometry(Math.tan(BEAM * 0.8) * REACHES, 0.13, REACHES, 40, 1, true).translate(0, REACHES / 2, 0), new MeshBasicMaterial({
    color: '#cfe3ff', transparent: true, opacity: 0, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
    map: canvasTexture(4, 64, g => { const fade = g.createLinearGradient(0, 0, 0, 64); fade.addColorStop(0, '#000'); fade.addColorStop(1, '#fff'); g.fillStyle = fade; g.fillRect(0, 0, 4, 64); }),
  }));
  haze.position.copy(from);
  haze.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), way.clone().normalize());
  flare.position.copy(from);
  flare.material.color.set('#c4dcff');
  scene.add(beam, beam.target, haze, flare);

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
    return { id, ball, home: ball.position.clone() };
  });

  let state: RoomState = { on: [], next: 'lamp' }, near = 0, by: Spot = 'lamp', wide = 0, time = 0, saved = 0, first = true, changing = true;
  let lamp = 0, lights = 0, torch = 0, awake = 0, beckon = 0, rolling = 0, lap = STATION, gaze = 0, reading = 0, ajar = 0;
  const onTrain = targets.find(t => t.id === 'train')!.ball; // a tap can land on the train wherever it is

  function tick(dt: number): ReturnType<View['tick']> {
    if (!calm) time += dt;
    saved += dt;
    if (calm ? !changing : !changing && saved < FRAME) return 'still';
    const passed = saved, ease = (speed: number) => (calm || first ? 1 : 1 - Math.exp(-passed * speed)), towards = (now: number, goal: number, speed: number) => (Math.abs(goal - now) < 0.002 ? goal : now + (goal - now) * ease(speed));
    saved = 0;
    const lampOn = +state.on.includes('lamp'), lightsOn = +state.on.includes('lights'), torchOn = +state.on.includes('torch'), trainOn = +state.on.includes('train'), bookOn = +state.on.includes('book'), finished = +!!state.ready, up = lampOn || trainOn;
    lamp = towards(lamp, lampOn, lamp < lampOn ? 4 : 9);
    lights = towards(lights, lightsOn, 4);
    torch = towards(torch, torchOn, 12);
    awake = towards(awake, up, 3);
    rolling = towards(rolling, trainOn, rolling < trainOn ? 3 : 12);
    const next: Spot | null = (state.next as ThingId | null) ?? (state.ready ? 'door' : null); // once everything works, the door is what's next
    beckon = towards(beckon, next ? 1 : 0, 4);
    reading = towards(reading, bookOn, 6);
    ajar = towards(ajar, finished, 2.5);
    const settled = !wide && lamp === lampOn && lights === lightsOn && torch === torchOn && awake === up && rolling === trainOn && beckon === +!!next && reading === bookOn && ajar === finished;
    changing = !settled;
    first = false;

    room.shade.emissiveIntensity = lamp * 1.05;
    lamplight.intensity = lamp * 17;
    bounce.intensity = lamp * 15;
    twinkle.intensity = lights * 3.2;
    beam.intensity = torch * 60;
    lens.emissiveIntensity = torch * 4;
    haze.material.opacity = torch * 0.28;
    haze.visible = torch > 0;
    flare.material.opacity = torch * 0.9;
    flare.scale.setScalar(torch * 0.9);
    sky.intensity = 0.95 + lamp * 0.5 + lights * 0.12;
    fill.intensity = 0.6 + lamp * 0.35;
    moon.intensity = 430 * (1 - lamp * 0.55);
    strand.forEach(({ glass, halo }, i) => {
      const shine = lights * (calm ? 0.9 : 0.78 + 0.22 * Math.sin(time * (0.8 + (i % 5) * 0.13) + i * 2.4)); // slow, and never together
      glass.emissiveIntensity = shine * 2;
      halo.material.opacity = shine * 0.75;
      halo.scale.setScalar(0.45 + shine * 0.35);
    });

    book.clip.visible = !!state.made;
    book.shine(reading);
    door.open(Math.max(ajar, wide * 4));

    if (calm && trainOn) lap = BY_CAT; else lap = (lap + (calm ? 0 : (rolling * passed) / LAP)) % 1;
    train.place(lap);
    train.lamp.glass.emissiveIntensity = rolling * 3;
    train.lamp.halo.material.opacity = rolling * 0.85;
    train.lamp.halo.scale.setScalar(0.55 * rolling);
    onTrain.position.copy(train.engine.position).setY(0.4);
    onTrain.updateMatrixWorld();

    glow.visible = beckon > 0;
    if (next) {
      glow.position.copy(anchors[next]);
      if (next === 'lamp') glow.position.y -= 0.7;
      if (next === 'lights') glow.position.y += 1.1;
      glow.scale.setScalar(THINGS[next].glow);
    }
    glow.material.opacity = beckon * (calm ? 0.55 : 0.5 + 0.25 * Math.sin(time * 1.7)) * (1 + lamp * 0.35); // it has more to compete with once the lamp is on

    cat.open.visible = awake > 0.5;
    cat.shut.visible = !cat.open.visible;
    cat.head.position.y = lerp(0.3, 0.46, awake);
    // it watches the train as far as its head will turn, then waits for it to come round again
    const there = cat.body.worldToLocal(v.copy(train.engine.position)).sub(cat.head.position), side = Math.atan2(there.x, there.z);
    gaze += ((trainOn ? (Math.abs(side) < TURN ? side : 0) : 0.35 * awake) - gaze) * ease(5);
    cat.head.rotation.y = gaze;
    cat.body.scale.y = 1 + Math.sin(time * 1.1) * 0.012; // breathing
    cat.tail.rotation.y = Math.sin(time * 2.4) * 0.22 * awake;
    return settled ? 'lively' : 'moving';
  }

  const look: Look = { ...WHOLE, at: new Vector3() };
  function point(free: Rect) {
    look.at.lerpVectors(WHOLE.at, targets.find(t => t.id === by)!.home, near);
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
    swing(to) { wide = to; changing = true; },
    where(thing) {
      const { up, beside: [x, z] = [0, 0] } = THINGS[thing];
      v.copy(anchors[thing]).add({ x, y: up, z });
      return onScreen(v, camera);
    },
    pick(x, y) {
      ray.setFromCamera(pointer.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), camera);
      const hit = ray.intersectObjects(targets.map(t => t.ball))[0]?.object;
      return targets.find(t => t.ball === hit)?.id ?? null;
    },
  };
}
