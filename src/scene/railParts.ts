// Models for the parts that only go on a mat with rails. Those with two legs lie along x like the others. A transistor and a chip have a way in for each leg.
import { BoxGeometry, CylinderGeometry, ExtrudeGeometry, Group, MeshStandardMaterial, PlaneGeometry, Shape, SphereGeometry, Vector3 } from 'three';
import { cellsIn, isBlown, SENSES, type Part } from '../mat/board';
import type { Model } from './models';
import { REACH } from './models';
import { add, ball, brass, canvasTexture, copper, darkWire, paint, redWire, rod, softBox, steel, through, tube, turned } from './paint';

const TOP = 0.12, HALF = REACH / 2;
const cream = () => paint('#f0dcb4', { contrast: 0.03 }), red = () => paint('#d63f2b', { contrast: 0.03 }, 0.36), black = () => paint('#22282b', { contrast: 0.03 }, 0.45), blue = () => paint('#2a5f9e', { contrast: 0.03 }, 0.4), char = () => paint('#3b2f29', { contrast: 0.05 }, 0.9), mustard = () => paint('#e9b02e', { contrast: 0.03 }, 0.42);
const flat = (height: number) => through([-HALF, TOP, 0], [-0.2, height, 0], [0.2, height, 0], [HALF, TOP, 0]);
/** Two bare legs, from the posts in to the body. */
function legs(group: Group, inner: number, height: number, material = steel) {
  for (const side of [-1, 1]) add(group, tube(through([side * HALF, TOP, 0], [side * (HALF + inner) / 2, height * 0.9 + 0.02, 0], [side * inner, height, 0]), 0.035, 8), material);
}
const sign = (group: Group, plus: boolean, x: number, y: number, z: number, material = cream(), size = 0.13) => { add(group, new BoxGeometry(size, 0.02, size / 4), material, x, y, z); if (plus) add(group, new BoxGeometry(size / 4, 0.02, size), material, x, y, z); };

export function railModel(part: Part): Model {
  switch (part.kind) {
    case 'pack': return box(part.volts);
    case 'capacitor': return capacitor(part.farads, isBlown(part));
    case 'transistor': return transistor(isBlown(part));
    case 'chip': return chip(part.type);
    case 'diode': return diode();
    case 'button': return button();
    case 'door': return door();
    case 'sounder': return part.sound === 'chime' ? chime() : buzzer();
    case 'sensor': return { light: eye, warmth: bead, weight: beam }[part.of]();
    default: throw new Error(`No model for a ${part.kind}`);
  }
}

/** The battery box, at the top of the mat, with its own switch and a lead to each rail. */
export const BOX = new Vector3(-1.2, 0, -3.27);
function box(volts: number): Model {
  const group = new Group(), knob = new Group(), cells = cellsIn(volts), tired = volts !== cells * 1.5;
  add(group, softBox(1.42, 0.16, 0.66, 0.05), black(), 0.06, 0.08, 0);
  for (let i = 0; i < cells; i++) {
    const cell = new Group();
    cell.position.set(-0.5 + (i + 0.5) * (1 / 4), 0.2, 0);
    cell.rotation.x = (i % 2 ? 1 : -1) * Math.PI / 2;
    add(cell, rod(0.105, 0.105, 0.5), tired ? paint('#a08d5c', { contrast: 0.03 }, 0.7) : mustard()); add(cell, rod(0.107, 0.107, 0.14), tired ? paint('#8f5f50', { contrast: 0.03 }, 0.7) : red(), 0, 0.18, 0); add(cell, rod(0.035, 0.035, 0.05), steel, 0, 0.27, 0);
    group.add(cell);
  }
  add(group, new BoxGeometry(0.2, 0.05, 0.4), cream(), 0.64, 0.17, 0);
  knob.position.set(0.64, 0.2, 0);
  add(knob, softBox(0.15, 0.1, 0.17, 0.03), red(), 0, 0.03, 0);
  group.add(knob);
  const path = through([-0.45, 0.14, 0.3], [-0.45, 0.2, 0.42], [-0.45, 0.13, 0.645]);
  add(group, tube(path, 0.045, 10), redWire);
  add(group, tube(through([-0.66, 0.12, 0.1], [-1.05, 0.14, 0.16], [-1.38, 0.1, 0.9], [-1.4, 0.08, 3], [-1.36, 0.08, 5.2], [-1.16, 0.13, 5.895]), 0.04, 50), darkWire);
  return { group, path, upright: true, whole: () => BOX.clone(), act: (part, _, __, ease) => { const to = part.kind === 'pack' && part.off ? 0.1 : -0.1; knob.position.z += (to - knob.position.z) * ease; return Math.abs(to - knob.position.z) > 0.002; } };
}

