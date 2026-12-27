// The Power House's mat as a scene: a change going along a line of pumps and wires, or a night at the market. The stage draws it.
import { BoxGeometry, CylinderGeometry, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, PointLight, Raycaster, Scene, SpotLight, Vector2, Vector3, type Material, type Object3D } from 'three';
import { aim, type Rect, type View } from '../../../src/scene/camera';
import { matModel } from '../../../src/scene/models';
import { add, ball, brass, canvasTexture, copper, darkWire, paint, rod, softBox, steel, strokes, through, tube } from '../../../src/scene/paint';
import { shift, WHOLE, type Zoom } from '../../../src/scene/zoom';
import type { ChipId } from '../game/game';
import { level, type Stage as Stretch } from '../power/line';
import { BATTERY, hasClock, hasPower, HOURS, isOpen, STALLS } from '../power/market';
import type { Plan } from '../power/plan';
import { charcoal, cream, enamel, teal, thingFor, wood, type Thing } from './models';

export interface PowerView extends View { show(plan: Plan): void; placeAt(x: number, y: number): number | null; zoom(to: Zoom): void }

const LEFT = -2.85, WIDE = 4.5, Z = 0.35, NIGHT = 7; // the line, and how many seconds a night takes to go by

const plates = new Map<string, MeshStandardMaterial>();
/** A brass plate with a size on it. */
function plate(text: string): MeshStandardMaterial {
  if (!plates.has(text)) plates.set(text, new MeshStandardMaterial({ roughness: 0.6, map: canvasTexture(128, 96, g => { strokes(g, '#f0dcb4', { count: 40, contrast: 0.02 }); g.fillStyle = '#17302f'; g.font = `700 ${text.length > 2 ? 54 : 70}px "Atkinson Hyperlegible", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 64, 52); }) }));
  return plates.get(text)!;
}

export function createPowerView(calm: boolean): PowerView {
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

  const glass = new MeshStandardMaterial({ color: '#cfe6ea', transparent: true, opacity: 0.28, roughness: 0.15, depthWrite: false }), light = new MeshStandardMaterial({ color: '#ffcf5a', emissive: '#ffb020', emissiveIntensity: 0.75, roughness: 0.5 });
  const half = new MeshStandardMaterial({ color: '#c93826', roughness: 0.6 }), ringed = new MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), unseen = new MeshBasicMaterial({ visible: false }), lampOff = '#5b6a68';
  let plan: Plan | null = null, thing: Thing | null = null, built: ChipId | null = null, text = '', sent = -1, picked = -1, clock = 0, power = 0, time = 0, changed = true, zoom = WHOLE, running = false;
  let moves: ((at: number) => void)[] = []; // each sets one moving part as it is at some moment
  let targets: { o: Object3D; at: number }[] = [];
  const mark = new Group();
  scene.add(mark);

  const put = (m: Material, w: number, h: number, d: number, x: number, y: number, z = Z) => add(drawn, softBox(w, h, d, Math.min(0.02, w / 5, h / 5)), m, x, y + h / 2, z);
  const target = (at: number, w: number, h: number, d: number, x: number, z = Z) => { const o = new Mesh(new BoxGeometry(w, h, d), unseen); o.position.set(x, h / 2, z); drawn.add(o); targets.push({ o, at }); };
  /** Something made of glass, which light fills from the bottom up. A red line shows where the next gate notices. */
  function vessel(x: number, w: number, h: number, d: number, full: (at: number) => number, line = true) {
    const inside = add(drawn, new BoxGeometry(w * 0.86, 1, d * 0.86), light, x, 0.08, Z), shell = put(glass, w, h, d, x, 0.05);
    shell.castShadow = false;
    if (line) put(half, w * 1.06, 0.022, 0.02, x, 0.04 + h / 2, Z + d / 2 + 0.01).castShadow = false;
    moves.push(at => { const v = Math.max(0.004, full(at)) * (h - 0.05); inside.visible = v > 0.012; inside.scale.y = v; inside.position.y = 0.07 + v / 2; });
  }

  function drawLine(g: Plan) {
    const { stages } = g.timing!, high = (n: number) => 0.2 + 0.11 * Math.log2(Math.max(1, n)), pump = (n: number) => 0.24 + 0.035 * Math.log2(n), tank = (n: number) => 0.2 + 0.035 * Math.log2(Math.max(1, n));
    const natural = stages.reduce((sum, s) => sum + pump(s.size) + 0.08 + (s.streets ? s.streets * 0.3 : tank(s.next)) + 0.08, 0), k = Math.min(1.7, WIDE / natural, 1.3 / Math.max(...stages.map(s => (s.streets ? 0.3 : high(s.next)))), 1.15 / Math.max(...stages.map(s => high(s.size) + 0.12))), tall = Math.max(1, k); // as big as there's room for
    let x = LEFT + (WIDE - natural * k) / 2, place = 0;
    stages.forEach((s: Stretch, i) => {
      const w = pump(s.size) * k, h = (high(s.size) + 0.12) * tall, middle = x + w / 2, gate = place++;
      put(i ? teal() : enamel(), w, h, 0.5, middle, 0.02);
      put(charcoal(), w * 1.06, 0.05, 0.54, middle, 0);
      const sign = add(drawn, new PlaneGeometry(Math.min(w * 0.82, 0.42), Math.min(w * 0.82, 0.42) * 0.75), plate(String(s.size)), middle, 0.02 + h * 0.5, Z + 0.256);
      sign.castShadow = false;
      const piston = add(drawn, rod(w * 0.16, w * 0.16, 0.2, 14), brass, middle, h + 0.06, Z);
      moves.push(at => { const busy = at > s.from && at < s.from + s.ticks * 2.5 && !calm; piston.position.y = h + 0.06 + (busy ? Math.abs(Math.sin((at - s.from) * 1.1)) * 0.09 : 0); }); // it pushes for as long as there's something to push
      target(gate, w * 1.1, h + 0.25, 0.7, middle);
      x += w + 0.08 * k;
      if (s.streets) {
        const each = 0.3 * k;
        for (let n = 0; n < s.streets; n++) {
          vessel(x + each * (n + 0.5), each * 0.97, 0.3 * tall, 0.26, at => level(s, n + 1, at), n === s.streets - 1);
          if (n < s.streets - 1) { target(place, each * 0.8, 0.5, 0.7, x + each * (n + 1)); place++; add(drawn, rod(0.03, 0.04, 0.06, 12), copper, x + each * (n + 1), 0.05, Z + 0.24); }
        }
        x += each * s.streets;
      } else {
        const w = tank(s.next) * k;
        vessel(x + w / 2, w, high(s.next) * tall, 0.42, at => level(s, 0, at));
        x += w;
      }
      x += 0.08 * k;
    });
    add(drawn, tube(through([x - 0.06, 0.09, Z], [x + (2.1 - x) * 0.35, 0.05, Z + (2.1 - x) * 0.09], [x + (2.1 - x) * 0.7, 0.05, Z - (2.1 - x) * 0.05], [2.2, 0.06, Z]), 0.026, 50), darkWire); // on to the thing it's for
  }

  function drawMarket(g: Plan) {
    const cloths = ['#c93826', '#1d6a68', '#c98a2c', '#3f6f9a', '#5f9e4c'];
    STALLS.forEach((s, i) => {
      const x = LEFT + 0.42 + i * 0.76, way = g.night!.ways[i]!, bulb = new MeshStandardMaterial({ color: lampOff, emissive: '#ffb84d', emissiveIntensity: 0, roughness: 0.4 });
      put(wood(), 0.6, 0.34, 0.42, x, 0);
      for (const side of [-0.28, 0.28]) add(drawn, rod(0.018, 0.018, 0.78, 8), charcoal(), x + side, 0.4, Z + 0.17);
      const cloth = add(drawn, new BoxGeometry(0.68, 0.03, 0.52), new MeshStandardMaterial({ map: canvasTexture(128, 32, c => { for (let n = 0; n < 6; n++) { c.fillStyle = n % 2 ? '#fbeccb' : cloths[i]!; c.fillRect(n * 21.4, 0, 21.4, 32); } }), roughness: 0.9 }), x, 0.82, Z + 0.06);
      cloth.rotation.x = 0.3;
      add(drawn, ball(0.055, 14), bulb, x, 0.64, Z + 0.14);
      // its clock, on the front, with a hand that only goes round while it's running
      const face = add(drawn, new CylinderGeometry(0.11, 0.11, 0.02, 24), cream(), x, 0.19, Z + 0.22), hand = new Group();
      face.rotation.x = Math.PI / 2;
      hand.position.set(x, 0.19, Z + 0.236);
      add(hand, new BoxGeometry(0.016, 0.09, 0.006), enamel(), 0, 0.035, 0);
      drawn.add(hand);
      const crossed = [1, -1].map(turn => { const bar = add(drawn, new BoxGeometry(0.3, 0.022, 0.008), charcoal(), x, 0.19, Z + 0.245); bar.rotation.z = (turn * Math.PI) / 4; return bar; }); // no power
      const goods = [0, 1, 2].map(n => add(drawn, ball(0.06, 12), paint(cloths[(i + n) % 5]!, { contrast: 0.04 }), x - 0.17 + n * 0.17, 0.385, Z + 0.06));
      moves.push(at => {
        const hour = Math.min(HOURS - 0.001, at), alive = at < g.bill!.lasts || (g.bill!.lasts >= HOURS), open = alive && isOpen(s, hour), beats = alive && hasClock(s, way, hour), has = alive && hasPower(s, way, hour);
        bulb.emissiveIntensity = open ? 1.8 : 0;
        for (const b of goods) b.visible = open;
        hand.rotation.z = beats ? -at * 7 : 0;
        hand.visible = has;
        for (const c of crossed) c.visible = !has;
      });
      target(i, 0.7, 1, 0.8, x);
    });
    // the battery they share
    const x = LEFT + 4.24, inside = add(drawn, new CylinderGeometry(0.2, 0.2, 1, 28), light, x, 0.5, Z), shell = add(drawn, new CylinderGeometry(0.24, 0.24, 1.02, 28), glass, x, 0.56, Z);
    shell.castShadow = false;
    add(drawn, rod(0.26, 0.26, 0.06, 28), charcoal(), x, 0.03, Z); add(drawn, rod(0.26, 0.26, 0.05, 28), charcoal(), x, 1.09, Z); add(drawn, rod(0.08, 0.08, 0.07, 16), steel, x, 1.14, Z);
    moves.push(at => {
      const hour = Math.min(HOURS - 0.0001, at), h = Math.floor(hour), from = g.bill!.left[h]!, to = g.bill!.left[h + 1]!, v = Math.max(0.004, (from + (to - from) * (hour - h)) / BATTERY);
      inside.scale.y = v;
      inside.position.y = 0.06 + v / 2;
    });
  }
  const endOf = (g: Plan) => (g.timing ? g.timing.ticks + g.timing.stages.at(-1)!.ticks * 2.5 : HOURS);
  function markPicked(g: Plan) {
    for (const o of [...mark.children]) { mark.remove(o); (o as Mesh).geometry.dispose(); }
    const o = targets.find(t => t.at === g.at)?.o as Mesh<BoxGeometry> | undefined;
    if (!o) return;
    const { width, depth } = o.geometry.parameters, w = width + 0.06, d = depth + 0.02;
    for (const [x, z, a, b] of [[0, -d / 2, w, 0.025], [0, d / 2, w, 0.025], [-w / 2, 0, 0.025, d], [w / 2, 0, 0.025, d]] as const) { const side = new Mesh(new BoxGeometry(a, 0.02, b), ringed); side.position.set(o.position.x + x, 0.015, o.position.z + z); mark.add(side); }
  }

  function tick(dt: number): ReturnType<View['tick']> {
    if (!plan || !thing) return 'still';
    if (!calm) time += dt;
    const end = endOf(plan), was = changed;
    if (running) {
      clock = calm ? end : Math.min(end, clock + dt * (plan.chip.works === 'market' ? HOURS / NIGHT : plan.chip.works.pace));
      running = clock < end;
    }
    changed = false;
    for (const move of moves) move(clock);
    const last = plan.timing?.stages.at(-1), goal = last ? +(level(last, last.streets, clock) > 0.5) : +(plan.sent > 0 && clock < plan.bill!.lasts && isOpen(STALLS[4]!, Math.min(clock, HOURS - 0.001)));
    const next = calm || Math.abs(goal - power) < 0.004 ? goal : power + (goal - power) * (1 - Math.exp(-dt * 12)), lively = next !== power;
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
      aim(camera, free, { at: new Vector3(0, narrow ? 0.56 : 0.5, 0), yaw: 0, pitch: 0.46, halfWidth: narrow ? 2.95 : 3.35, halfHeight: 1.3 }, 0.6);
      if (zoom.by === 1) return;
      const { x, y } = shift(zoom, free), { offsetX, offsetY } = camera.view!;
      camera.setViewOffset(innerWidth, innerHeight, offsetX - x / zoom.by, offsetY - y / zoom.by, innerWidth / zoom.by, innerHeight / zoom.by);
    },
    show(next) {
      const fresh = built !== next.chip.id;
      plan = next;
      if (fresh) {
        around.clear();
        thing = thingFor(next.chip.id);
        thing.group.position.set(2.35, 0, 0.35);
        around.add(thing.group);
        power = 0;
        built = next.chip.id;
        text = '';
        clock = 0;
        running = false;
        sent = next.sent;
      }
      if (next.drawing !== text) {
        drawn.traverse(o => { if (o instanceof Mesh) o.geometry.dispose(); });
        drawn.clear();
        moves = [];
        targets = [];
        picked = -1;
        if (next.night) drawMarket(next); else drawLine(next);
        text = next.drawing;
      }
      if (next.sent !== sent) { clock = 0; running = next.sent > 0; sent = next.sent; } // Reset goes back to none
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
