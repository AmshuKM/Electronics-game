// The mat as a scene: a chip big enough to draw on, its switches, and the thing it works. The stage draws it.
import {
  BoxGeometry, Color, DirectionalLight, Group, HemisphereLight, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera,
  Plane, PlaneGeometry, PointLight, Raycaster, Scene, SpotLight, Vector2, Vector3, type Material,
} from 'three';
import { aim, onScreen, type Rect, type View } from '../../../src/scene/camera';
import { matModel } from '../../../src/scene/models';
import { shift, WHOLE, type Zoom } from '../../../src/scene/zoom';
import { add, brass, canvasTexture, copper, darkWire, paint, redWire, rod, softBox, strokes, through, tube } from '../../../src/scene/paint';
import type { Level } from '../chip/circuit';
import { at, BLUE, GREEN, JOINT, read, RED, YELLOW, type Spot } from '../chip/drawing';
import { outputOf, sizeFor, type ChipId, type Game } from '../game/game';
import { brightness, lever, thingFor, type Thing } from './models';

export interface TileView extends View {
  /** The cursor is the square that the keyboard or the mouse is on. */
  show(game: Game, cursor: Spot | null): void;
  /** Where the label goes for an input's switch, for the thing that the chip works, or for a rail, in window pixels. */
  where(what: number | 'output' | 'power' | 'ground'): { x: number; y: number } | null;
  /** The square that's here, or null off the tile. */
  spotAt(x: number, y: number): Spot | null;
  leverAt(x: number, y: number): number | null;
  /** The part of the window that the tile covers. */
  frame(): Rect;
  zoom(to: Zoom): void;
}

const WIDTH = 5.9, DEPTH = 5.1, PITCH = 1.1, MIDDLE = 0.62, BACK = -1.78; // where the tile's middle and the row of things behind it are, from front to back
const WIDEST = 5.3, DEEPEST = 3.45, BIGGEST = 0.42;
const FLOOR = 0.1; // the top of the silicon

/** How each layer looks: how much of a square it fills, how high it lies, and how thick it is. */
const LAYERS = [
  { layer: GREEN, wide: 0.86, y: FLOOR + 0.02, tall: 0.04 }, { layer: YELLOW, wide: 0.86, y: FLOOR + 0.02, tall: 0.04 },
  { layer: RED, wide: 0.5, y: FLOOR + 0.075, tall: 0.07 }, { layer: BLUE, wide: 0.5, y: FLOOR + 0.16, tall: 0.06 },
] as const;
const topOf = (l: (typeof LAYERS)[number]) => l.y + l.tall / 2;

// textured as well as coloured, so that nobody has to go by colour alone
const pattern = (colour: string, mark: (g: CanvasRenderingContext2D) => void) => new MeshStandardMaterial({ roughness: 0.75, map: canvasTexture(128, 128, g => { strokes(g, colour, { count: 60, contrast: 0.05 }); mark(g); }) });
const dots = (g: CanvasRenderingContext2D) => { g.fillStyle = '#24451f66'; for (const [x, y] of [[32, 32], [96, 32], [32, 96], [96, 96]] as const) { g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); } };
const stripes = (g: CanvasRenderingContext2D) => { g.strokeStyle = '#7a4d0055'; g.lineWidth = 9; for (let x = -128; x < 128; x += 43) { g.beginPath(); g.moveTo(x, 128); g.lineTo(x + 128, 0); g.stroke(); } };
const plain = () => {};

