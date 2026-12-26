// The mat as a scene: the chip's board, the parts wired to it, and what they're doing. The stage draws it.
import { DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, PointLight, Raycaster, Scene, SpotLight, Vector2, Vector3 } from 'three';
import { aim, onScreen, type Rect, type View } from '../../../src/scene/camera';
import { matModel } from '../../../src/scene/models';
import { steady } from '../../../src/scene/flash';
import { add, canvasTexture, darkWire, redWire, through, tube } from '../../../src/scene/paint';
import { share } from '../chip/chip';
import { canPress, type Game, type MachineId, type Part } from '../game/game';
import { boardModel, deviceFor, isLamp, leg, widthOf, type Device } from './models';

export interface BenchView extends View {
  show(game: Game): void;
  /** Where the label goes for one of the machine's parts, or for its wires, in window pixels. */
  where(part: number, wires?: boolean): { x: number; y: number } | null;
  /** Whether the part that can be held is here. */
  pick(x: number, y: number): boolean;
}

const WIDTH = 5.6, DEPTH = 4.5, PITCH = 1.02, LOOKBACK = 40_000; // microseconds of the pin's past that a lamp shows
const BOARD = new Vector3(0, 0, -1.02), FRONT = 1.2; // how far in front of the middle the parts stand
/** Where the parts go from left to right, which is the order of their pins, so no wire crosses another. */
function places(kinds: Part['kind'][]): number[] {
  const wide = widthOf(kinds[0]!) > 1.5;
  if (kinds.length > 1 && widthOf(kinds.at(-1)!) > 1.5) return places([...kinds].reverse()).map(x => -x).reverse(); // the same, the other way round
  if (kinds.length === 4) return [-2.1, -0.7, 0.7, 2.1];
  return kinds.length === 1 ? [wide ? 0.6 : 0.9] : kinds.length === 2 ? (wide ? [-1.05, 1.5] : [-1.35, 1.35]) : wide ? [-1.65, 0.25, 1.8] : [-1.75, 0, 1.75];
}

const MOVES: Part['kind'][] = ['clock', 'vane', 'probe', 'printer', 'winch', 'motor', 'lens', 'gauge', 'pump', 'crane', 'hoist', 'radio', 'swell', 'recorder', 'buoy', 'screen', 'channel', 'daylight', 'battery', 'heat', 'eye']; // these change without any of their pins doing so
/** What a part's look depends on: its pins, or a finger if it hasn't any. */
const linesOf = (part: Part) => (part.pins.length || !canPress(part) ? part.pins : [-1]);
interface Placed { part: Part; device: Device; power: number[]; shown: number[]; steadied: ReturnType<typeof steady>[]; middle: Vector3 } // shown is the power, except that a lamp is never shown flashing too fast

