// Everything in the living room, built once. What changes later comes back by name; the rest just stands there.
import {
  BoxGeometry, CircleGeometry, ConeGeometry, DoubleSide, ExtrudeGeometry, Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  Object3D, Path, PlaneGeometry, Shape, SpotLight, TorusGeometry, Vector3, type CanvasTexture, type Material, type Sprite,
} from 'three';
import { glowSprite } from './models';
import { add, ball, brass, canvasTexture, darkWire, paint, random, rod, softBox, steel, strokes, through, tube, turned } from './paint';

export const WINDOW = { x: -1.75, y: 2.95, width: 2.3, height: 2.4 };
export const WALL = 4.9, BACK = -3, SIDE = -4;
const TABLE = new Vector3(1.65, 1.52, -1.5), RUG = new Vector3(0, 0, 1.15), TRACK = { x: 2.35, z: 1.62 };

const wood = () => paint('#93592e', { angle: 0, wobble: 0.1 }), dark = () => paint('#7a4a27', { angle: 0, wobble: 0.2 }), white = () => paint('#f4ead6', { contrast: 0.03 });
const tomato = () => paint('#d63f2b', { contrast: 0.03 }, 0.36), mustard = () => paint('#e9b02e', { contrast: 0.03 }, 0.42), cream = () => paint('#f0dcb4', { contrast: 0.03 }), teal = () => paint('#1f6d6a', { contrast: 0.05 });

export interface FairyLight { glass: MeshStandardMaterial; halo: Sprite }
export interface Cat { body: Group; head: Group; tail: Group; open: Group; shut: Group }
/** Where the torch's light comes from, which way it points, and its glass, which glows. */
export interface Torch { at: Vector3; from: Vector3; towards: Vector3; glass: MeshStandardMaterial }
/** The open book on the armchair, and the light that gets clipped to it once it has been made. shine lights both, from 0 to 1. */
export interface Book { at: Vector3; clip: Group; shine(power: number): void }
/** A door to another room. open turns it, from 0 for shut to 1 for ajar, and on to 4 for wide open. */
export interface Door { open(by: number): void }
/** place puts the engine this far round the track, from 0 to 1, with its truck behind it. */
export interface Train { place(lap: number): void; engine: Group; lamp: FairyLight }
export interface Room { group: Group; shade: MeshStandardMaterial; lampBulb: Vector3; torch: Torch; strand: FairyLight[]; cat: Cat; train: Train; book: Book; door: Door; anchors: Record<'lamp' | 'lights' | 'torch' | 'train' | 'book', Vector3> }

/** Puts a group somewhere, turned to face a way. */
export function set(parent: Object3D, x: number, y: number, z: number, turn = 0): Group {
  const g = new Group();
  g.position.set(x, y, z);
  g.rotation.y = turn;
  parent.add(g);
  return g;
}

/** Builds it a piece at a time, so that a phone can go on drawing meanwhile. */
export function* buildRoom(): Generator<void, Room> {
  const group = new Group();
  yield* shell(group, { floor: planks, paper: loops, hole: WINDOW });
  outside(group); yield;
  curtains(group); yield;
  rug(group); yield;
  const shade = lamp(group); yield;
  const torch = cabinet(group); yield;
  const cat = sleepingCat(group); yield;
  const train = railway(group); yield;
  const hall = door(group, { x: 3.14, paint: teal(), panels: paint('#195a58', { contrast: 0.05 }), glow: ['#8a4a22', '#ffd88f', '#b5692f'] }); yield;
  const book = armchair(group); yield;
  shelf(group); yield;
  pictures(group); yield;
  plant(group); yield;
  return {
    group, shade, torch, cat, train, book, door: hall, strand: fairyLights(group), lampBulb: TABLE.clone().add(new Vector3(0.08, 1.15, 0)),
    anchors: { lamp: TABLE.clone().add(new Vector3(0.08, 1.95, 0)), lights: new Vector3(WINDOW.x, WINDOW.y - 1.05, BACK + 0.4), torch: torch.at, train: train.engine.position.clone().setY(0.4), book: book.at },
  };
}

