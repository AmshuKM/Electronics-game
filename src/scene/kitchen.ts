// Everything in the kitchen, built a piece at a time. What changes later comes back by name, as in the hallway.
import { CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, RingGeometry, TorusGeometry, Vector3, type Sprite } from 'three';
import { BACK, door, set, shell, SIDE, sleepingCat, WALL, type Cat, type Door } from './furniture';
import { glowSprite } from './models';
import { add, ball, brass, canvasTexture, copper, darkWire, paint, random, rod, softBox, steel, strokes, through, tube, turned } from './paint';
import { glowing, halo, join, type Lit, type Piece } from './pieces';

export const PANE = { x: 1.42, y: 3.0, width: 1.6, height: 1.6 };
const TOP = 1.2, FRIDGE = { x: -2.95, z: BACK + 0.82 }, COOKER = { x: -0.95, z: BACK + 0.62 }, TABLE = { x: 0.15, y: 1.16, z: 0.95 }; // TOP: how high the worktop is
const wood = () => paint('#93592e', { angle: 0, wobble: 0.1 }), dark = () => paint('#7a4a27', { angle: 0, wobble: 0.2 }), white = () => paint('#f4ead6', { contrast: 0.03 }), tomato = () => paint('#d63f2b', { contrast: 0.03 }, 0.36), mustard = () => paint('#e9b02e', { contrast: 0.03 }, 0.42), cream = () => paint('#f0dcb4', { contrast: 0.03 }), teal = () => paint('#1f6d6a', { contrast: 0.05 }), batter = () => paint('#f3dfa6', { contrast: 0.03 }, 0.5);

export interface Kitchen {
  group: Group; music: Door; cat: Cat; seat: Group;
  night: MeshBasicMaterial; sun: Sprite; // the dark garden, over the one with the sun coming up
  curtain: Group; fan: { group: Group; blades: Group };
  mixer: { group: Group; whisk: Group }; mess: Group; cake: Group;
  fridge: { door: Group; inside: MeshBasicMaterial; alarm: Lit };
  scale: { needle: Group; flour: Group };
  hood: { blades: Group; added: Group }; ring: Lit; steam: Sprite[]; robin: Group;
}

export function* buildKitchen(): Generator<void, Kitchen> {
  const group = new Group();
  yield* shell(group, { floor: tiles, paper: waves, hole: PANE });
  const { night, sun } = garden(group); yield;
  const curtain = window_(group); yield;
  const fridge = fridgeIn(group); yield;
  const ring = cooker(group); yield;
  const hood = hoodOver(group); yield;
  const steam = steamFrom(group); yield;
  counter(group); yield;
  const fan = deskFan(group); yield;
  const scale = scales(group); yield;
  const { mixer, cake, mess } = table(group); yield;
  stools(group); yield;
  dresser(group); yield;
  shelves(group); yield;
  const robin = robinOn(group); yield;
  const music = door(group, { x: 3.14, paint: paint('#e0a52c', { contrast: 0.05 }), panels: paint('#cf9720', { contrast: 0.05 }), glow: ['#5a4a7a', '#c9a0c8', '#7a5a78'] }); yield;
  const seat = set(group, -2.85, 0.02, 0, -0.5), cat = sleepingCat(seat);
  cat.body.position.set(0, 0, 0); cat.body.rotation.y = 0; cat.body.scale.setScalar(0.72);
  cat.open.visible = true; cat.shut.visible = false; cat.head.position.y = 0.46;
  return { group, music, cat, seat, night, sun, curtain, fan, mixer, mess, cake, fridge, scale, hood, ring, steam, robin };
}

