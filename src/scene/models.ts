// One model per kind of part. Each lies along x, from its a post at -REACH / 2 to its b post at +REACH / 2.
import {
  AdditiveBlending, BoxGeometry, CircleGeometry, ConeGeometry, CylinderGeometry, Group, MeshStandardMaterial, Object3D, PlaneGeometry, Sprite, SpriteMaterial,
  type CanvasTexture, type Curve, type Vector3,
} from 'three';
import { STRIPE_COLOURS, stripes } from '../gadgets/stripes';
import { cellsIn, isBlown, isSmallPack, type Part } from '../mat/board';
import { add, ball, brass, canvasTexture, copper, darkWire, glowTexture, paint, random, redWire, rod, softBox, steel, strokes, through, tube, turned } from './paint';

export const REACH = 1.05; // the distance between neighbouring posts
const POST_TOP = 0.12;

export interface Model {
  group: Group;
  /** The way current takes from a to b, for the dots. */
  path: Curve<Vector3>;
  lever?: Object3D;
  /** 0 is dark, 1 is as bright as it's made to be. */
  glow?: (power: number) => void;
  /** Stays the right way up for the reader, whichever way the part lies. */
  face?: Object3D;
  hand?: Hand;
  /** Goes round while the motor runs. */
  wheel?: Object3D;
  /** For a part with more than two legs: the way from each leg into its middle, and which leg it is. */
  legs?: { path: Curve<Vector3>; leg: number }[];
  /** Where it stands, if that isn't half way between its two ends. */
  whole?(from: Vector3, to: Vector3): Vector3;
  /** Always the same way round, whichever way its ends go. */
  upright?: true;
  /** Moves whatever moves on it: a button, a door, a buzzer. Says whether it's still on its way. amps are what flow in it, and time goes on while it's sounding. */
  act?(part: Part, amps: number, time: number, ease: number): boolean;
}
/** A needle or a dial, and how far it's turned at each end of its travel. */
export interface Hand { on: Object3D; from: number; to: number }
export interface WireShape { length: number; bow: number; snapped: boolean }

const cream = () => paint('#f0dcb4', { contrast: 0.03 });
const enamel = () => paint('#d63f2b', { contrast: 0.03 }, 0.36);
const mustard = () => paint('#e9b02e', { contrast: 0.03 }, 0.42);
const charcoal = () => paint('#26363a', { contrast: 0.03 });

/** The models for parts that only go on a mat with rails, which bring their own. */
export type MoreModels = (part: Part, shape: WireShape) => Model;
const none: MoreModels = part => { throw new Error(`No model for a ${part.kind}`); };

/** cracked: a resistor that nothing gets through, once the meter has shown it. */
export function modelFor(part: Part, wire: WireShape, cracked: boolean, more: MoreModels = none): Model {
  switch (part.kind) {
    case 'pack': if (more !== none) return more(part, wire); return pack(part.volts, isSmallPack(part) ? 0.76 : 1);
    case 'switch': return rocker();
    case 'bulb': return bulb(part.volts < 3, isBlown(part));
    case 'wire': return wireModel(wire);
    case 'resistor': return resistor(part.ohms, part.fault === 'bridged', cracked);
    case 'led': return led(isBlown(part));
    case 'motor': return motor();
    case 'trimmer': return trimmer();
    case 'gauge': return gauge();
    default: return more(part, wire);
  }
}

/** A short lead from the post at x = side * REACH / 2 in towards the body. */
function lead(group: Group, side: 1 | -1, inner: number, height: number, material = redWire) {
  const from = (side * REACH) / 2, to = side * inner;
  add(group, tube(through([from, POST_TOP, 0], [(from + to) / 2, height + 0.03, 0], [to, height, 0]), 0.045, 10), material);
}
const straight = (height: number) => through([-REACH / 2, POST_TOP, 0], [-0.2, height, 0], [0.2, height, 0], [REACH / 2, POST_TOP, 0]);

