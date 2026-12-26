// The lighthouse as a scene: asleep until its machines are mended, then lit and moved by the learner's own programs. The stage draws it.
import {
  DirectionalLight, DoubleSide, ExtrudeGeometry, Group, HemisphereLight, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PerspectiveCamera,
  PlaneGeometry, PointLight, Raycaster, Scene, Shape, SphereGeometry, SpotLight, TorusGeometry, Vector2, Vector3,
} from 'three';
import { aim, onScreen, type Look, type Rect, type View } from '../../../src/scene/camera';
import { glowSprite } from '../../../src/scene/models';
import { add, ball, brass, canvasTexture, darkWire, paint, random, rod, softBox, strokes, through, tube, turned } from '../../../src/scene/paint';
import { share, type Chip } from '../chip/chip';
import type { World } from '../chip/world';
import { outputsOf, type MachineId } from '../game/game';
import { floorOf, FLOORS, MACHINES, STOREYS, type Floor } from '../machines/lighthouse';
import { clockRoom } from './clockRoom';
import { engineRoom } from './engineRoom';
import { lampRoom } from './lampRoom';
import { steady } from '../../../src/scene/flash';
import { glowing, isLamp, soundRings } from './models';
import { radioRoom } from './radioRoom';
import { towerRoom, type Show } from './towerRoom';
import { watchRoom } from './watchRoom';
import { weatherRoom } from './weatherRoom';

export interface TowerState { floor: Floor; next: MachineId | null; awake: MachineId[]; chips: Partial<Record<MachineId, Chip>>; worlds: Partial<Record<MachineId, World>> }
export interface TowerView extends View {
  show(state: TowerState): void;
  /** Where the label goes for a machine, or for the stairs up or down, in window pixels. */
  where(id: MachineId | 'up' | 'down'): { x: number; y: number } | null;
  pick(x: number, y: number): MachineId | null;
  towards(id: MachineId): void;
  approach(near: number): void;
}

const WHOLE: Look = { at: new Vector3(0.1, 2.72, 0.2), yaw: 0.5, pitch: 0.27, halfWidth: 5, halfHeight: 4.75 };
const GROUND = 0.6, TOWER = new Vector3(-1.3, GROUND, -1.1), BANDS = 5, TALL = 0.86; // the tower's painted bands
/** The rooms in the tower, from the lowest band up: which side each one opens on, and how thick its walls are, so that the boathouse next door stays out of sight. */
const ROOMS = [{ facing: -0.2, thick: 0.135 }, { facing: -0.42, thick: 0.19 }, { facing: -0.42, thick: 0.17 }, { facing: -0.42, thick: 0.15 }, { facing: -0.42, thick: 0.13 }];
/** What's seen from each floor. A room is looked at from low enough that the wall above doesn't hide the one behind. */
const LOOKS: Look[] = [WHOLE, ...ROOMS.map(({ facing }, i): Look => ({ at: new Vector3(TOWER.x, 1.14 + i * TALL, TOWER.z + 0.15), yaw: facing, pitch: 0.06, halfWidth: 1.22 - i * 0.09, halfHeight: 0.85 })), { at: new Vector3(TOWER.x, GROUND - 0.12 + 0.25 + BANDS * TALL + 0.4, TOWER.z), yaw: -0.42, pitch: 0.2, halfWidth: 1.16, halfHeight: 1.02 }];
const FRAME = 1 / 30; // the sea is never quite still, so its small movements are drawn at half speed to spare a phone's battery
const LOOKBACK = 40_000; // microseconds of a pin's past that a lamp shows
const { lerp } = MathUtils;
const IDS = MACHINES.map(m => m.id);
// how far a label sits from its machine, how far a tap reaches, and how big its glow is
const THINGS: Record<MachineId, { x: number; y: number; reach: number; glow: number }> = {
  lantern: { x: 0.15, y: 0.55, reach: 0.45, glow: 2 }, bell: { x: -0.5, y: 0.45, reach: 0.45, glow: 1.9 },
  slipway: { x: 0, y: 0.62, reach: 0.55, glow: 2.1 }, mooring: { x: 0.2, y: 0.95, reach: 0.5, glow: 2 }, foghorn: { x: 0.35, y: 0.75, reach: 0.65, glow: 2.6 },
  tide: { x: -0.12, y: 0.24, reach: 0.25, glow: 0.95 }, signal: { x: 0.02, y: -0.2, reach: 0.22, glow: 0.9 }, clock: { x: 0, y: 0.46, reach: 0.24, glow: 1 },
  counter: { x: 0.12, y: 0.22, reach: 0.25, glow: 0.85 }, egg: { x: 0, y: -0.36, reach: 0.22, glow: 0.8 },
  reading: { x: 0.02, y: 0.17, reach: 0.26, glow: 0.8 }, thermometer: { x: 0.02, y: 0.27, reach: 0.2, glow: 0.85 }, log: { x: 0.06, y: -0.2, reach: 0.24, glow: 0.85 },
  wind: { x: 0.05, y: 0.42, reach: 0.24, glow: 0.85 }, station: { x: 0.05, y: -0.32, reach: 0.22, glow: 0.8 },
  winch: { x: 0, y: 0.32, reach: 0.24, glow: 0.85 }, motor: { x: 0.05, y: 0.42, reach: 0.22, glow: 0.85 }, pump: { x: -0.05, y: -0.1, reach: 0.24, glow: 0.85 },
  crane: { x: 0.05, y: -0.1, reach: 0.24, glow: 0.85 }, hoist: { x: 0, y: 0.42, reach: 0.22, glow: 0.8 },
  radio: { x: 0.02, y: -0.13, reach: 0.22, glow: 0.85 }, chart: { x: -0.05, y: 0.36, reach: 0.2, glow: 0.8 }, link: { x: 0.05, y: 0.28, reach: 0.2, glow: 0.8 },
  logbook: { x: -0.05, y: -0.36, reach: 0.2, glow: 0.75 }, buoys: { x: 0.05, y: -0.2, reach: 0.22, glow: 0.75 },
  desk: { x: 0.06, y: 0.34, reach: 0.2, glow: 0.8 }, ships: { x: 0.02, y: 0.24, reach: 0.18, glow: 0.75 }, harbour: { x: -0.02, y: 0.26, reach: 0.18, glow: 0.75 },
  beacon: { x: -0.05, y: -0.22, reach: 0.18, glow: 0.7 }, winter: { x: 0.04, y: -0.2, reach: 0.2, glow: 0.7 },
  controller: { x: -0.05, y: -0.5, reach: 0.17, glow: 0.7 }, remote: { x: -0.02, y: -0.72, reach: 0.17, glow: 0.7 }, own: { x: 0.02, y: -0.5, reach: 0.17, glow: 0.7 },
  fog: { x: 0, y: -0.72, reach: 0.18, glow: 0.75 }, great: { x: 0, y: 0.5, reach: 0.36, glow: 1.4 },
};
type BoathouseId = 'lantern' | 'bell' | 'slipway' | 'foghorn' | 'mooring';

