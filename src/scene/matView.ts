// Draws a game: the mat, its parts, the meter, and current on the move.
import {
  ACESFilmicToneMapping, Color, ConeGeometry, DirectionalLight, Group, HemisphereLight, InstancedMesh, Mesh, MeshBasicMaterial, Object3D,
  PerspectiveCamera, PlaneGeometry, PointLight, Raycaster, Scene, SpotLight, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { showVolts, type Game } from '../game/game';
import { COLS, post, ROWS, type Placed, type PostId } from '../mat/board';
import { fuseModel, matModel, meterModel, modelFor, postModel, probeModel, REACH, type Model } from './models';
import { ball, canvasTexture, darkWire, redWire, through, tube } from './paint';

export type Spot = { post: PostId } | { part: string } | { fuse: true };
export interface Rect { x: number; y: number; width: number; height: number }
export interface MatView {
  show(game: Game): void;
  /** Fits the mat into this part of the window. */
  frame(free: Rect): void;
  /** Where something is, in window pixels. */
  where(spot: Spot): { x: number; y: number } | null;
  pick(x: number, y: number): Spot | null;
  /** Runs after each drawn frame. */
  onFrame(fn: () => void): void;
}

const WIDTH = 7.2, DEPTH = 4.75, PITCH = 1.02;
const FULL_POWER = 0.6; // watts that count as a brightly lit bulb
const MAX_DOTS = 160, DOT_GAP = 0.27, ARROW_GAP = 0.7, DOT_SPEED = 16;
const at = (p: PostId): Vector3 => {
  const [row = 0, col = 0] = (p.match(/\d+/g) ?? []).map(Number);
  return new Vector3((col - 2) * REACH - 0.9, 0, (row - 1.5) * REACH - 0.2);
};
const POSTS = Array.from({ length: ROWS * COLS }, (_, i) => post(Math.floor(i / COLS), i % COLS));
const METER = new Vector3(2.65, 0, -0.35), FUSE = new Vector3(-0.9, 0, 2.0);

interface Shown { key: string; placed: Placed; model: Model; amps: number; power: number; glow: number; drop: number }

/** Throws if the browser has no WebGL. */
export function createMatView(canvas: HTMLCanvasElement, calm: boolean): MatView {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = ACESFilmicToneMapping;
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
  const fuse = fuseModel(), meter = meterModel(), probe = probeModel(), parts = new Group();
  fuse.group.position.copy(FUSE);
  meter.group.position.copy(METER);
  scene.add(fuse.group, meter.group, probe.group, parts);
  const redLead = new Mesh(undefined, redWire), blackLead = new Mesh(undefined, darkWire);
  redLead.castShadow = blackLead.castShadow = true;
  scene.add(redLead, blackLead);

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
  const rest = METER.clone().add(new Vector3(-0.35, 0.02, 1.62));
  const tip = rest.clone(), goal = rest.clone(), mark = new Object3D(), up = new Vector3(0, 1, 0), v = new Vector3();
  const listeners: (() => void)[] = [];
  let free: Rect | null = null, aim: Rect | null = null, sized = '', flow = 0, last = performance.now(), settled = false, leadFrom = '';
  const wake = () => { settled = false; };

  function show(game: Game) {
    wake();
    const seen = new Set<string>(), opening = shown.size === 0;
    for (const placed of game.board.placed) {
      const { part, a, b } = placed, id = part.id;
      const crowded = part.kind === 'wire' && game.board.placed.some(p => p.part.kind !== 'wire' && [p.a, p.b].sort().join() === [a, b].sort().join());
      const snapped = !!part.fault && game.did.has('blamed');
      const key = JSON.stringify([part.kind, part.kind === 'pack' ? part.volts : 0, a, b, crowded, snapped]);
      seen.add(id);
      let s = shown.get(id);
      if (s?.key !== key) {
        const isNew = !s;
        if (s) parts.remove(s.model.group);
        const from = at(a), to = at(b);
        const model = modelFor(part, { length: from.distanceTo(to), bow: bowOf(from, to, crowded), snapped });
        model.group.position.lerpVectors(from, to, 0.5);
        model.group.rotation.y = -Math.atan2(to.z - from.z, to.x - from.x);
        parts.add(model.group);
        s = { key, placed, model, amps: 0, power: 0, glow: s?.glow ?? 0, drop: isNew && !opening && !calm ? 1 : 0 };
        shown.set(id, s);
      }
      s.placed = placed;
      s.amps = game.reading?.amps(id) ?? 0;
      s.power = part.kind === 'bulb' ? Math.min(1.4, (s.amps ** 2 * part.ohms) / FULL_POWER) : 0;
    }
    for (const [id, s] of shown) if (!seen.has(id)) { parts.remove(s.model.group); shown.delete(id); }

    fuse.popped(game.board.fuse === 'popped');
    const measured = Object.keys(game.shown).at(-1);
    meter.show(measured ? showVolts(game.shown[measured]!) : '--');
    goal.copy(measured ? at(measured).setY(0.21) : rest);

    const pack = game.board.placed.find(p => p.part.kind === 'pack');
    blackLead.visible = !!pack;
    if (pack) {
      const end = at(pack.b).setY(0.17);
      blackLead.geometry.dispose();
      blackLead.geometry = tube(through([METER.x - 0.3, 0.12, METER.z + 0.88], [METER.x - 0.75, 0.05, 1.72], [0.2, 0.04, 1.72], [end.x + 0.9, 0.05, 1.7], [end.x + 0.2, 0.12, (end.z + 1.7) / 2], [end.x, end.y, end.z]), 0.028, 60);
    }
  }

  /** Wires bend aside when a straight line would cross other posts or lie on a part. */
  function bowOf(from: Vector3, to: Vector3, crowded: boolean): number {
    const dr = Math.round(Math.abs(to.z - from.z) / REACH), dc = Math.round(Math.abs(to.x - from.x) / REACH);
    if (!crowded && gcd(dr, dc) === 1) return 0;
    const towards = v.lerpVectors(from, to, 0.5).z >= -0.2 && dc >= dr ? 1 : -1; // away from the middle of the mat
    return (to.x >= from.x ? 1 : -1) * towards * 0.5;
  }

  function frame(rect: Rect) {
    const size = `${innerWidth}x${innerHeight}`;
    aim = rect;
    if (!free || calm || size !== sized) {
      sized = size;
      renderer.setSize(innerWidth, innerHeight, false);
      camera.aspect = innerWidth / innerHeight;
      point((free = rect));
    }
    wake();
  }

  function point(rect: Rect) {
    const t = Math.tan((camera.fov * Math.PI) / 360), halfWidth = WIDTH / 2 + 0.45, halfHeight = (DEPTH / 2 + 0.3) * Math.sin(PITCH) + 0.3;
    const distance = Math.max((halfWidth * innerHeight) / (rect.width * t), (halfHeight * innerHeight) / (rect.height * t)) + 1.2;
    camera.position.set(0, Math.sin(PITCH) * distance, Math.cos(PITCH) * distance);
    camera.lookAt(0, 0, 0);
    camera.setViewOffset(innerWidth, innerHeight, innerWidth / 2 - (rect.x + rect.width / 2), innerHeight / 2 - (rect.y + rect.height / 2), innerWidth, innerHeight);
    camera.updateMatrixWorld();
  }

  function where(spot: Spot) {
    if ('post' in spot) v.copy(at(spot.post)).setY(0.14);
    else if ('fuse' in spot) v.copy(FUSE).setY(0.2);
    else {
      const s = shown.get(spot.part);
      if (!s) return null;
      s.model.path.getPointAt(0.5, v);
      s.model.group.updateMatrixWorld();
      s.model.group.localToWorld(v);
    }
    v.project(camera);
    return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight };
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
    let hit: Object3D | null = ray.intersectObject(parts, true)[0]?.object ?? null;
    while (hit && hit.parent !== parts) hit = hit.parent;
    for (const [id, s] of shown) if (s.model.group === hit) return { part: id };
    return null;
  }

  function placeMarks() {
    let n = 0;
    for (const s of shown.values()) {
      if (Math.abs(s.amps) < 0.0005 || s.drop > 0) continue;
      const { path, group } = s.model, length = path.getLength(), backwards = s.amps < 0 || s.placed.part.kind === 'pack';
      const count = Math.max(1, Math.round(length / (calm ? ARROW_GAP : DOT_GAP)));
      group.updateMatrixWorld();
      for (let i = 0; i < count && n < MAX_DOTS; i++) {
        const t = (i + (calm ? 0.5 : (flow * Math.abs(s.amps)) % 1)) / count, u = backwards ? 1 - t : t;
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
  function draw(now: number) {
    requestAnimationFrame(draw);
    const dt = Math.min(0.05, (now - last) / 1000), ease = (speed: number) => (calm ? 1 : 1 - Math.exp(-dt * speed));
    last = now;
    const flowing = !calm && [...shown.values()].some(s => Math.abs(s.amps) >= 0.0005);
    if (!free || (settled && !flowing)) return; // nothing is changing, so don't drain a phone's battery
    settled = tip.distanceTo(goal) < 0.002;
    if (aim && aim !== free) {
      const from = free, to = aim, k = ease(9), part = (n: keyof Rect) => from[n] + (to[n] - from[n]) * k;
      const there = (['x', 'y', 'width', 'height'] as const).every(n => Math.abs(to[n] - from[n]) < 0.5);
      point((free = there ? to : { x: part('x'), y: part('y'), width: part('width'), height: part('height') }));
      if (!there) settled = false;
    }

    flow += dt * DOT_SPEED;
    let brightest: Shown | null = null;
    for (const s of shown.values()) {
      s.drop = Math.max(0, s.drop - dt / 0.35);
      s.model.group.position.y = s.drop ** 2 * 1.3;
      const lean = s.placed.part.kind === 'switch' && s.model.lever ? (s.placed.part.on ? -0.24 : 0.24) - s.model.lever.rotation.z : 0;
      if (s.model.lever) s.model.lever.rotation.z += lean * ease(22);
      if (s.drop > 0 || Math.abs(lean) > 0.002 || Math.abs(s.power - s.glow) > 0.002) settled = false;
      if (!s.model.glow) continue;
      s.glow += (s.power - s.glow) * ease(s.power > s.glow ? 5 : 10);
      s.model.glow(s.glow);
      if (!brightest || s.glow > brightest.glow) brightest = s;
    }
    const glow = brightest?.glow ?? 0;
    if (brightest) lamplight.position.copy(brightest.model.group.position).setY(0.62);
    lamplight.intensity = glow * 3.4;
    sky.color.lerpColors(cool, warm, Math.min(1, glow));
    sky.intensity = 1.15 + glow * 0.5;

    tip.lerp(goal, ease(11));
    probe.group.position.copy(tip);
    const from = tip.toArray().map(n => n.toFixed(2)).join();
    if (from !== leadFrom) {
      leadFrom = from;
      probe.group.updateMatrixWorld();
      const e = probe.tail.getWorldPosition(new Vector3());
      redLead.geometry.dispose();
      redLead.geometry = tube(through([METER.x - 0.55, 0.12, METER.z + 0.55], [METER.x - 0.85, 0.08, METER.z + 0.75], [(METER.x - 0.85 + e.x) / 2, 0.45, (METER.z + 0.9 + e.z) / 2], [e.x, e.y, e.z]), 0.028, 40);
    }
    placeMarks();
    scene.updateMatrixWorld();
    renderer.render(scene, camera);
    for (const fn of listeners) fn();
  }
  requestAnimationFrame(draw);

  return { show, frame, where, pick, onFrame: fn => { listeners.push(fn); } };
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