function pack(volts: number, size: number): Model {
  const group = new Group(), body = new Group(), cells = cellsIn(volts), tired = volts !== cells * 1.5;
  const label = tired ? paint('#a08d5c', { contrast: 0.03 }, 0.7) : mustard(), top = tired ? paint('#8f5f50', { contrast: 0.03 }, 0.7) : enamel();
  body.scale.setScalar(size);
  group.add(body);
  add(body, softBox(0.8, 0.2, 1.04, 0.05), charcoal(), 0, 0.1, 0);
  for (let i = 0; i < cells; i++) {
    const cell = new Group();
    cell.position.set(0, 0.22, 0.09 + (i - (cells - 1) / 2) * 0.2);
    cell.rotation.z = (i % 2 ? 1 : -1) * Math.PI / 2;
    add(cell, rod(0.095, 0.095, 0.62), label);
    add(cell, rod(0.097, 0.097, 0.17), top, 0, 0.225, 0);
    add(cell, rod(0.035, 0.035, 0.06), steel, 0, 0.335, 0);
    body.add(cell);
  }
  // plus and minus marks, so colour isn't the only clue
  for (const flat of [new BoxGeometry(0.13, 0.03, 0.035), new BoxGeometry(0.035, 0.03, 0.13)]) add(body, flat, cream(), -0.28, 0.21, -0.42);
  add(body, new BoxGeometry(0.035, 0.03, 0.13), cream(), 0.28, 0.21, -0.42);
  lead(group, -1, 0.38 * size, 0.14);
  lead(group, 1, 0.38 * size, 0.14, darkWire);
  return { group, path: straight(0.14) };
}

function rocker(): Model {
  const group = new Group(), lever = new Group();
  add(group, softBox(0.62, 0.2, 0.46, 0.05), cream(), 0, 0.1, 0);
  lever.position.y = 0.2;
  add(lever, softBox(0.36, 0.13, 0.25, 0.045), enamel(), 0, 0.03, 0);
  group.add(lever);
  lead(group, -1, 0.3, 0.12);
  lead(group, 1, 0.3, 0.12);
  return { group, path: straight(0.12), lever };
}

let glowMap: CanvasTexture | undefined;
export const glowSprite = () => new Sprite(new SpriteMaterial({ map: (glowMap ??= glowTexture()), transparent: true, depthWrite: false, blending: AdditiveBlending, opacity: 0 }));

/** A fairy light is the same bulb, but small. One that has blown is dark and smoky, with its filament gone. */
function bulb(small: boolean, blown: boolean): Model {
  const group = new Group(), body = new Group(), size = small ? 0.72 : 1;
  body.scale.setScalar(size);
  group.add(body);
  add(body, turned([[0, 0], [0.27, 0], [0.28, 0.04], [0.21, 0.16], [0.16, 0.17], [0, 0.17]]), cream());
  add(body, rod(0.13, 0.13, 0.13), brass, 0, 0.21, 0);
  const glassPaint = new MeshStandardMaterial({
    color: blown ? '#2a2320' : '#fff6e0', transparent: true, opacity: blown ? 0.78 : 0.32, roughness: blown ? 0.6 : 0.08, emissive: '#ffb24d', emissiveIntensity: 0, depthWrite: false,
  });
  add(body, turned([[0.1, 0.27], [0.12, 0.33], [0.23, 0.48], [0.25, 0.61], [0.2, 0.75], [0.1, 0.83], [0, 0.85]]), glassPaint);
  const hot = new MeshStandardMaterial({ color: '#6b5544', emissive: '#ffcf7a', emissiveIntensity: 0, roughness: 0.5 });
  for (const s of [-1, 1]) add(body, tube(through([s * 0.05, 0.27, 0], [s * 0.08, 0.45, 0], [s * 0.1, 0.57, 0]), 0.008, 8), hot);
  if (!blown) add(body, tube(through([-0.1, 0.57, 0], [-0.06, 0.62, 0.02], [-0.03, 0.56, -0.02], [0.01, 0.62, 0.02], [0.05, 0.56, -0.02], [0.1, 0.57, 0]), 0.014), hot);
  for (const m of body.children) m.castShadow = false; // the bulb is the light, so nothing in it should shade the mat
  const halo = glowSprite();
  halo.position.y = 0.58 * size;
  group.add(halo);
  lead(group, -1, 0.24 * size, 0.1);
  lead(group, 1, 0.24 * size, 0.1, darkWire);
  return {
    group, path: straight(0.1),
    glow: power => {
      hot.emissiveIntensity = power * 9;
      glassPaint.emissiveIntensity = power * 0.7;
      halo.material.opacity = Math.min(1, Math.sqrt(power) * 0.6);
      halo.scale.setScalar((1.4 + power * 1.3) * size ** 2);
    },
  };
}