const tiles = () => canvasTexture(512, 384, g => {
  strokes(g, '#c96a3a', { count: 420, contrast: 0.06, length: 60 });
  const n = 64;
  for (let y = 0; y < 6; y++) for (let x = 0; x < 8; x++) { g.fillStyle = `rgba(${random() > 0.5 ? '255,190,130' : '110,40,15'},${random() * 0.14})`; g.fillRect(x * n, y * n, n, n); }
  g.strokeStyle = 'rgba(240,205,160,.6)'; g.lineWidth = 3;
  g.beginPath(); for (let i = 0; i <= 8; i++) { g.moveTo(i * n, 0); g.lineTo(i * n, 384); g.moveTo(0, i * n); g.lineTo(512, i * n); } g.stroke();
});
/** Wallpaper: a short wave, as on the strip of paper, and little flowers. */
const waves = () => new MeshStandardMaterial({ roughness: 0.92, map: canvasTexture(512, 512, g => {
  strokes(g, '#93b3a0', { count: 420, angle: 1.4, wobble: 0.5, contrast: 0.035, length: 60 });
  g.strokeStyle = 'rgba(255,244,220,.6)'; g.lineWidth = 6; g.lineCap = 'round';
  for (const [x, y] of [[128, 128], [384, 384]] as const) { g.beginPath(); for (let i = -40; i <= 40; i += 2) g.lineTo(x + i, y + Math.sin(i * 0.24) * 11); g.stroke(); }
  for (const [x, y] of [[384, 128], [128, 384]] as const) { g.fillStyle = 'rgba(196,72,52,.62)'; for (let i = 0; i < 5; i++) { const a = (i * Math.PI * 2) / 5; g.beginPath(); g.arc(x + Math.cos(a) * 11, y + Math.sin(a) * 11, 7, 0, 7); g.fill(); } g.fillStyle = 'rgba(240,184,60,.9)'; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); }
}, 0.62) });