const planks = () => canvasTexture(1024, 1024, g => {
  strokes(g, '#b9793f', { count: 900, angle: 0, wobble: 0.06, contrast: 0.07, length: 150 });
  for (let i = 0; i < 9; i++) {
    const y = (i * 1024) / 9;
    g.fillStyle = `rgba(${random() > 0.5 ? '255,220,160' : '70,30,10'},${0.05 + random() * 0.12})`;
    g.fillRect(0, y, 1024, 1024 / 9);
    g.fillStyle = 'rgba(60,28,10,.6)';
    g.fillRect(0, y, 1024, 4);
    for (let j = 0; j < 2; j++) g.fillRect((random() * 0.5 + j * 0.5) * 1024, y, 4, 1024 / 9);
  }
});
/** Wallpaper: little loops with a dot at each end, and a scatter of sparks. */
const loops = () => new MeshStandardMaterial({ roughness: 0.92, map: canvasTexture(512, 512, g => {
  strokes(g, '#dd8b70', { count: 700, angle: 1.4, wobble: 0.5, contrast: 0.035 });
  g.lineWidth = 5;
  g.strokeStyle = 'rgba(255,232,205,.5)';
  g.fillStyle = 'rgba(150,52,40,.55)';
  const dot = (x: number, y: number, r: number) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  for (const at of [128, 384]) { g.beginPath(); g.ellipse(at, at, 42, 60, 0, 0, 7); g.stroke(); dot(at, at - 60, 13); dot(at, at + 60, 9); }
  for (const [x, y] of [[384, 128], [128, 384]] as const) {
    g.beginPath();
    for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 4, dx = Math.cos(a) * 24, dy = Math.sin(a) * 24; g.moveTo(x - dx, y - dy); g.lineTo(x + dx, y + dy); }
    g.stroke();
  }
}, 0.62) });

/** What a room's floor and walls are covered with, and the window in its back wall. */
export interface Shell { floor(): CanvasTexture; paper(): MeshStandardMaterial; hole: typeof WINDOW }
/** Two walls and a floor, with a skirting board and a rail. */
export function* shell(room: Group, { floor, paper: papered, hole: pane }: Shell): Generator<void, void> {
  add(room, softBox(8.4, 0.5, 6.4, 0.1), paint('#8a5a35', { angle: 0, wobble: 0.1 }), 0, -0.27, 0);
  const covered = floor(); yield;
  add(room, new PlaneGeometry(8, 6), new MeshStandardMaterial({ map: covered, roughness: 0.7 }), 0, 0.001, 0).rotation.x = -Math.PI / 2;
  const shadow = new Mesh(new PlaneGeometry(13, 11), new MeshBasicMaterial({
    transparent: true, depthWrite: false, map: canvasTexture(128, 128, g => {
      const r = g.createRadialGradient(64, 64, 22, 64, 64, 64);
      r.addColorStop(0, 'rgba(8,20,22,.75)');
      r.addColorStop(1, 'rgba(8,20,22,0)');
      g.fillStyle = r;
      g.fillRect(0, 0, 128, 128);
    }),
  }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0, -0.75, 0.3);
  room.add(shadow);

  yield;
  const paper = papered(); yield;
  const plaster = paint('#f0dcc0');
  const wall = (width: number, hole?: typeof WINDOW) => {
    const s = new Shape();
    s.moveTo(-width / 2, 0).lineTo(width / 2, 0).lineTo(width / 2, WALL).lineTo(-width / 2, WALL).closePath();
    if (hole) {
      const l = hole.x - hole.width / 2, b = hole.y - hole.height / 2, h = new Path();
      h.moveTo(l, b).lineTo(l, b + hole.height).lineTo(l + hole.width, b + hole.height).lineTo(l + hole.width, b).closePath();
      s.holes.push(h);
    }
    return new ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: false });
  };
  add(room, wall(8.2, pane), [paper, plaster], 0, 0, BACK - 0.2);
  add(room, wall(6.2), [paper, plaster], SIDE - 0.2, 0, 0).rotation.y = Math.PI / 2;
  // skirting and rail, along the back wall as far as the door, then along the side
  for (const [height, deep, y] of [[0.38, 0.1, 0.2], [0.09, 0.12, 1.32]] as const) {
    add(room, softBox(6.4, height, deep, 0.03), white(), -0.74, y, BACK + 0.06);
    add(room, softBox(6, height, deep, 0.03), white(), SIDE + 0.06, y, 0).rotation.y = Math.PI / 2;
  }
}