/** Fat, so its stripes can be read on a phone. A bridged one has a shiny blob of solder all the way along, on the side that faces the learner. */
function resistor(ohms: number, bridged: boolean, cracked: boolean): Model {
  const group = new Group(), body = new Group(), high = 0.17;
  body.position.y = high;
  body.rotation.z = -Math.PI / 2; // turned on its side, with the first stripe nearest its a post
  group.add(body);
  add(body, turned([[0, -0.35], [0.12, -0.35], [0.165, -0.3], [0.165, -0.21], [0.13, -0.16], [0.13, 0.16], [0.165, 0.21], [0.165, 0.3], [0.12, 0.35], [0, 0.35]]), paint('#e3c796', { contrast: 0.03 }, 0.55));
  stripes(ohms).forEach((stripe, i) => {
    const [at, wide] = [[-0.25, 0.168], [-0.11, 0.134], [0.02, 0.134], [0.25, 0.168]][i] as [number, number];
    add(body, rod(wide, wide, 0.085), paint(STRIPE_COLOURS[stripe], { contrast: 0.02 }, 0.5), 0, at, 0);
  });
  for (const side of [-1, 1] as const) lead(group, side, 0.33, high, steel);
  if (bridged) {
    const solder = new MeshStandardMaterial({ color: '#dfe5e8', roughness: 0.16, metalness: 0.85 });
    add(group, tube(through([-0.44, high, 0.03], [-0.34, high + 0.02, 0.14], [-0.1, high - 0.01, 0.17], [0.12, high + 0.02, 0.16], [0.34, high, 0.14], [0.44, high, 0.03]), 0.055, 40), solder);
    for (const [x, size] of [[-0.3, 0.085], [-0.12, 0.075], [0.05, 0.095], [0.26, 0.08]] as const) add(group, ball(size), solder, x, high, 0.15);
  }
  if (cracked) {
    const dark = new MeshStandardMaterial({ color: '#160f0c', roughness: 0.9 });
    for (let i = 0; i < 6; i++) { // a zigzag over the top, between the last two stripes
      const piece = new Group(), slant = i % 2 ? 0.6 : -0.6;
      piece.position.set(0.135, high, 0);
      piece.rotation.x = -1.3 + i * 0.52;
      add(piece, new BoxGeometry(0.03, 0.02, 0.09), dark, 0, 0.128, 0).rotation.y = slant;
      group.add(piece);
    }
  }
  return { group, path: straight(high) };
}

/** A steel can with a wheel lying on top, so its spokes show how fast it goes and which way. */
function motor(): Model {
  const group = new Group(), wheel = new Group();
  add(group, softBox(0.6, 0.1, 0.5, 0.03), charcoal(), 0, 0.05, 0);
  add(group, rod(0.23, 0.23, 0.24, 32), steel, 0, 0.2, 0);
  add(group, rod(0.03, 0.03, 0.16), brass, 0, 0.37, 0);
  wheel.position.y = 0.4;
  group.add(wheel);
  add(wheel, turned([[0.24, -0.04], [0.34, -0.04], [0.34, 0.04], [0.24, 0.04], [0.24, -0.04]]), enamel());
  add(wheel, rod(0.08, 0.08, 0.1), enamel());
  for (let i = 0; i < 5; i++) {
    const spoke = add(wheel, new BoxGeometry(0.2, 0.04, 0.055), cream(), 0.16 * Math.cos(i * 1.2566), 0, 0.16 * Math.sin(i * 1.2566));
    spoke.rotation.y = -i * 1.2566;
    spoke.castShadow = false; // shadows aren't drawn again while it turns
  }
  for (const side of [-1, 1] as const) lead(group, side, 0.3, 0.1);
  return { group, path: straight(0.1), wheel };
}