const white = () => paint('#f4ead6', { contrast: 0.03 }), cream = () => paint('#e8d3a4', { contrast: 0.03 }), tomato = () => paint('#d63f2b', { contrast: 0.04 }, 0.6), teal = () => paint('#1f6d6a', { contrast: 0.05 });
const wood = () => paint('#93592e', { angle: 0, wobble: 0.1 }), dark = () => paint('#7a4a27', { angle: 0, wobble: 0.2 }), charcoal = () => paint('#26363a', { contrast: 0.03 }), rock = () => paint('#7c867c', { contrast: 0.1, wobble: 2 }), grass = () => paint('#5b8a4e', { contrast: 0.08, wobble: 2 });

const SHED = { x: 0.95, z: -0.5, wide: 2.5, deep: 2.1, tall: 1.55, ridge: 0.95 };
const FACE = SHED.z + SHED.deep / 2; // the boathouse's front wall

function set(parent: Object3D, x: number, y: number, z: number, turn = 0): Group {
  const g = new Group();
  g.position.set(x, y, z);
  g.rotation.y = turn;
  parent.add(g);
  return g;
}

/** A lump of rock: a squashed ball with its surface pushed about. */
function boulder(parent: Object3D, x: number, y: number, z: number, w: number, h: number, d: number, material = rock()) {
  const lump = new SphereGeometry(1, 14, 9), at = lump.attributes.position!;
  for (let i = 0; i < at.count; i++) { const k = 1 + Math.sin(at.getX(i) * 5.1 + x * 3) * 0.05 + Math.sin(at.getZ(i) * 6.3 + z * 2) * 0.06; at.setXYZ(i, at.getX(i) * k, at.getY(i), at.getZ(i) * k); }
  lump.computeVertexNormals();
  add(parent, lump, material, x, y, z).scale.set(w, h, d);
}