/** A can standing up, with a pale stripe down its minus side. A small one is a disc on edge, with no plus side. */
function capacitor(farads: number, burst: boolean): Model {
  const group = new Group(), body = new Group();
  group.add(body);
  if (farads <= 1e-6) {
    add(body, rod(0.2, 0.2, 0.1, 32), mustard(), 0, 0.28, 0).rotation.x = Math.PI / 2;
    legs(group, 0.1, 0.14);
    return { group, path: flat(0.2) };
  }
  const wide = farads < 5e-5 ? 0.2 : farads < 1.5e-4 ? 0.25 : farads < 6e-4 ? 0.3 : 0.36, tall = 0.36 + wide;
  add(body, turned([[0, 0], [wide, 0], [wide, 0.05], [wide - 0.02, 0.08], [wide, 0.11], [wide, tall - 0.03], [wide - 0.03, tall], [0, tall]]), burst ? char() : blue(), 0, 0.07, 0);
  const stripe = new CylinderGeometry(wide + 0.004, wide + 0.004, tall - 0.2, 12, 1, true, Math.PI / 2 - 0.42, 0.84);
  add(body, stripe, burst ? char() : cream(), 0, 0.07 + tall / 2 + 0.03, 0).castShadow = false;
  add(body, rod(wide - 0.05, wide - 0.05, 0.012, 32), burst ? char() : steel, 0, 0.076 + tall, 0);
  if (burst) for (let i = 0; i < 4; i++) { const petal = add(body, new BoxGeometry(0.1, 0.015, wide * 0.8), copper, Math.cos(i * 1.57 + 0.4) * wide * 0.45, 0.13 + tall, Math.sin(i * 1.57 + 0.4) * wide * 0.45); petal.rotation.set(Math.sin(i * 1.57 + 0.4) * -0.8, 0, Math.cos(i * 1.57 + 0.4) * 0.8); }
  else sign(body, true, -wide * 0.45, 0.09 + tall, 0, cream(), 0.12);
  legs(group, wide - 0.05, 0.1);
  return { group, path: flat(0.1) };
}

/** Black, with one flat side, standing on its middle leg. A brass tab points to the leg that faces the lamp or motor. a is the middle, b the load side. */
function transistor(dead: boolean): Model {
  const group = new Group(), body = new Group(), from = -HALF; // it lies from its middle leg to its load side, so its middle is off to the left
  body.position.x = from;
  group.add(body);
  const outline = new Shape(), skin = dead ? char() : black();
  outline.absarc(0, 0, 0.25, -Math.PI / 2 + 0.75, (3 * Math.PI) / 2 - 0.75); // round, but for one flat side
  add(body, new ExtrudeGeometry(outline, { depth: 0.34, bevelEnabled: false, curveSegments: 24 }).rotateX(-Math.PI / 2), skin, 0, 0.25, 0);
  add(body, new BoxGeometry(0.14, 0.03, 0.06), dead ? char() : brass, 0.15, 0.595, 0);
  if (dead) add(body, new BoxGeometry(0.03, 0.02, 0.4), copper, -0.02, 0.592, 0).rotation.y = 0.5;
  const ways = [through([HALF, TOP, 0], [from + 0.42, 0.17, 0], [from + 0.09, 0.27, 0]), through([from, TOP, 0], [from, 0.17, 0], [from, 0.27, 0]), through([from - REACH, TOP, 0], [from - 0.42, 0.17, 0], [from - 0.09, 0.27, 0])];
  for (const way of ways) add(group, tube(way, 0.034, 10), steel);
  return { group, path: through([from, 0.4, 0], [from + 0.05, 0.4, 0]), legs: ways.map((path, leg) => ({ path, leg })) };
}