/** A blue block with a dial to turn, three quarters of the way round from one end to the other. */
function trimmer(): Model {
  const group = new Group(), face = new Group(), dial = new Group();
  add(face, softBox(0.52, 0.24, 0.52, 0.045), paint('#2f6fb3', { contrast: 0.03 }, 0.5), 0, 0.13, 0);
  for (const at of [0.75, 0, -0.75]) { // a mark at each end, and one half way
    const mark = add(face, new BoxGeometry(0.025, 0.01, 0.05), cream(), -Math.sin(at * Math.PI) * 0.225, 0.252, -Math.cos(at * Math.PI) * 0.225);
    mark.rotation.y = at * Math.PI;
  }
  dial.position.y = 0.27;
  add(dial, rod(0.185, 0.195, 0.07, 32), cream());
  add(dial, new BoxGeometry(0.05, 0.02, 0.32), charcoal(), 0, 0.034, 0);
  add(dial, new BoxGeometry(0.07, 0.025, 0.12), enamel(), 0, 0.036, -0.11);
  face.add(dial);
  group.add(face);
  for (const side of [-1, 1] as const) lead(group, side, 0.24, 0.12);
  return { group, path: straight(0.12), face, hand: { on: dial, from: 0.75 * Math.PI, to: -0.75 * Math.PI } };
}

/** Paints a dial: marks along an arc about a point below its middle, some with words. Those can sit past the ends, where the needle never covers them. */
function dialFace(size: number, pivot: number, radius: number, spread: number, marks: number, words: Record<number, string>, font: number, past = 1): CanvasTexture {
  return canvasTexture(size, size, g => {
    g.fillStyle = '#f6e9c8';
    g.fillRect(0, 0, size, size);
    g.strokeStyle = g.fillStyle = '#1d2a2b';
    g.lineWidth = size / 50;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `700 ${font}px sans-serif`;
    g.beginPath();
    g.arc(size / 2, pivot, radius, -Math.PI / 2 - spread, -Math.PI / 2 + spread);
    for (let i = 0; i <= marks; i++) {
      const a = -spread + (2 * spread * i) / marks, long = i in words ? 0.13 : 0.08, at = (r: number, angle = a) => [size / 2 + Math.sin(angle) * r, pivot - Math.cos(angle) * r] as const;
      g.moveTo(...at(radius));
      g.lineTo(...at(radius * (1 - long)));
      if (i in words) g.fillText(words[i]!, ...at(radius * 0.72, a * past));
    }
    g.stroke();
  });
}
const SPREAD = 0.85; // how far a needle swings either side of straight up
function needle(length: number): Object3D {
  const on = new Object3D();
  add(on, new BoxGeometry(0.03, 0.02, length), enamel(), 0, 0, -length / 2 + 0.03);
  add(on, rod(0.05, 0.05, 0.04), charcoal());
  return on;
}

let gaugeMap: CanvasTexture | undefined, oldMap: CanvasTexture | undefined;
/** The battery gauge: E for empty, F for full, and a needle that stops at both. */
function gauge(): Model {
  const group = new Group(), face = new Group(), on = needle(0.36);
  gaugeMap ??= dialFace(256, 206, 158, SPREAD, 4, { 0: 'E', 4: 'F' }, 54, 1.5);
  add(face, softBox(0.72, 0.24, 0.68, 0.05), enamel(), 0, 0.12, 0);
  const dial = add(face, new PlaneGeometry(0.58, 0.54), new MeshStandardMaterial({ map: gaugeMap, roughness: 0.6 }), 0, 0.243, 0);
  dial.rotation.x = -Math.PI / 2;
  dial.castShadow = false;
  on.position.set(0, 0.265, 0.165);
  face.add(on);
  group.add(face);
  for (const side of [-1, 1] as const) lead(group, side, 0.32, 0.12);
  return { group, path: straight(0.12), face, hand: { on, from: SPREAD, to: -SPREAD } };
}

