// The mat as a scene: the chip's board, the parts wired to it, and what they're doing. The stage draws it.
import { DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, PointLight, Raycaster, Scene, SpotLight, Vector2, Vector3 } from 'three';
import { aim, onScreen, type Rect, type View } from '../../../src/scene/camera';
import { matModel } from '../../../src/scene/models';
import { add, canvasTexture, darkWire, redWire, through, tube } from '../../../src/scene/paint';
import { share } from '../chip/chip';
import type { Game, MachineId } from '../game/game';
import { boardModel, deviceFor, leg, type Device } from './models';

export type Spot = 'button' | 'output' | 'button pin' | 'output pin';
export interface BenchView extends View {
  show(game: Game): void;
  /** Where something's label goes, in window pixels. */
  where(spot: Spot): { x: number; y: number } | null;
  /** Whether the button is here. */
  pick(x: number, y: number): boolean;
}

const WIDTH = 5.6, DEPTH = 4.5, PITCH = 1.02, LOOKBACK = 40_000; // microseconds of the pin's past that a lamp shows
const BOARD = new Vector3(0, 0, -1.02), PLACES = { output: new Vector3(1.35, 0, 1.2), button: new Vector3(-1.35, 0, 1.2) };

interface Placed { spot: 'button' | 'output'; pin: number; device: Device; power: number; middle: Vector3 }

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
  lamplight.position.copy(PLACES.output).setY(0.75);
  scene.add(sky, fill, work, work.target, lamplight);

  let game: Game | null = null, shown: MachineId | null = null, placed: Placed[] = [], time = 0, changed = true, lamp = false;

  /** A wire from a leg of the board to one of a part's posts. */
  function wire(from: Vector3, to: Vector3, material: typeof redWire, lift: number): Vector3 {
    const a = from.clone().add(BOARD), path = through([a.x, a.y, a.z], [a.x + (to.x - a.x) * 0.08, a.y + lift, a.z + 0.24], [(a.x + to.x) / 2, 0.16 + lift, (a.z + to.z) / 2 + 0.06], [to.x - (to.x - a.x) * 0.1, to.y + lift * 0.7, to.z - 0.22], [to.x, to.y, to.z]);
    add(parts, tube(path, 0.036, 44), material);
    return path.getPointAt(0.55);
  }

  function build({ machine }: Game) {
    for (const o of [...parts.children]) { parts.remove(o); o.traverse(m => { if (m instanceof Mesh) m.geometry.dispose(); }); }
    placed = machine.parts.map(({ kind, pin }) => {
      const spot = kind === 'button' ? 'button' : 'output', device = deviceFor(kind), at = PLACES[spot].clone();
      if (machine.parts.length === 1) at.x = 0.9;
      device.group.position.copy(at);
      parts.add(device.group);
      const [signal, ground] = device.ends.map(e => e.clone().add(at).add(new Vector3(0, 0.19, 0.06)));
      const middle = wire(leg(`GP${pin}`), signal!, redWire, spot === 'button' ? 0.36 : 0.14);
      wire(leg('GND', spot === 'button' ? 1 : 0), ground!, darkWire, 0.1);
      return { spot, pin, device, power: 0, middle };
    });
    lamp = machine.parts.some(p => p.kind === 'lamp');
    lamplight.position.x = placed.find(p => p.spot === 'output')!.device.group.position.x;
  }

  function tick(dt: number): ReturnType<View['tick']> {
    if (!game) return 'still';
    if (!calm) time += dt;
    let busy = changed, moved = changed;
    changed = false;
    for (const p of placed) {
      const goal = p.spot === 'button' ? +game.held : game.running ? share(game.chip, p.pin, LOOKBACK) : game.chip.level(p.pin), near = Math.abs(goal - p.power) < 0.003;
      // eased, so a lamp told to flicker fast glows evenly and nothing flashes hard
      p.power = near ? goal : p.power + (goal - p.power) * (1 - Math.exp(-dt * (p.spot === 'button' ? 26 : 11)));
      if (!near || (p.power > 0 && !lamp && !calm && p.spot === 'output' && game.running)) busy = true;
      if (!near && p.spot === 'button') moved = true;
      p.device.show(p.power, game.running ? time : 0.1);
      if (p.spot === 'output') lamplight.intensity = lamp ? p.power * 4 : 0;
    }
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
    where(spot) {
      const p = placed.find(q => spot.startsWith(q.spot));
      if (!p) return null;
      if (spot.endsWith('pin')) return onScreen(v.copy(p.middle), camera);
      return onScreen(v.copy(p.device.group.position).add(new Vector3(0, 0, 0.92)), camera);
    },
    pick(x, y) {
      const button = placed.find(p => p.spot === 'button');
      if (!button) return false;
      ray.setFromCamera(pointer.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), camera);
      return ray.intersectObject(button.device.group, true).length > 0;
    },
  };
}