function island(world: Group) {
  const water = new MeshStandardMaterial({ roughness: 0.35, map: canvasTexture(1024, 1024, g => {
    strokes(g, '#1d5a63', { count: 1100, angle: 0.1, wobble: 0.12, contrast: 0.05, length: 110 });
    g.strokeStyle = 'rgba(225,245,238,.5)'; // foam round the rock
    g.lineCap = 'round';
    for (let i = 0; i < 90; i++) { const a = random() * 7, r = 335 + random() * 34; g.lineWidth = 2 + random() * 5; g.beginPath(); g.ellipse(512, 512, r, r * 0.92, 0, a, a + 0.05 + random() * 0.2); g.stroke(); }
  }) });
  add(world, rod(5, 4.8, 0.62, 72), [paint('#174a52', { angle: 1.5, wobble: 0.1 }), water, water], 0, -0.34, 0).castShadow = false;
  const shadow = new Mesh(new PlaneGeometry(16, 16), new MeshBasicMaterial({ transparent: true, depthWrite: false, map: canvasTexture(128, 128, g => {
    const r = g.createRadialGradient(64, 64, 26, 64, 64, 64);
    r.addColorStop(0, 'rgba(8,20,22,.75)');
    r.addColorStop(1, 'rgba(8,20,22,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
  }) }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -0.95;
  world.add(shadow);

  boulder(world, -0.1, -0.05, -0.55, 3.15, 0.68, 2.35);
  boulder(world, -2.5, -0.1, 0.45, 1, 0.55, 0.9);
  boulder(world, 2.55, -0.1, -0.2, 0.95, 0.62, 1.1);
  boulder(world, -1.1, -0.1, 1.55, 1.05, 0.42, 0.7);
  boulder(world, -3.35, -0.12, -0.7, 0.45, 0.34, 0.5);
  boulder(world, 3.2, -0.12, 1.5, 0.4, 0.3, 0.36);
  boulder(world, -0.25, 0.1, -0.65, 2.75, 0.56, 1.95, grass());
}

/** The tower: one painted band for each floor above the boathouse, and the gallery on top. Returns the rooms that are built, and what's in them. */
function tower(world: Group) {
  const t = set(world, TOWER.x, TOWER.y - 0.12, TOWER.z), wide = (h: number) => lerp(1.12, 0.72, h / (BANDS * TALL)), glass = new MeshStandardMaterial({ color: '#16272b', roughness: 0.15 });
  add(t, rod(1.16, 1.28, 0.3, 48), rock(), 0, 0.12, 0);
  for (let i = ROOMS.length; i < BANDS; i++) {
    const low = 0.25 + i * TALL, mid = i * TALL + TALL / 2, w = wide(mid), window = set(t, 0, low + TALL * 0.5, 0, 0.5 + (i % 2 ? 0.5 : -0.35));
    add(t, turned([[wide(i * TALL), low], [wide((i + 1) * TALL), low + TALL]], 48), i % 2 ? white() : tomato());
    add(window, softBox(0.36, 0.48, 0.12, 0.03, 0.12), i % 2 ? teal() : white(), 0, 0, w);
    add(window, softBox(0.24, 0.35, 0.05, 0.02, 0.09), glass, 0, 0, w + 0.06).castShadow = false;
  }
  const deck = 0.25 + BANDS * TALL;
  add(t, turned([[0.72, deck - 0.12], [1.02, deck], [1.02, deck + 0.08], [0, deck + 0.08]], 48), charcoal());
  for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; add(t, rod(0.014, 0.014, 0.32, 6), white(), Math.cos(a) * 0.95, deck + 0.24, Math.sin(a) * 0.95); }
  for (const y of [0.24, 0.4]) add(t, new TorusGeometry(0.95, 0.017, 6, 48), white(), 0, deck + y, 0).rotation.x = Math.PI / 2;
  add(t, rod(0.55, 0.58, 0.18, 36), tomato(), 0, deck + 0.17, 0);
  const pane = add(t, rod(0.5, 0.5, 0.74, 12), new MeshStandardMaterial({ color: '#a9cdd0', transparent: true, opacity: 0.22, roughness: 0.05, side: DoubleSide, depthWrite: false }), 0, deck + 0.63, 0);
  pane.castShadow = false;
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; add(t, rod(0.018, 0.018, 0.76, 6), charcoal(), Math.cos(a) * 0.5, deck + 0.63, Math.sin(a) * 0.5); }
  add(t, turned([[0.66, deck + 0.98], [0.68, deck + 1.02], [0.34, deck + 1.32], [0.09, deck + 1.48], [0, deck + 1.5]], 40), teal());
  add(t, ball(0.1), brass, 0, deck + 1.55, 0);
  const rooms = ROOMS.map(({ facing, thick }, i) => towerRoom(t, {
    facing, thick, floor: 0.27 + i * TALL, tall: 0.83, wide: wide(i * TALL), top: wide((i + 1) * TALL), window: 0.5 + (i % 2 ? 0.5 : -0.35),
    outside: i % 2 ? white() : tomato(), frame: i % 2 ? teal() : white(), ...(i % 2 ? { walls: '#d3e2da', panels: '#c4553d', rug: '#1f6d6a' } : { walls: '#ecd9ae', panels: '#1f6d6a', rug: '#d63f2b' }),
  }));
  const [clocks, weather, engines, signals, watches] = rooms, first = clockRoom(clocks!), second = weatherRoom(weather!), third = engineRoom(engines!), fourth = radioRoom(signals!), fifth = watchRoom(watches!), last = lampRoom(t, deck, -0.42);
  return { rooms, show: { ...first.show, ...second.show, ...third.show, ...fourth.show, ...fifth.show, ...last.show }, at: { ...first.at, ...second.at, ...third.at, ...fourth.at, ...fifth.at, ...last.at } };
}

/** The boathouse. Returns the light that shows through its door. */
function boathouse(world: Group): MeshStandardMaterial {
  const { x, z, wide, deep, tall, ridge } = SHED, b = set(world, x, GROUND - 0.08, z), planks = new MeshStandardMaterial({ roughness: 0.85, map: canvasTexture(512, 512, g => {
    strokes(g, '#e6cfa2', { count: 420, angle: 1.57, wobble: 0.05, contrast: 0.04, length: 120 });
    g.fillStyle = 'rgba(90,55,25,.4)';
    for (let i = 0; i < 9; i++) g.fillRect((i * 512) / 9, 0, 4, 512);
  }, 0.55) });
  add(b, softBox(wide + 0.3, 0.2, deep + 0.35, 0.05), rock(), 0, 0.02, 0);
  // front and back walls run up into the point of the roof
  const wall = new Shape();
  wall.moveTo(-wide / 2, 0).lineTo(wide / 2, 0).lineTo(wide / 2, tall).lineTo(0, tall + ridge).lineTo(-wide / 2, tall).closePath();
  add(b, new ExtrudeGeometry(wall, { depth: deep, bevelEnabled: false }), planks, 0, 0.08, -deep / 2);
  const slope = Math.hypot(wide / 2, ridge) + 0.24, lean = Math.atan2(ridge, wide / 2), tiles = new MeshStandardMaterial({ roughness: 0.75, map: canvasTexture(512, 512, g => {
    strokes(g, '#1f6d6a', { count: 420, contrast: 0.06 });
    g.strokeStyle = 'rgba(8,38,40,.5)';
    g.lineWidth = 5;
    for (let r = 0; r < 8; r++) for (let c = -1; c < 9; c++) { g.beginPath(); g.arc((c + (r % 2) / 2) * 64 + 32, r * 64, 34, 0, Math.PI); g.stroke(); }
  }, 0.6) });
  for (const side of [-1, 1]) {
    const roof = set(b, (side * wide) / 4 + side * 0.04, 0.08 + tall + ridge / 2 + 0.03, 0);
    roof.rotation.z = -side * lean;
    add(roof, softBox(slope, 0.1, deep + 0.4, 0.03), tiles);
  }
  add(b, rod(0.06, 0.06, deep + 0.44, 12), white(), 0, 0.17 + tall + ridge, 0).rotation.x = Math.PI / 2;
  // the way in, with a glimpse of the inside
  const inside = new MeshStandardMaterial({ color: '#15262a', emissive: '#ffab4a', emissiveIntensity: 0, roughness: 1 }), front = deep / 2;
  add(b, new PlaneGeometry(1.14, 1.42), inside, 0, 0.79, front + 0.006).castShadow = false;
  for (const s of [-1, 1]) {
    add(b, softBox(0.12, 1.5, 0.12, 0.03), white(), s * 0.6, 0.8, front + 0.03);
    const leaf = set(b, s * 0.66, 0.79, front + 0.04, s * 0.42 + (s > 0 ? 0 : Math.PI));
    add(leaf, softBox(0.56, 1.36, 0.07, 0.02), teal(), 0.29, 0, 0);
    for (const y of [-0.42, 0.42]) add(leaf, softBox(0.5, 0.08, 0.1, 0.02), white(), 0.29, y, 0);
  }
  add(b, softBox(1.34, 0.13, 0.14, 0.03), white(), 0, 1.57, front + 0.03);
  add(b, softBox(0.42, 0.42, 0.08, 0.03), white(), wide / 2 + 0.01, 0.95, -0.1).rotation.y = Math.PI / 2;
  add(b, softBox(0.3, 0.3, 0.05, 0.02), inside, wide / 2 + 0.04, 0.95, -0.1).rotation.y = Math.PI / 2;
  return inside;
}

function slipwayAndBoat(world: Group): Group {
  const from = new Vector3(SHED.x, GROUND - 0.02, FACE - 0.05), to = new Vector3(SHED.x, -0.12, 3.5), long = from.distanceTo(to), ramp = set(world, 0, 0, 0);
  ramp.position.lerpVectors(from, to, 0.5);
  ramp.rotation.x = Math.atan2(from.y - to.y, to.z - from.z);
  for (const s of [-1, 1]) add(ramp, softBox(0.1, 0.16, long, 0.03), dark(), s * 0.56, -0.08, 0);
  for (let i = 0, n = 15; i < n; i++) add(ramp, softBox(1.24 + (random() - 0.5) * 0.06, 0.06, long / n - 0.035, 0.015), wood(), 0, 0.02, ((i + 0.5) / n - 0.5) * long);
  for (const s of [-1, 1]) for (const z of [1.4, 2.7]) add(world, rod(0.07, 0.08, 0.9, 12), dark(), SHED.x + s * 0.66, -0.05, z);

  const boat = set(world, -2.05, -0.02, 2.75, 0.75), hull = new SphereGeometry(1, 28, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), skin = tomato().clone();
  skin.side = DoubleSide;
  add(boat, hull, skin, 0, 0.17, 0).scale.set(0.42, 0.34, 0.92);
  const rim = add(boat, new TorusGeometry(1, 0.035, 8, 48), white(), 0, 0.17, 0);
  rim.rotation.x = Math.PI / 2;
  rim.scale.set(0.42, 0.92, 1);
  for (const z of [-0.36, 0.22]) add(boat, softBox(0.72, 0.045, 0.17, 0.015), wood(), 0, 0.12, z);
  for (const s of [-1, 1]) add(boat, rod(0.02, 0.02, 1.25, 8), wood(), s * 0.16, 0.22, 0.05).rotation.set(Math.PI / 2, 0, s * 0.12);
  return boat;
}

interface Gull { all: Group; head: Group; open: Group; shut: Group }
/** A gull on a post, asleep with its head sunk into its shoulders. */
function gull(world: Group): Gull {
  const POST = new Vector3(2.75, 0, 2.55);
  add(world, rod(0.11, 0.13, 1.5, 14), dark(), POST.x, 0.15, POST.z);
  add(world, rod(0.13, 0.13, 0.08, 14), white(), POST.x, 0.92, POST.z);
  const all = set(world, POST.x, 0.98, POST.z, 0.25), body = white(), wing = paint('#9fb0b2', { contrast: 0.05 }), beak = paint('#e9b02e'), ink = new MeshStandardMaterial({ color: '#12201c', roughness: 0.2 });
  add(all, ball(0.2), body, 0, 0.2, 0).scale.set(0.85, 0.82, 1.3);
  for (const s of [-1, 1]) { const w = add(all, ball(0.18), wing, s * 0.115, 0.23, -0.06); w.scale.set(0.42, 0.62, 1.45); w.rotation.x = -0.12; add(all, rod(0.012, 0.012, 0.08, 6), beak, s * 0.06, 0.02, 0.02); }
  const head = set(all, 0, 0.36, 0.17);
  add(head, ball(0.115), body);
  add(head, turned([[0.036, 0], [0.026, 0.09], [0, 0.13]], 10), beak, 0, -0.015, 0.09).rotation.x = Math.PI / 2 + 0.15;
  const open = set(head, 0, 0, 0), shut = set(head, 0, 0, 0);
  for (const s of [-1, 1]) {
    add(open, ball(0.017, 10), ink, s * 0.078, 0.028, 0.073);
    add(shut, new TorusGeometry(0.018, 0.005, 6, 10, Math.PI), ink, s * 0.08, 0.03, 0.074).rotation.set(0, s * 0.8, Math.PI);
  }
  return { all, head, open, shut };
}

/** A lamp on a wooden post that stands in the sea. */
function lightOnPost(world: Group, x: number, z: number, y: number, cap: MeshStandardMaterial) {
  const post = set(world, x, y, z);
  add(post, rod(0.055, 0.075, y + 0.25, 14), dark(), 0, -0.21 - (y + 0.25) / 2, 0);
  add(post, rod(0.15, 0.17, 0.07, 20), brass, 0, -0.18, 0);
  add(post, turned([[0.18, 0.22], [0.08, 0.32], [0, 0.34]], 20), cap);
  return { at: post.position, glow: glowing(post, turned([[0.12, -0.16], [0.15, -0.05], [0.14, 0.17], [0.11, 0.22]], 20), 0, 0, 0, 2.2) };
}

/** The machines. Returns where each one is, and what makes it look on. */
function machines(world: Group) {
  const lantern = set(world, SHED.x, GROUND + 1.98, FACE + 0.3), bell = set(world, SHED.x - 0.98, GROUND + 1.12, FACE + 0.1), horn = set(world, SHED.x + 0.02, GROUND + SHED.tall + SHED.ridge + 0.22, FACE - 0.45);
  add(world, tube(through([SHED.x, GROUND + 2.05, FACE], [SHED.x, GROUND + 2.38, FACE + 0.1], [SHED.x, GROUND + 2.36, FACE + 0.3], [SHED.x, GROUND + 2.24, FACE + 0.3]), 0.022, 24), darkWire);
  for (const [r, y] of [[0.13, 0.17], [0.13, -0.16]] as const) add(lantern, rod(r, r + 0.02, 0.05, 8), brass, 0, y, 0);
  add(lantern, turned([[0.15, 0.19], [0.05, 0.28], [0, 0.29]], 8), brass);
  for (let i = 0; i < 4; i++) { const a = (i + 0.5) * (Math.PI / 2); add(lantern, rod(0.011, 0.011, 0.32, 6), brass, Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12); }
  const lanternGlow = glowing(lantern, rod(0.095, 0.095, 0.27, 16), 0, 0, 0, 2.1);

  add(bell, softBox(0.36, 0.52, 0.07, 0.03), teal(), 0, -0.02, 0);
  const dome = set(bell, 0, 0.1, 0.08);
  add(dome, turned([[0.15, -0.09], [0.155, -0.08], [0.12, -0.03], [0.08, 0.02], [0, 0.05]], 28), brass).rotation.x = Math.PI / 2;
  add(bell, rod(0.05, 0.05, 0.05, 20), tomato(), 0, -0.17, 0.05).rotation.x = Math.PI / 2;

  const slipway = lightOnPost(world, SHED.x - 0.98, 2.7, 1.5, tomato()), mooring = lightOnPost(world, -3.05, 2.2, 1.05, teal());
  add(world, tube(through([-3.03, 0.62, 2.25], [-2.85, 0.22, 2.45], [-2.6, 0.16, 2.5]), 0.014, 20), cream()); // the boat's rope

  const trumpet = set(horn, 0, 0.2, 0);
  add(horn, rod(0.05, 0.08, 0.26), charcoal(), 0, 0.04, 0);
  trumpet.rotation.set(Math.PI / 2 - 0.12, 0, -0.5);
  add(trumpet, turned([[0, -0.36], [0.12, -0.36], [0.12, -0.14], [0.07, -0.1], [0.08, 0.26], [0.16, 0.52], [0.34, 0.7], [0.36, 0.72], [0.32, 0.71], [0.12, 0.48], [0, 0.34]]), tomato());
  add(trumpet, new TorusGeometry(0.35, 0.026, 8, 36), brass, 0, 0.715, 0).rotation.x = Math.PI / 2;
  const rings = soundRings(trumpet, 0.8, 1.15);

  const show: Record<BoathouseId, Show> = {
    lantern: ([power]) => lanternGlow(power!), slipway: ([power]) => slipway.glow(power!), mooring: ([power]) => mooring.glow(power!),
    bell: ([power = 0], time) => { dome.rotation.z = power * Math.sin(time * 46) * 0.12; dome.position.x = power * Math.sin(time * 52) * 0.012; },
    foghorn: ([power = 0], time) => { trumpet.scale.setScalar(1 + power * 0.05); rings(power, time); },
  };
  const at: Record<BoathouseId, Vector3> = { lantern: lantern.position, bell: bell.position, slipway: slipway.at, mooring: mooring.at, foghorn: horn.position.clone().add(new Vector3(0.1, 0.2, 0.2)) };
  return { show, at };
}

export function createTowerView(calm: boolean): TowerView {
  const scene = new Scene(), camera = new PerspectiveCamera(24, 1, 1, 300), world = new Group();
  scene.add(world);
  island(world);
  const upstairs = tower(world), inside = boathouse(world), boat = slipwayAndBoat(world), bird = gull(world), downstairs = machines(world);
  const show: Record<MachineId, Show> = { ...downstairs.show, ...upstairs.show }, at: Record<MachineId, Vector3> = { ...downstairs.at, ...upstairs.at };

  const sky = new HemisphereLight('#9cc8dc', '#2b3a3a', 1), fill = new DirectionalLight('#8fb8d8', 0.6), moon = new SpotLight('#b5dcf7', 900, 40, 0.36, 0.5, 2), hearth = new PointLight('#ffb45e', 0, 0, 1.8);
  fill.position.set(6, 5, 9);
  moon.position.set(-7.5, 13, 9);
  moon.target.position.set(0, 1.6, 0);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  moon.shadow.bias = -0.0005;
  moon.shadow.normalBias = 0.02;
  moon.shadow.camera.near = 5;
  hearth.position.set(SHED.x, GROUND + 0.8, FACE + 0.7);
  const lamps = (['lantern', 'slipway', 'mooring'] as const).map(id => { const light = new PointLight('#ffb768', 0, 0, 2); light.position.copy(at[id]).add(new Vector3(0, -0.05, 0.25)); return { id, light }; });
  const roomLights = ROOMS.map(({ facing }, i) => { // near each room's ceiling
    const light = new PointLight('#ffcf94', 0, 3.2, 1.6);
    light.position.set(TOWER.x + Math.sin(facing) * 0.45, GROUND + 0.86 + i * TALL, TOWER.z + Math.cos(facing) * 0.45);
    return light;
  });
  scene.add(sky, fill, moon, moon.target, hearth, ...roomLights, ...lamps.map(l => l.light));

  const glow = glowSprite(); // draws the eye to the suggested next thing
  glow.material.depthTest = false;
  glow.renderOrder = 1;
  scene.add(glow);
  const targets = IDS.map(id => { // what a tap can land on: never drawn, only hit
    const target = new Mesh(new SphereGeometry(THINGS[id].reach, 12, 8), new MeshBasicMaterial());
    target.position.copy(at[id]);
    target.visible = false;
    target.updateMatrixWorld();
    return { id, target };
  });

  let state: TowerState = { floor: 'boathouse', next: null, awake: [], chips: {}, worlds: {} }, near = 0, by: MachineId = 'lantern', time = 0, saved = 0, first = true, changing = true, beckon = 0, up = 0, climb = 0; // climb is how far up the stairs the view has got: 0 is outside, 1 is the first room, and so on
  const warmth = STOREYS.map(() => 0); // how awake each floor is
  const pins = Object.fromEntries(MACHINES.map(m => [m.id, outputsOf(m).flatMap(p => p.pins)])) as Record<MachineId, number[]>, power = Object.fromEntries(IDS.map(id => [id, pins[id].map(() => 0)])) as Record<MachineId, number[]>, shown = Object.fromEntries(IDS.map(id => [id, pins[id].map(() => 0)])) as Record<MachineId, number[]>;
  const calmed = Object.fromEntries(MACHINES.map(m => [m.id, outputsOf(m).flatMap(p => p.pins.map(() => (isLamp(p.kind) ? steady() : null)))])) as Record<MachineId, (ReturnType<typeof steady> | null)[]>; // a lamp is never shown flashing too fast, whatever the learner has made it do
  const awakeOn = (floor: Floor) => state.awake.filter(id => floorOf(id) === floor).length / FLOORS[floor].length;

  function tick(dt: number): ReturnType<View['tick']> {
    if (!calm) time += dt;
    saved += dt;
    const live = Object.keys(state.chips).length > 0;
    if (!changing && !live && (calm || saved < FRAME)) return 'still';
    const passed = saved, ease = (now: number, goal: number, speed: number) => (calm || first || Math.abs(goal - now) < 0.003 ? goal : now + (goal - now) * (1 - Math.exp(-passed * speed)));
    saved = 0;
    first = false;
    const goals = { beckon: +!!state.next, up: +state.awake.includes('lantern'), climb: STOREYS.indexOf(state.floor) };
    let settled = true, seen = false;
    STOREYS.forEach((floor, i) => { const goal = awakeOn(floor); warmth[i] = ease(warmth[i]!, goal, 2.5); if (warmth[i] !== goal) settled = false; });
    const warm = warmth[0]!;
    climb = ease(climb, goals.climb, 3.2);
    beckon = ease(beckon, goals.beckon, 4);
    up = ease(up, goals.up, 4);
    settled &&= climb === goals.climb && beckon === goals.beckon && up === goals.up;
    for (const id of IDS) {
      const chip = state.chips[id];
      pins[id].forEach((pin, i) => {
        const goal = chip ? share(chip, pin, LOOKBACK) : 0, was = power[id][i]!, gap = goal - was;
        // eased even with reduced motion, so a lamp told to flicker fast glows evenly and nothing flashes hard
        const is = power[id][i] = Math.abs(gap) < 0.003 ? goal : was + gap * (1 - Math.exp(-passed * 11));
        const shows = calmed[id][i]?.(is, passed) ?? is;
        if (is !== was || shows !== shown[id][i]) seen = true;
        if (is !== goal || shows !== is) settled = false;
        shown[id][i] = shows;
      });
      show[id](shown[id], calm ? 0.1 : time, chip, state.worlds[id]);
    }
    if (calm && !changing && !seen) return 'still';
    changing = !settled;

    for (const { id, light } of lamps) light.intensity = shown[id][0]! * 5;
    inside.emissiveIntensity = warm * 0.9;
    hearth.intensity = warm * 7;
    upstairs.rooms.forEach((room, i) => {
      const how = Math.max(0, 1 - Math.abs(climb - i - 1)), cosy = warmth[i + 1]!;
      room.open(how);
      room.glow(cosy);
      roomLights[i]!.intensity = how * (0.9 + cosy * 2.2);
    });
    const step = Math.min(Math.floor(climb), warmth.length - 2), day = lerp(warmth[step]!, warmth[step + 1]!, climb - step);
    sky.intensity = 1.05 + day * 0.65;
    fill.intensity = 0.65 + day * 0.35;
    moon.intensity = 900 * (1 - day * 0.25);

    glow.visible = beckon > 0;
    if (state.next) {
      glow.position.copy(at[state.next]);
      glow.scale.setScalar(THINGS[state.next].glow);
    }
    glow.material.opacity = beckon * (calm ? 0.6 : 0.55 + 0.25 * Math.sin(time * 1.7)) * (1 + warm * 0.3);

    boat.position.y = -0.02 + Math.sin(time * 0.9) * 0.025;
    boat.rotation.z = Math.sin(time * 0.7) * 0.035;
    bird.open.visible = up > 0.5;
    bird.shut.visible = !bird.open.visible;
    bird.head.position.y = lerp(0.36, 0.45, up);
    bird.head.rotation.y = up * (0.35 + Math.sin(time * 0.6) * 0.45);
    bird.all.position.y = 0.98 + power.foghorn[0]! * 0.05; // the horn makes it jump
    return settled ? 'lively' : 'moving';
  }

  const look: Look = { ...WHOLE, at: new Vector3() };
  function point(free: Rect) {
    const close = floorOf(by) === 'boathouse' ? 1.3 : 0.42, step = Math.min(Math.floor(climb), LOOKS.length - 2), from = LOOKS[step]!, to = LOOKS[step + 1]!, part = climb - step, mix = (of: 'yaw' | 'pitch' | 'halfWidth' | 'halfHeight') => lerp(from[of], to[of], part);
    look.at.lerpVectors(from.at, to.at, part).lerp(at[by], near);
    look.yaw = mix('yaw');
    look.pitch = mix('pitch');
    look.halfWidth = lerp(mix('halfWidth'), close, near);
    look.halfHeight = lerp(mix('halfHeight'), close * 0.92, near);
    aim(camera, free, look);
  }

  const v = new Vector3(), ray = new Raycaster(), pointer = new Vector2();
  return {
    scene, camera, tick, point,
    show(to) { state = to; changing = true; },
    towards(id) { by = id; },
    approach(to) { near = to; },
    where(id) {
      if (id === 'up' || id === 'down') {
        const storey = STOREYS.indexOf(state.floor), look = LOOKS[storey]!;
        if (!storey) return onScreen(v.set(TOWER.x - 1.4, 2.25, TOWER.z), camera);
        const top = storey === STOREYS.length - 1; // out there the machines' labels are in the way
        // beside the opening, whichever way it faces
        return onScreen(v.set(Math.cos(look.yaw), 0, -Math.sin(look.yaw)).multiplyScalar(id === 'up' ? -0.62 : top ? 0.86 : 0.62).add(look.at).setY(look.at.y + (id === 'up' ? 0.8 : top ? -0.42 : -0.72)), camera);
      }
      const { x, y } = THINGS[id];
      return onScreen(v.set(at[id].x + x, at[id].y + y, at[id].z), camera);
    },
    pick(x, y) {
      ray.setFromCamera(pointer.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2), camera);
      const hit = ray.intersectObjects(targets.filter(t => floorOf(t.id) === state.floor).map(t => t.target))[0]?.object;
      return targets.find(t => t.target === hit)?.id ?? null;
    },
  };
}
