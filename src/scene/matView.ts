// The mat as a scene: its parts, the meter and its leads, and current on the move. The stage draws it.
import {
  Color, ConeGeometry, DirectionalLight, Group, HemisphereLight, InstancedMesh, Mesh, MeshBasicMaterial, Object3D,
  PerspectiveCamera, PlaneGeometry, PointLight, Raycaster, Scene, SpotLight, Vector2, Vector3,
} from 'three';
import { asOurs, needle } from '../gadgets/gauge';
import { meterShows, type Gadget, type Game } from '../game/game';
import { COLS, crossesFromA, FLOWING, isBlown, isRail, mostOf, post, rowCol, ROWS, TRICKLE, type Placed, type PostId, type Reading } from '../mat/board';
import { aim, onScreen, type Rect, type View } from './camera';
import { steady } from './flash';
import { fuseModel, matModel, meterModel, modelFor, oldMeterModel, postModel, probeModel, REACH, type Hand, type Model, type MoreModels } from './models';
import { ball, blueWire, canvasTexture, darkWire, redWire, through, tube } from './paint';
import { shift, WHOLE, type Zoom } from './zoom';

export type Spot = { post: PostId } | { part: string } | { fuse: true } | { meter: true };
export interface MatView {
  show(game: Game): void;
  /** On a mat with a clock: what flowed in the last few moments, how long they took on the wall, and how fast the mat's clock is going. */
  live(game: Game, moments: readonly Reading[], passed: number, clock: number): void;
  /** Where something is, in window pixels. */
  where(spot: Spot): { x: number; y: number } | null;
  pick(x: number, y: number): Spot | null;
  /** The wire that's drawn here, or near enough for a finger to have meant it. */
  wireAt(x: number, y: number): string | null;
  zoom(to: Zoom): void;
  /** Where the whole mat sits when it isn't zoomed, in window pixels. */
  box(): Rect | null;
}

/** Where everything goes on one kind of mat. */
export interface Layout {
  width: number; depth: number; middle: number; // middle: how far down the mat's own middle is from the middle of its posts
  pitch: number; posts: PostId[]; edge: number; // edge: room kept clear at each side
  /** Where a post is, or the end of a part that also goes to another one, which matters on a long rail. */
  at(p: PostId, other?: PostId, wire?: boolean): Vector3;
  fuse: Vector3;
  meter: Vector3 | null; // null: it isn't on the mat, and its leads come over the top edge
  /** Anything else that's always there. */
  scenery?(): Object3D;
  models?: MoreModels;
  /** Places along a rail that a tap can land on. */
  bars?: { post: PostId; at: Vector3 }[];
}
const PITCH = 1.02;
const MAX_DOTS = 320, DOT_GAP = 0.27, ARROW_GAP = 0.7, DOT_SPEED = 16;
export const GRID = Array.from({ length: ROWS * COLS }, (_, i) => post(Math.floor(i / COLS), i % COLS));
/** The living room's mats: a grid of posts, with the meter lying beside it. */
const PLAIN: Layout = {
  width: 7.2, depth: 4.75, middle: 0, pitch: PITCH, posts: GRID, edge: 0.45,
  at(p) { const [row, col] = rowCol(p); return new Vector3((col - 2) * REACH - 0.9, 0, (row - 1.5) * REACH - 0.2); },
  fuse: new Vector3(-0.9, 0, 2.0), meter: new Vector3(2.65, 0, -0.35),
};

interface Shown { key: string; placed: Placed; model: Model; blown: boolean; amps: number; power: number; glow: number; drop: number; hand: Swing; flow: number[]; calm: ReturnType<typeof steady>; turning: number } // flow: into each leg, smoothed. turning: how fast its wheel goes, if the mat knows
/** Where a needle or a dial is along its travel, from 0 to 1, and where it's going. */
interface Swing { at: number; to: number }
const CREEP = 0.008; // how fast the one mark in a trickle goes
const SPIN = 7; // radians a second, on a fresh battery
const GEARED = 22; // a real one is a blur at 2000 turns a minute, so where its true speed is known it's shown this many times slower
/** A real motor slows down a lot on a tired battery, so the wheel does too: full speed at 200 mA, a third of that at 150. */
const spin = (amps: number) => (Math.abs(amps) < 0.05 ? 0 : Math.sign(amps) * Math.min(1.5, Math.max(0.12, 1 - (0.2 - Math.abs(amps)) * 13.3)));
const swing = ({ on, from, to }: Hand, at: number) => { on.rotation.y = from + (to - from) * at; };
const FLASH = 1.8, LED_FULL = 0.02; // how bright an LED is as it dies, and the amps that light one fully
/** A meter lead: the probe on its end, where that's going, and the wire back to the meter. */
interface Lead { probe: ReturnType<typeof probeModel>; wire: Mesh; rest: Vector3; tip: Vector3; goal: Vector3; from: string; side: number }

