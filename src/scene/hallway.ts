// Everything in the hallway, built a piece at a time. What changes later comes back by name. Pieces of one colour are joined into one shape, since every shape costs a phone something.
import { BoxGeometry, CircleGeometry, ConeGeometry, Euler, Group, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, TorusGeometry, Vector3, type BufferGeometry, type Material, type Object3D, type Sprite } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BACK, door, set, shell, SIDE, sleepingCat, type Cat, type Door } from './furniture';
import { glowSprite } from './models';
import { add, ball, brass, canvasTexture, darkWire, paint, random, rod, softBox, strokes, through, tube, turned } from './paint';

export const PANE = { x: -0.95, y: 2.35, width: 0.85, height: 2.3 };
const STEPS = 10, RISE = 0.35, TREAD = 0.5, STAIRS = { x: -3.22, z: 2.35, wide: 1.52 }, SIDE_OF_STAIRS = STAIRS.x + STAIRS.wide / 2;
const wood = () => paint('#93592e', { angle: 0, wobble: 0.1 }), dark = () => paint('#7a4a27', { angle: 0, wobble: 0.2 }), white = () => paint('#f4ead6', { contrast: 0.03 }), tomato = () => paint('#d63f2b', { contrast: 0.03 }, 0.36), mustard = () => paint('#e9b02e', { contrast: 0.03 }, 0.42), cream = () => paint('#f0dcb4', { contrast: 0.03 }), teal = () => paint('#1f6d6a', { contrast: 0.05 });
const glowing = (colour: string, glow: string) => new MeshStandardMaterial({ color: colour, emissive: glow, emissiveIntensity: 0, roughness: 0.3 });

type Piece = [shape: BufferGeometry, x?: number, y?: number, z?: number, turn?: [x: number, y: number, z: number]];
const move = new Matrix4(), spin = new Quaternion(), one = new Vector3(1, 1, 1);
/** Several pieces of one colour as one shape. */
function join(parent: Object3D, material: Material, pieces: Piece[]): Mesh {
  const all = pieces.map(([shape, x = 0, y = 0, z = 0, turn = [0, 0, 0]]) => { const flat = shape.index ? shape.toNonIndexed() : shape; return flat.applyMatrix4(move.compose(new Vector3(x, y, z), spin.setFromEuler(new Euler(...turn)), one)); });
  return add(parent, mergeGeometries(all), material);
}
function halo(parent: Object3D, x: number, y: number, z: number, colour: string): Sprite { const s = glowSprite(); s.position.set(x, y, z); s.material.color.set(colour); s.material.opacity = 0; s.scale.setScalar(0.001); parent.add(s); return s; }

/** Something that lights up: its glass, and the glow round it. */
export interface Lit { glass: MeshStandardMaterial[]; halo: Sprite }
export interface Hallway {
  group: Group; kitchen: Door; cat: Cat;
  sky: MeshBasicMaterial; // the same garden by day, over the one by night
  lantern: Lit & { group: Group }; stair: Lit & { at: Vector3 }; toadstool: Lit & { at: Vector3 };
  alarm: Lit & { leaf: Group; shelf: Group; group: Group }; chime: { group: Group; tubes: Group[] }; card: Mesh; mouse: Group;
}

export function* buildHallway(): Generator<void, Hallway> {
  const group = new Group();
  yield* shell(group, { floor: tiles, paper: switches, hole: PANE });
  const sky = garden(group); yield;
  const lantern = window_(group); yield;
  frontDoor(group); yield;
  const chime = chimeOn(group); yield;
  stairs(group); yield;
  const alarm = cupboard(group); yield;
  const toadstool = nightLight(group); yield;
  const mouse = mouseIn(group); yield;
  const stair = lampOn(group); yield;
  const card = oddsAndEnds(group); yield;
  hatStand(group); yield;
  pictures(group); yield;
  const kitchen = door(group, { x: 3.14, paint: paint('#4c86a0', { contrast: 0.05 }), panels: paint('#3f748c', { contrast: 0.05 }), glow: ['#7a5a52', '#f7b98a', '#8d6a63'] }); yield;
  const seat = set(group, STAIRS.x + 0.12, 4 * RISE + 0.03, STAIRS.z - 3 * TREAD + 0.02, 1.15), cat = sleepingCat(seat);
  cat.body.position.set(0, 0, 0); cat.body.rotation.y = 0; cat.body.scale.setScalar(0.66);
  cat.open.visible = true; cat.shut.visible = false; cat.head.position.y = 0.46;
  return { group, kitchen, cat, sky, lantern, stair, toadstool, alarm, chime, card, mouse };
}