/** Across the two middle rows, with its notch to the left and each leg's number beside it. */
function chip(type: 'timer' | 'comparator' | 'op-amp'): Model {
  const group = new Group(), wide = 3 * REACH + 0.5, deep = 0.66, high = 0.3, x = (i: number) => (i - 1.5) * REACH;
  add(group, softBox(wide, 0.26, deep, 0.04), black(), 0, 0.17, 0);
  const face = canvasTexture(1024, Math.round((1024 * deep) / wide), g => {
    const { width: w, height: h } = g.canvas, at = (i: number) => w / 2 + (x(i) / wide) * w;
    g.fillStyle = '#22282b'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#f0ead8'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '700 58px sans-serif';
    for (let i = 0; i < 4; i++) { g.fillText(String(i + 1), at(i), h - 36); g.fillText(String(8 - i), at(i), 38); }
    g.font = '400 40px sans-serif'; g.fillStyle = '#b9b6a8';
    g.fillText({ timer: 'timer', comparator: 'comparator', 'op-amp': 'op-amp' }[type], w / 2, h / 2);
    g.beginPath(); g.arc(at(0) - 62, h - 36, 11, 0, 7); g.fill();
    g.fillStyle = '#0d1112'; g.beginPath(); g.arc(0, h / 2, 34, 0, 7); g.fill();
  });
  const top = add(group, new PlaneGeometry(wide - 0.05, deep - 0.05), new MeshStandardMaterial({ map: face, roughness: 0.6 }), 0, high + 0.003, 0);
  top.rotation.x = -Math.PI / 2;
  top.castShadow = false;
  const ways: NonNullable<Model['legs']> = [];
  for (let i = 0; i < 4; i++) for (const side of [1, -1]) {
    add(group, tube(through([x(i), TOP, side * HALF], [x(i), 0.2, side * (HALF - 0.07)], [x(i), 0.19, side * (deep / 2)]), 0.04, 8), steel);
    ways.push({ leg: side > 0 ? i : 7 - i, path: through([x(i), TOP + 0.03, side * HALF], [x(i), 0.22, side * (HALF - 0.08)], [x(i), 0.21, side * (deep / 2 - 0.02)]) });
  }
  return { group, path: through([0, 0.3, 0], [0.05, 0.3, 0]), legs: ways, upright: true, whole: (from, to) => from.clone().lerp(to, 0.5).add(new Vector3(1.5 * REACH, 0, 0)) }; // it's placed by legs 1 and 8, at its left-hand end
}

/** A small glass bead with a band at the end that current comes out of. */
function diode(): Model {
  const group = new Group(), body = new Group();
  body.position.y = 0.17;
  body.rotation.z = -Math.PI / 2;
  group.add(body);
  add(body, rod(0.11, 0.11, 0.42), black());
  add(body, rod(0.114, 0.114, 0.08), steel, 0, 0.12, 0);
  legs(group, 0.2, 0.17);
  return { group, path: flat(0.17) };
}

function button(): Model {
  const group = new Group(), cap = new Group();
  add(group, softBox(0.56, 0.2, 0.52, 0.05), cream(), 0, 0.12, 0);
  add(cap, turned([[0, 0], [0.18, 0], [0.18, 0.1], [0.14, 0.14], [0, 0.15]]), red());
  cap.position.y = 0.22;
  group.add(cap);
  legs(group, 0.27, 0.12, redWire);
  return { group, path: flat(0.12), act: (part, _, __, ease) => { const to = part.kind === 'button' && part.down ? 0.12 : 0.22; cap.position.y += (to - cap.position.y) * ease; return Math.abs(to - cap.position.y) > 0.002; } };
}

/** A switch with a magnet beside it. The magnet moves off as its door opens. */
function door(): Model {
  const group = new Group(), leaf = new Group();
  add(group, softBox(0.6, 0.2, 0.22, 0.04), cream(), 0, 0.12, 0.05);
  leaf.position.set(-0.3, 0, -0.12);
  add(leaf, softBox(0.6, 0.2, 0.16, 0.04), paint('#8a5a34', { contrast: 0.06 }), 0.3, 0.14, -0.06);
  add(leaf, new BoxGeometry(0.3, 0.04, 0.06), steel, 0.3, 0.25, -0.03);
  group.add(leaf);
  legs(group, 0.28, 0.12, redWire);
  return { group, path: flat(0.12), act: (part, _, __, ease) => { const to = part.kind === 'door' && part.open ? 0.75 : 0; leaf.rotation.y += (to - leaf.rotation.y) * ease; return Math.abs(to - leaf.rotation.y) > 0.004; } };
}

