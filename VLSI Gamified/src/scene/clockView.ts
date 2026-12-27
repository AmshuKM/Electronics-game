// The Clock Tower's mat as a scene: pieces in a row with a pendulum beating time, and what they hold written between them. The stage draws it.
import { BoxGeometry, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, PointLight, Raycaster, Scene, SpotLight, TorusGeometry, Vector2, Vector3, type Material, type Object3D } from 'three';
import { aim, type Rect, type View } from '../../../src/scene/camera';
import { matModel } from '../../../src/scene/models';
import { add, ball, brass, canvasTexture, copper, paint, rod, softBox, steel, strokes, through, tube } from '../../../src/scene/paint';
import { shift, WHOLE, type Zoom } from '../../../src/scene/zoom';
import { BEAT, cross, CROSSING, isHigh, isOpenAt, KEPT, spanAt, STRIDE, type Door, type Track } from '../clock/sims';
import { chartOf, piecesOf, type Turn } from '../clock/turn';
import type { ChipId } from '../game/game';
import { charcoal, cream, enamel, teal, thingFor, wood, type Thing } from './models';

export interface ClockView extends View { show(turn: Turn): void; placeAt(x: number, y: number): number | null; zoom(to: Zoom): void }

const LEFT = -2.35, WIDE = 3.95, Z = 0.35;
const plates = new Map<string, MeshStandardMaterial>();
/** A plate with something written on it. A muddle is hatched, and has a question mark. */
function plate(text: string, muddle = false): MeshStandardMaterial {
  const key = `${text} ${muddle}`;
  if (!plates.has(key)) plates.set(key, new MeshStandardMaterial({ roughness: 0.6, emissive: '#ffffff', emissiveIntensity: 0.12, map: canvasTexture(128, 96, g => {
    strokes(g, muddle ? '#f3b7ab' : '#f7ecd0', { count: 40, contrast: 0.02 });
    if (muddle) { g.strokeStyle = '#c9382688'; g.lineWidth = 9; for (let x = -96; x < 128; x += 26) { g.beginPath(); g.moveTo(x, 96); g.lineTo(x + 96, 0); g.stroke(); } }
    g.fillStyle = '#17302f'; g.font = `700 ${text.length > 2 ? 46 : 66}px "Atkinson Hyperlegible", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 64, 52);
  }) }));
  return plates.get(key)!;
}

export function createClockView(calm: boolean): ClockView {
  const scene = new Scene(), camera = new PerspectiveCamera(26, 1, 0.5, 60), drawn = new Group(), around = new Group(), mark = new Group();
  scene.add(matModel(5.9, 3.2), drawn, around, mark);
  const sky = new HemisphereLight('#d6e8ea', '#4a4036', 1.5), fill = new DirectionalLight('#bcd8e6', 1), work = new SpotLight('#fff1da', 150, 24, 0.55, 0.7, 2), glow = new PointLight('#ffb768', 0, 0, 2);
  fill.position.set(3, 4, 9);
  work.position.set(-3.4, 8.5, 5.5);
  work.castShadow = true;
  work.shadow.mapSize.set(1024, 1024);
  work.shadow.bias = -0.0006;
  work.shadow.normalBias = 0.02;
  glow.position.set(2.35, 1.1, 1);
  scene.add(sky, fill, work, work.target, glow);

  // the pendulum that beats the time, at the back on the left
  const pendulum = new Group(), beatLamp = new MeshStandardMaterial({ color: '#8fa6a3', emissive: '#ffb84d', emissiveIntensity: 0, roughness: 0.35 });
  add(scene, softBox(0.5, 0.95, 0.24, 0.03), wood(), -2.55, 0.48, -0.95); add(scene, softBox(0.38, 0.7, 0.02, 0.01), charcoal(), -2.55, 0.44, -0.822); add(scene, ball(0.07, 16), beatLamp, -2.55, 1.02, -0.9);
  pendulum.position.set(-2.55, 0.74, -0.8); scene.add(pendulum);
  add(pendulum, rod(0.01, 0.01, 0.44, 6), brass, 0, -0.22, 0); add(pendulum, rod(0.075, 0.075, 0.025, 22), brass, 0, -0.44, 0).rotation.x = Math.PI / 2;

  const ringed = new MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), unseen = new MeshBasicMaterial({ visible: false });
  const glass = new MeshStandardMaterial({ color: '#cfe6ea', transparent: true, opacity: 0.28, roughness: 0.15, depthWrite: false }), light = new MeshStandardMaterial({ color: '#ffcf5a', emissive: '#ffb020', emissiveIntensity: 0.75, roughness: 0.5 }), half = new MeshStandardMaterial({ color: '#c93826', roughness: 0.6 });
  let turn: Turn | null = null, thing: Thing | null = null, built: ChipId | null = null, text = '', sent = -1, picked = -1, clock = 0, power = 0, time = 0, changed = true, running = false, zoom = WHOLE;
  let moves: ((at: number) => void)[] = [], targets: { o: Object3D; at: number }[] = [], length = 1, beat = 0;

  const put = (m: Material, w: number, h: number, d: number, x: number, y: number, z = Z) => add(drawn, softBox(w, h, d, Math.min(0.025, w / 5, h / 5)), m, x, y + h / 2, z);
  const target = (at: number, w: number, h: number, x: number) => { const o = new Mesh(new BoxGeometry(w, h, 0.75), unseen); o.position.set(x, h / 2, Z); drawn.add(o); targets.push({ o, at }); };
  /** A plate on a little stand, which says what a track says at any moment. */
  function sign(x: number, track: Track, size = 0.3, y = 0.34) {
    add(drawn, rod(0.014, 0.018, y, 8), brass, x, y / 2, Z + 0.1);
    const board = add(drawn, new PlaneGeometry(size, size * 0.75), plate(''), x, y + size * 0.3, Z + 0.13);
    put(charcoal(), size + 0.04, size * 0.75 + 0.04, 0.02, x, y + size * 0.3 - (size * 0.75 + 0.04) / 2, Z + 0.112);
    moves.push(at => { const s = spanAt(track, at); board.material = plate(s.says, s.look === 'muddle'); });
  }
  /** Two doors that take turns, in one box. */
  function flipFlop(x: number, w: number, at: number, period: number) {
    put(teal(), w, 0.62, 0.52, x, 0.02); put(cream(), w + 0.06, 0.06, 0.58, x, 0.64); put(charcoal(), w + 0.05, 0.05, 0.57, x, 0);
    for (const [side, phase] of [[-1, 0], [1, 1]] as const) {
      put(charcoal(), w * 0.34, 0.4, 0.02, x + side * w * 0.22, 0.08, Z + 0.26);
      const door = put(enamel(), w * 0.3, 0.38, 0.03, x + side * w * 0.22, 0.09, Z + 0.275);
      moves.push(t => { const open = isHigh(t, period) === (phase === 1); door.position.y = 0.28 + (open ? 0.24 : 0); door.scale.y = open ? 0.35 : 1; });
    }
    target(at, w + 0.05, 0.85, x);
  }

  function drawKeep(g: Turn) {
    const { level, tracks } = g.kept!, holder = g.pieces[0]!, x = LEFT + 1.75, h = 1.02;
    // the door that lets somebody write, and what they hand in
    put(wood(), 0.09, 0.75, 0.4, x - 1.02, 0); put(wood(), 0.09, 0.75, 0.4, x - 0.62, 0); put(wood(), 0.5, 0.09, 0.42, x - 0.82, 0.75);
    const door = put(enamel(), 0.32, 0.7, 0.05, x - 0.82, 0.02);
    moves.push(t => { door.position.y = 0.37 + (spanAt(tracks[0]!, t).look === 'high' ? 0.62 : 0); });
    sign(x - 1.42, tracks[1]!, 0.34);
    // the wire that holds the bit
    const inside = add(drawn, new BoxGeometry(0.44, 1, 0.36), light, x, 0.5, Z); put(glass, 0.52, h, 0.44, x, 0.05).castShadow = false; put(half, 0.56, 0.022, 0.02, x, 0.05 + h / 2, Z + 0.23);
    moves.push(t => { const v = Math.max(0.004, level(t)) * (h - 0.06); inside.scale.y = v; inside.position.y = 0.07 + v / 2; });
    sign(x + 1.5, tracks[2]!, 0.4);
    // what keeps it
    if (holder === 'small' || holder === 'big') {
      const s = holder === 'big' ? 1.5 : 0.85, ring = add(drawn, new TorusGeometry(0.34 * (holder === 'big' ? 1.15 : 1), 0.022 * s, 8, 40), copper, x + 0.72, 0.55, Z);
      ring.castShadow = true;
      for (const side of [1, -1]) { const gate = add(drawn, rod(0.02, 0.13 * s, 0.24 * s, 3), teal(), x + 0.72, 0.55 + side * 0.34 * (holder === 'big' ? 1.15 : 1), Z); gate.rotation.z = (side * -Math.PI) / 2; }
      add(drawn, rod(0.02, 0.02, 0.2, 8), copper, x + 0.34, 0.55, Z).rotation.z = Math.PI / 2;
    } else if (holder === 'again') {
      put(teal(), 0.2, 0.36, 0.2, x + 0.7, 0); add(drawn, ball(0.09, 14), paint('#c98f68', { contrast: 0.03 }), x + 0.7, 0.45, Z); const can = new Group(); can.position.set(x + 0.58, 0.32, Z + 0.1); drawn.add(can); add(can, rod(0.07, 0.06, 0.12, 14), brass, 0, 0, 0); add(can, rod(0.012, 0.018, 0.16, 8), brass, -0.11, 0.03, 0).rotation.z = 1;
      moves.push(t => { can.rotation.z = t % 5 < 1 && spanAt(tracks[0]!, t).look === 'low' ? 0.7 : 0; });
    }
  }
  function drawDoors(g: Turn) {
    const doors = g.pieces as Door[], step = 0.82, x0 = LEFT + 1.35, coats = ['#c98a2c', '#3f6f9a', '#8d3a30', '#5f7a4c', '#7d5a86'], place = (n: number) => x0 + (n + 0.5) * step; // behind door n
    put(paint('#b3ab93', { contrast: 0.04 }), WIDE, 0.03, 0.72, LEFT + WIDE / 2, 0);
    doors.forEach((d, i) => {
      const x = x0 + i * step;
      put(cream(), 0.09, 0.95, 0.1, x, 0, Z - 0.36); put(cream(), 0.09, 0.95, 0.1, x, 0, Z + 0.36); put(cream(), 0.11, 0.09, 0.84, x, 0.95);
      const leaf = put(enamel(), 0.05, 0.78, 0.6, x, 0.04), lamp = new MeshStandardMaterial({ color: '#5b6a68', emissive: '#4dffa0', emissiveIntensity: 0 });
      add(drawn, ball(0.05, 12), lamp, x, 1.1, Z);
      moves.push(t => { const open = isOpenAt(d, t, g.beat); leaf.position.y = open ? 0.98 : 0.43; leaf.scale.y = open ? 0.12 : 1; lamp.emissiveIntensity = open ? 1.4 : 0; });
      target(i, 0.4, 1.15, x);
    });
    g.passed!.walks.concat(Array.from({ length: 5 }, () => ({ steps: [] }))).forEach(({ steps }, who) => {
      const one = new Group(); drawn.add(one);
      add(one, rod(0.055, 0.1, 0.3, 14), paint(coats[who % 5]!, { contrast: 0.04 }), 0, 0.18, 0); add(one, ball(0.075, 14), paint(who % 3 ? '#c98f68' : '#8a5a3c', { contrast: 0.03 }), 0, 0.41, 0);
      const joins = (n: number) => g.passed!.walks[n]?.steps[0]?.at ?? Infinity;
      moves.push(t => {
        let ahead = 0;
        for (let n = 0; n < who; n++) if (joins(n) > t) ahead++;
        let x = place(-1) - ahead * 0.24;
        for (const s of steps) { const k = Math.max(0, Math.min(1, (t - s.at) / STRIDE)); if (k > 0) x = place(s.to - 1) + step * k; }
        const last = steps.at(-1), gone = last && last.to === doors.length - 1 && t > last.at + STRIDE + 3;
        one.position.set(x, 0.03, Z + (who % 2) * 0.05);
        one.visible = !gone && x > LEFT - 0.1;
      });
    });
  }
  function drawLine(g: Turn) {
    const pieces = piecesOf(g.pieces), { joints } = g.worked!, big = (p: (typeof pieces)[number]) => (p === 'f' ? 0.46 : 0.36 + p * 0.055), gap = 0.36, natural = pieces.reduce<number>((sum, p) => sum + big(p), 0) + gap * pieces.length, k = Math.min(1.1, WIDE / natural);
    const track = (i: number): Track => { const t = chartOf({ ...g, at: i }).tracks; return t.find(x => x.name === 'Comes out')!; };
    let x = LEFT + (WIDE - natural * k) / 2;
    pieces.forEach((p, i) => {
      const w = big(p) * k, middle = x + w / 2;
      if (p === 'f') flipFlop(middle, w, i, g.beat);
      else {
        put(wood(), w, 0.44, 0.5, middle, 0); put(cream(), w + 0.04, 0.05, 0.54, middle, 0.44); target(i, w, 0.75, middle);
        const wheel = new Group(); wheel.position.set(middle, 0.24, Z + 0.27); drawn.add(wheel);
        const r = Math.min(0.17, w * 0.36); add(wheel, rod(r, r, 0.03, 24), brass).rotation.x = Math.PI / 2; for (let n = 0; n < 8; n++) { const tooth = add(wheel, new BoxGeometry(0.05, 0.05, 0.03), brass, Math.cos(n * 0.785) * r, Math.sin(n * 0.785) * r, 0); tooth.rotation.z = n * 0.785; }
        moves.push(t => { if (!calm && joints[i]![Math.min(joints[i]!.length - 1, Math.floor(t))] === null) wheel.rotation.z = -t * 1.4; }); // it only turns while there's something to work out
        add(drawn, new PlaneGeometry(0.2, 0.15), plate(String(p)), middle, 0.53, Z + 0.24).rotation.x = -0.5;
      }
      x += w;
      sign(x + (gap * k) / 2, track(i), Math.min(0.3, gap * k * 0.92), 0.5);
      x += gap * k;
    });
  }
  function drawCross(g: Turn) {
    const many = g.pieces.length, { tracks, wobbles, value } = cross(many), step = Math.min(0.95, 2.4 / many);
    // the other tower, with a clock of its own
    put(paint('#d9d2bd', { contrast: 0.04 }), 0.5, 1.05, 0.5, LEFT + 0.45, 0); add(drawn, rod(0.02, 0.4, 0.35, 4), paint('#2c5560', { contrast: 0.07 }), LEFT + 0.45, 1.23, Z).rotation.y = Math.PI / 4;
    sign(LEFT + 0.45, tracks[0]!, 0.3, 0.55);
    g.pieces.forEach((_, i) => {
      const x = LEFT + 1.4 + i * step;
      flipFlop(x, 0.5, i, BEAT);
      // the hill between its two ways to rest, with a ball that has to come down on one side
      const hill = add(drawn, new TorusGeometry(0.17, 0.02, 8, 20, Math.PI), steel, x, 0.72, Z); hill.castShadow = true;
      const b = add(drawn, ball(0.05, 14), enamel(), x, 0.95, Z);
      moves.push(t => { const up = wobbles(i, t), side = value(i, t) ? 1 : -1, a = up ? Math.PI / 2 + (calm ? 0 : Math.sin(t * 5) * 0.16) : Math.PI / 2 - side * 1.45; b.position.set(x + Math.cos(a) * 0.24, 0.72 + Math.sin(a) * 0.24, Z); });
    });
    sign(LEFT + 1.4 + (many - 1) * step + 0.52, tracks.at(-1)!, 0.34, 0.5);
    add(drawn, tube(through([LEFT + 0.72, 0.1, Z], [LEFT + 0.95, 0.05, Z + 0.05], [LEFT + 1.14, 0.1, Z]), 0.022, 20), copper);
  }

  function markPicked(g: Turn) {
    for (const o of [...mark.children]) { mark.remove(o); (o as Mesh).geometry.dispose(); }
    const o = targets.find(t => t.at === g.at)?.o as Mesh<BoxGeometry> | undefined;
    if (!o) return;
    const w = o.geometry.parameters.width + 0.07, d = 0.8;
    for (const [x, z, a, b] of [[0, -d / 2, w, 0.025], [0, d / 2, w, 0.025], [-w / 2, 0, 0.025, d], [w / 2, 0, 0.025, d]] as const) { const side = new Mesh(new BoxGeometry(a, 0.02, b), ringed); side.position.set(o.position.x + x, 0.035, Z + z); mark.add(side); }
  }
  function tick(dt: number): ReturnType<View['tick']> {
    if (!turn || !thing) return 'still';
    if (!calm) time += dt;
    const was = changed, kind = turn.chip.works.kind;
    if (running) { clock = calm ? length - 0.01 : Math.min(length - 0.01, clock + dt * (kind === 'line' ? Math.max(6, beat * 0.9) : 7)); running = clock < length - 0.01; }
    changed = false;
    for (const move of moves) move(clock);
    pendulum.rotation.z = beat ? Math.cos((clock / beat) * Math.PI * 2) * 0.32 : 0;
    beatLamp.emissiveIntensity = beat && isHigh(clock, beat) ? 1.5 : 0;
    const goal = +(turn.word === 'works' && turn.sent > 0), next = calm || Math.abs(goal - power) < 0.004 ? goal : power + (goal - power) * (1 - Math.exp(-dt * 6)), lively = next !== power;
    power = next;
    thing.show(power, calm ? 0 : time);
    glow.intensity = thing.glows ? power * 3 : 0;
    return was || running || lively || (!calm && thing.moves && power > 0) ? 'moving' : 'still';
  }
  const ray = new Raycaster(), pointer = new Vector2();
  return {
    scene, camera, tick,
    point(free: Rect) {
      const narrow = free.width < 500;
      aim(camera, free, { at: new Vector3(0, narrow ? 0.56 : 0.5, 0), yaw: 0, pitch: 0.42, halfWidth: narrow ? 2.95 : 3.35, halfHeight: 1.25 }, 0.6);
      if (zoom.by === 1) return;
      const { x, y } = shift(zoom, free), { offsetX, offsetY } = camera.view!;
      camera.setViewOffset(innerWidth, innerHeight, offsetX - x / zoom.by, offsetY - y / zoom.by, innerWidth / zoom.by, innerHeight / zoom.by);
    },
    show(next) {
      turn = next;
      const { kind } = next.chip.works;
      if (built !== next.chip.id) {
        around.clear();
        thing = thingFor(next.chip.id);
        thing.group.position.set(2.35, 0, 0.35);
        around.add(thing.group);
        power = 0; clock = 0; running = false; text = ''; sent = next.sent;
        built = next.chip.id;
      }
      if (next.drawing !== text) {
        drawn.traverse(o => { if (o instanceof Mesh) o.geometry.dispose(); });
        drawn.clear();
        moves = []; targets = []; picked = -1;
        if (kind === 'keep') drawKeep(next); else if (kind === 'doors') drawDoors(next); else if (kind === 'line') drawLine(next); else drawCross(next);
        length = kind === 'keep' ? KEPT : kind === 'cross' ? CROSSING : kind === 'doors' ? next.passed!.length : next.worked!.length;
        beat = kind === 'cross' ? BEAT : next.beat;
        text = next.drawing;
      }
      if (next.sent !== sent) { clock = 0; running = next.sent > 0; sent = next.sent; }
      if (picked !== next.at) { markPicked(next); picked = next.at; }
      changed = true;
    },
    zoom(to) { zoom = to; changed = true; },
    placeAt(x, y) {
      ray.setFromCamera(pointer.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), camera);
      const hit = targets.map(t => ({ at: t.at, far: ray.intersectObject(t.o)[0]?.distance ?? Infinity })).sort((a, b) => a.far - b.far)[0];
      return hit && hit.far < Infinity ? hit.at : null;
    },
  };
}