/** The hills outside with the sun coming up, and the same by night in front of them, which can be seen through. */
function garden(room: Group): Pick<Kitchen, 'night' | 'sun'> {
  const view = (top: string, foot: string, hill: string, stars: boolean) => new MeshBasicMaterial({ toneMapped: false, transparent: stars, map: canvasTexture(192, 192, g => {
    const sky = g.createLinearGradient(0, 0, 0, 192); sky.addColorStop(0, top); sky.addColorStop(0.75, foot); g.fillStyle = sky; g.fillRect(0, 0, 192, 192);
    if (stars) for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(255,250,225,${0.3 + random() * 0.6})`; g.beginPath(); g.arc(random() * 192, random() * 90, 0.5 + random(), 0, 7); g.fill(); }
    g.fillStyle = hill; g.beginPath(); g.moveTo(0, 132); g.quadraticCurveTo(70, 96, 150, 134); g.quadraticCurveTo(172, 122, 192, 128); g.lineTo(192, 192); g.lineTo(0, 192); g.fill();
  }) });
  const put = (material: MeshBasicMaterial, z: number) => { const m = new Mesh(new PlaneGeometry(4, 2.5), material); m.position.set(PANE.x - 0.1, PANE.y - 0.35, BACK - z); room.add(m); return material; };
  put(view('#8fc6dd', '#ffe2a8', '#6f9d62', false), 0.9);
  const sun = glowSprite();
  sun.position.set(PANE.x + 0.1, PANE.y - 0.25, BACK - 0.86);
  sun.material.color.set('#ffd98a'); sun.material.opacity = 0;
  room.add(sun);
  return { sun, night: put(view('#152c46', '#4a5f78', '#1c3540', true), 0.8) };
}
/** The window over the sink. Its right-hand curtain hangs from its own rail, since the fan can lift it. */
function window_(room: Group): Group {
  const { x, y, width: w, height: h } = PANE;
  join(room, white(), [[softBox(w + 0.26, 0.14, 0.16, 0.03), x, y + h / 2, BACK], [softBox(w + 0.44, 0.16, 0.34, 0.03), x, y - h / 2, BACK + 0.08], ...[-1, 1].map((s): Piece => [softBox(0.13, h, 0.16, 0.03), x + (s * w) / 2, y, BACK]), [softBox(0.06, h, 0.12, 0.02), x, y, BACK]]);
  join(room, brass, [[rod(0.035, 0.035, w + 0.7, 12), x, y + h / 2 + 0.2, BACK + 0.22, [0, 0, Math.PI / 2]], ...[-1, 1].map((s): Piece => [ball(0.07, 12), x + s * (w / 2 + 0.36), y + h / 2 + 0.2, BACK + 0.22])]);
  const cloth = tomato().clone(), hang = (at: number) => {
    const pivot = set(room, at, y + h / 2 + 0.2, BACK + 0.22), folds = new PlaneGeometry(0.5, 1.55, 24, 6), p = folds.attributes.position!;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 40) * 0.05);
    folds.computeVertexNormals();
    add(pivot, folds, cloth, 0, -0.78, 0);
    return pivot;
  };
  cloth.side = DoubleSide;
  hang(x - w / 2 - 0.12);
  return hang(x + w / 2 + 0.12);
}

/** The fridge, with a little alarm on its side, and a door that opens. */
function fridgeIn(room: Group): Kitchen['fridge'] {
  const f = set(room, FRIDGE.x, 0, FRIDGE.z), wide = 1.4, front = 0.6, shut = paint('#ecdcb6', { contrast: 0.03 }, 0.4);
  add(f, softBox(wide, 3.2, 1.2, 0.12), cream(), 0, 1.72, 0);
  join(f, darkWire, [-0.5, 0.5].flatMap(x => [-0.4, 0.4].map((z): Piece => [rod(0.06, 0.05, 0.16, 10), x, 0.08, z])));
  add(f, softBox(wide - 0.08, 0.95, 0.12, 0.05), shut, 0, 2.76, front + 0.03);
  const inside = new MeshBasicMaterial({ color: '#2a2a26', toneMapped: false }), hole = new Mesh(new PlaneGeometry(wide - 0.2, 1.8), inside);
  hole.position.set(0, 1.22, front + 0.012);
  f.add(hole);
  join(f, steel, [0.75, 1.25, 1.7].map((y): Piece => [softBox(wide - 0.26, 0.03, 0.05, 0.01), 0, y, front + 0.03]));
  join(f, tomato(), [[rod(0.05, 0.05, 0.24, 14), -0.3, 0.9, front + 0.03], [ball(0.055, 12), 0.25, 1.32, front + 0.03]]);
  const leaf = set(f, -wide / 2 + 0.04, 0, front + 0.03);
  add(leaf, softBox(wide - 0.08, 1.95, 0.12, 0.05), shut, wide / 2 - 0.04, 1.23, 0.02);
  add(leaf, tube(through([1.16, 1.75, 0.08], [1.16, 1.72, 0.2], [1.16, 1.35, 0.2], [1.16, 1.3, 0.08]), 0.035, 16), steel);
  add(leaf, softBox(0.24, 0.3, 0.02, 0.006), paint('#7fb3c9'), 0.35, 1.7, 0.09).rotation.z = 0.06;
  add(leaf, softBox(0.28, 0.36, 0.02, 0.006), white(), 0.72, 1.5, 0.09).rotation.z = -0.05; // the recipe
  add(f, tube(through([0.46, 2.95, front + 0.1], [0.46, 2.92, front + 0.21], [0.46, 2.6, front + 0.21], [0.46, 2.56, front + 0.1]), 0.035, 16), steel);
  add(f, softBox(0.62, 0.34, 0.5, 0.06), wood(), 0.2, 3.5, 0);
  add(f, turned([[0, 0], [0.22, 0], [0.3, 0.18], [0.26, 0.36], [0.3, 0.4], [0, 0.4]], 24), teal(), -0.42, 3.33, 0.05);
  const box = set(f, wide / 2 + 0.05, 2.25, 0.25, Math.PI / 2), glass = glowing('#8d2a1c', '#ff2a0c');
  add(box, softBox(0.36, 0.24, 0.12, 0.03), mustard());
  add(box, ball(0.06, 12), glass, 0.08, 0.02, 0.07).castShadow = false;
  return { door: leaf, inside, alarm: { glass: [glass], halo: halo(box, 0.08, 0.02, 0.14, '#ff5a35') } };
}
function cooker(room: Group): Lit {
  const c = set(room, COOKER.x, 0, COOKER.z), glass = glowing('#5a2a20', '#ff4a12'), rings = [[-0.33, 0.24], [0.33, -0.25], [-0.33, -0.25]] as const;
  add(c, softBox(1.36, TOP - 0.05, 1.12, 0.05), cream(), 0, TOP / 2, 0);
  join(c, darkWire, [[softBox(1.4, 0.07, 1.16, 0.02), 0, TOP - 0.02, 0], [softBox(1.02, 0.46, 0.03, 0.01), 0, 0.5, 0.56]]);
  join(c, steel, [...rings.map(([x, z]): Piece => [new TorusGeometry(0.17, 0.025, 8, 24), x, TOP + 0.025, z, [Math.PI / 2, 0, 0]]), [softBox(0.9, 0.05, 0.06, 0.02), 0, 0.8, 0.62]]);
  join(c, tomato(), [-0.45, -0.15, 0.15, 0.45].map((x): Piece => [rod(0.06, 0.06, 0.06, 14), x, 1.0, 0.58, [Math.PI / 2, 0, 0]]));
  add(c, rod(0.25, 0.25, 0.03, 28), glass, 0.33, TOP + 0.02, 0.24).castShadow = false;
  join(c, copper, [[turned([[0, 0], [0.23, 0], [0.25, 0.26], [0.22, 0.26], [0.2, 0.05], [0, 0.05]], 28), 0.33, TOP + 0.05, 0.24], [rod(0.022, 0.022, 0.46, 10), 0.33, TOP + 0.25, 0.68, [Math.PI / 2, 0, 0]]]);
  add(c, rod(0.21, 0.21, 0.02, 24), batter(), 0.33, TOP + 0.24, 0.24).castShadow = false;
  return { glass: [glass], halo: halo(c, 0.33, TOP + 0.05, 0.3, '#ff7a3a') };
}
/** The hood, open at the front, and the fan that goes into it once it has been made. */
function hoodOver(room: Group): Kitchen['hood'] {
  const h = set(room, COOKER.x, 2.75, BACK + 0.5), added = set(h, 0, 0.22, 0.42);
  add(h, new CylinderGeometry(0.42, 1.02, 0.72, 4, 1).rotateY(Math.PI / 4), tomato(), 0, 0.36, 0);
  add(h, softBox(0.6, WALL - 3.42, 0.52, 0.03), tomato(), 0, 0.7 + (WALL - 3.42) / 2, -0.05);
  join(h, brass, [[softBox(1.48, 0.05, 0.05, 0.02), 0, 0, 0.72], ...[-1, 1].map((s): Piece => [softBox(0.05, 0.05, 1.46, 0.02), s * 0.72, 0, 0])]);
  added.rotation.x = -0.52;
  add(added, rod(0.27, 0.27, 0.04, 28), darkWire, 0, 0, 0.05).rotation.x = Math.PI / 2;
  add(added, new TorusGeometry(0.27, 0.035, 8, 32), cream(), 0, 0, 0.08);
  const blades = set(added, 0, 0, 0.09);
  join(blades, mustard(), [...[0, 1, 2, 3].map((i): Piece => [softBox(0.11, 0.2, 0.015, 0.005), Math.sin(i * Math.PI / 2) * 0.12, Math.cos(i * Math.PI / 2) * 0.12, 0, [0.3, 0, -i * Math.PI / 2]]), [ball(0.045, 10), 0, 0, 0.01]]);
  return { blades, added };
}
function steamFrom(room: Group): Sprite[] {
  return [0, 1, 2, 3].map(() => { const s = glowSprite(); s.material.color.set('#fff6e6'); s.material.opacity = 0; s.position.set(COOKER.x + 0.33, TOP + 0.4, COOKER.z + 0.24); room.add(s); return s; });
}
export const PAN = new Vector3(COOKER.x + 0.33, TOP + 0.35, COOKER.z + 0.24), UNDER_HOOD = new Vector3(COOKER.x, 2.8, BACK + 0.75);
/** Cupboards, a worktop, the sink, and white tiles behind them. */
function counter(room: Group) {
  const long = 2.55, x = 1.08, c = set(room, x, 0, BACK + 0.6), wall = new MeshStandardMaterial({ roughness: 0.35, map: canvasTexture(256, 64, g => {
    g.fillStyle = '#efe4cd'; g.fillRect(0, 0, 256, 64); g.strokeStyle = 'rgba(150,130,100,.5)'; g.lineWidth = 1.6; g.beginPath();
    for (let y = 0; y < 4; y++) { g.moveTo(0, y * 16); g.lineTo(256, y * 16); for (let i = 0; i < 9; i++) { const at = i * 32 + (y % 2) * 16; g.moveTo(at, y * 16); g.lineTo(at, y * 16 + 16); } } g.stroke();
  }) });
  add(room, new PlaneGeometry(4.1, 0.86), wall, 0.36, TOP + 0.43, BACK + 0.13).castShadow = false;
  add(c, softBox(long, TOP - 0.18, 1, 0.04), teal(), 0, (TOP - 0.18) / 2 + 0.06, 0);
  join(c, paint('#195a58', { contrast: 0.05 }), [-0.92, -0.31, 0.31, 0.92].map((at): Piece => [softBox(0.5, 0.76, 0.04, 0.015), at, 0.6, 0.51]));
  join(c, brass, [-0.72, -0.12, 0.12, 0.72].map((at): Piece => [ball(0.035, 10), at, 0.72, 0.56]));
  add(c, softBox(long + 0.06, 0.1, 1.1, 0.03), wood(), 0, TOP - 0.05, 0.02);
  join(c, steel, [[softBox(0.8, 0.03, 0.56, 0.01), 0.22, TOP + 0.005, 0.04], [tube(through([0.22, TOP, -0.32], [0.22, TOP + 0.42, -0.32], [0.22, TOP + 0.48, -0.16], [0.22, TOP + 0.34, -0.06]), 0.03, 20)], ...[-0.1, 0.54].map((at): Piece => [rod(0.04, 0.05, 0.1, 12), at, TOP + 0.05, -0.32])]);
  add(c, softBox(0.62, 0.02, 0.4, 0.005), darkWire, 0.22, TOP + 0.016, 0.06).castShadow = false;
}
/** At the far end of the worktop, blowing at the curtain. */
function deskFan(room: Group): Kitchen['fan'] {
  const f = set(room, 2.12, TOP, BACK + 0.72, -0.25), head = set(f, 0, 0.52, 0), blades = set(head, 0, 0, 0.17);
  join(f, teal(), [[turned([[0, 0], [0.22, 0], [0.22, 0.05], [0.08, 0.09], [0, 0.09]], 28)], [rod(0.035, 0.045, 0.42, 12), 0, 0.28, 0], [turned([[0, -0.16], [0.09, -0.15], [0.11, 0], [0.09, 0.09], [0, 0.1]], 20), 0, 0.52, -0.02, [Math.PI / 2, 0, 0]]]);
  join(head, steel, [...[0.12, 0.24].map((z): Piece => [new TorusGeometry(0.29, 0.012, 6, 32), 0, 0, z]), [new TorusGeometry(0.16, 0.008, 6, 24), 0, 0, 0.255], ...[0, 1, 2, 3, 4, 5].map((i): Piece => [rod(0.006, 0.006, 0.58, 5), 0, 0, 0.25, [0, 0, (i * Math.PI) / 6]])]);
  join(blades, mustard(), [...[0, 1, 2].map((i): Piece => [softBox(0.12, 0.22, 0.014, 0.005), Math.sin(i * 2.094) * 0.13, Math.cos(i * 2.094) * 0.13, 0, [0.35, 0, -i * 2.094]]), [ball(0.045, 10)]]);
  return { group: f, blades };
}
/** The scale, whose needle goes round, and the flour that gets put on it. */
function scales(room: Group): Kitchen['scale'] {
  const s = set(room, 0.08, TOP, BACK + 0.66, 0.35);
  add(s, turned([[0, 0], [0.27, 0], [0.25, 0.3], [0.16, 0.38], [0, 0.38]], 28), mustard());
  const face = add(s, new RingGeometry(0, 0.14, 28), white(), 0, 0.2, 0.265), needle = set(s, 0, 0.2, 0.28);
  face.castShadow = false; face.rotation.x = needle.rotation.x = -0.07;
  add(needle, softBox(0.018, 0.12, 0.01, 0.003), tomato(), 0, 0.05, 0).castShadow = false;
  add(s, turned([[0, 0.4], [0.1, 0.4], [0.3, 0.47], [0.32, 0.5], [0.29, 0.5], [0.1, 0.44], [0, 0.44]], 28), steel);
  const flour = set(s, 0, 0.45, 0);
  add(flour, softBox(0.32, 0.4, 0.24, 0.07), white(), 0, 0.22, 0);
  add(flour, softBox(0.24, 0.14, 0.02, 0.005), tomato(), 0, 0.22, 0.12);
  return { needle, flour };
}
/** The table: a bowl and the mixer, what it did to the walls, and what it can do once it's mended. */
function table(room: Group): Pick<Kitchen, 'mixer' | 'mess' | 'cake'> {
  const { x, y, z } = TABLE, t = set(room, x, 0, z), cloth = new MeshStandardMaterial({ roughness: 0.9, map: canvasTexture(256, 256, g => { g.fillStyle = '#f7eddc'; g.fillRect(0, 0, 256, 256); g.fillStyle = 'rgba(208,72,44,.5)'; for (let i = 0; i < 8; i += 2) { g.fillRect(i * 32, 0, 32, 256); g.fillRect(0, i * 32, 256, 32); } }) });
  add(t, rod(1.22, 1.22, 0.05, 48), [dark(), cloth, dark()], 0, y - 0.02, 0);
  join(t, dark(), [[rod(1.2, 1.16, 0.09, 48), 0, y - 0.09, 0], [rod(0.1, 0.13, y - 0.1, 16), 0, y / 2, 0], [rod(0.5, 0.56, 0.09, 32), 0, 0.05, 0]]);
  add(t, turned([[0, 0], [0.18, 0], [0.42, 0.34], [0.44, 0.36], [0.4, 0.36], [0.17, 0.04], [0, 0.04]], 32), teal(), -0.36, y, 0.05);
  add(t, rod(0.35, 0.33, 0.02, 28), batter(), -0.36, y + 0.28, 0.05).castShadow = false;
  const group = set(t, -0.2, y + 0.62, 0.05, 0.15), whisk = set(group, -0.2, -0.1, 0);
  join(group, tomato(), [[softBox(0.62, 0.22, 0.2, 0.08), 0.05, 0, 0], [tube(through([-0.16, 0.08, 0], [-0.12, 0.28, 0], [0.24, 0.28, 0], [0.3, 0.08, 0]), 0.035, 24)]]);
  add(group, rod(0.07, 0.07, 0.05, 16), mustard(), 0.33, 0.02, 0).rotation.z = Math.PI / 2; // its dial
  join(whisk, steel, [[rod(0.014, 0.014, 0.2, 8), 0, -0.04, 0], ...[0, 1, 2].map((i): Piece => [new TorusGeometry(0.075, 0.008, 6, 18).scale(1, 1.6, 1), 0, -0.2, 0, [0, (i * Math.PI) / 3, 0]])]);
  const cake = set(t, 0.52, y, 0.18);
  add(cake, turned([[0, 0], [0.36, 0.01], [0.42, 0.04], [0, 0.04]], 32), white());
  add(cake, rod(0.29, 0.29, 0.24, 32), paint('#d99a4e', { contrast: 0.06 }), 0, 0.16, 0);
  add(cake, turned([[0, 0.36], [0.27, 0.36], [0.3, 0.33], [0.305, 0.24], [0, 0.24]], 32), white());
  join(cake, tomato(), Array.from({ length: 7 }, (_, i): Piece => [ball(0.035, 10), Math.sin(i * 0.898) * 0.2, 0.38, Math.cos(i * 0.898) * 0.2]));
  join(t, cream(), [[-0.02, 0.66], [0.13, 0.7], [0.05, 0.55]].map(([a, b]): Piece => [ball(0.075, 12).scale(1, 1.25, 1), a!, y + 0.09, b!]));
  const mess = set(room, 0, 0, 0), splat = (r: number) => ball(r, 10).scale(1, 1, 0.14);
  join(mess, batter(), [...([[-1.95, 4.3, 0.17], [-1.7, 4.45, 0.08], [0.05, 4.35, 0.2], [0.3, 4.12, 0.09], [0.2, 4.55, 0.07], [2.55, 4.25, 0.14], [2.75, 4.45, 0.07]] as const).map(([a, b, r]): Piece => [splat(r), a, b, BACK + 0.03]),
    ...([[4.1, 0.2, 0.17], [3.85, 0.45, 0.08], [4.35, -0.6, 0.1]] as const).map(([b, c, r]): Piece => [splat(r), SIDE + 0.03, b, c, [0, Math.PI / 2, 0]]), ...([[0.35, 0.3, 0.12], [0.62, 0.1, 0.07], [0.3, -0.5, 0.09]] as const).map(([a, c, r]): Piece => [splat(r), x + a, y + 0.012, z + c, [Math.PI / 2, 0, 0]])]);
  return { mixer: { group, whisk }, mess, cake };
}
function stools(room: Group) {
  const at = [[-1.25, 2.1], [1.65, 1.85]] as const, legs = [0.785, 2.356, 3.927, 5.498];
  join(room, dark(), at.flatMap(([x, z]) => legs.map((a): Piece => [rod(0.035, 0.03, 0.72, 10), x + Math.cos(a) * 0.2, 0.36, z + Math.sin(a) * 0.2, [Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12]])));
  join(room, mustard(), at.map(([x, z]): Piece => [rod(0.32, 0.32, 0.09, 32), x, 0.76, z]));
}
/** Against the side wall, with bread on it, and flowers. */
function dresser(room: Group) {
  const d = set(room, SIDE + 0.46, 0, 1.15, Math.PI / 2);
  add(d, softBox(1.9, 0.98, 0.72, 0.05), wood(), 0, 0.72, 0);
  join(d, dark(), [-0.8, 0.8].flatMap(x => [-0.24, 0.24].map((z): Piece => [rod(0.05, 0.035, 0.26, 10), x, 0.12, z])));
  join(d, paint('#a9693a', { angle: 0, wobble: 0.1 }), [-0.46, 0.46].flatMap(x => [0.94, 0.5].map((y): Piece => [softBox(0.84, 0.38, 0.05, 0.02), x, y, 0.36])));
  join(d, brass, [-0.46, 0.46].flatMap(x => [0.94, 0.5].map((y): Piece => [ball(0.035, 10), x, y, 0.41])));
  add(d, turned([[0, 0], [0.11, 0], [0.17, 0.16], [0.08, 0.32], [0.1, 0.36], [0, 0.36]], 24), white(), 0.5, 1.21, 0);
  join(d, paint('#3f8a4c', { contrast: 0.09 }), [[0.42, 1.78, 0.1], [0.53, 1.86, 0], [0.62, 1.74, -0.12]].map(([x, y, lean]): Piece => [rod(0.012, 0.012, 0.42, 6), x!, y! - 0.16, 0, [0, 0, lean!]]));
  join(d, tomato(), [[ball(0.08, 12), 0.4, 1.8, 0], [ball(0.07, 12), 0.66, 1.76, 0.02]]);
  add(d, ball(0.08, 12), mustard(), 0.53, 1.9, 0);
  add(d, softBox(0.62, 0.04, 0.42, 0.015), paint('#c99a5a'), -0.4, 1.23, 0);
  add(d, ball(0.2, 18), paint('#c8813a', { contrast: 0.08 }), -0.4, 1.36, 0).scale.set(1.25, 0.7, 0.8);
}
/** Plates and jars on a shelf, and pans hanging under it. */
function shelves(room: Group) {
  const s = set(room, SIDE, 0, 0.75, Math.PI / 2);
  add(s, softBox(2.1, 0.08, 0.36, 0.025), wood(), 0, 3.35, 0.24);
  const plate = (x: number): Piece => [rod(0.24, 0.2, 0.03, 28), x, 3.62, 0.16, [Math.PI / 2 - 0.2, 0, 0]];
  join(s, white(), [plate(-0.8), plate(-0.36)]);
  join(s, paint('#7fb3c9', { contrast: 0.03 }), [plate(-0.58)]);
  for (const [x, tall, colour] of [[0.12, 0.44, cream()], [0.42, 0.34, tomato()], [0.72, 0.4, mustard()]] as const) add(s, rod(0.12, 0.12, tall, 20), colour, x, 3.39 + tall / 2, 0.24);
  join(s, dark(), [[0.12, 0.44], [0.42, 0.34], [0.72, 0.4]].map(([x, tall]): Piece => [rod(0.125, 0.125, 0.06, 20), x!, 3.42 + tall!, 0.24]));
  join(s, brass, [[rod(0.02, 0.02, 1.7, 10), 0, 3.0, 0.16, [0, 0, Math.PI / 2]]]);
  join(s, copper, ([[-0.55, 0.24], [0, 0.2], [0.5, 0.15]] as const).flatMap(([x, r]): Piece[] => [[turned([[0, 0], [r, 0], [r + 0.02, 0.1], [r - 0.01, 0.1], [r - 0.02, 0.02], [0, 0.02]], 24), x, 2.62 - r, 0.08, [Math.PI / 2, 0, 0]], [rod(0.018, 0.018, 0.4, 8), x, 2.8, 0.12]]));
}
/** On the sill, once the sun is up. */
function robinOn(room: Group): Group {
  const r = set(room, PANE.x - 0.5, PANE.y - PANE.height / 2 + 0.08, BACK + 0.16, 0.5), brown = paint('#7a5636', { contrast: 0.05 });
  join(r, brown, [[ball(0.11, 14).scale(0.95, 1, 1.15), 0, 0.14, 0], [ball(0.075, 12), 0, 0.27, 0.05], [softBox(0.06, 0.02, 0.18, 0.006), 0, 0.13, -0.18, [0.3, 0, 0]]]);
  add(r, ball(0.085, 12), paint('#e2622e', { contrast: 0.03 }), 0, 0.17, 0.055);
  join(r, darkWire, [[rod(0.001, 0.014, 0.05, 6), 0, 0.27, 0.14, [Math.PI / 2, 0, 0]], ...[-1, 1].map((s): Piece => [ball(0.01, 6), s * 0.04, 0.29, 0.105]), ...[-1, 1].map((s): Piece => [rod(0.007, 0.007, 0.08, 5), s * 0.035, 0.03, 0])]);
  return r;
}