const LOUD = 0.005; // amps. Under this nothing can be heard
/** A black drum that shivers while it sounds. */
function buzzer(): Model {
  const group = new Group(), drum = new Group();
  add(drum, turned([[0, 0], [0.3, 0], [0.3, 0.2], [0.26, 0.25], [0.07, 0.25], [0.07, 0.2], [0, 0.2]]), black(), 0, 0.05, 0);
  sign(drum, true, -0.17, 0.305, 0, cream(), 0.1);
  group.add(drum);
  legs(group, 0.28, 0.1, redWire);
  return { group, path: flat(0.1), act: (_, amps, time) => { const on = Math.abs(amps) > LOUD && time > 0; drum.position.set(on ? Math.sin(time * 9) * 0.022 : 0, 0, on ? Math.cos(time * 11) * 0.016 : 0); return on; } };
}
/** Three tubes on a rail, which sway while they ring. */
function chime(): Model {
  const group = new Group(), tubes = [0, 1, 2].map(i => {
    const hung = new Group();
    hung.position.set((i - 1) * 0.17, 0.3, -0.2);
    add(hung, rod(0.055, 0.055, 0.5 - i * 0.07), brass, 0, 0, 0.25 - i * 0.035).rotation.x = Math.PI / 2;
    group.add(hung);
    return hung;
  });
  add(group, softBox(0.62, 0.08, 0.6, 0.03), paint('#8a5a34', { contrast: 0.06 }), 0, 0.1, 0);
  add(group, rod(0.03, 0.03, 0.56), steel, 0, 0.32, -0.22).rotation.z = Math.PI / 2;
  for (const s of [-1, 1]) add(group, rod(0.03, 0.03, 0.22), steel, s * 0.27, 0.22, -0.22);
  legs(group, 0.3, 0.1, redWire);
  return { group, path: flat(0.1), act: (_, amps, time) => { const on = Math.abs(amps) > LOUD && time > 0; tubes.forEach((t, i) => { t.rotation.y = on ? Math.sin(time * (1.6 + i * 0.3) + i) * 0.16 * Math.min(1, Math.abs(amps) / 0.029) : 0; }); return on; } };
}

/** How far along its range something is, from 0 to 1. Light goes by how many times brighter. */
const along = (part: Part) => { if (part.kind !== 'sensor') return 0; const { least, most } = SENSES[part.of]; return part.of === 'light' ? Math.log(part.level / least) / Math.log(most / least) : (part.level - least) / (most - least); };
/** A light sensor: a pale disc with a winding track. It's lit as brightly as the light it's in. */
function eye(): Model {
  const group = new Group(), glass = new MeshStandardMaterial({ color: '#e8c9a0', roughness: 0.3, emissive: '#ffe9b0', emissiveIntensity: 0 });
  add(group, rod(0.27, 0.27, 0.1, 40), cream(), 0, 0.2, 0);
  add(group, rod(0.235, 0.235, 0.012, 40), glass, 0, 0.255, 0);
  add(group, tube(through([-0.16, 0.265, -0.12], [0.15, 0.265, -0.12], [0.15, 0.265, -0.04], [-0.15, 0.265, -0.04], [-0.15, 0.265, 0.04], [0.15, 0.265, 0.04], [0.15, 0.265, 0.12], [-0.16, 0.265, 0.12]), 0.018, 80), red());
  legs(group, 0.2, 0.17);
  return { group, path: flat(0.17), act: part => { glass.emissiveIntensity = along(part) ** 2 * 0.8; return false; } };
}
/** A warmth sensor: a dark bead, which blushes as it warms. */
function bead(): Model {
  const group = new Group(), skin = new MeshStandardMaterial({ color: '#3c4a44', roughness: 0.4, emissive: '#ff5a28', emissiveIntensity: 0 });
  add(group, new SphereGeometry(0.2, 24, 16).scale(1, 0.85, 1), skin, 0, 0.24, 0);
  legs(group, 0.12, 0.16);
  return { group, path: flat(0.16), act: part => { skin.emissiveIntensity = along(part) * 0.9; return false; } };
}
/** A metal beam with a pan on its end, and a sack that grows with the weight. */
function beam(): Model {
  const group = new Group(), sack = new Group();
  add(group, softBox(0.7, 0.07, 0.2, 0.025), steel, 0, 0.16, 0);
  add(group, new BoxGeometry(0.2, 0.02, 0.12), red(), -0.1, 0.205, 0);
  add(group, rod(0.2, 0.17, 0.04, 32), brass, 0.18, 0.23, 0);
  add(sack, ball(0.2), paint('#d9c7a0', { contrast: 0.06 }), 0, 0.17, 0);
  add(sack, rod(0.05, 0.09, 0.1), paint('#c7b48b', { contrast: 0.06 }), 0, 0.38, 0);
  sack.position.set(0.18, 0.24, 0);
  group.add(sack);
  legs(group, 0.32, 0.15);
  return { group, path: flat(0.15), act: part => { const size = along(part); sack.visible = size > 0.001; sack.scale.setScalar(0.4 + 0.6 * Math.cbrt(size)); return false; } };
}