/** Teal and cream tiles. */
const tiles = () => canvasTexture(512, 384, g => {
  strokes(g, '#ead9b6', { count: 220, contrast: 0.05, length: 40 });
  const n = 48;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 11; x++) if ((x + y) % 2) { g.fillStyle = `rgba(${26 + random() * 16},${84 + random() * 14},${84 + random() * 12},.93)`; g.fillRect(x * n, y * n, n, n); }
  g.strokeStyle = 'rgba(50,40,30,.35)'; g.lineWidth = 1.6;
  g.beginPath(); for (let i = 0; i <= 11; i++) { g.moveTo(i * n, 0); g.lineTo(i * n, 384); g.moveTo(0, i * n); g.lineTo(512, i * n); } g.stroke();
});
/** Wallpaper: little switches, each a stroke lifted off its dot. */
const switches = () => new MeshStandardMaterial({ roughness: 0.92, map: canvasTexture(512, 512, g => {
  strokes(g, '#7fa88f', { count: 420, angle: 1.4, wobble: 0.5, contrast: 0.035, length: 60 });
  g.strokeStyle = 'rgba(255,240,208,.55)'; g.fillStyle = 'rgba(31,84,78,.6)'; g.lineWidth = 6; g.lineCap = 'round';
  for (const [x, y] of [[128, 128], [384, 384], [384, 128], [128, 384]] as const) { g.beginPath(); g.moveTo(x, y + 62); g.lineTo(x, y + 26); g.moveTo(x, y - 62); g.lineTo(x, y - 26); g.moveTo(x, y + 26); g.lineTo(x + ((x + y) % 512 ? 26 : 34), y - 22); g.stroke(); for (const d of [-26, 26]) { g.beginPath(); g.arc(x, y + d, 9, 0, 7); g.fill(); } }
}, 0.62) });

