// The Foundry's mat as a scene: a slice through a wafer, or a whole one seen from above, and the thing that it's for.
import { BoxGeometry, CylinderGeometry, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, Plane, PointLight, Raycaster, RepeatWrapping, Scene, SphereGeometry, SpotLight, Vector2, Vector3, type Material } from 'three';
import { aim, type Rect, type View } from '../../../src/scene/camera';
import { matModel } from '../../../src/scene/models';
import { add, canvasTexture, paint, softBox, steel, strokes } from '../../../src/scene/paint';
import { shift, WHOLE, type Zoom } from '../../../src/scene/zoom';
import type { ChipId } from '../game/game';
import { isMended } from '../game/story';
import { LANDS, picked, type Run } from '../wafer/job';
import { RADIUS } from '../wafer/pack';
import { hasMask, type Column, type Slice, type Stuff } from '../wafer/wafer';
import { thingFor, type Thing } from './models';

export interface WaferView extends View { show(run: Run): void; columnAt(x: number, y: number): number | null; zoom(to: Zoom): void }

const LEFT = -2.85, WIDE = 4.45, DEEP = 1.35, FRONT = 0.95, BASE = 0.06, SILICON = 0.62, UNIT = 0.056; // the slice, and how tall one step of a layer is
const DOPED = 0.15, WELL = 0.36;

// textured as well as coloured, so that nobody has to go by colour alone
const look = (colour: string, mark: (g: CanvasRenderingContext2D) => void = () => {}, more: object = {}) => {
  const map = canvasTexture(128, 128, g => { strokes(g, colour, { count: 60, contrast: 0.04 }); mark(g); });
  map.wrapS = map.wrapT = RepeatWrapping;
  return new MeshStandardMaterial({ roughness: 0.7, map, ...more });
};
const dots = (colour: string) => (g: CanvasRenderingContext2D) => { g.fillStyle = colour; for (const [x, y] of [[32, 32], [96, 32], [32, 96], [96, 96]] as const) { g.beginPath(); g.arc(x, y, 10, 0, 7); g.fill(); } };
const lines = (colour: string, wide: number, step: number) => (g: CanvasRenderingContext2D) => { g.strokeStyle = colour; g.lineWidth = wide; for (let x = -128; x < 256; x += step) { g.beginPath(); g.moveTo(x, 128); g.lineTo(x + 128, 0); g.stroke(); } };

/** A box whose pattern keeps its size, however long the box is. */
function brick(w: number, h: number, d: number): BoxGeometry {
  const box = new BoxGeometry(w, h, d), uv = box.getAttribute('uv'), sizes = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let i = 0; i < uv.count; i++) { const [across, up] = sizes[Math.floor(i / 4)]!; uv.setXY(i, uv.getX(i) * across! * 2.4, uv.getY(i) * up! * 2.4); }
  return box;
}