/** Grandad's: black, with a round dial marked 0 to 10 V. It lies where the modern one does. */
export function oldMeterModel(): { group: Group; hand: Hand } {
  const group = new Group(), on = needle(0.6), black = paint('#22272a', { contrast: 0.03 }, 0.4);
  oldMap ??= dialFace(320, 252, 190, SPREAD, 10, { 0: '0', 2: '2', 4: '4', 6: '6', 8: '8', 10: '10' }, 34);
  add(group, softBox(1.2, 1.75, 0.3, 0.09, 0.18), black, 0, 0.13, 0).rotation.x = -Math.PI / 2;
  add(group, rod(0.55, 0.57, 0.06, 48), brass, 0, 0.29, -0.25);
  const dial = add(group, new CircleGeometry(0.51, 48), new MeshStandardMaterial({ map: oldMap, roughness: 0.6 }), 0, 0.324, -0.25);
  dial.rotation.x = -Math.PI / 2;
  dial.castShadow = false;
  on.position.set(0, 0.345, -0.25 + 0.51 * (252 / 160 - 1));
  group.add(on);
  add(group, rod(0.13, 0.15, 0.09, 32), cream(), 0, 0.32, 0.56);
  add(group, new BoxGeometry(0.04, 0.03, 0.2), charcoal(), 0, 0.37, 0.52);
  return { group, hand: { on, from: SPREAD, to: -SPREAD } };
}

/** A clear dome with one flat edge, on its minus side. One that died in front of the learner is dark and smoky. */
function led(dead: boolean): Model {
  const group = new Group(), body = new Group(), x = 0.12; // it stands off centre, so the leg on its plus side is plainly the longer one
  body.position.set(x, 0.1, 0);
  group.add(body);
  const dome = new MeshStandardMaterial({
    color: dead ? '#241f1e' : '#e8f5fb', transparent: true, opacity: dead ? 0.85 : 0.5, roughness: dead ? 0.6 : 0.08, emissive: '#d4e9ff', emissiveIntensity: 0, depthWrite: false,
  });
  add(body, turned([[0, 0.42], [0.09, 0.4], [0.15, 0.34], [0.175, 0.25], [0.18, 0.06]].reverse() as [number, number][]), dome);
  const rim = new CylinderGeometry(0.225, 0.225, 0.07, 32), at = rim.attributes.position!;
  for (let i = 0; i < at.count; i++) at.setX(i, Math.min(at.getX(i), 0.15)); // the flat edge
  rim.computeVertexNormals();
  add(body, rim, new MeshStandardMaterial({ color: dead ? '#3a3331' : '#d3e8f0', transparent: true, opacity: 0.92, roughness: 0.25 }), 0, 0.035, 0);
  const hot = new MeshStandardMaterial({ color: dead ? '#17120f' : '#c9ced0', emissive: '#eef6ff', emissiveIntensity: 0, roughness: 0.4, metalness: 0.3 });
  add(body, rod(0.08, 0.045, 0.1), hot, 0.03, 0.18, 0);
  add(body, rod(0.022, 0.022, 0.16), hot, -0.06, 0.12, 0);
  for (const m of body.children) m.castShadow = false; // it's a light, so nothing in it should shade the mat
  const halo = glowSprite();
  halo.material.color.set('#b9d9ff');
  halo.position.set(x, 0.36, 0);
  group.add(halo);
  add(group, tube(through([-REACH / 2, POST_TOP, 0], [-0.3, 0.17, 0], [x - 0.1, 0.12, 0]), 0.035, 14), steel);
  add(group, tube(through([REACH / 2, POST_TOP, 0], [0.42, 0.14, 0], [x + 0.1, 0.12, 0]), 0.035, 8), steel);
  return {
    group, path: straight(0.13),
    glow: power => {
      hot.emissiveIntensity = power * 8;
      dome.emissiveIntensity = power * 0.9;
      halo.material.opacity = Math.min(1, Math.sqrt(power) * 0.75);
      halo.scale.setScalar(1 + power * 1.1);
    },
  };
}