/** The garden path outside, by night, and the same by day in front of it, which can be seen through. */
function garden(room: Group): MeshBasicMaterial {
  const view = (top: string, foot: string, hill: string, stars: boolean) => new MeshBasicMaterial({ toneMapped: false, transparent: !stars, map: canvasTexture(128, 192, g => {
    const sky = g.createLinearGradient(0, 0, 0, 192); sky.addColorStop(0, top); sky.addColorStop(1, foot); g.fillStyle = sky; g.fillRect(0, 0, 128, 192);
    if (stars) for (let i = 0; i < 34; i++) { g.fillStyle = `rgba(255,250,225,${0.4 + random() * 0.6})`; g.beginPath(); g.arc(random() * 128, random() * 95, 0.4 + random() * 0.8, 0, 7); g.fill(); }
    g.fillStyle = hill; g.beginPath(); g.moveTo(0, 130); g.quadraticCurveTo(60, 100, 128, 131); g.lineTo(128, 192); g.lineTo(0, 192); g.fill();
  }) });
  const put = (material: MeshBasicMaterial, z: number) => { const m = new Mesh(new PlaneGeometry(2.4, 3.6), material); m.position.set(PANE.x, PANE.y, BACK - z); room.add(m); return material; };
  put(view('#0e2a3c', '#3f6f7a', '#173b40', true), 0.75);
  const day = put(view('#8cc3d6', '#f2d9a6', '#6d9a6c', false), 0.74);
  day.opacity = 0;
  return day;
}
/** The window beside the front door, with the porch lantern outside it. */
function window_(room: Group): Hallway['lantern'] {
  const { x, y, width: w, height: h } = PANE;
  join(room, white(), [[softBox(w + 0.26, 0.15, 0.16, 0.03), x, y + h / 2, BACK], [softBox(w + 0.4, 0.17, 0.16, 0.03), x, y - h / 2, BACK], ...[-1, 1].map((s): Piece => [softBox(0.14, h, 0.16, 0.03), x + (s * w) / 2, y, BACK]), [softBox(w, 0.06, 0.16, 0.03), x, y + 0.35, BACK]]);
  const lantern = set(room, x + 0.02, 2.86, BACK - 0.42), glass = glowing('#e9dcb8', '#ffb14a');
  add(lantern, softBox(0.3, 0.4, 0.3, 0.04), glass).castShadow = false;
  join(lantern, darkWire, [[new ConeGeometry(0.27, 0.2, 4), 0, 0.3, 0, [0, Math.PI / 4, 0]], [softBox(0.34, 0.06, 0.34, 0.02), 0, -0.22, 0]]);
  return { group: lantern, glass: [glass], halo: halo(lantern, 0, 0, 0.1, '#ffc774') };
}
function frontDoor(room: Group) {
  const front = set(room, 0.75, 0, BACK + 0.12);
  add(front, softBox(1.6, 3.2, 0.12, 0.03), tomato(), 0, 1.6, 0);
  join(front, paint('#b53322', { contrast: 0.03 }, 0.4), ([[-0.38, 2.2, 1.3], [0.38, 2.2, 1.3], [-0.38, 0.72, 0.8], [0.38, 0.72, 0.8]] as const).map(([x, y, h]): Piece => [softBox(0.56, h, 0.05, 0.02), x, y, 0.06]));
  join(front, brass, [[softBox(0.5, 0.14, 0.05, 0.02), 0, 1.33, 0.08], [ball(0.08), 0.64, 1.6, 0.14], [new TorusGeometry(0.11, 0.025, 8, 24), 0, 2.35, 0.1]]); // letterbox, knob and knocker
  join(front, white(), [...[-0.9, 0.9].map((s): Piece => [softBox(0.2, 3.36, 0.2, 0.03), s, 1.66, 0]), [softBox(2, 0.2, 0.24, 0.03), 0, 3.32, 0], [new TorusGeometry(0.82, 0.07, 8, 32, Math.PI), 0, 3.42, 0.04],
    ...[0.52, 1.05, 1.57, 2.09, 2.62].map((a): Piece => [softBox(0.8, 0.045, 0.05, 0.01), Math.cos(a) * 0.4, 3.42 + Math.sin(a) * 0.4, 0.04, [0, 0, a]])]);
  const fan = new Mesh(new CircleGeometry(0.8, 32, 0, Math.PI), new MeshBasicMaterial({ color: '#2e5866', toneMapped: false })); // the sky through the glass over the door
  fan.position.set(0, 3.42, 0.02);
  front.add(fan);
}
function chimeOn(room: Group): Hallway['chime'] {
  const group = set(room, 2.12, 3.98, BACK + 0.14);
  add(group, softBox(0.6, 0.46, 0.22, 0.05), cream());
  add(group, new CircleGeometry(0.12, 24), paint('#7a2417'), 0, 0.02, 0.115).castShadow = false;
  return { group, tubes: ([[-0.14, 0.72], [0.14, 0.55]] as const).map(([x, long]) => { const hung = set(group, x, -0.22, 0.02); add(hung, rod(0.055, 0.055, long), brass, 0, -long / 2, 0); return hung; }) };
}
/** Up the side wall, with a runner, a rail and a post at the bottom. */
function stairs(room: Group) {
  const { x, z: front, wide } = STAIRS, each = <T>(of: (z: number, top: number, i: number) => T): T[] => Array.from({ length: STEPS }, (_, i) => of(front - i * TREAD, (i + 1) * RISE, i)), edge = x + wide / 2 - 0.05;
  join(room, white(), each((z, top): Piece => [new BoxGeometry(wide, top - 0.06, TREAD), x, (top - 0.06) / 2, z]));
  join(room, wood(), each((z, top): Piece => [softBox(wide + 0.1, 0.08, TREAD + 0.08, 0.02), x + 0.02, top - 0.03, z + 0.03]));
  join(room, tomato(), each((z, top): Piece[] => [[new BoxGeometry(0.86, 0.03, TREAD + 0.12), x, top + 0.015, z + 0.03], [new BoxGeometry(0.86, RISE, 0.03), x, top - RISE / 2, z + TREAD / 2 + 0.05]]).flat());
  join(room, white(), [...each((z, top): Piece => [rod(0.028, 0.028, 0.92, 8), edge, top + 0.46, z + 0.05]), [rod(0.09, 0.1, 1.35, 16), edge, 0.67, 2.68]]);
  const on = (i: number): [number, number, number] => [edge, (i + 1) * RISE + 0.95, front - i * TREAD + 0.05];
  add(room, tube(through(on(-0.35), on(3), on(6), on(9.4)), 0.06, 24), dark());
  add(room, ball(0.14), mustard(), edge, 1.42, 2.68);
}
/** Under the stairs: a door, the biscuits behind it, and the alarm above. */
function cupboard(room: Group): Hallway['alarm'] {
  const c = set(room, SIDE_OF_STAIRS + 0.03, 0, -1.55, Math.PI / 2), inside = new Mesh(new PlaneGeometry(1.2, 2.2), new MeshBasicMaterial({ color: '#2a1a12' }));
  inside.position.set(0, 1.12, 0.004);
  c.add(inside);
  join(c, white(), [...[-0.66, 0.66].map((s): Piece => [softBox(0.12, 2.36, 0.1, 0.03), s, 1.18, 0.02]), [softBox(1.44, 0.13, 0.12, 0.03), 0, 2.36, 0.02]]);
  const shelf = set(c, 0, 0, 0); // there's no room behind the door, so it only shows once that's open
  add(shelf, softBox(1.1, 0.06, 0.3, 0.02), wood(), 0, 1.02, 0.02);
  add(shelf, rod(0.2, 0.2, 0.34), tomato(), 0.27, 1.22, 0.06); add(shelf, rod(0.21, 0.21, 0.07), cream(), 0.27, 1.42, 0.06);
  const leaf = set(c, -0.6, 0, 0.1);
  add(leaf, softBox(1.18, 2.2, 0.08, 0.03), mustard(), 0.59, 1.12, 0);
  join(leaf, paint('#cf9720', { contrast: 0.03 }), [1.62, 0.62].map((y): Piece => [softBox(0.8, 0.8, 0.05, 0.02), 0.59, y, 0.04]));
  add(leaf, ball(0.05), brass, 1.06, 1.12, 0.09);
  const group = set(c, 0, 2.62, 0.07), glass = glowing('#8d2a1c', '#ff2a0c');
  add(group, softBox(0.5, 0.26, 0.16, 0.05), cream());
  add(group, ball(0.08), glass, 0.1, 0.02, 0.09).castShadow = false;
  add(group, rod(0.05, 0.05, 0.03), mustard(), -0.12, 0.02, 0.09).rotation.x = Math.PI / 2;
  return { leaf, shelf, group, glass: [glass], halo: halo(group, 0.1, 0.02, 0.19, '#ff5a35') };
}
/** A toadstool, standing where the bottom step is. */
function nightLight(room: Group): Hallway['toadstool'] {
  const at = new Vector3(-1.72, 0, 2.3), t = set(room, at.x, at.y, at.z), stalk = glowing('#ffe9c4', '#ffcf8a'), cap = glowing('#d63f2b', '#ff3d1c'), spots = glowing('#fff6e2', '#fff0d0');
  add(t, turned([[0.1, 0], [0.13, 0.04], [0.09, 0.2], [0.1, 0.32]], 24), stalk);
  add(t, turned([[0, 0.31], [0.1, 0.31], [0.34, 0.33], [0.31, 0.47], [0.18, 0.59], [0, 0.63]], 28), cap);
  join(t, spots, ([[0.3, 0.52, 0.2], [1.5, 0.44, 0.28], [2.6, 0.53, 0.18], [4.1, 0.46, 0.26], [5.2, 0.5, 0.22]] as const).map(([a, y, r]): Piece => [ball(0.045, 10), Math.cos(a) * r, y, Math.sin(a) * r]));
  return { at, glass: [stalk, cap, spots], halo: halo(t, 0, 0.3, 0, '#ffb98a') };
}
export const HOLE = new Vector3(SIDE_OF_STAIRS + 0.012, 0, 1.15), OUT = new Vector3(-1.9, 0, 1.05);
/** The mouse, and its hole in the side of the stairs. */
function mouseIn(room: Group): Group {
  const hole = new Mesh(new CircleGeometry(0.2, 24, 0, Math.PI), new MeshBasicMaterial({ color: '#23150e' }));
  hole.position.copy(HOLE).setY(0.02); hole.rotation.y = Math.PI / 2;
  room.add(hole);
  const mouse = set(room, OUT.x, 0, OUT.z, 0.95), pink = paint('#e2a79a');
  join(mouse, paint('#8f8580', { contrast: 0.04 }), [[ball(0.13, 14).scale(0.9, 0.85, 1.25), 0, 0.11, 0], [ball(0.085, 14), 0, 0.18, 0.16]]);
  join(mouse, pink, [...[-1, 1].map((s): Piece => [ball(0.055, 12).scale(1, 1, 0.4), s * 0.065, 0.27, 0.14]), [tube(through([0, 0.07, -0.14], [0.08, 0.03, -0.28], [-0.02, 0.03, -0.42]), 0.012, 12)]]);
  join(mouse, darkWire, [...[-1, 1].map((s): Piece => [ball(0.013, 8), s * 0.035, 0.2, 0.235]), [ball(0.015, 8), 0, 0.17, 0.25]]);
  return mouse;
}
/** The stair light, on a bracket over the steps. */
function lampOn(room: Group): Hallway['stair'] {
  const at = new Vector3(-3.42, 4.15, 0.55), b = set(room, at.x, at.y, at.z), glass = glowing('#e6dcc4', '#ffbf6a');
  join(b, brass, [[tube(through([-0.55, 0.12, 0], [-0.35, 0.34, 0], [-0.08, 0.36, 0], [0, 0.2, 0]), 0.03, 20)], [rod(0.14, 0.14, 0.05), -0.54, 0.12, 0, [0, 0, Math.PI / 2]], [rod(0.07, 0.1, 0.09), 0, 0.2, 0]]);
  add(b, turned([[0.05, 0.2], [0.11, 0.16], [0.24, 0], [0.22, -0.14], [0.1, -0.24], [0, -0.25]], 28), glass).castShadow = false;
  return { at, glass: [glass], halo: halo(b, 0, 0, 0, '#ffc97e') };
}
/** A runner to the door, a doormat, and the card that comes through the letterbox. */
function oddsAndEnds(room: Group): Mesh {
  const edge = paint('#c9402d'), woven = new MeshStandardMaterial({ roughness: 0.95, map: canvasTexture(128, 256, g => { strokes(g, '#e0a52c', { count: 160, wobble: 3, length: 24 }); g.globalAlpha = 0.85; for (const [y, h, c] of [[0, 20, '#c9402d'], [236, 20, '#c9402d'], [30, 7, '#1f6d6a'], [219, 7, '#1f6d6a'], [75, 15, '#f0dcb4'], [120, 17, '#c9402d'], [167, 15, '#f0dcb4']] as const) { g.fillStyle = c; g.fillRect(0, y, 128, h); } }) });
  add(room, new BoxGeometry(1.7, 0.04, 3.7), [edge, edge, woven, woven, edge, edge], 0.95, 0.025, 0.55).rotation.y = 0.03;
  add(room, softBox(1.3, 0.05, 0.62, 0.02), paint('#6d4a2c', { wobble: 3 }), 0.75, 0.035, -2.5);
  return add(room, softBox(0.42, 0.012, 0.28, 0.004), new MeshStandardMaterial({ color: '#7fb3c9', roughness: 0.8 }), 0.98, 0.075, -2.35);
}
function hatStand(room: Group) {
  const s = set(room, 2, 0, -2.45), ways = [0, 2.1, 4.2];
  join(s, dark(), [[rod(0.045, 0.05, 2.9, 12), 0, 1.45, 0], ...ways.flatMap((a): Piece[] => { const c = Math.cos(a), d = Math.sin(a); return [[tube(through([0, 0.35, 0], [c * 0.2, 0.18, d * 0.2], [c * 0.38, 0.03, d * 0.38]), 0.035, 10)], [tube(through([0, 2.55, 0], [c * 0.18, 2.6, d * 0.18], [c * 0.26, 2.78, d * 0.26]), 0.028, 10)]]; }), [tube(through([-0.2, 2.62, 0.1], [-0.3, 2.45, 0.16], [-0.27, 1.9, 0.18]), 0.02, 12)]]);
  add(s, turned([[0, 1.22], [0.3, 1.2], [0.27, 1.7], [0.24, 2.1], [0.13, 2.5], [0.04, 2.72]], 20), teal(), 0.2, -0.05, 0.12).scale.z = 0.62;
  add(s, turned([[0, 0.17], [0.13, 0.16], [0.17, 0.03], [0.32, 0.01], [0.32, -0.02], [0, -0.02]], 24), mustard(), -0.03, 2.93, 0).rotation.z = 0.16;
  add(s, turned([[0.02, 0.5], [0.07, 1.1], [0.09, 1.7], [0.02, 1.9]], 16), tomato(), -0.27, 0, 0.18);
}
/** Going up beside the stairs. */
function pictures(room: Group) {
  const all = [[1.35, 2.35, 0.55, 0.7, '#e9b02e'], [-0.6, 3.55, 0.6, 0.55, '#d63f2b'], [-1.6, 4.1, 0.5, 0.65, '#1f6d6a']] as const;
  join(room, dark(), all.map(([z, y, w, h]): Piece => [softBox(w, h, 0.06, 0.02), SIDE + 0.07, y, z, [0, Math.PI / 2, 0]]));
  for (const [z, y, w, h, c] of all) {
    const p = add(room, new PlaneGeometry(w - 0.13, h - 0.13), new MeshStandardMaterial({ map: canvasTexture(64, 64, g => { strokes(g, '#f3e3c2', { count: 60 }); g.fillStyle = c; g.beginPath(); g.arc(32, 28, 13, 0, 7); g.fill(); g.fillStyle = '#2b5b5e'; g.fillRect(0, 48, 64, 16); }) }), SIDE + 0.105, y, z);
    p.rotation.y = Math.PI / 2;
    p.castShadow = false;
  }
}