export function createBenchView(calm: boolean): BenchView {
  const scene = new Scene(), camera = new PerspectiveCamera(26, 1, 0.5, 60), parts = new Group(), board = boardModel();
  scene.add(matModel(WIDTH, DEPTH), parts);
  board.position.copy(BOARD);
  scene.add(board);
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

  const sky = new HemisphereLight('#cfe6ea', '#4a4036', 1.15), fill = new DirectionalLight('#bcd8e6', 0.7), work = new SpotLight('#fff1da', 130, 24, 0.5, 0.7, 2), lamplight = new PointLight('#ffb768', 0, 0, 2);
  fill.position.set(4, 7, 6);
  work.position.set(-3.4, 9.5, 2.6);
  work.castShadow = true;
  work.shadow.mapSize.set(1024, 1024);
  work.shadow.bias = -0.0006;
  work.shadow.normalBias = 0.02;
  lamplight.position.set(0, 0.75, FRONT);
  scene.add(sky, fill, work, work.target, lamplight);

  let game: Game | null = null, shown: MachineId | null = null, placed: Placed[] = [], time = 0, still = 0.1, changed = true, lit: Placed | undefined; // still: the time that moving parts are shown at, which stands still while the chip is paused. lit: the part that gives light

  /** A wire from a leg of the board to one of a part's posts. */
  function wire(from: Vector3, to: Vector3, material: typeof redWire, lift: number, thick = 0.036): Vector3 {
    const a = from.clone().add(BOARD), path = through([a.x, a.y, a.z], [a.x + (to.x - a.x) * 0.08, a.y + lift, a.z + 0.24], [(a.x + to.x) / 2, 0.16 + lift, (a.z + to.z) / 2 + 0.06], [to.x - (to.x - a.x) * 0.1, to.y + lift * 0.7, to.z - 0.22], [to.x, to.y, to.z]);
    add(parts, tube(path, thick, 44), material);
    return path.getPointAt(0.55);
  }

  function build({ machine }: Game) {
    for (const o of [...parts.children]) { parts.remove(o); o.traverse(m => { if (m instanceof Mesh) m.geometry.dispose(); }); }
    const order = ({ pins }: Part) => (!pins.length ? -100 : pins[0]! > 15 ? -pins[0]! : pins[0]!); // a wire from the back edge comes over the top, and down on the left. That edge runs the other way. A battery has no pin of its own: it feeds the board, at that end
    const across = [...machine.parts].sort((a, b) => order(a) - order(b)), spots = places(across.map(p => p.kind));
    placed = machine.parts.map(part => {
      const { pins } = part, legs = pins.length ? pins.map(pin => `GP${pin}`) : part.kind === 'battery' ? ['VSYS'] : [], nth = across.indexOf(part), device = deviceFor(part), at = new Vector3(spots[nth], 0, FRONT);
      device.group.position.copy(at);
      parts.add(device.group);
      const ends = device.ends.map(e => e.clone().add(at).add(new Vector3(0, 0.19, 0.06))), many = pins.length > 1;
      const middles = legs.map((name, i) => wire(leg(name), ends[i]!, redWire, !pins.length || pins[i]! > 15 ? 0.45 : part.kind === 'button' || (canPress(part) && nth === 0 && !many) ? 0.36 : 0.14, many ? 0.024 : undefined));
      if (legs.length) wire(leg('GND', pins[0]! < 10 ? 2 : Math.max(many ? 1 : 0, across.length - 1 - nth)), ends.at(-1)!, darkWire, 0.1, many ? 0.024 : undefined);
      return { part, device, power: linesOf(part).map(() => 0), shown: linesOf(part).map(() => 0), steadied: linesOf(part).map(steady), middle: middles[Math.floor(pins.length / 2)] ?? at };
    });
    lit = placed.find(p => ['lamp', 'board', 'signal'].includes(p.part.kind));
    if (lit) lamplight.position.x = lit.device.group.position.x;
  }

  function tick(dt: number): ReturnType<View['tick']> {
    if (!game) return 'still';
    if (!calm) time += dt;
    let busy = changed, moved = changed;
    changed = false;
    const { chip, world, running, held } = game;
    if (running) still = time;
    for (const { part, power, shown, steadied, device } of placed) {
      const { kind } = part, button = canPress(part);
      linesOf(part).forEach((pin, i) => {
        const goal = button ? +held : running ? share(chip, pin, LOOKBACK) : chip.level(pin), was = power[i]!, near = Math.abs(goal - was) < 0.003;
        // eased, so a lamp told to flicker fast glows evenly and nothing flashes hard
        power[i] = near ? goal : was + (goal - was) * (1 - Math.exp(-dt * (button ? 26 : 11)));
        if (!near || (was > 0 && (kind === 'bell' || kind === 'horn') && !calm && running)) busy = true;
        if (!near && button) moved = true;
        const shows = isLamp(kind) ? steadied[i]!(power[i]!, dt) : power[i]!;
        if (shows !== shown[i]) busy = true;
        shown[i] = shows;
      });
      if (MOVES.includes(kind) && running) busy = true;
      device.show(shown, still, chip, world);
    }
    lamplight.intensity = lit ? (lit.shown.reduce((a, b) => a + b, 0) / lit.shown.length) * (lit.shown.length > 1 ? 1.4 : 4) : 0; // a row of lamps mustn't light up its own unlit ones
    return moved ? 'moving' : busy ? 'lively' : 'still';
  }

  const point = (free: Rect) =>
    aim(camera, free, { at: new Vector3(), yaw: 0, pitch: PITCH, halfWidth: WIDTH / 2 + 0.4, halfHeight: (DEPTH / 2 + 0.3) * Math.sin(PITCH) + 0.35 }, 1.1);

  const v = new Vector3(), ray = new Raycaster(), pointer = new Vector2();
  return {
    scene, camera, point, tick,
    show(next) {
      game = next;
      if (next.machine.id !== shown) build(next);
      shown = next.machine.id;
      changed = true;
    },
    where(part, wires) {
      const p = placed[part];
      if (!p) return null;
      if (wires) return onScreen(v.copy(p.middle), camera);
      return onScreen(v.copy(p.device.group.position).add(new Vector3(0, 0, 0.92)), camera);
    },
    pick(x, y) {
      const button = placed.find(p => canPress(p.part));
      if (!button) return false;
      ray.setFromCamera(pointer.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), camera);
      return ray.intersectObject(button.device.group, true).length > 0;
    },
  };
}