export function createWaferView(calm: boolean): WaferView {
  const scene = new Scene(), camera = new PerspectiveCamera(26, 1, 0.5, 60), drawn = new Group(), around = new Group();
  scene.add(matModel(5.9, 3.2), drawn, around);
  const sky = new HemisphereLight('#d6e8ea', '#4a4036', 1.5), fill = new DirectionalLight('#bcd8e6', 1), work = new SpotLight('#fff1da', 150, 24, 0.55, 0.7, 2), glow = new PointLight('#ffb768', 0, 0, 2);
  fill.position.set(3, 4, 9);
  work.position.set(-3.4, 8.5, 5.5);
  work.castShadow = true;
  work.shadow.mapSize.set(1024, 1024);
  work.shadow.bias = -0.0006;
  work.shadow.normalBias = 0.02;
  glow.position.set(2.35, 1.1, 1);
  scene.add(sky, fill, work, work.target, glow);

  const paints: Record<Stuff | 'silicon' | 'green' | 'yellow' | 'well', Material> = {
    silicon: look('#3a4f70'), well: look('#6f5f96', lines('#e8d6ff30', 5, 32)), green: look('#5f9e4c', dots('#24451f88')), yellow: look('#eeb330', lines('#7a4d0066', 9, 43)),
    glass: look('#b9d8dc', undefined, { roughness: 0.2 }), red: look('#d63f2b'), blue: look('#3f86bd'),
    resist: look('#a5623a', dots('#5c301755')), lit: look('#f3c9a0', lines('#a5623a99', 7, 26)),
  };
  const shade = new MeshStandardMaterial({ color: '#1a2428', roughness: 0.4 }), beam = new MeshBasicMaterial({ color: '#fff0b8', transparent: true, opacity: 0.22, depthWrite: false });
  const good = paint('#4fa08f', { contrast: 0.03 }, 0.4), bad = paint('#8d3a30', { contrast: 0.03 }), cross = new MeshBasicMaterial({ color: '#ffd9cf' }), dust = new MeshStandardMaterial({ color: '#0b0f10', roughness: 0.9 });

  let run: Run | null = null, built: ChipId | null = null, thing: Thing | null = null, shown: Run | null = null, power = 0, time = 0, changed = true, zoom = WHOLE;
  const cell = () => WIDE / (run?.slices[0]?.length || 1);
  const put = (w: number, h: number, d: number, m: Material, x: number, y: number, z: number) => { const mesh = new Mesh(brick(w, h, d), m); mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; drawn.add(mesh); return mesh; };
  /** Neighbouring columns that are alike in some way, as one box. */
  function runs<T extends string>(slice: Slice, of: (c: Column) => T | null, each: (what: T, x: number, w: number) => void) {
    for (let from = 0; from < slice.length;) {
      const what = of(slice[from]!);
      let to = from;
      while (to + 1 < slice.length && of(slice[to + 1]!) === what) to++;
      if (what !== null) each(what, LEFT + ((from + to + 1) / 2) * cell(), (to - from + 1) * cell());
      from = to + 1;
    }
  }
  function drawSlice(g: Run) {
    const slice = g.slices[g.at]!, z = FRONT - DEEP / 2, top = BASE + SILICON;
    put(WIDE, SILICON, DEEP, paints.silicon, LEFT + WIDE / 2, BASE + SILICON / 2, z);
    // a hair in front of and over what they lie in, so that both faces show them
    runs(slice, c => (c.well ? 'well' : null), (what, x, w) => put(w, WELL, DEEP + 0.012, paints[what], x, top - WELL / 2 + 0.002, z));
    runs(slice, c => c.dope, (what, x, w) => put(w, DOPED, DEEP + 0.024, paints[what], x, top - DOPED / 2 + 0.004, z));
    // each box is one stuff from one height to another
    const pieces = slice.map(c => { let y = 0; return c.on.map(l => ({ stuff: l.stuff, from: y, to: (y += l.tall) })); }), keys = new Set(pieces.flat().map(p => `${p.stuff} ${p.from} ${p.to}`));
    for (const key of keys) {
      const [stuff, from, to] = key.split(' ') as [Stuff, string, string], y0 = Number(from) * UNIT, y1 = Number(to) * UNIT;
      const has = new Set(pieces.flatMap((p, x) => (p.some(q => `${q.stuff} ${q.from} ${q.to}` === key) ? [x] : [])));
      for (let x = 0; x < slice.length; x++) {
        if (!has.has(x)) continue;
        let last = x;
        while (has.has(last + 1)) last++;
        put((last - x + 1) * cell(), y1 - y0, DEEP, paints[stuff], LEFT + ((x + last + 1) / 2) * cell(), top + (y0 + y1) / 2, z);
        x = last;
      }
    }
    if (g.tapped !== null) { const mark = new Mesh(new BoxGeometry(0.02, 1.5, 0.02), cross); mark.position.set(LEFT + (g.tapped + 0.5) * cell(), top + 0.4, FRONT + 0.03); drawn.add(mark); }

    // the mask that this card used, hanging over the wafer, with the light coming through it
    const card = picked(g), { wafer } = g.chip;
    if (!card || wafer === 'whole' || !(card.does === 'light' || hasMask(card.does))) return;
    const keeps = card.does === 'gates' || card.does === 'wires', by = wafer.slips === card.does ? LANDS[g.landed]! : 0, y = top + 1.32;
    const clear = slice.map((_, x) => (wafer.masks[card.does] ?? []).some(([from, to]) => x >= from + by && x <= to + by) !== keeps);
    const under = (x: number) => { const all = pieces[Math.max(0, Math.min(slice.length - 1, Math.floor((x - LEFT) / cell())))]!; return top + (all.at(-1)?.to ?? 0) * UNIT; };
    runs(clear.map(is => ({ dope: is ? 'green' : 'yellow', well: false, on: [] })), c => c.dope, (what, x, w) => {
      if (what === 'yellow') return put(w, 0.045, DEEP * 0.8, shade, x, y, z);
      const foot = under(x), light = put(w, y - foot, DEEP * 0.55, beam, x, (y + foot) / 2, z);
      light.castShadow = light.receiveShadow = false;
      return light;
    });
  }
  function drawWhole(g: Run) {
    const { dies, specks } = g.wafer!, unit = 1.18 / RADIUS, disc = new Group();
    disc.position.set(-0.65, 1.14, 0.2);
    disc.rotation.x = 0.95; // leaning back on its stand, to be seen
    drawn.add(disc);
    const lay = (geometry: BoxGeometry | CylinderGeometry | SphereGeometry, m: Material, x: number, y: number, z: number) => { const mesh = new Mesh(geometry, m); mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; disc.add(mesh); return mesh; };
    lay(new CylinderGeometry(1.25, 1.25, 0.05, 72), steel, 0, 0, 0);
    lay(new CylinderGeometry(1.215, 1.215, 0.052, 72), paints.silicon, 0, 0.002, 0);
    for (const d of dies) {
      lay(brick(d.side * unit, 0.03, d.side * unit), d.good ? good : bad, d.x * unit, 0.04, d.y * unit);
      if (!d.good) for (const turn of [Math.PI / 4, -Math.PI / 4]) lay(new BoxGeometry(d.side * unit * 0.95, 0.004, Math.min(0.03, d.side * unit * 0.12)), cross, d.x * unit, 0.058, d.y * unit).rotation.y = turn;
    }
    for (const [x, y] of specks) lay(new SphereGeometry(0.024, 10, 8), dust, x * unit, 0.066, y * unit);
    add(drawn, softBox(1.3, 0.12, 0.5, 0.03), paint('#93592e', { angle: 0, wobble: 0.1 }), -0.65, 0.06, 0.55);
    add(drawn, softBox(0.14, 1, 0.12, 0.03), paint('#93592e', { angle: 0, wobble: 0.1 }), -0.65, 0.5, -0.12);
  }

  function tick(dt: number): ReturnType<View['tick']> {
    if (!run || !thing) return 'still';
    if (!calm) time += dt;
    const goal = +isMended(run), next = calm || Math.abs(goal - power) < 0.004 ? goal : power + (goal - power) * (1 - Math.exp(-dt * 7)), lively = next !== power, was = changed;
    changed = false;
    power = next;
    thing.show(power, calm ? 0 : time);
    glow.intensity = thing.glows ? power * 3 : 0;
    return was || lively || (!calm && thing.moves && power > 0) ? 'moving' : 'still';
  }
  const v = new Vector3(), ray = new Raycaster(), pointer = new Vector2(), face = new Plane(new Vector3(0, 0, 1), -FRONT);
  return {
    scene, camera, tick,
    point(free: Rect) {
      const narrow = free.width < 500;
      aim(camera, free, { at: new Vector3(0, narrow ? 0.72 : 0.66, 0), yaw: 0, pitch: 0.42, halfWidth: narrow ? 2.95 : 3.35, halfHeight: 1.42 }, 0.6);
      if (zoom.by === 1) return;
      const { x, y } = shift(zoom, free), { offsetX, offsetY } = camera.view!;
      camera.setViewOffset(innerWidth, innerHeight, offsetX - x / zoom.by, offsetY - y / zoom.by, innerWidth / zoom.by, innerHeight / zoom.by);
    },
    show(next) {
      run = next;
      if (built !== next.chip.id) {
        around.clear();
        thing = thingFor(next.chip.id);
        thing.group.position.set(2.35, 0, 0.35);
        around.add(thing.group);
        power = +isMended(next);
        built = next.chip.id;
        shown = null;
      }
      if (!shown || shown.slices !== next.slices || shown.at !== next.at || shown.tapped !== next.tapped || shown.wafer !== next.wafer) {
        drawn.traverse(o => { if (o instanceof Mesh) o.geometry.dispose(); });
        drawn.clear();
        if (next.wafer) drawWhole(next); else drawSlice(next);
      }
      shown = next;
      changed = true;
    },
    zoom(to) { zoom = to; changed = true; },
    columnAt(x, y) {
      if (!run || run.wafer) return null;
      ray.setFromCamera(pointer.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), camera);
      if (!ray.ray.intersectPlane(face, v) || v.y < BASE || v.y > BASE + SILICON + 1.25) return null;
      const column = Math.floor((v.x - LEFT) / cell());
      return column >= 0 && column < run.slices[0]!.length ? column : null;
    },
  };
}