function outside(room: Group) {
  const { x, y, width, height } = WINDOW;
  const night = canvasTexture(512, 512, g => {
    const sky = g.createLinearGradient(0, 0, 0, 512), dot = (cx: number, cy: number, r: number) => { g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill(); };
    sky.addColorStop(0, '#1c4a63');
    sky.addColorStop(1, '#77a6a6');
    g.fillStyle = sky;
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 46; i++) { g.fillStyle = `rgba(255,250,225,${0.4 + random() * 0.6})`; dot(random() * 512, random() * 300, 1 + random() * 2.2); }
    g.fillStyle = '#fdf3cf'; dot(352, 128, 46);
    g.fillStyle = '#e9dcae'; dot(340, 118, 9); dot(368, 144, 6);
    g.fillStyle = '#35686a'; // far hills
    g.beginPath(); g.moveTo(0, 370); g.quadraticCurveTo(140, 280, 300, 370); g.quadraticCurveTo(420, 310, 512, 350); g.lineTo(512, 512); g.lineTo(0, 512); g.fill();
    g.fillStyle = '#1e4549'; // a neighbour's house
    g.beginPath(); g.moveTo(0, 440); g.lineTo(62, 440); g.lineTo(62, 392); g.lineTo(106, 348); g.lineTo(150, 392); g.lineTo(150, 440); g.quadraticCurveTo(330, 380, 512, 440); g.lineTo(512, 512); g.lineTo(0, 512); g.fill();
  });
  const view = new Mesh(new PlaneGeometry(width + 0.5, height + 0.5), new MeshBasicMaterial({ map: night, toneMapped: false }));
  view.position.set(x, y, BACK - 0.5);
  room.add(view);
  const bar = (w: number, h: number, dx: number, dy: number) => add(room, softBox(w, h, 0.16, 0.03), white(), x + dx, y + dy, BACK);
  bar(width + 0.3, 0.16, 0, height / 2); bar(width + 0.5, 0.18, 0, -height / 2);
  bar(0.16, height, -width / 2, 0); bar(0.16, height, width / 2, 0);
  bar(0.07, height, 0, 0); bar(width, 0.07, 0, 0.25);
}

function curtains(room: Group) {
  const cloth = paint('#e0a52c', { angle: 1.5, wobble: 0.1 }).clone();
  cloth.side = DoubleSide;
  for (const side of [-1, 1]) {
    const folds = new PlaneGeometry(0.85, 3.1, 30, 1), at = folds.attributes.position!;
    for (let i = 0; i < at.count; i++) at.setZ(i, Math.sin(at.getX(i) * 24) * 0.07);
    folds.computeVertexNormals();
    add(room, folds, cloth, WINDOW.x + side * (WINDOW.width / 2 + 0.3), WINDOW.y - 0.2, BACK + 0.2);
  }
  add(room, rod(0.045, 0.045, 3.9), brass, WINDOW.x, WINDOW.y + 1.42, BACK + 0.2).rotation.z = Math.PI / 2;
  for (const side of [-1, 1]) add(room, ball(0.085), brass, WINDOW.x + side * 1.95, WINDOW.y + 1.42, BACK + 0.2);
}

/** Twelve lights on one dark wire, up one side of the window, across the top in swags and down the other. */
function fairyLights(room: Group): FairyLight[] {
  const z = BACK + 0.36, at = (dx: number, dy: number): [number, number, number] => [WINDOW.x + dx, WINDOW.y + dy, z];
  const wire = through(at(-1.12, -1.25), at(-1.2, -0.5), at(-1.1, 0.3), at(-1.2, 1.2), at(-0.65, 0.92), at(0, 1.16), at(0.65, 0.92), at(1.2, 1.2), at(1.1, 0.3), at(1.2, -0.5), at(1.12, -1.25));
  add(room, tube(wire, 0.016, 160), darkWire);
  return Array.from({ length: 12 }, (_, i) => {
    const g = new Group(), glass = new MeshStandardMaterial({ color: '#d8c7a0', roughness: 0.25, emissive: '#ff9d2e', emissiveIntensity: 0 }), halo = glowSprite();
    g.position.copy(wire.getPointAt((i + 0.5) / 12));
    g.rotation.z = (random() - 0.5) * 0.7;
    add(g, rod(0.034, 0.034, 0.08, 10), darkWire, 0, -0.03, 0);
    add(g, turned([[0.03, -0.06], [0.062, -0.12], [0.05, -0.19], [0, -0.24]], 12), glass).castShadow = false;
    halo.position.y = -0.14;
    g.add(halo);
    room.add(g);
    return { glass, halo };
  });
}