function wireModel({ length, bow, snapped }: WireShape): Model {
  const group = new Group(), end = length / 2, high = POST_TOP + 0.06 + length * 0.07;
  const path = through([-end, POST_TOP, 0], [-end * 0.75, high * 0.8, bow * 0.55], [-end * 0.3, high, bow], [end * 0.3, high, bow], [end * 0.75, high * 0.8, bow * 0.55], [end, POST_TOP, 0]);
  if (!snapped) {
    add(group, tube(path, 0.045, 48), redWire);
    return { group, path };
  }
  const piece = (from: number, to: number) => through(...[0, 0.25, 0.5, 0.75, 1].map(t => path.getPointAt(from + (to - from) * t).toArray() as [number, number, number]));
  const gap = 0.1 / length;
  for (const [from, to, cut, way] of [[0, 0.5 - gap, 0.5 - gap, 1], [0.5 + gap, 1, 0.5 + gap, -1]] as const) {
    add(group, tube(piece(from, to), 0.045), redWire);
    const p = path.getPointAt(cut), along = path.getTangentAt(cut).multiplyScalar(way * 0.09), stray = () => (random() - 0.5) * 0.1;
    for (let i = 0; i < 6; i++) add(group, tube(through([p.x, p.y, p.z], [p.x + along.x + stray(), p.y + along.y + Math.abs(stray()), p.z + along.z + stray()]), 0.008, 4), copper);
  }
  return { group, path };
}

export function postModel(): Group {
  const group = new Group();
  add(group, rod(0.12, 0.14, 0.05), charcoal(), 0, 0.01, 0);
  add(group, rod(0.065, 0.085, 0.12), brass, 0, 0.07, 0);
  add(group, ball(0.085), brass, 0, 0.14, 0);
  return group;
}

export function fuseModel(): { group: Group; popped(is: boolean): void } {
  const group = new Group(), flag = new Group(), whole = new Group();
  add(group, softBox(0.86, 0.1, 0.3, 0.03), charcoal(), 0, 0.05, 0);
  for (const s of [-1, 1]) add(group, rod(0.085, 0.085, 0.14), steel, s * 0.29, 0.18, 0).rotation.z = Math.PI / 2;
  add(group, rod(0.07, 0.07, 0.46), new MeshStandardMaterial({ color: '#e9f3ee', transparent: true, opacity: 0.4, roughness: 0.1 }), 0, 0.18, 0).rotation.z = Math.PI / 2;
  add(whole, rod(0.012, 0.012, 0.5), copper, 0, 0.18, 0).rotation.z = Math.PI / 2;
  add(flag, rod(0.015, 0.015, 0.5), steel, 0, 0.42, 0);
  add(flag, new BoxGeometry(0.3, 0.17, 0.02), enamel(), 0.16, 0.58, 0);
  group.add(whole, flag);
  const popped = (is: boolean) => { whole.visible = !is; flag.visible = is; };
  popped(false);
  return { group, popped };
}

const SEGMENTS: Record<string, string> = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g' };