export function createTileView(calm: boolean): TileView {
  const scene = new Scene(), camera = new PerspectiveCamera(26, 1, 0.5, 60), tile = new Group(), around = new Group(), drawn = new Group();
  scene.add(matModel(WIDTH, DEPTH), tile, around);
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

  const sky = new HemisphereLight('#d6e8ea', '#4a4036', 1.35), fill = new DirectionalLight('#bcd8e6', 0.8), work = new SpotLight('#fff1da', 130, 24, 0.52, 0.7, 2), glow = new PointLight('#ffb768', 0, 0, 2);
  fill.position.set(4, 7, 6);
  work.position.set(-3.4, 9.5, 2.6);
  work.castShadow = true;
  work.shadow.mapSize.set(1024, 1024);
  work.shadow.bias = -0.0006;
  work.shadow.normalBias = 0.02;
  scene.add(sky, fill, work, work.target, glow);

  const box = new BoxGeometry(1, 1, 1);
  const paints: Record<number, Material> = { [GREEN]: pattern('#5f9e4c', dots), [YELLOW]: pattern('#eeb330', stripes), [RED]: pattern('#d63f2b', plain), [BLUE]: pattern('#3f86bd', plain) };
  const shine = new MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), mark = new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.45, depthWrite: false });
  const ring = new Group(); // round the square that the cursor is on
  for (const [x, z, w, d] of [[0, -0.5, 1.1, 0.1], [0, 0.5, 1.1, 0.1], [-0.5, 0, 0.1, 1.1], [0.5, 0, 0.1, 1.1]] as const) { const side = new Mesh(box, new MeshBasicMaterial({ color: '#ffffff', toneMapped: false })); side.position.set(x, 0, z); side.scale.set(w, 0.3, d); ring.add(side); }
  tile.add(drawn, ring);

  let game: Game | null = null, built: ChipId | null = null, thing: Thing | null = null, levers: ReturnType<typeof lever>[] = [], thrown: number[] = [], cell = 0.4, wide = 1, tall = 1, power = 0, time = 0, changed = true;
  const middle = (n: number, count: number) => (n - (count - 1) / 2) * cell, leverX = (i: number) => -2.3 + i * (levers.length > 2 ? 1.25 : 1.85), thingX = 1.75;

  /** The tile, its switches and the thing it works, which stay the same for as long as this chip is on the mat. */
  function build({ chip }: Game) {
    for (const o of [...around.children]) { around.remove(o); o.traverse(m => { if (m instanceof Mesh) m.geometry.dispose(); }); }
    ({ wide, tall } = sizeFor(chip));
    cell = Math.min(WIDEST / wide, DEEPEST / tall, BIGGEST);
    tile.position.set(0, 0, MIDDLE);
    const w = wide * cell, d = tall * cell, slab = new Group();
    slab.position.copy(tile.position);
    around.add(slab);
    add(slab, softBox(w + 0.2, d + 0.2, 0.12, 0.035, 0.07), paint('#22324a', { contrast: 0.03 }, 0.5), 0, 0.03, 0).rotation.x = -Math.PI / 2;
    const face = canvasTexture(wide * 48, tall * 48, g => {
      strokes(g, '#2b3f5c', { count: 420, contrast: 0.02, wobble: 3 });
      if (chip.factory?.well) { // silicon of another kind, with a dashed edge so that nobody needs to see the colour
        g.fillStyle = 'rgba(150,120,190,.34)';
        g.fillRect(0, 0, wide * 48, chip.factory.well * 48);
        g.strokeStyle = 'rgba(232,214,255,.75)';
        g.lineWidth = 5;
        g.setLineDash([26, 14]);
        g.beginPath(); g.moveTo(0, chip.factory.well * 48); g.lineTo(wide * 48, chip.factory.well * 48); g.stroke();
        g.setLineDash([]);
      }
      g.strokeStyle = 'rgba(190,215,235,.16)';
      g.lineWidth = 2;
      for (let x = 0; x <= wide; x++) { g.beginPath(); g.moveTo(x * 48, 0); g.lineTo(x * 48, tall * 48); g.stroke(); }
      for (let y = 0; y <= tall; y++) { g.beginPath(); g.moveTo(0, y * 48); g.lineTo(wide * 48, y * 48); g.stroke(); }
    });
    add(slab, new PlaneGeometry(w, d), new MeshStandardMaterial({ map: face, roughness: 0.45, metalness: 0.15 }), 0, FLOOR - 0.005, 0).rotation.x = -Math.PI / 2;

    const inputs = chip.pads.filter(p => p.is === 'input');
    levers = inputs.map(() => lever());
    levers.forEach((l, i) => {
      const x = leverX(i), z = MIDDLE + middle(inputs[i]!.at[1], tall), edge = -w / 2 - 0.04;
      l.group.position.set(x, 0, BACK);
      around.add(l.group);
      const lane = -WIDTH / 2 + 0.12 + (inputs.length - 1 - i) * 0.09; // the one with further to go keeps to the outside
      add(around, tube(through([x, 0.1, BACK + 0.17], [x - 0.04, 0.05, BACK + 0.42], [(x + lane) / 2, 0.05, BACK + 0.52], [lane, 0.05, BACK + 0.85], [lane, 0.05, z - 0.3], [(lane + edge) / 2, 0.08, z], [edge, 0.13, z]), 0.028, 70), [redWire, copper, darkWire][i]!);
    });
    thrown = levers.map(() => 0);
    thing = thingFor(chip.id);
    thing.group.position.set(thingX, 0, BACK);
    around.add(thing.group);
    glow.position.set(thingX, 0.9, BACK + 0.5);
    const out = chip.pads.find(p => p.is === 'output')!, z = MIDDLE + middle(out.at[1], tall), lane = WIDTH / 2 - 0.12;
    add(around, tube(through([w / 2 + 0.04, 0.13, z], [(lane + w / 2) / 2, 0.08, z], [lane, 0.05, z - 0.3], [lane, 0.05, BACK + 0.85], [thingX + 0.5, 0.05, BACK + 0.45], [thingX, 0.06, BACK + 0.12]), 0.028, 70), darkWire);
    for (const pad of chip.pads) if (pad.is === 'input' || pad.is === 'output') { // a brass foot that reaches over the edge
      const side = pad.is === 'input' ? -1 : 1;
      add(slab, softBox(cell * 0.7 + 0.12, 0.04, cell * 0.72, 0.012), brass, side * (w / 2 - cell * 0.25), FLOOR + 0.02, middle(pad.at[1], tall));
    }
  }

  /** Boxes that join up into strips: a middle for each square, and an arm to each neighbour that it's joined to. */
  function boxes(has: (spot: Spot) => boolean, of: { wide: number; y: number; tall: number }, arms: 'all' | 'line' | 'none' = 'all'): Matrix4[] {
    const out: Matrix4[] = [], size = of.wide * cell, gap = cell - size;
    const put = (x: number, z: number, w: number, d: number) => out.push(new Matrix4().makeScale(w, of.tall, d).setPosition(x, of.y, z));
    for (let y = 0; y < tall; y++) for (let x = 0; x < wide; x++) {
      if (!has([x, y])) continue;
      const cx = middle(x, wide), cz = middle(y, tall), right = has([x + 1, y]), down = has([x, y + 1]);
      put(cx, cz, size, size);
      if (arms === 'none') continue;
      if (right) put(cx + cell / 2, cz, gap, size);
      const flat = arms === 'line' && [y, y + 1].every(r => has([x - 1, r]) || has([x + 1, r])); // a strip two squares deep gets two lines along it, not a ladder
      if (down && !flat) put(cx, cz + cell / 2, size, gap);
      if (arms === 'all' && right && down && has([x + 1, y + 1])) put(cx + cell / 2, cz + cell / 2, gap, gap);
    }
    return out;
  }
  function instances(matrices: Matrix4[], material: Material, colours?: Color[], shadows = true) {
    if (!matrices.length) return;
    const mesh = new InstancedMesh(box, material, matrices.length);
    matrices.forEach((m, i) => { mesh.setMatrixAt(i, m); if (colours) mesh.setColorAt(i, colours[i]!); });
    mesh.castShadow = mesh.receiveShadow = shadows;
    drawn.add(mesh);
  }

  /** What each wire carries, as a line along its top: whole for a 1, dotted for one that's weak or left over, and red where it's being fought over. */
  const LINES: Partial<Record<Level, { colour: string; wide: number; whole: boolean }>> = {
    1: { colour: '#fff4c2', wide: 0.15, whole: true }, 'weak 1': { colour: '#fff4c2', wide: 0.16, whole: false }, 'kept 1': { colour: '#a8e4ff', wide: 0.16, whole: false }, fight: { colour: '#ff7a4d', wide: 0.24, whole: true },
  };

  /** The strips, the joints, and what they carry. */
  function redraw(g: Game) {
    for (const o of [...drawn.children]) { drawn.remove(o); if (o instanceof InstancedMesh) o.dispose(); }
    const squares = read(g.drawing)!, net = g.circuit.net, levelOf = (spot: Spot, layer: number) => { const n = net(spot, layer); return n < 0 ? null : g.now.levels[n]!; };
    for (const look of LAYERS) {
      const has = (spot: Spot) => (at(squares, spot) & look.layer) !== 0;
      instances(boxes(has, look), paints[look.layer]!);
      for (const [level, line] of Object.entries(LINES) as [Level, NonNullable<(typeof LINES)[Level]>][]) {
        const matrices = boxes(spot => has(spot) && levelOf(spot, look.layer) === level, { wide: line.wide, y: topOf(look) + 0.006, tall: 0.012 }, line.whole ? 'line' : 'none');
        instances(matrices, shine, matrices.map(() => new Color(line.colour)), false);
      }
      if (g.looked && g.looked.net >= 0) instances(boxes(spot => has(spot) && net(spot, look.layer) === g.looked!.net, { wide: look.wide + 0.12, y: look.y + 0.01, tall: look.tall + 0.012 }), mark, undefined, false);
    }
    if (g.factory) made(squares, g);
    const joints: Matrix4[] = [];
    squares.forEach((row, y) => row.forEach((s, x) => { if (s & JOINT) joints.push(new Matrix4().makeScale(cell, 1, cell).setPosition(middle(x, wide), FLOOR + 0.115, middle(y, tall))); }));
    if (joints.length) {
      const mesh = new InstancedMesh(stud, brass, joints.length);
      joints.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.castShadow = true;
      drawn.add(mesh);
    }
  }
  /** What the factory did to it: corners that have run together, and strip showing past red that fell short. Then a frame round each square that breaks a rule, once they've been checked. */
  function made(squares: number[][], g: Game) {
    const { broken } = g.factory!, close = broken.get('close') ?? [], put = (x: number, y: number, z: number, w: number, d: number, h: number) => new Matrix4().makeScale(w, h, d).setPosition(x, y, z);
    for (const look of LAYERS) {
      const blots = close.flatMap(([x, y]) => [[1, 1], [-1, 1]].filter(([dx, dy]) => at(squares, [x, y]) & look.layer && at(squares, [x + dx!, y + dy!]) & look.layer && !(at(squares, [x + dx!, y]) & look.layer) && !(at(squares, [x, y + dy!]) & look.layer))
        .map(([dx, dy]) => put(middle(x + dx! / 2, wide), look.y, middle(y + dy! / 2, tall), cell * 0.66, cell * 0.66, look.tall * 0.96)));
      instances(blots, paints[look.layer]!);
      if (look.layer !== GREEN && look.layer !== YELLOW) continue;
      const slivers = (broken.get('flush') ?? []).filter(s => at(squares, s) & look.layer).flatMap(([x, y]) => [[1, 0], [0, 1], [-1, 0], [0, -1]].filter(([dx, dy]) => !(at(squares, [x + dx!, y + dy!]) & (GREEN | YELLOW | RED)))
        .map(([dx, dy]) => put(middle(x, wide) + dx! * cell * 0.36, FLOOR + 0.118, middle(y, tall) + dy! * cell * 0.36, cell * (dx ? 0.15 : 0.62), cell * (dy ? 0.15 : 0.62), 0.03)));
      instances(slivers, paints[look.layer]!);
    }
    if (!g.did.has('checked')) return;
    const all = new Map([...broken.values()].flat().map(s => [s.join(), s])), size = cell * 1.02;
    instances([...all.values()].flatMap(([x, y]) => [[0, -0.5, 1.12, 0.12], [0, 0.5, 1.12, 0.12], [-0.5, 0, 0.12, 1.12], [0.5, 0, 0.12, 1.12]].map(([dx, dz, w, d]) => put(middle(x, wide) + dx! * size, FLOOR + 0.25, middle(y, tall) + dz! * size, w! * size, d! * size, 0.025))), warn, undefined, false);
  }
  const warn = new MeshBasicMaterial({ color: '#ff8a5c', toneMapped: false });
  const stud = rod(0.2, 0.24, 0.23, 16);

  let shown: Pick<Game, 'drawing' | 'now' | 'looked' | 'did'> | null = null;
  function tick(dt: number): ReturnType<View['tick']> {
    if (!game || !thing) return 'still';
    if (!calm) time += dt;
    const ease = (is: number, goal: number, speed: number) => (calm || Math.abs(goal - is) < 0.004 ? goal : is + (goal - is) * (1 - Math.exp(-dt * speed)));
    let moving = changed;
    changed = false;
    const goal = brightness(outputOf(game)), next = ease(power, goal, 9);
    let lively = next !== power;
    power = next;
    thing.show(power, calm ? 0 : time);
    glow.intensity = thing.glows ? power * 3.2 : 0;
    if (game.chip.id === 'alarm' && power > 0 && !calm) { lively = true; moving = true; }
    levers.forEach((l, i) => {
      const to = ease(thrown[i]!, +game!.inputs[i]!, 16);
      if (to !== thrown[i]) moving = true;
      l.throw((thrown[i] = to));
    });
    return moving ? 'moving' : lively ? 'lively' : 'still';
  }

  /** A narrow window goes closer, and lets the mat's edges go, so that the squares are big enough for a finger. */
  let zoom = WHOLE;
  function point(free: Rect) {
    aim(camera, free, { at: new Vector3(0, 0, 0), yaw: 0, pitch: PITCH, ...(free.width < 500 ? { halfWidth: WIDEST / 2 + 0.05, halfHeight: DEPTH / 2 } : { halfWidth: WIDTH / 2 + 0.3, halfHeight: (DEPTH / 2 + 0.3) * Math.sin(PITCH) + 0.22 }) }, free.width < 500 ? 0.5 : 1.1);
    if (zoom.by === 1) return;
    const { x, y } = shift(zoom, free), { offsetX, offsetY } = camera.view!;
    camera.setViewOffset(innerWidth, innerHeight, offsetX - x / zoom.by, offsetY - y / zoom.by, innerWidth / zoom.by, innerHeight / zoom.by);
  }
  const v = new Vector3(), ray = new Raycaster(), pointer = new Vector2(), plane = new Plane(new Vector3(0, 1, 0), -FLOOR - 0.06);
  const cast = (x: number, y: number) => ray.setFromCamera(pointer.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), camera);
  return {
    scene, camera, point, tick,
    show(next, cursor) {
      game = next;
      if (next.chip.id !== built) { build(next); shown = null; power = brightness(outputOf(next)); }
      built = next.chip.id;
      if (!shown || shown.drawing !== next.drawing || shown.now !== next.now || shown.looked !== next.looked || shown.did !== next.did) redraw(next);
      shown = next;
      ring.visible = cursor !== null;
      if (cursor) { ring.position.set(middle(cursor[0], wide), FLOOR + 0.2, middle(cursor[1], tall)); ring.scale.set(cell, 0.1, cell); }
      changed = true;
    },
    where(what) {
      if (!game) return null;
      if (what === 'power' || what === 'ground') return game.chip.pads.some(p => p.is === what) ? onScreen(v.set(middle(wide * (levers.length > 2 ? 0.78 : 0.62), wide), FLOOR + 0.2, MIDDLE + middle(what === 'power' ? 0 : tall - 1, tall)), camera) : null;
      return onScreen(v.set(what === 'output' ? thingX : leverX(what), 0, BACK + (what === 'output' ? 0.36 : 0.42)), camera);
    },
    spotAt(x, y) {
      cast(x, y);
      if (!ray.ray.intersectPlane(plane, v)) return null;
      const sx = Math.floor(v.x / cell + wide / 2), sy = Math.floor((v.z - MIDDLE) / cell + tall / 2);
      return sx >= 0 && sx < wide && sy >= 0 && sy < tall ? [sx, sy] : null;
    },
    leverAt(x, y) {
      cast(x, y);
      const i = levers.findIndex(l => ray.intersectObject(l.group, true).length > 0);
      return i < 0 ? null : i;
    },
    zoom(to) { zoom = to; changed = true; },
    frame() {
      const w = (wide * cell) / 2 + 0.06, d = (tall * cell) / 2 + 0.06, corners = [[-w, -d], [w, -d], [-w, d], [w, d]].map(([x, z]) => onScreen(v.set(x!, FLOOR, MIDDLE + z!), camera));
      const xs = corners.map(c => c.x), ys = corners.map(c => c.y), x = Math.min(...xs), y = Math.min(...ys);
      return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
    },
  };
}