/** A door in the back wall. It hangs from its left edge, with light from the next room behind it: at the top, the middle and the bottom. */
export function door(room: Group, { x: across, paint: paintwork, panels, glow: lit }: { x: number; paint: Material; panels: Material; glow: [string, string, string] }): Door {
  const g = set(room, across, 0, BACK + 0.04), leaf = set(g, -0.62, 0, 0);
  const beyond = add(g, new PlaneGeometry(1.24, 3.3), new MeshBasicMaterial({ toneMapped: false, map: canvasTexture(64, 128, c => {
    const glow = c.createLinearGradient(0, 0, 0, 128);
    glow.addColorStop(0, lit[0]);
    glow.addColorStop(0.45, lit[1]);
    glow.addColorStop(1, lit[2]);
    c.fillStyle = glow;
    c.fillRect(0, 0, 64, 128);
  }) }), 0, 1.65, -0.012);
  beyond.castShadow = beyond.receiveShadow = false;
  add(leaf, softBox(1.24, 3.3, 0.1, 0.03), paintwork, 0.62, 1.65, 0);
  for (const [x, y, w, h] of [[-0.28, 2.5, 0.4, 1.1], [0.28, 2.5, 0.4, 1.1], [-0.28, 0.95, 0.4, 1.1], [0.28, 0.95, 0.4, 1.1]] as const) add(leaf, softBox(w, h, 0.05, 0.02), panels, 0.62 + x, y, 0.05);
  add(leaf, ball(0.07), brass, 1.1, 1.62, 0.13);
  for (const x of [-0.7, 0.7]) add(g, softBox(0.17, 3.46, 0.16, 0.03), white(), x, 1.73, 0);
  add(g, softBox(1.62, 0.19, 0.2, 0.03), white(), 0, 3.46, 0);
  return { open: by => { leaf.rotation.y = -0.3 * by; } };
}

function rug(room: Group) {
  const woven = new MeshStandardMaterial({ roughness: 0.95, map: canvasTexture(512, 512, g => {
    strokes(g, '#1f6d6a', { count: 500, wobble: 3 });
    g.globalAlpha = 0.86;
    for (const [r, c] of [[238, '#f0dcb4'], [212, '#c9402d'], [170, '#f0dcb4'], [152, '#1f6d6a'], [84, '#e0a52c'], [62, '#1f6d6a']] as const) { g.fillStyle = c; g.beginPath(); g.arc(256, 256, r, 0, 7); g.fill(); }
    g.globalAlpha = 1;
  }) });
  add(room, rod(1, 1, 0.05, 56), [paint('#c9402d'), woven, woven], RUG.x, 0.03, RUG.z).scale.set(1.95, 1, 1.24);
}

function armchair(room: Group): Book {
  const c = set(room, -0.05, 0, -1.6, 0.22), cloth = teal(), arm = paint('#195a58', { contrast: 0.05 }), legs = dark();
  add(c, softBox(1.75, 0.5, 1.4, 0.14), cloth, 0, 0.62, 0);
  add(c, softBox(1.35, 0.3, 1.2, 0.13), paint('#2a807b', { contrast: 0.05 }), 0, 0.95, 0.12);
  add(c, softBox(1.75, 1.75, 0.42, 0.18), cloth, 0, 1.45, -0.6).rotation.x = -0.14;
  for (const x of [-0.86, 0.86]) {
    add(c, softBox(0.36, 0.72, 1.4, 0.16), arm, x, 1.02, 0.03);
    for (const z of [-0.5, 0.55]) add(c, rod(0.07, 0.045, 0.4), legs, x * 0.86, 0.2, z);
  }
  add(c, softBox(0.75, 0.7, 0.24, 0.11), paint('#e0a52c'), -0.25, 1.4, -0.2).rotation.set(-0.25, 0.1, 0.28);

  // the book lies open on the seat, in front of the cushion
  const book = set(c, 0.24, 1.115, 0.34, -0.35), page = new MeshStandardMaterial({ color: '#f7eedb', roughness: 0.95, emissive: '#fff3d6', emissiveIntensity: 0, map: canvasTexture(128, 160, g => {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, 128, 160);
    g.fillStyle = '#8d8478';
    for (let i = 0; i < 13; i++) g.fillRect(16, 18 + i * 10, i % 5 === 4 ? 58 : 96, 3); // lines of print
  }) });
  add(book, softBox(0.78, 0.03, 0.52, 0.012), paint('#c9402d'));
  for (const side of [-1, 1]) {
    const half = set(book, side * 0.18, 0.045, 0);
    half.rotation.z = side * 0.1; // the pages dip towards the middle
    add(half, softBox(0.35, 0.05, 0.47, 0.015), white());
    add(half, new PlaneGeometry(0.33, 0.45), page, 0, 0.0265, 0).rotation.x = -Math.PI / 2;
  }
  const clip = set(book, 0, 0.05, -0.25), glass = new MeshStandardMaterial({ color: '#e9f1f4', roughness: 0.2, emissive: '#eaf4ff', emissiveIntensity: 0 }), halo = glowSprite(), light = new SpotLight('#eaf2ff', 0, 0.8, 0.75, 0.6, 1); // it casts no shadow, so it stops before it would shine through the chair
  add(clip, softBox(0.15, 0.09, 0.09, 0.02), tomato(), 0, 0, 0);
  add(clip, tube(through([0, 0.03, 0], [-0.03, 0.24, -0.06], [0, 0.42, 0.02], [0, 0.44, 0.12]), 0.016), steel);
  const head = set(clip, 0, 0.42, 0.17);
  head.rotation.x = 0.5;
  add(head, softBox(0.26, 0.06, 0.12, 0.025), mustard());
  add(head, softBox(0.21, 0.02, 0.08, 0.008), glass, 0, -0.035, 0).castShadow = false;
  halo.position.set(0, -0.05, 0.02);
  halo.material.color.set('#dcebff');
  head.add(halo);
  light.position.set(0, 0.44, 0.17);
  light.target.position.set(0, 0, 0.3);
  clip.add(light, light.target);
  c.updateWorldMatrix(true, true);
  return {
    at: book.getWorldPosition(new Vector3()), clip,
    shine(power) {
      glass.emissiveIntensity = power * 4;
      page.emissiveIntensity = power * 0.35;
      halo.material.opacity = power * 0.8;
      halo.scale.setScalar(0.6 * power);
      light.intensity = power * 7;
    },
  };
}

