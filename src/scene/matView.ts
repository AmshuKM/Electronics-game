// The mat as a scene: its parts, the meter and its leads, and current on the move. The stage draws it.
import {
  Color, ConeGeometry, DirectionalLight, Group, HemisphereLight, InstancedMesh, Mesh, MeshBasicMaterial, Object3D,
  PerspectiveCamera, PlaneGeometry, PointLight, Raycaster, Scene, SpotLight, Vector2, Vector3,
} from 'three';
import { needle } from '../gadgets/gauge';
import { meterShows, type Gadget, type Game } from '../game/game';
import { COLS, crossesFromA, FLOWING, isBlown, post, ROWS, TRICKLE, TRIMMER_MOST, type Placed, type PostId } from '../mat/board';
import { aim, onScreen, type Rect, type View } from './camera';
import { fuseModel, matModel, meterModel, modelFor, oldMeterModel, postModel, probeModel, REACH, type Hand, type Model } from './models';
import { ball, canvasTexture, darkWire, redWire, through, tube } from './paint';
import { shift, WHOLE, type Zoom } from './zoom';

export type Spot = { post: PostId } | { part: string } | { fuse: true } | { meter: true };
export interface MatView {
  show(game: Game): void;
  /** Where something is, in window pixels. */
  where(spot: Spot): { x: number; y: number } | null;
  pick(x: number, y: number): Spot | null;
  zoom(to: Zoom): void;
  /** Where the whole mat sits when it isn't zoomed, in window pixels. */
  box(): Rect | null;
}

const WIDTH = 7.2, DEPTH = 4.75, PITCH = 1.02;
const MAX_DOTS = 320, DOT_GAP = 0.27, ARROW_GAP = 0.7, DOT_SPEED = 16;
const at = (p: PostId): Vector3 => {
  const [row = 0, col = 0] = (p.match(/\d+/g) ?? []).map(Number);
  return new Vector3((col - 2) * REACH - 0.9, 0, (row - 1.5) * REACH - 0.2);
};
const POSTS = Array.from({ length: ROWS * COLS }, (_, i) => post(Math.floor(i / COLS), i % COLS));
const CENTRE = new Vector3(), METER = new Vector3(2.65, 0, -0.35), FUSE = new Vector3(-0.9, 0, 2.0);

interface Shown { key: string; placed: Placed; model: Model; blown: boolean; amps: number; power: number; glow: number; drop: number; hand: Swing }
/** Where a needle or a dial is along its travel, from 0 to 1, and where it's going. */
interface Swing { at: number; to: number }
const CREEP = 0.008; // how fast the one mark in a trickle goes
const SPIN = 7; // radians a second, on a fresh battery
/** A real motor slows down a lot on a tired battery, so the wheel does too: full speed at 200 mA, a third of that at 150. */
const spin = (amps: number) => (Math.abs(amps) < 0.05 ? 0 : Math.sign(amps) * Math.min(1.5, Math.max(0.12, 1 - (0.2 - Math.abs(amps)) * 13.3)));
const swing = ({ on, from, to }: Hand, at: number) => { on.rotation.y = from + (to - from) * at; };
const FLASH = 1.8, LED_FULL = 0.02; // how bright an LED is as it dies, and the amps that light one fully
/** A meter lead: the probe on its end, where that's going, and the wire back to the meter. */
interface Lead { probe: ReturnType<typeof probeModel>; wire: Mesh; rest: Vector3; tip: Vector3; goal: Vector3; from: string; side: number }