export function meterModel(): { group: Group; show(text: string, unit: 'V' | 'mA' | 'ohm' | ''): void } {
  const group = new Group();
  add(group, softBox(1.2, 1.75, 0.3, 0.09, 0.18), mustard(), 0, 0.13, 0).rotation.x = -Math.PI / 2;
  add(group, rod(0.24, 0.26, 0.09, 32), charcoal(), 0, 0.32, 0.36);
  add(group, new BoxGeometry(0.045, 0.03, 0.2), cream(), -0.04, 0.375, 0.29).rotation.y = 0.4;
  const screen = canvasTexture(256, 112, () => {});
  const panel = add(group, new PlaneGeometry(0.98, 0.45), new MeshStandardMaterial({ map: screen, roughness: 0.35, emissive: '#fff', emissiveMap: screen, emissiveIntensity: 0.4 }), 0, 0.286, -0.46);
  panel.rotation.x = -Math.PI / 2;
  panel.castShadow = false;
  const show = (text: string, unit: 'V' | 'mA' | 'ohm' | '') => {
    const g = (screen.image as HTMLCanvasElement).getContext('2d')!;
    g.fillStyle = '#c5d3b0';
    g.fillRect(0, 0, 256, 112);
    g.fillStyle = '#1c2a22';
    screen.needsUpdate = true;
    if (/[a-z]/.test(text)) { // words, not digits
      const words = unit === 'ohm' ? `${text} \u03a9` : text;
      g.font = '700 56px sans-serif';
      g.font = `700 ${Math.floor(Math.min(56, (56 * 236) / g.measureText(words).width))}px sans-serif`;
      g.textAlign = 'center';
      g.fillText(words, 128, 76);
      g.textAlign = 'start';
      return;
    }
    const digits = text.replace('.', '').length, w = digits > 4 ? 28 : digits > 3 ? 34 : 44, h = 76, y = 18, t = 9, gap = digits > 4 ? 9 : digits > 3 ? 11 : 16;
    let x = Math.max(8, 198 - digits * (w + gap)); // right up against the V, however long the number is
    for (const ch of text) {
      if (ch === '.') { g.fillRect(x - 9, 84, 10, 10); x += 6; continue; }
      const at: Record<string, [number, number, number, number]> = {
        a: [x + 4, y, w - 8, t], g: [x + 4, y + h / 2 - t / 2, w - 8, t], d: [x + 4, y + h - t, w - 8, t],
        f: [x, y + 4, t, h / 2 - 6], b: [x + w - t, y + 4, t, h / 2 - 6], e: [x, y + h / 2 + 2, t, h / 2 - 6], c: [x + w - t, y + h / 2 + 2, t, h / 2 - 6],
      };
      for (const s of SEGMENTS[ch] ?? '') g.fillRect(...at[s]!);
      x += w + gap;
    }
    g.font = `700 ${unit === 'mA' ? 27 : 32}px sans-serif`;
    g.fillText({ V: 'V', mA: 'mA', ohm: '\u03a9', '': '' }[unit], 208, 92);
  };
  show('--', '');
  return { group, show };
}

/** One of the meter's probes. Its tip is at the origin; `tail` is where the lead joins. */
export function probeModel(paint: MeshStandardMaterial): { group: Group; tail: Object3D } {
  const group = new Group(), leaning = new Group(), tail = new Object3D();
  leaning.rotation.set(-0.5, 0, -0.6);
  add(leaning, new ConeGeometry(0.028, 0.26, 12), steel, 0, 0.13, 0).rotation.x = Math.PI;
  add(leaning, rod(0.1, 0.1, 0.05), paint, 0, 0.3, 0);
  add(leaning, rod(0.07, 0.05, 0.7), paint, 0, 0.62, 0);
  tail.position.y = 0.97;
  leaning.add(tail);
  group.add(leaning);
  return { group, tail };
}

export function matModel(width: number, depth: number): Group {
  const group = new Group();
  add(group, softBox(width + 0.5, depth + 0.5, 0.24, 0.08, 0.28), paint('#c98d52', { angle: 0, wobble: 0.08 }), 0, -0.16, 0).rotation.x = -Math.PI / 2;
  const cell = 64, map = canvasTexture(1024, Math.round((1024 * depth) / width), g => {
    const { width: w, height: h } = g.canvas;
    strokes(g, '#23706b', { count: 800, contrast: 0.022, wobble: 3 });
    g.strokeStyle = 'rgba(235,245,225,.17)';
    g.lineWidth = 2;
    g.beginPath();
    for (let x = cell / 2; x < w; x += cell) { g.moveTo(x, 16); g.lineTo(x, h - 16); }
    for (let y = cell / 4; y < h; y += cell) { g.moveTo(16, y); g.lineTo(w - 16, y); }
    g.stroke();
    g.strokeStyle = 'rgba(235,245,225,.4)';
    g.lineWidth = 4;
    g.strokeRect(16, 16, w - 32, h - 32);
  });
  const top = add(group, new PlaneGeometry(width, depth), new MeshStandardMaterial({ map, roughness: 0.9 }), 0, -0.035, 0);
  top.rotation.x = -Math.PI / 2;
  return group;
}