/** The side table, two books and the reading lamp. Returns the shade, which glows. */
function lamp(room: Group): MeshStandardMaterial {
  const { x, y, z } = TABLE;
  add(room, rod(0.72, 0.72, 0.09, 40), wood(), x, y - 0.05, z);
  add(room, rod(0.07, 0.07, 1.4), dark(), x, 0.75, z);
  add(room, rod(0.42, 0.5, 0.08, 32), dark(), x, 0.06, z);
  add(room, softBox(0.5, 0.09, 0.36, 0.02), paint('#c9402d'), x - 0.36, y + 0.05, z + 0.3).rotation.y = 0.5;
  add(room, softBox(0.44, 0.08, 0.32, 0.02), cream(), x - 0.36, y + 0.13, z + 0.3).rotation.y = 0.2;
  const g = set(room, x + 0.08, y, z - 0.05), linen = new MeshStandardMaterial({
    map: canvasTexture(256, 256, c => strokes(c, '#f3dfb3', { angle: 1.5, wobble: 0.1, contrast: 0.04 })), emissive: '#ffb65c', emissiveIntensity: 0, side: DoubleSide, roughness: 0.9,
  });
  add(g, turned([[0, 0], [0.4, 0], [0.42, 0.05], [0.38, 0.16], [0.2, 0.25], [0.07, 0.32], [0, 0.32]]), tomato());
  add(g, rod(0.035, 0.035, 0.72), brass, 0, 0.62, 0);
  add(g, turned([[0.78, 0.86], [0.76, 0.88], [0.42, 1.66], [0.4, 1.68]]), linen);
  for (const [r, h] of [[0.78, 0.86], [0.41, 1.67]] as const) add(g, new TorusGeometry(r, 0.022, 8, 48), tomato(), 0, h, 0).rotation.x = Math.PI / 2;
  return linen;
}