export function createMatView(calm: boolean): MatView & View {
  const scene = new Scene(), camera = new PerspectiveCamera(26, 1, 0.5, 60);

  scene.add(matModel(WIDTH, DEPTH));
  const shade = new Mesh(new PlaneGeometry(WIDTH + 4.5, DEPTH + 4.5), new MeshBasicMaterial({
    transparent: true, depthWrite: false, map: canvasTexture(128, 128, g => {
      const r = g.createRadialGradient(64, 64, 22, 64, 64, 64);
      r.addColorStop(0, 'rgba(6,18,20,.6)');
      r.addColorStop(1, 'rgba(6,18,20,0)');
      g.fillStyle = r;
      g.fillRect(0, 0, 128, 128);
    }),
  }));
  shade.rotation.x = -Math.PI / 2;
  shade.position.set(0, -0.4, 0.35);
  scene.add(shade);
  for (const p of POSTS) { const m = postModel(); m.position.copy(at(p)); scene.add(m); }
  const fuse = fuseModel(), meter = meterModel(), old = oldMeterModel(), oldHand: Swing = { at: 0, to: 0 }, parts = new Group();
  fuse.group.position.copy(FUSE);
  for (const m of [meter, old]) m.group.position.copy(METER);
  scene.add(fuse.group, meter.group, old.group, parts);

  function lead(paint: typeof redWire, side: number): Lead {
    const probe = probeModel(paint), wire = new Mesh(undefined, paint), rest = METER.clone().add(new Vector3(side * 0.35, 0.02, 1.62));
    wire.castShadow = true;
    scene.add(probe.group, wire);
    return { probe, wire, rest, tip: rest.clone(), goal: rest.clone(), from: '', side };
  }
  const red = lead(redWire, -1), black = lead(darkWire, 1);
  const clip = new Mesh(undefined, darkWire); // the black lead when it's fixed to the battery
  clip.castShadow = true;
  scene.add(clip);

  const sky = new HemisphereLight('#cfe6ea', '#4a4036', 1.15), fill = new DirectionalLight('#bcd8e6', 0.7);
  fill.position.set(4, 7, 6);
  const work = new SpotLight('#fff1da', 150, 24, 0.5, 0.7, 2);
  work.position.set(-3.4, 9.5, 2.6);
  work.castShadow = true;
  work.shadow.mapSize.set(1024, 1024);
  work.shadow.bias = -0.0006;
  work.shadow.normalBias = 0.02;
  const lamplight = new PointLight('#ffb768', 0, 0, 2);
  lamplight.castShadow = true;
  lamplight.shadow.mapSize.set(512, 512);
  lamplight.shadow.bias = -0.004;
  lamplight.shadow.camera.near = 0.05;
  scene.add(sky, fill, work, work.target, lamplight);

  const yellow = new MeshBasicMaterial({ color: '#ffe48a', toneMapped: false });
  const marks = new InstancedMesh(calm ? new ConeGeometry(0.1, 0.24, 14) : ball(0.07, 12), yellow, MAX_DOTS);
  marks.frustumCulled = false;
  scene.add(marks);

  const shown = new Map<string, Shown>();
  const mark = new Object3D(), up = new Vector3(0, 1, 0), v = new Vector3();
  let flow = 0, settled = false, gadget: Gadget | null = null, warmth = 0, warmed = 0; // warmth: how much the gadget lights the mat

  function remove(s: Shown) {
    parts.remove(s.model.group);
    s.model.group.traverse(o => { if (o instanceof Mesh) o.geometry.dispose(); });
  }

  function show(game: Game) {
    settled = false;
    if (game.gadget.id !== gadget?.id) { // a different gadget: clear the mat rather than turning one into the other
      for (const s of shown.values()) remove(s);
      shown.clear();
      for (const l of [red, black]) l.tip.copy(l.rest);
    }
    gadget = game.gadget;
    warmth = gadget.warmth(game);
    const seen = new Set<string>(), opening = shown.size === 0;
    for (const placed of game.board.placed) {
      const { part, a, b } = placed, id = part.id;
      const crowded = part.kind === 'wire' && game.board.placed.some(p => p.part.kind !== 'wire' && [p.a, p.b].sort().join() === [a, b].sort().join());
      const snapped = part.kind === 'wire' && !!part.fault && game.did.has('blamed'), blown = isBlown(part);
      const cracked = part.kind === 'resistor' && part.fault === 'open' && game.did.has(`tested:${id}`); // it looks like any other until then
      const key = JSON.stringify([part.kind, part.kind === 'pack' ? [part.volts, part.mah] : part.kind === 'resistor' ? part.ohms : 0, part.kind === 'resistor' && !!part.fault, a, b, crowded, snapped, blown, cracked]);
      seen.add(id);
      let s = shown.get(id);
      if (s?.key !== key) {
        const isNew = !s, died = part.kind === 'led' && blown && !s?.blown && game.event === 'blown';
        if (s) remove(s);
        const from = at(a), to = at(b);
        const model = modelFor(part, { length: from.distanceTo(to), bow: bowOf(from, to, crowded), snapped }, cracked);
        model.group.position.lerpVectors(from, to, 0.5);
        model.group.rotation.y = -Math.atan2(to.z - from.z, to.x - from.x);
        if (model.face) model.face.rotation.y = -model.group.rotation.y;
        parts.add(model.group);
        s = { key, placed, model, blown, amps: 0, power: 0, glow: died && !calm ? FLASH : s?.glow ?? 0, drop: isNew && !opening && !calm ? 1 : 0, hand: s?.hand ?? { at: 0, to: 0 } };
        shown.set(id, s);
      }
      s.placed = placed;
      s.amps = game.reading?.amps(id) ?? 0;
      s.power = part.kind === 'bulb' ? Math.min(1.8, (s.amps ** 2 * part.ohms) / (part.volts ** 2 / part.ohms)) : part.kind === 'led' ? Math.min(1.8, Math.abs(s.amps) / LED_FULL) : 0; // 1 is as bright as it's made to be
      s.hand.to = part.kind === 'trimmer' ? part.ohms / TRIMMER_MOST : part.kind === 'gauge' ? needle(game.reading?.volts(a, b) ?? 0) : 0;
      if (part.kind === 'trimmer' && opening) s.hand.at = s.hand.to;
    }
    for (const [id, s] of shown) if (!seen.has(id)) { remove(s); shown.delete(id); }

    fuse.popped(game.board.fuse === 'popped');
    const { text, unit } = meterShows(game);
    meter.show(text, unit);
    meter.group.visible = game.meter === 'modern';
    old.group.visible = !meter.group.visible;
    const { red: r, black: b } = game.leads, volts = r && b ? game.reading?.volts(r, b) ?? 0 : 0;
    oldHand.to = Math.max(-0.05, Math.min(1.05, volts / 10)); // against its stop at either end
    const two = game.gadget.meter === 'two leads', onto = (p: PostId | null, l: Lead) => { if (p) l.goal.copy(at(p)).setY(0.21); else l.goal.copy(l.rest); };
    const inLoop = game.board.placed.find(p => p.part.id === game.through?.id); // standing in for this wire, so a lead goes on each end of it
    onto(inLoop?.a ?? game.leads.red ?? game.probe, red);
    onto(inLoop?.b ?? game.leads.black, black);
    lamplight.color.set(game.board.placed.some(p => p.part.kind === 'led') ? '#dbeaff' : '#ffb768');
    black.probe.group.visible = black.wire.visible = two;

    const pack = game.board.placed.find(p => p.part.kind === 'pack');
    clip.visible = !!pack && !two;
    if (pack && !two) {
      const end = at(pack.b).setY(0.17);
      clip.geometry.dispose();
      clip.geometry = tube(through([METER.x - 0.3, 0.12, METER.z + 0.88], [METER.x - 0.75, 0.05, 1.72], [0.2, 0.04, 1.72], [end.x + 0.9, 0.05, 1.7], [end.x + 0.2, 0.12, (end.z + 1.7) / 2], [end.x, end.y, end.z]), 0.028, 60);
    }
  }

  /** Wires bend aside when a straight line would cross other posts or lie on a part. */
  function bowOf(from: Vector3, to: Vector3, crowded: boolean): number {
    const dr = Math.round(Math.abs(to.z - from.z) / REACH), dc = Math.round(Math.abs(to.x - from.x) / REACH);
    if (!crowded && gcd(dr, dc) === 1) return 0;
    const towards = v.lerpVectors(from, to, 0.5).z >= -0.2 && dc >= dr ? 1 : -1; // away from the middle of the mat
    return (to.x >= from.x ? 1 : -1) * towards * 0.5;
  }

  let zoom = WHOLE, box: Rect | null = null, nudged = false; // nudged: the camera has moved, but nothing on the mat has
  function point(free: Rect) {
    aim(camera, free, { at: CENTRE, yaw: 0, pitch: PITCH, halfWidth: WIDTH / 2 + 0.45, halfHeight: (DEPTH / 2 + 0.3) * Math.sin(PITCH) + 0.3 }, 1.2);
    const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => onScreen(v.set(x! * (WIDTH / 2 + 0.25), 0, z! * (DEPTH / 2 + 0.25)), camera)), xs = corners.map(c => c.x), ys = corners.map(c => c.y);
    box = { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
    if (zoom.by === 1) return;
    // a closer look at part of the same picture, so labels and taps, which ask this camera, follow by themselves
    const { x, y } = shift(zoom, box), { offsetX, offsetY } = camera.view!;
    camera.setViewOffset(innerWidth, innerHeight, offsetX - x / zoom.by, offsetY - y / zoom.by, innerWidth / zoom.by, innerHeight / zoom.by);
  }

  function where(spot: Spot) {
    if ('post' in spot) v.copy(at(spot.post)).setY(0.14);
    else if ('fuse' in spot) v.copy(FUSE).setY(0.2);
    else if ('meter' in spot) v.copy(METER).setY(0.3);
    else {
      const s = shown.get(spot.part);
      if (!s) return null;
      s.model.path.getPointAt(0.5, v);
      s.model.group.updateMatrixWorld();
      s.model.group.localToWorld(v);
    }
    return onScreen(v, camera);
  }

  const ray = new Raycaster(), pointer = new Vector2();
  function pick(x: number, y: number): Spot | null {
    const near = (spot: Spot) => { const w = where(spot)!; return Math.hypot(w.x - x, w.y - y); };
    const reach = Math.min(22, Math.abs(where({ post: post(0, 1) })!.x - where({ post: post(0, 0) })!.x) * 0.38);
    const closest = POSTS.map(p => ({ p, d: near({ post: p }) })).reduce((m, n) => (n.d < m.d ? n : m));
    if (closest.d < reach) return { post: closest.p };
    if (near({ fuse: true }) < 30) return { fuse: true };
    pointer.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2);
    ray.setFromCamera(pointer, camera);
    if (ray.intersectObject(meter.group, true).length) return { meter: true };
    let hit: Object3D | null = ray.intersectObject(parts, true)[0]?.object ?? null;
    while (hit && hit.parent !== parts) hit = hit.parent;
    for (const [id, s] of shown) if (s.model.group === hit) return { part: id };
    return null;
  }

  function placeMarks() {
    let n = 0;
    for (const s of shown.values()) {
      if (Math.abs(s.amps) < TRICKLE || s.drop > 0) continue;
      const trickle = Math.abs(s.amps) < FLOWING; // one small mark, creeping along
      const { path, group } = s.model, length = path.getLength(), backwards = !crossesFromA(s.placed.part, s.amps);
      const count = trickle ? 1 : Math.max(1, Math.round(length / (calm ? ARROW_GAP : DOT_GAP)));
      mark.scale.setScalar(trickle ? 0.7 : 1);
      group.updateMatrixWorld();
      for (let i = 0; i < count && n < MAX_DOTS; i++) {
        const t = (i + (calm ? 0.5 : (flow * (trickle ? CREEP : Math.abs(s.amps))) % 1)) / count, u = backwards ? 1 - t : t;
        group.localToWorld(path.getPointAt(u, mark.position));
        if (calm) {
          mark.position.y += 0.1;
          v.copy(path.getTangentAt(u)).multiplyScalar(backwards ? -1 : 1).transformDirection(group.matrixWorld);
          mark.quaternion.setFromUnitVectors(up, v);
        }
        mark.updateMatrix();
        marks.setMatrixAt(n++, mark.matrix);
      }
    }
    marks.count = n;
    marks.instanceMatrix.needsUpdate = true;
  }

  const warm = new Color('#ffd9a0'), cool = new Color('#cfe6ea');
  function tick(dt: number): ReturnType<View['tick']> {
    const ease = (speed: number) => (calm ? 1 : 1 - Math.exp(-dt * speed)), wasSettled = settled;
    const flowing = !calm && [...shown.values()].some(s => Math.abs(s.amps) >= TRICKLE);
    if (settled && !flowing && !nudged) return 'still';
    nudged = false;
    settled = [red, black].every(l => l.tip.distanceTo(l.goal) < 0.002);

    flow += dt * DOT_SPEED;
    let shining = 0;
    const move = (hand: Hand, w: Swing) => {
      w.at += (w.to - w.at) * ease(12);
      if (Math.abs(w.to - w.at) > 0.002) settled = false; else w.at = w.to;
      swing(hand, w.at);
    };
    if (old.group.visible) move(old.hand, oldHand);
    v.set(0, 0, 0);
    for (const s of shown.values()) {
      s.drop = Math.max(0, s.drop - dt / 0.35);
      s.model.group.position.y = s.drop ** 2 * 1.3;
      const lean = s.placed.part.kind === 'switch' && s.model.lever ? (s.placed.part.on ? -0.24 : 0.24) - s.model.lever.rotation.z : 0;
      if (s.model.lever) s.model.lever.rotation.z += lean * ease(22);
      if (s.drop > 0 || Math.abs(lean) > 0.002 || Math.abs(s.power - s.glow) > 0.002) settled = false;
      if (s.model.hand) move(s.model.hand, s.hand);
      if (s.model.wheel && !calm) s.model.wheel.rotation.y -= spin(s.amps) * SPIN * dt; // clockwise is forwards
      if (!s.model.glow || s.drop > 0) continue; // nothing lights until it has landed
      s.glow += (s.power - s.glow) * ease(s.power > s.glow ? 5 : 10);
      s.model.glow(s.glow);
      shining += s.glow;
      v.addScaledVector(s.model.group.position, s.glow);
    }
    // one light stands in for all the bulbs, from the middle of the ones that are lit
    if (Math.abs(warmth - warmed) > 0.002) settled = false;
    warmed += (warmth - warmed) * ease(warmth > warmed ? 5 : 10);
    if (shining > 0.001) lamplight.position.copy(v.divideScalar(shining)).setY(0.62);
    lamplight.intensity = warmed * 3.4;
    sky.color.lerpColors(cool, warm, warmed);
    sky.intensity = 1.15 + warmed * 0.5;

    for (const l of [red, black]) follow(l, ease(11));
    placeMarks();
    return wasSettled ? 'lively' : 'moving';
  }

  /** Moves a probe towards its post, and hangs its wire between the probe and the meter. */
  function follow(l: Lead, k: number) {
    l.tip.lerp(l.goal, k);
    l.probe.group.position.copy(l.tip);
    const from = l.tip.toArray().map(n => n.toFixed(2)).join();
    if (from === l.from) return;
    l.from = from;
    l.probe.group.updateMatrixWorld();
    const e = l.probe.tail.getWorldPosition(new Vector3()), x = METER.x + l.side * 0.2 - 0.35, z = METER.z + 0.55;
    l.wire.geometry.dispose();
    l.wire.geometry = tube(through([x, 0.12, z], [x - 0.3, 0.08, z + 0.2], [(x - 0.3 + e.x) / 2, 0.45, (z + 0.35 + e.z) / 2], [e.x, e.y, e.z]), 0.028, 40);
  }

  return { show, where, pick, scene, camera, point, tick, box: () => box, zoom(to) { zoom = to; nudged = true; } };
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