/** Follows a current a little late, so that the dots don't jitter. Once it stops they're gone within about half a second, or they'd show a current that isn't there. */
export function keepUp(was: number, to: number, passed: number): number {
  const is = was + (to - was) * (1 - Math.exp(-passed / (Math.abs(to) < TRICKLE ? 0.03 : 0.12)));
  return Math.abs(is) < TRICKLE ? 0 : is;
}

export function createMatView(calm: boolean, { width: WIDTH, depth: DEPTH, middle, pitch, posts: POSTS, edge, at, fuse: FUSE, meter: beside, scenery, models, bars = [] }: Layout = PLAIN): MatView & View {
  const CENTRE = new Vector3(0, 0, middle), METER = beside ?? new Vector3(0.9, 0, middle - DEPTH / 2 - 0.5);
  const scene = new Scene(), camera = new PerspectiveCamera(26, 1, 0.5, 300);

  const mat = matModel(WIDTH, DEPTH);
  mat.position.z = middle;
  scene.add(mat);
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
  shade.position.set(0, -0.4, middle + 0.35);
  scene.add(shade);
  for (const p of POSTS) { const m = postModel(); m.position.copy(at(p)); scene.add(m); }
  const fuse = fuseModel(), meter = meterModel(), old = oldMeterModel(), oldHand: Swing = { at: 0, to: 0 }, parts = new Group();
  fuse.group.position.copy(FUSE);
  for (const m of [meter, old]) m.group.position.copy(METER);
  scene.add(fuse.group, meter.group, old.group, parts);
  if (scenery) scene.add(scenery());

  function lead(paint: typeof redWire, side: number): Lead {
    const probe = probeModel(paint), wire = new Mesh(undefined, paint), rest = METER.clone().add(new Vector3(side * 0.35, 0.02, beside ? 1.62 : 0));
    wire.castShadow = true;
    scene.add(probe.group, wire);
    return { probe, wire, rest, tip: rest.clone(), goal: rest.clone(), from: '', side };
  }
  const red = lead(redWire, -1), black = lead(darkWire, 1), blue = beside ? null : lead(blueWire, 0), leads = blue ? [red, black, blue] : [red, black];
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
  let flow = 0, settled = false, gadget: Gadget | null = null, warmth = 0, warmed = 0, clock = 1, lively = false, rest = 0, stale = true; // rest: with reduced motion, how long the arrows and needles keep still, or they'd twitch with every pulse. warmth: how much the gadget lights the mat. clock: how fast time goes on it
  const soft = steady();

  function remove(s: Shown) {
    parts.remove(s.model.group);
    s.model.group.traverse(o => { if (o instanceof Mesh) o.geometry.dispose(); });
  }

  function show(game: Game) {
    settled = false;
    if (game.gadget.id !== gadget?.id) { // a different gadget: clear the mat rather than turning one into the other
      for (const s of shown.values()) remove(s);
      shown.clear();
      for (const l of leads) l.tip.copy(l.rest);
    }
    gadget = game.gadget;
    warmth = gadget.warmth(game);
    stale = true; rest = Math.min(rest, 0.6);
    const seen = new Set<string>(), opening = shown.size === 0;
    for (const placed of game.board.placed) {
      const { part, a, b } = placed, id = part.id;
      const crowded = part.kind === 'wire' && !isRail(a) && !isRail(b) && game.board.placed.some(p => p.part.kind !== 'wire' && [p.a, p.b].sort().join() === [a, b].sort().join());
      const snapped = part.kind === 'wire' && !!part.fault && game.did.has('blamed'), blown = isBlown(part);
      const cracked = part.kind === 'resistor' && part.fault === 'open' && game.did.has(`tested:${id}`); // it looks like any other until then
      const key = JSON.stringify([part.kind, part.kind === 'pack' ? [part.volts, part.mah] : part.kind === 'resistor' ? part.ohms : 0, part.kind === 'resistor' && !!part.fault, a, b, crowded, snapped, blown, cracked, ...(models && !['wire', 'button', 'door', 'sensor'].includes(part.kind) ? [part.name] : [])]);
      seen.add(id);
      let s = shown.get(id);
      if (s?.key !== key) {
        const isNew = !s, died = part.kind === 'led' && blown && !s?.blown && game.event === 'blown';
        if (s) remove(s);
        const from = at(a, b, part.kind === 'wire'), to = at(b, a, part.kind === 'wire');
        const model = modelFor(part, { length: from.distanceTo(to), bow: bowOf(from, to, crowded), snapped }, cracked, models);
        if (model.whole) model.group.position.copy(model.whole(from, to)); else model.group.position.lerpVectors(from, to, 0.5);
        if (!model.upright) model.group.rotation.y = -Math.atan2(to.z - from.z, to.x - from.x);
        if (model.face) model.face.rotation.y = -model.group.rotation.y;
        parts.add(model.group);
        s = { key, placed, model, blown, amps: 0, power: 0, glow: died && !calm ? FLASH : s?.glow ?? 0, drop: isNew && !opening && !calm ? 1 : 0, hand: s?.hand ?? { at: 0, to: 0 }, flow: s?.flow ?? [], calm: s?.calm ?? steady(), turning: s?.turning ?? 0 };
        shown.set(id, s);
      }
      s.placed = placed;
      if (game.gadget.rails && lively) { if (part.kind === 'trimmer') s.hand.to = part.ohms / mostOf(part); continue; } // live() sees to the rest
      s.amps = game.reading?.amps(id) ?? 0;
      s.power = part.kind === 'bulb' ? Math.min(1.8, (s.amps ** 2 * part.ohms) / (part.volts ** 2 / part.ohms)) : part.kind === 'led' ? Math.min(1.8, Math.abs(s.amps) / LED_FULL) : 0; // 1 is as bright as it's made to be
      s.hand.to = part.kind === 'trimmer' ? part.ohms / mostOf(part) : part.kind === 'gauge' ? needle(asOurs(game.reading?.volts(a, b) ?? 0, part.full)) : 0;
      if (part.kind === 'trimmer' && opening) s.hand.at = s.hand.to;
    }
    for (const [id, s] of shown) if (!seen.has(id)) { remove(s); shown.delete(id); }

    fuse.popped(game.board.fuse === 'popped');
    const { text, unit } = meterShows(game);
    meter.show(text, unit);
    meter.group.visible = !!beside && game.meter === 'modern';
    old.group.visible = !!beside && !meter.group.visible;
    const { red: r, black: b } = game.leads, volts = r && b ? game.reading?.volts(r, b) ?? 0 : 0;
    oldHand.to = Math.max(-0.05, Math.min(1.05, volts / 10)); // against its stop at either end
    const two = game.gadget.meter === 'two leads', onto = (p: PostId | null, l: Lead) => { if (p) l.goal.copy(at(p)).setY(0.21); else l.goal.copy(l.rest); };
    const inLoop = game.board.placed.find(p => p.part.id === game.through?.id); // standing in for this wire, so a lead goes on each end of it
    onto(inLoop?.a ?? game.leads.red ?? game.probe, red);
    onto(inLoop?.b ?? game.leads.black, black);
    lamplight.color.set(game.board.placed.some(p => p.part.kind === 'led') ? '#dbeaff' : '#ffb768');
    black.probe.group.visible = black.wire.visible = two;
    if (blue) onto(game.leads.blue ?? null, blue);
    if (blue) for (const [l, on] of [[red, inLoop?.a ?? game.leads.red], [black, inLoop?.b ?? game.leads.black], [blue, game.leads.blue]] as const) l.probe.group.visible = l.wire.visible = !!on;

    const pack = game.board.placed.find(p => p.part.kind === 'pack');
    clip.visible = !!pack && !two;
    if (pack && !two) {
      const end = at(pack.b).setY(0.17);
      clip.geometry.dispose();
      clip.geometry = tube(through([METER.x - 0.3, 0.12, METER.z + 0.88], [METER.x - 0.75, 0.05, 1.72], [0.2, 0.04, 1.72], [end.x + 0.9, 0.05, 1.7], [end.x + 0.2, 0.12, (end.z + 1.7) / 2], [end.x, end.y, end.z]), 0.028, 60);
    }
  }

  /** A mat with a clock is read many times a second, so this only changes what can change by itself. */
  function live(game: Game, moments: readonly Reading[], passed: number, rate: number) {
    lively = true;
    clock = rate;
    settled = false;
    if ((rest -= passed) <= 0) { stale = true; rest = 1; }
    const many = Math.max(1, moments.length), mean = (of: (r: Reading) => number) => moments.reduce((sum, r) => sum + of(r), 0) / many; // no moments: the mat couldn't be worked out, so nothing flows
    for (const [id, s] of shown) {
      const { part, a, b } = s.placed;
      if (s.model.legs) for (const { leg } of s.model.legs) s.flow[leg] = keepUp(s.flow[leg] ?? 0, mean(r => r.amps(id, leg)), passed);
      s.amps = keepUp(s.amps, mean(r => r.amps(id)), passed);
      if (part.kind === 'bulb') s.power = s.calm(Math.min(1.8, mean(r => r.amps(id) ** 2 * part.ohms) / (part.volts ** 2 / part.ohms)), passed);
      else if (part.kind === 'led') s.power = s.calm(Math.min(1.8, mean(r => Math.abs(r.amps(id))) / LED_FULL), passed);
      else if (part.kind === 'gauge') { if (!calm || stale) s.hand.to = needle(asOurs(mean(r => r.volts(a, b)), part.full)); }
      else if (part.kind === 'motor') s.turning = mean(r => r.speed?.(id) ?? 0);
    }
    warmth = soft(mean(reading => game.gadget.warmth({ ...game, reading })), passed);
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
    aim(camera, free, { at: CENTRE, yaw: 0, pitch, halfWidth: WIDTH / 2 + edge, halfHeight: (DEPTH / 2 + 0.3) * Math.sin(pitch) + (beside ? 0.3 : 0.12) }, 1.2);
    const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => onScreen(v.set(x! * (WIDTH / 2 + 0.25), 0, middle + z! * (DEPTH / 2 + 0.25)), camera)), xs = corners.map(c => c.x), ys = corners.map(c => c.y);
    box = { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
    if (zoom.by === 1) return;
    // a closer look at part of the same picture, so labels and taps, which ask this camera, follow by themselves
    const { x, y } = shift(zoom, box), { offsetX, offsetY } = camera.view!;
    camera.setViewOffset(innerWidth, innerHeight, offsetX - x / zoom.by, offsetY - y / zoom.by, innerWidth / zoom.by, innerHeight / zoom.by);
  }

  function where(spot: Spot) {
    if ('post' in spot) v.copy(at(spot.post)).setY(0.14);
    else if ('fuse' in spot) v.copy(FUSE).setY(0.2);
    else if ('meter' in spot) { if (!beside) return null; v.copy(METER).setY(0.3); }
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
    const closest = [...POSTS.map(p => ({ p, d: near({ post: p }) })), ...bars.map(({ post, at }) => { const w = onScreen(v.copy(at), camera); return { p: post, d: Math.hypot(w.x - x, w.y - y) }; })].reduce((m, n) => (n.d < m.d ? n : m));
    if (closest.d < reach) return { post: closest.p };
    if (near({ fuse: true }) < 30) return { fuse: true };
    pointer.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2);
    ray.setFromCamera(pointer, camera);
    if (beside && ray.intersectObject(meter.group, true).length) return { meter: true };
    let hit: Object3D | null = ray.intersectObject(parts, true)[0]?.object ?? null;
    while (hit && hit.parent !== parts) hit = hit.parent;
    for (const [id, s] of shown) if (s.model.group === hit) return { part: id };
    return null;
  }

  function wireAt(x: number, y: number): string | null {
    let best = 9, id: string | null = null; // pixels
    for (const [wire, { placed, model }] of shown) if (placed.part.kind === 'wire') {
      model.group.updateMatrixWorld();
      const line = Array.from({ length: 17 }, (_, i) => onScreen(model.group.localToWorld(model.path.getPointAt(i / 16, v)), camera));
      line.slice(1).forEach((b, i) => {
        const a = line[i]!, dx = b.x - a.x, dy = b.y - a.y, along = Math.min(1, Math.max(0, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1))), far = Math.hypot(a.x + along * dx - x, a.y + along * dy - y);
        if (far < best) { best = far; id = wire; }
      });
    }
    return id;
  }

  function placeMarks() {
    let n = 0;
    const along = ({ model: { group } }: Shown, path: Model['path'], amps: number, backwards: boolean) => {
      if (Math.abs(amps) < TRICKLE) return;
      const trickle = Math.abs(amps) < FLOWING, length = path.getLength(); // a trickle is one small mark, creeping along
      const count = trickle ? 1 : Math.max(1, Math.round(length / (calm ? ARROW_GAP : DOT_GAP)));
      mark.scale.setScalar(trickle ? 0.7 : 1);
      group.updateMatrixWorld();
      for (let i = 0; i < count && n < MAX_DOTS; i++) {
        const t = (i + (calm ? 0.5 : (flow * (trickle ? CREEP : Math.abs(amps))) % 1)) / count, u = backwards ? 1 - t : t;
        group.localToWorld(path.getPointAt(u, mark.position));
        if (calm) {
          mark.position.y += 0.1;
          v.copy(path.getTangentAt(u)).multiplyScalar(backwards ? -1 : 1).transformDirection(group.matrixWorld);
          mark.quaternion.setFromUnitVectors(up, v);
        }
        mark.updateMatrix();
        marks.setMatrixAt(n++, mark.matrix);
      }
    };
    for (const s of shown.values()) {
      if (s.drop > 0) continue;
      if (s.model.legs) for (const { path, leg } of s.model.legs) along(s, path, s.flow[leg] ?? 0, (s.flow[leg] ?? 0) < 0);
      else along(s, s.model.path, s.amps, !crossesFromA(s.placed.part, s.amps));
    }
    marks.count = n;
    marks.instanceMatrix.needsUpdate = true;
  }

  const warm = new Color('#ffd9a0'), cool = new Color('#cfe6ea');
  function tick(dt: number): ReturnType<View['tick']> {
    const ease = (speed: number) => (calm ? 1 : 1 - Math.exp(-dt * speed)), wasSettled = settled;
    const flowing = !calm && clock > 0 && [...shown.values()].some(s => Math.abs(s.amps) >= TRICKLE || s.model.legs?.some(({ leg }) => Math.abs(s.flow[leg] ?? 0) >= TRICKLE));
    if (settled && !flowing && !nudged) return 'still';
    nudged = false;
    settled = leads.every(l => l.tip.distanceTo(l.goal) < 0.002);

    const pace = clock > 0 ? Math.max(0.2, Math.min(1, clock)) : 0; // on a slowed mat the marks go slower too, but never so slow that they look stopped
    flow += dt * DOT_SPEED * pace;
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
      if (s.model.wheel && !calm) s.model.wheel.rotation.y -= (lively ? (s.turning / GEARED) * pace : spin(s.amps) * SPIN) * dt; // clockwise is forwards
      if (s.model.act?.(s.placed.part, clock > 0 ? s.amps : 0, calm ? 0 : flow, ease(18))) settled = false;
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

    for (const l of leads) follow(l, ease(11));
    if (!calm || !lively || stale) placeMarks();
    stale = false;
    return wasSettled ? 'lively' : 'moving';
  }

  /** Moves a probe towards its post, and hangs its wire between the probe and the meter, or over the top edge. */
  function follow(l: Lead, k: number) {
    l.tip.lerp(l.goal, k);
    l.probe.group.position.copy(l.tip);
    const from = l.tip.toArray().map(n => n.toFixed(2)).join();
    if (from === l.from) return;
    l.from = from;
    l.probe.group.updateMatrixWorld();
    const e = l.probe.tail.getWorldPosition(new Vector3()), x = METER.x + l.side * 0.2 - 0.35, z = METER.z + 0.55;
    l.wire.geometry.dispose();
    l.wire.geometry = beside ? tube(through([x, 0.12, z], [x - 0.3, 0.08, z + 0.2], [(x - 0.3 + e.x) / 2, 0.45, (z + 0.35 + e.z) / 2], [e.x, e.y, e.z]), 0.028, 40)
      : tube(through([l.rest.x, 0.3, l.rest.z], [l.rest.x * 0.7 + e.x * 0.3, 0.62, l.rest.z * 0.6 + e.z * 0.4], [e.x, e.y, e.z]), 0.024, 40);
  }

  return { show, live, where, pick, wireAt, scene, camera, point, tick, box: () => box, zoom(to) { zoom = to; nudged = true; } };
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