/** The cabinet, with the radio and the torch on top. */
function cabinet(room: Group): Torch {
  const c = set(room, -3.35, 0, 0.75, Math.PI / 2), doors = paint('#a9693a', { angle: 0, wobble: 0.1 });
  add(c, softBox(2.2, 0.95, 0.95, 0.06), wood(), 0, 0.72, 0);
  for (const x of [-0.5, 0.5]) { add(c, softBox(0.96, 0.74, 0.05, 0.02), doors, x, 0.72, 0.48); add(c, ball(0.05), brass, x * 0.25, 0.75, 0.54); }
  for (const x of [-0.9, 0.9]) for (const z of [-0.3, 0.3]) add(c, rod(0.06, 0.04, 0.3), dark(), x, 0.13, z);

  const radio = set(c, -0.42, 1.2, 0.02);
  add(radio, softBox(1.15, 0.72, 0.42, 0.12), mustard(), 0, 0.37, 0);
  const grille = canvasTexture(128, 128, g => { g.fillStyle = '#5a3219'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#d9b06a'; for (let y = 8; y < 128; y += 14) g.fillRect(0, y, 128, 5); });
  add(radio, new CircleGeometry(0.25, 32), new MeshStandardMaterial({ map: grille, roughness: 0.9 }), -0.24, 0.37, 0.216).castShadow = false;
  add(radio, softBox(0.42, 0.2, 0.03, 0.01), cream(), 0.27, 0.5, 0.21);
  for (const x of [0.14, 0.4]) add(radio, rod(0.07, 0.07, 0.08), paint('#7a2417'), x, 0.22, 0.23).rotation.x = Math.PI / 2;
  add(radio, rod(0.012, 0.012, 1), steel, 0.42, 1.1, -0.1).rotation.z = -0.35;

  // propped up on a book and pointing at the plant, so the leaves throw their shadow up the corner of the room
  add(c, softBox(0.34, 0.15, 0.3, 0.02), teal(), 0.55, 1.27, 0.36).rotation.y = 0.5;
  const torch = set(c, 0.42, 1.4, 0.42), along = Math.PI / 2, glass = new MeshStandardMaterial({ color: '#cfe0dc', roughness: 0.15, emissive: '#e4f1ff', emissiveIntensity: 0 });
  torch.rotation.set(0, 0.32, 0.36);
  add(torch, rod(0.09, 0.09, 0.46), tomato(), -0.1, 0, 0).rotation.z = along;
  add(torch, rod(0.095, 0.095, 0.06), steel, -0.34, 0, 0).rotation.z = along;
  add(torch, rod(0.095, 0.15, 0.16), tomato(), 0.2, 0.02, 0).rotation.z = along;
  add(torch, rod(0.16, 0.16, 0.07), steel, 0.31, 0.02, 0).rotation.z = along;
  add(torch, rod(0.135, 0.135, 0.02), glass, 0.35, 0.02, 0).rotation.z = along;
  add(torch, softBox(0.13, 0.05, 0.07, 0.015), mustard(), -0.06, 0.1, 0);
  c.updateWorldMatrix(true, true);
  const from = torch.localToWorld(new Vector3(0.4, 0.02, 0)), at = torch.getWorldPosition(new Vector3());
  return { at, from, towards: torch.localToWorld(new Vector3(1.4, 0.02, 0)).sub(from), glass };
}

function shelf(room: Group) {
  add(room, softBox(0.42, 0.09, 2.3, 0.03), wood(), -3.76, 3.3, 0.75);
  const covers = ['#c9402d', '#1f6d6a', '#e0a52c', '#f0dcb4', '#345d7a', '#8c3a55'];
  let z = -0.28;
  for (let i = 0; z < 1.45; i++) {
    const thick = 0.1 + random() * 0.1, tall = 0.5 + random() * 0.28, book = add(room, softBox(0.32, tall, thick, 0.02), paint(covers[i % covers.length]!), -3.76, 3.35 + tall / 2, z + thick / 2);
    if (i === 7) { book.rotation.x = 0.18; z += 0.12; } // one always leans
    z += thick + 0.012;
  }
}

function pictures(room: Group) {
  const clock = set(room, 1.5, 3.9, BACK + 0.07), ink = paint('#17302f');
  add(clock, rod(0.44, 0.44, 0.1, 40), paint('#1f6d6a', { contrast: 0.05 }, 0.4)).rotation.x = Math.PI / 2;
  add(clock, new CircleGeometry(0.36, 40), white(), 0, 0, 0.06);
  for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6; add(clock, new BoxGeometry(0.02, i % 3 ? 0.04 : 0.08, 0.01), ink, Math.sin(a) * 0.3, Math.cos(a) * 0.3, 0.065).rotation.z = -a; }
  for (const [long, a] of [[0.2, -1], [0.28, 0.9]] as const) add(clock, new BoxGeometry(0.028, long, 0.012), paint('#c9402d'), (-Math.sin(a) * long) / 2, (Math.cos(a) * long) / 2, 0.075).rotation.z = a;

  const frame = set(room, SIDE + 0.07, 3.25, -1.55, Math.PI / 2);
  add(frame, softBox(0.95, 1.15, 0.07, 0.03), wood());
  add(frame, new PlaneGeometry(0.75, 0.95), new MeshStandardMaterial({ roughness: 0.9, map: canvasTexture(256, 320, g => {
    strokes(g, '#f0dcb4', { count: 200 });
    g.fillStyle = '#c9402d'; g.beginPath(); g.arc(170, 100, 46, 0, 7); g.fill();
    g.fillStyle = '#1f6d6a'; g.beginPath(); g.moveTo(0, 240); g.quadraticCurveTo(120, 170, 256, 250); g.lineTo(256, 320); g.lineTo(0, 320); g.fill();
    g.fillStyle = '#e0a52c'; g.beginPath(); g.moveTo(0, 290); g.quadraticCurveTo(140, 240, 256, 296); g.lineTo(256, 320); g.lineTo(0, 320); g.fill();
  }) }), 0, 0, 0.045);
}

/** It stands in the corner, turned so that the torch throws a shadow of separate leaves. */
function plant(room: Group) {
  const high = 0.8, stand = set(room, -3.35, 0, -1.95);
  add(stand, rod(0.42, 0.42, 0.07, 32), wood(), 0, high - 0.035, 0);
  for (let i = 0; i < 3; i++) add(set(stand, 0, 0, 0, i * 2.1), rod(0.04, 0.03, high), dark(), 0.27, high / 2 - 0.03, 0).rotation.z = 0.16;
  const p = set(stand, 0, high, 0, 4.6), leaf = paint('#3f8a4c', { contrast: 0.09 });
  add(p, turned([[0, 0], [0.3, 0], [0.4, 0.6], [0.45, 0.62], [0.45, 0.7], [0.36, 0.7], [0.34, 0.6], [0, 0.6]]), cream());
  for (let i = 0; i < 13; i++) {
    const long = 0.55 + random() * 0.55, lean = 0.6 + random() * 0.7, g = set(p, 0, 0.6, 0, i * 2.4);
    const blade = add(g, ball(1, 16), leaf, Math.sin(lean) * long, Math.cos(lean) * long + 0.1, 0);
    blade.scale.set(0.13, long * 0.62, 0.035);
    blade.rotation.z = -lean;
    add(g, rod(0.015, 0.02, long), leaf, Math.sin(lean) * long * 0.45, Math.cos(lean) * long * 0.45, 0).rotation.z = -lean;
  }
}

export function sleepingCat(room: Group): Cat {
  const body = set(room, RUG.x - 0.35, 0.06, RUG.z + 0.2, 0.5), fur = paint('#dc8a3c', { contrast: 0.07 }), stripe = paint('#a8561f'), pale = paint('#f6dfb8');
  add(body, ball(0.5), fur, 0, 0.25, 0).scale.set(1.12, 0.6, 0.86);
  for (const x of [-0.24, -0.06, 0.12]) { // stripes over the back
    const s = add(body, new TorusGeometry(0.4 - Math.abs(x) * 0.35, 0.028, 6, 24, Math.PI * 0.7), stripe, x, 0.23, 0);
    s.rotation.set(0, Math.PI / 2, 0);
    s.rotation.z = Math.PI * 0.15;
    s.scale.set(1.02, 0.8, 1);
  }
  const head = set(body, 0.44, 0.3, 0.3);
  add(head, ball(0.25), fur).scale.set(1.08, 0.9, 0.95);
  for (const x of [-0.15, 0.15]) add(head, new ConeGeometry(0.09, 0.17, 4), fur, x, 0.24, 0).rotation.z = -x * 1.4;
  add(head, ball(0.1), pale, 0, -0.07, 0.2).scale.set(1.2, 0.7, 0.6);
  add(head, ball(0.024), stripe, 0, -0.02, 0.265);
  const open = set(head, 0, 0, 0), shut = set(head, 0, 0, 0), pupil = new MeshStandardMaterial({ color: '#12201c', roughness: 0.15 });
  for (const x of [-0.1, 0.1]) {
    add(open, ball(0.034), pupil, x, 0.045, 0.222);
    add(shut, new TorusGeometry(0.036, 0.009, 6, 12, Math.PI), stripe, x, 0.045, 0.226).rotation.z = Math.PI;
  }
  const tail = set(body, -0.45, 0.12, 0.15);
  add(tail, tube(through([0, 0, 0], [-0.05, 0, 0.3], [0.2, 0, 0.45], [0.48, 0.02, 0.42]), 0.075), fur);
  return { body, head, tail, open, shut };
}

export const STATION = 0.08; // how far round the track the train is found
/** An oval track round the rug, with a train that has stopped. */
function railway(room: Group): Train {
  const on = (a: number, out = 0): [number, number, number] => [RUG.x + Math.cos(a) * (TRACK.x + out), 0, RUG.z + Math.sin(a) * (TRACK.z + out)];
  const SLEEPERS = 44, sleepers = new InstancedMesh(softBox(0.36, 0.03, 0.08, 0.01), dark(), SLEEPERS), one = new Object3D();
  const heading = (a: number) => Math.atan2(-Math.cos(a) * TRACK.z, -Math.sin(a) * TRACK.x); // the way the track runs
  for (let i = 0; i < SLEEPERS; i++) {
    const a = (i / SLEEPERS) * Math.PI * 2;
    one.position.set(...on(a)).setY(0.02);
    one.rotation.y = heading(a) + Math.PI / 2;
    one.updateMatrix();
    sleepers.setMatrixAt(i, one.matrix);
  }
  sleepers.receiveShadow = true;
  room.add(sleepers);
  for (const out of [-0.1, 0.1]) {
    const loop = through(...Array.from({ length: 33 }, (_, i) => { const [x, , z] = on((i / 32) * Math.PI * 2, out); return [x, 0.05, z] as [number, number, number]; }));
    add(room, tube(loop, 0.016, 160), steel);
  }

  const line = through(...Array.from({ length: 32 }, (_, i) => on((i / 32) * Math.PI * 2))), lap = (line.closed = true, line.getLength());
  const under = new MeshBasicMaterial({ transparent: true, depthWrite: false, map: canvasTexture(64, 64, g => {
    const r = g.createRadialGradient(32, 32, 6, 32, 32, 32);
    r.addColorStop(0, 'rgba(20,10,4,.6)');
    r.addColorStop(1, 'rgba(20,10,4,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
  }) });
  const piece = () => set(room, 0, 0, 0);
  /** Real shadows are only drawn again when shapes in the room change, so a soft dark patch goes along underneath instead. */
  const shaded = (g: Group) => {
    g.traverse(o => { o.castShadow = false; });
    const patch = new Mesh(new PlaneGeometry(0.95, 0.6), under);
    patch.rotation.x = -Math.PI / 2;
    patch.position.y = 0.042;
    g.add(patch);
  };
  const wheels = (g: Group, xs: number[]) => { for (const x of xs) for (const z of [-0.12, 0.12]) add(g, rod(0.065, 0.065, 0.035, 16), dark(), x, 0.12, z).rotation.x = Math.PI / 2; };
  const engine = piece();
  add(engine, softBox(0.56, 0.08, 0.26, 0.02), paint('#26363a', { contrast: 0.03 }), 0, 0.18, 0);
  add(engine, rod(0.11, 0.11, 0.34), tomato(), 0.08, 0.32, 0).rotation.z = Math.PI / 2;
  add(engine, softBox(0.2, 0.28, 0.25, 0.02), tomato(), -0.17, 0.35, 0);
  add(engine, softBox(0.26, 0.04, 0.3, 0.015), mustard(), -0.17, 0.5, 0);
  add(engine, rod(0.05, 0.032, 0.13), mustard(), 0.17, 0.47, 0);
  add(engine, ball(0.045), brass, 0.02, 0.44, 0);
  add(engine, rod(0.075, 0.075, 0.02), brass, 0.26, 0.32, 0).rotation.z = Math.PI / 2;
  const lamp: FairyLight = { glass: new MeshStandardMaterial({ color: '#d8c7a0', roughness: 0.2, emissive: '#ffd27a', emissiveIntensity: 0 }), halo: glowSprite() };
  add(engine, rod(0.05, 0.05, 0.03), lamp.glass, 0.275, 0.32, 0).rotation.z = Math.PI / 2;
  lamp.halo.position.set(0.32, 0.32, 0);
  wheels(engine, [-0.18, 0, 0.18]);
  shaded(engine);
  engine.add(lamp.halo);
  const truck = piece();
  add(truck, softBox(0.46, 0.2, 0.26, 0.02), mustard(), 0, 0.27, 0);
  for (const [x, z, c] of [[-0.12, 0.02, '#1f6d6a'], [0.03, -0.03, '#c9402d'], [0.14, 0.03, '#f0dcb4']] as const) add(truck, softBox(0.12, 0.12, 0.12, 0.02), paint(c), x, 0.4, z).rotation.y = x * 4;
  wheels(truck, [-0.14, 0.14]);
  shaded(truck);
  const put = (g: Group, at: number) => {
    const u = ((at % 1) + 1) % 1, way = line.getTangentAt(u);
    g.position.copy(line.getPointAt(u));
    g.rotation.y = Math.atan2(-way.z, way.x);
  };
  const place = (at: number) => { put(engine, at); put(truck, at - 0.55 / lap); };
  place(STATION);
  return { place, engine, lamp };
}
