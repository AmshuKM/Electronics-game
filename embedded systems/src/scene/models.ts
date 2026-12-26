// The chip's board, and one model for each kind of part that can be wired to it.
import { BoxGeometry, CircleGeometry, Color, DoubleSide, Group, MeshStandardMaterial, PlaneGeometry, SphereGeometry, TorusGeometry, Vector3, type Mesh, type Object3D } from 'three';
import { glowSprite } from '../../../src/scene/models';
import { add, ball, brass, canvasTexture, darkWire, paint, redWire, rod, softBox, steel, strokes, turned } from '../../../src/scene/paint';
import type { Chip } from '../chip/chip';
import type { World } from '../chip/world';
import type { Part } from '../game/game';
import { handOf } from '../machines/shared';
import { crane, gauge as oilGauge, hoist, lens, limitSwitch, motor, pump, winch } from './engines';
import { eye, remote } from './keepers';
import { buoy, recorder, swell, wireless } from './signals';
import { battery, channel, daylight, screen } from './watches';

export const cream = () => paint('#f0dcb4', { contrast: 0.03 }), enamel = () => paint('#d63f2b', { contrast: 0.03 }, 0.36), charcoal = () => paint('#26363a', { contrast: 0.03 });

// ---- the board, lying on its side with its plug to the left

const LONG = 4, WIDE = 1.64, PITCH = (LONG * 48.26) / 51 / 19; // 20 legs along each edge, spaced as on the real one
const FRONT = 'GP0 GP1 GND GP2 GP3 GP4 GP5 GND GP6 GP7 GP8 GP9 GND GP10 GP11 GP12 GP13 GND GP14 GP15'.split(' ');
const BACK = 'VBUS VSYS GND 3V3EN 3V3 VREF GP28 GND GP27 GP26 RUN GP22 GND GP21 GP20 GP19 GP18 GND GP17 GP16'.split(' ');
const across = (i: number) => (i - 9.5) * PITCH;

/** Where a leg is, from the middle of the board. `nth` picks between the grounds on the front edge, counting from the right. */
export function leg(name: string, nth = 0): Vector3 {
  if (!FRONT.includes(name) && BACK.includes(name)) return new Vector3(across(BACK.indexOf(name)), 0.17, 0.1 - WIDE / 2);
  const at = FRONT.map((n, i) => ({ n, i })).filter(l => l.n === name).reverse()[nth];
  if (!at) throw new Error(`There's no ${name} on the board`);
  return new Vector3(across(at.i), 0.17, WIDE / 2 - 0.1);
}

export function boardModel(): Group {
  const group = new Group(), scale = 320;
  add(group, softBox(LONG, WIDE, 0.1, 0.03, 0.09), paint('#1c6b45', { contrast: 0.03 }), 0, 0.1, 0).rotation.x = -Math.PI / 2;
  const top = canvasTexture(LONG * scale, WIDE * scale, g => {
    strokes(g, '#217a4f', { count: 500, contrast: 0.025, wobble: 3 });
    const { width: w, height: h } = g.canvas, x = (i: number) => w / 2 + across(i) * scale;
    g.textAlign = 'center';
    for (const [names, y, words] of [[BACK, 0.1, 0.3], [FRONT, WIDE - 0.1, WIDE - 0.24]] as const) {
      names.forEach((name, i) => {
        g.fillStyle = '#e8c15a';
        g.beginPath(); g.arc(x(i), y * scale, 17, 0, 7); g.fill();
        g.fillStyle = '#173b2a';
        g.beginPath(); g.arc(x(i), y * scale, 8, 0, 7); g.fill();
        g.fillStyle = '#f2f5e6';
        g.font = `700 ${name === 'GND' ? 17 : 19}px sans-serif`;
        g.fillText(name, x(i), words * scale);
      });
    }
    g.strokeStyle = 'rgba(150,220,170,.35)'; // copper under the paint
    g.lineWidth = 4;
    for (let i = 0; i < 20; i += 2) { g.beginPath(); g.moveTo(x(i), h - 100); g.lineTo(x(i), h - 125 - (i % 6) * 9); g.lineTo(w / 2 + (i - 9.5) * 22, h / 2 + 70); g.stroke(); }
  });
  const face = add(group, new PlaneGeometry(LONG - 0.06, WIDE - 0.06), new MeshStandardMaterial({ map: top, roughness: 0.55 }), 0, 0.152, 0);
  face.rotation.x = -Math.PI / 2;
  add(group, softBox(0.62, 0.1, 0.62, 0.02), paint('#1b2224', { contrast: 0.02 }, 0.45), 0.2, 0.2, 0);
  add(group, rod(0.03, 0.03, 0.01, 12), cream(), -0.02, 0.256, -0.2);
  add(group, softBox(0.52, 0.2, 0.56, 0.04), steel, -LONG / 2 + 0.14, 0.24, 0);
  add(group, softBox(0.3, 0.1, 0.24, 0.02), steel, -0.95, 0.2, 0.1);
  add(group, rod(0.07, 0.07, 0.05, 16), cream(), -0.95, 0.27, 0.1);
  for (const [px, pz] of [[0.95, -0.12], [1.2, 0.14], [-0.4, 0.2], [0.75, 0.24]] as const) add(group, new BoxGeometry(0.14, 0.06, 0.09), paint('#8d7a5c'), px, 0.18, pz);
  return group;
}

// ---- the parts

export interface Device {
  group: Group;
  /** Where its wires go, from its own middle: one for each of its pins, in order, then the one to ground. */
  ends: Vector3[];
  /** For each pin, 0 is off and 1 is on. A lamp can be anywhere between. */
  show(power: number[], time: number, chip?: Chip, world?: World): void;
}

export const WIDE_PART = 1.84;
export const widthOf = (kind: Part['kind']) => (kind === 'board' || kind === 'signal' || kind === 'winch' ? WIDE_PART : 1.05);

export const ENDS: Device['ends'] = [new Vector3(0.3, 0.1, -0.42), new Vector3(-0.3, 0.1, -0.42)];
export function base(group: Group, material = charcoal(), ends = ENDS, wide = 1.05) {
  add(group, softBox(wide, 0.95, 0.2, 0.05, 0.14), material, 0, 0.1, 0).rotation.x = -Math.PI / 2;
  const thin = ends.length > 2 ? 0.7 : 1;
  for (const { x, z } of ends) { add(group, rod(0.06 * thin, 0.075 * thin, 0.12), brass, x, 0.22, z + 0.06); add(group, ball(0.06 * thin, 12), brass, x, 0.29, z + 0.06); }
}

/** Whether a part is a lamp, which must never be shown flashing too fast. */
export const isLamp = (kind: Part['kind']) => ['lamp', 'board', 'signal', 'buoy'].includes(kind);

export function deviceFor({ kind, pins, scale }: Part): Device {
  switch (kind) {
    case 'lamp': return lamp();
    case 'bell': return bell();
    case 'horn': return horn();
    case 'button': return pushButton();
    case 'board': return lampRow(['8', '4', '2', '1'].map(name => ({ name, glass: '#4b5957' })));
    case 'signal': return lampRow([{ name: 'red', glow: '#ff4326', glass: '#7d2f25' }, { name: 'white', glow: '#ffedc9', glass: '#8b918a' }, { name: 'green', glow: '#2fd07a', glass: '#235c42' }]);
    case 'clock': return dial(pins[0]!);
    case 'needle': return gauge(scale!);
    case 'printer': return printer();
    case 'bucket': return bucket();
    case 'probe': return probe();
    case 'vane': return vane();
    case 'winch': return winch();
    case 'switch': return limitSwitch();
    case 'motor': return motor();
    case 'lens': return lens();
    case 'gauge': return oilGauge();
    case 'pump': return pump();
    case 'crane': return crane();
    case 'hoist': return hoist();
    case 'radio': return wireless();
    case 'swell': return swell();
    case 'recorder': return recorder();
    case 'buoy': return buoy(pins.length);
    case 'screen': return screen();
    case 'channel': return channel();
    case 'daylight': return daylight();
    case 'battery': return battery();
    case 'heat': return probe();
    case 'remote': return remote();
    case 'eye': return eye();
  }
}

/** A lamp's glass, lit from inside, with a halo round it. */
export function glowing(parent: Object3D, glass: Mesh['geometry'], x: number, y: number, z: number, size: number, colour = '#ffb24d', tint = '#fff1d0') {
  const material = new MeshStandardMaterial({ color: new Color(tint), emissive: colour, emissiveIntensity: 0, roughness: 0.2, transparent: true, opacity: 0.86 }), halo = glowSprite();
  add(parent, glass, material, x, y, z).castShadow = false;
  if (colour !== '#ffb24d') halo.material.color.set(colour);
  halo.position.set(x, y + 0.05, z);
  parent.add(halo);
  return (power: number) => {
    material.emissiveIntensity = power * 1.9;
    halo.material.opacity = Math.min(1, power * 0.8);
    halo.scale.setScalar(size * (0.5 + power * 0.5));
  };
}

function lamp(): Device {
  const group = new Group();
  base(group, cream());
  add(group, rod(0.24, 0.29, 0.14, 32), brass, 0, 0.26, 0.06);
  const show = glowing(group, turned([[0.2, 0], [0.22, 0.16], [0.19, 0.31], [0.11, 0.42], [0, 0.46]]), 0, 0.33, 0.06, 2.6);
  return { group, ends: ENDS, show: ([power]) => show(power!) };
}

/** A row of small lamps with their names underneath. The wires come in the other way round, so that they never cross. */
function lampRow(lamps: { name: string; glow?: string; glass?: string }[]): Device {
  const group = new Group(), n = lamps.length, x = (i: number) => (i - (n - 1) / 2) * (1.6 / n), ends = [...lamps.map((_, i) => new Vector3((n / 2 - i) * 0.17, 0.1, -0.42)), new Vector3((-n / 2) * 0.17, 0.1, -0.42)];
  base(group, cream(), ends, WIDE_PART);
  const words = canvasTexture(512, 80, g => {
    g.fillStyle = '#26363a';
    g.fillRect(0, 0, 512, 80);
    g.fillStyle = '#ffe9b0';
    g.textAlign = 'center';
    g.font = `700 ${n > 3 ? 62 : 50}px sans-serif`;
    lamps.forEach(({ name }, i) => g.fillText(name, 256 + x(i) * (512 / 1.7), n > 3 ? 62 : 56));
  });
  add(group, new PlaneGeometry(1.7, 0.27), new MeshStandardMaterial({ map: words, roughness: 0.8 }), 0, 0.203, 0.3).rotation.x = -Math.PI / 2;
  const show = lamps.map(({ glow, glass }, i) => {
    add(group, rod(0.15, 0.17, 0.08, 28), brass, x(i), 0.24, -0.06);
    return glowing(group, turned([[0.13, 0], [0.145, 0.1], [0.12, 0.21], [0.07, 0.28], [0, 0.3]], 24), x(i), 0.28, -0.06, 0.85, glow, glass); // dark glass and a small halo, so a lit lamp stands out from the one beside it
  });
  return { group, ends, show: power => show.forEach((s, i) => s(power[i]!)) };
}

const R = 0.46; // a round face
/** A round face in a wooden case, tipped up a little to be read. Returns the face, for its hands to go on. */
function roundFace(group: Group, draw: (g: CanvasRenderingContext2D) => void): Group {
  const face = new Group();
  base(group);
  face.position.set(0, 0.34, 0.1);
  face.rotation.x = 0.28;
  add(face, rod(R + 0.04, R + 0.07, 0.2, 56), paint('#93592e', { angle: 0, wobble: 0.1 }));
  const map = canvasTexture(512, 512, g => {
    strokes(g, '#f7ecd2', { count: 260, contrast: 0.02 });
    g.translate(256, 256);
    g.fillStyle = g.strokeStyle = '#1c3038';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    draw(g);
  });
  add(face, new CircleGeometry(R, 56), new MeshStandardMaterial({ map, roughness: 0.7 }), 0, 0.103, 0).rotation.x = -Math.PI / 2;
  add(face, new TorusGeometry(R + 0.01, 0.03, 8, 56), brass, 0, 0.105, 0).rotation.x = Math.PI / 2;
  add(face, rod(0.045, 0.045, 0.08, 20), brass, 0, 0.14, 0);
  group.add(face);
  return face;
}
/** A mark near the edge of a face, `a` round from the top. */
function tickMark(g: CanvasRenderingContext2D, a: number, long: number, thick: number) {
  g.lineWidth = thick;
  g.beginPath(); g.moveTo(Math.sin(a) * 240, -Math.cos(a) * 240); g.lineTo(Math.sin(a) * (240 - long), -Math.cos(a) * (240 - long)); g.stroke();
}

/** A clock with two hands: its own, which each pulse moves on by a second, and a thin red one for the true time. */
function dial(pin: number): Device {
  const group = new Group(), face = roundFace(group, g => {
    g.font = '700 58px sans-serif';
    for (let s = 0; s < 60; s++) {
      const a = (s / 60) * Math.PI * 2;
      tickMark(g, a, s % 10 === 0 ? 34 : s % 5 === 0 ? 24 : 12, s % 5 ? 4 : 9);
      if (s % 10 === 0) g.fillText(String(s || 60), Math.sin(a) * 168, -Math.cos(a) * 168);
    }
  }), hand = new Group(), right = new Group();
  add(hand, softBox(0.06, 0.02, 0.4, 0.008), darkWire, 0, 0.13, -0.14);
  add(right, softBox(0.03, 0.014, 0.46, 0.005), redWire, 0, 0.155, -0.16);
  face.add(hand, right);
  const turn = (seconds: number) => -((seconds % 60) / 60) * Math.PI * 2;
  return {
    group, ends: ENDS,
    show(_, __, chip) {
      const at = chip ? handOf(chip, pin) : { hand: 0, right: 0 };
      hand.rotation.y = turn(at.hand);
      right.rotation.y = turn(at.right);
    },
  };
}

const SWEEP = Math.PI * 1.36; // from nothing to hard over
/** A dial whose needle goes further round the more its pin is on. */
function gauge({ full, unit }: NonNullable<Part['scale']>): Device {
  const group = new Group(), at = (part: number) => (part - 0.5) * SWEEP, face = roundFace(group, g => {
    g.font = '700 54px sans-serif';
    for (let n = 0; n <= full; n += full / 40) {
      const tens = Math.abs(n / 10 - Math.round(n / 10)) < 0.01;
      tickMark(g, at(n / full), tens ? 34 : 15, tens ? 9 : 4);
      if (tens) g.fillText(String(Math.round(n)), Math.sin(at(n / full)) * 166, -Math.cos(at(n / full)) * 166);
    }
    g.font = '700 46px sans-serif';
    g.fillText(unit, 0, 168);
  }), needle = new Group();
  add(needle, softBox(0.036, 0.018, 0.5, 0.006), redWire, 0, 0.14, -0.15);
  face.add(needle);
  return { group, ends: ENDS, show: ([power]) => { needle.rotation.y = -at(power!); } };
}

const LINES = 6, LETTERS = 24; // that fit on the paper in view
/** A little printer. Its paper shows the last few lines it printed. */
function printer(): Device {
  const group = new Group(), map = canvasTexture(512, 384, blank), paper = new MeshStandardMaterial({ map, roughness: 0.9 });
  let shown = '';
  base(group);
  add(group, softBox(0.94, 0.3, 0.42, 0.05), paint('#e8d3a4', { contrast: 0.03 }), 0, 0.33, 0.2);
  add(group, softBox(0.84, 0.05, 0.08, 0.02), charcoal(), 0, 0.485, 0.06);
  add(group, ball(0.035, 14), new MeshStandardMaterial({ color: '#2fd07a', emissive: '#2fd07a', emissiveIntensity: 0.6 }), 0.36, 0.47, 0.3);
  add(group, rod(0.06, 0.06, 0.1, 18), brass, 0.51, 0.36, 0.2).rotation.z = Math.PI / 2;
  add(group, new PlaneGeometry(0.8, 0.6), paper, 0, 0.7, -0.1).rotation.x = -0.72;
  function blank(g: CanvasRenderingContext2D) {
    g.fillStyle = '#fffdf4';
    g.fillRect(0, 0, 512, 384);
    g.fillStyle = 'rgba(29,106,104,.09)';
    for (let i = 0; i < LINES; i += 2) g.fillRect(0, i * 64, 512, 64);
  }
  return {
    group, ends: ENDS,
    show(_, __, chip, world) {
      const text = chip ? world?.printer?.text(chip.now) ?? '' : '';
      if (text === shown) return;
      shown = text;
      const g = (map.image as HTMLCanvasElement).getContext('2d')!, lines = text.split('\n').flatMap(l => l.match(new RegExp(`.{1,${LETTERS}}`, 'gu')) ?? ['']).slice(-LINES);
      blank(g);
      g.fillStyle = '#17302f';
      g.font = '700 36px monospace';
      lines.forEach((line, i) => g.fillText(line, 14, (LINES - lines.length + i) * 64 + 45));
      map.needsUpdate = true;
    },
  };
}

/** A rain gauge: a little see-saw that fills on one side until it tips. */
function bucket(): Device {
  const group = new Group(), saw = new Group(), water = new MeshStandardMaterial({ color: '#4aa3b8', roughness: 0.15 });
  base(group, cream());
  for (const s of [-1, 1]) add(group, softBox(0.07, 0.34, 0.07, 0.02), charcoal(), 0, 0.36, 0.08 + s * 0.24);
  add(group, rod(0.025, 0.025, 0.56, 12), brass, 0, 0.5, 0.08).rotation.x = Math.PI / 2;
  saw.position.set(0, 0.5, 0.08);
  for (const s of [-1, 1]) {
    add(saw, softBox(0.42, 0.04, 0.38, 0.015), steel, s * 0.2, 0.02, 0).rotation.z = s * 0.2;
    add(saw, softBox(0.05, 0.13, 0.38, 0.015), steel, s * 0.4, 0.11, 0);
    add(saw, softBox(0.3, 0.02, 0.32, 0.008), water, s * 0.23, 0.075, 0);
  }
  add(saw, softBox(0.04, 0.24, 0.38, 0.015), steel, 0, 0.12, 0);
  group.add(saw);
  return { group, ends: ENDS, show: ([power]) => { saw.rotation.z = 0.24 - power! * 0.48; } };
}

/** A temperature sensor on its three legs. It reddens as it warms up. */
function probe(): Device {
  const group = new Group(), skin = new MeshStandardMaterial({ color: '#2a3134', roughness: 0.45, emissive: '#ff5a2a', emissiveIntensity: 0 });
  base(group, cream());
  add(group, rod(0.3, 0.34, 0.08, 36), brass, 0, 0.23, 0.08);
  for (const x of [-0.1, 0, 0.1]) add(group, rod(0.018, 0.018, 0.16, 8), steel, x, 0.33, 0.08);
  add(group, rod(0.2, 0.2, 0.3, 32), skin, 0, 0.55, 0.08);
  const name = canvasTexture(256, 96, g => { g.fillStyle = '#2a3134'; g.fillRect(0, 0, 256, 96); g.fillStyle = '#dfe6e2'; g.textAlign = 'center'; g.font = '700 62px sans-serif'; g.fillText('TMP36', 128, 70); });
  add(group, new PlaneGeometry(0.34, 0.13), new MeshStandardMaterial({ map: name, roughness: 0.6 }), 0, 0.702, 0.08).rotation.x = -Math.PI / 2;
  return { group, ends: ENDS, show: (_, __, ___, world) => { skin.emissiveIntensity = Math.min(1, Math.max(0, ((world?.degrees ?? 18) - 18.4) / 14)); } };
}

/** Three cups on a post, which go round with the wind. */
function vane(): Device {
  const group = new Group(), hub = new Group(), cup = paint('#d63f2b', { contrast: 0.03 }, 0.5).clone(), ends = [new Vector3(-0.18, 0.1, -0.42), new Vector3(0, 0.1, -0.42), new Vector3(0.18, 0.1, -0.42)];
  cup.side = DoubleSide;
  base(group, charcoal(), ends);
  add(group, rod(0.1, 0.16, 0.14, 28), steel, 0, 0.27, 0.08);
  add(group, rod(0.035, 0.05, 0.4, 14), steel, 0, 0.5, 0.08);
  hub.position.set(0, 0.72, 0.08);
  add(hub, ball(0.07, 16), brass);
  for (let i = 0; i < 3; i++) {
    const arm = new Group();
    arm.rotation.y = (i / 3) * Math.PI * 2;
    add(arm, rod(0.016, 0.016, 0.36, 8), steel, 0.18, 0, 0).rotation.z = Math.PI / 2;
    add(arm, new SphereGeometry(0.13, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), cup, 0.4, 0, 0).rotation.x = Math.PI / 2;
    hub.add(arm);
  }
  group.add(hub);
  let was = 0;
  return {
    group, ends,
    show(_, time, __, world) {
      const passed = Math.min(0.1, Math.max(0, time - was));
      was = time;
      hub.rotation.y += passed * (world?.knots ?? 0) * 0.32;
    },
  };
}

function bell(): Device {
  const group = new Group(), dome = new Group(), hammer = new Group();
  base(group);
  add(group, rod(0.045, 0.045, 0.3), steel, 0, 0.33, 0.1);
  dome.position.set(0, 0.66, 0.1);
  add(dome, turned([[0.4, -0.24], [0.41, -0.21], [0.34, -0.12], [0.27, 0], [0.12, 0.1], [0, 0.12]]), brass);
  add(dome, ball(0.055, 14), steel, 0, 0.14, 0);
  hammer.position.set(-0.46, 0.22, 0.1);
  add(hammer, rod(0.022, 0.022, 0.3), steel, 0, 0.15, 0);
  add(hammer, ball(0.07, 14), enamel(), 0, 0.31, 0);
  group.add(dome, hammer);
  return {
    group, ends: ENDS,
    show([power], time) {
      dome.rotation.z = power! * Math.sin(time * 46) * 0.05;
      hammer.rotation.z = power! * (-0.14 + Math.sin(time * 46) * 0.14);
    },
  };
}

function horn(): Device {
  const group = new Group(), trumpet = new Group();
  base(group);
  add(group, rod(0.09, 0.12, 0.26), charcoal(), -0.12, 0.32, 0.08);
  trumpet.position.set(-0.12, 0.5, 0.08);
  trumpet.rotation.set(0.5, 0.35, -1.25);
  add(trumpet, turned([[0, -0.3], [0.1, -0.3], [0.1, -0.12], [0.07, -0.1], [0.075, 0.2], [0.13, 0.46], [0.3, 0.66], [0.32, 0.68], [0.29, 0.67], [0.11, 0.44], [0, 0.3]]), enamel());
  add(trumpet, new TorusGeometry(0.31, 0.025, 8, 36), brass, 0, 0.675, 0).rotation.x = Math.PI / 2;
  group.add(trumpet);
  const rings = soundRings(trumpet, 0.72);
  return { group, ends: ENDS, show: ([power], time) => { trumpet.scale.setScalar(1 + power! * 0.04); rings(power!, time); } };
}

/** Rings that spread from a horn while it's sounding. With no `time` passing, they just stand there. */
export function soundRings(parent: Object3D, from: number, size = 1) {
  const rings = [0, 1, 2].map(i => {
    const material = new MeshStandardMaterial({ color: '#fff6da', emissive: '#ffe9b0', emissiveIntensity: 0.8, transparent: true, opacity: 0, depthWrite: false });
    const ring = add(parent, new TorusGeometry(0.3, 0.018, 6, 40), material);
    ring.rotation.x = Math.PI / 2;
    ring.castShadow = false;
    return { ring, material, i };
  });
  return (power: number, time: number) => {
    for (const { ring, material, i } of rings) {
      const out = (time * 1.6 + i / 3 + 0.15) % 1;
      ring.position.y = from + out * 0.6 * size;
      ring.scale.setScalar((1 + out * 0.9) * size);
      material.opacity = power * (1 - out) * 0.75;
      ring.visible = power > 0.02;
    }
  };
}

function pushButton(): Device {
  const group = new Group(), cap = new Group();
  base(group, cream());
  add(group, rod(0.31, 0.33, 0.1, 36), steel, 0, 0.24, 0.08);
  cap.position.set(0, 0.36, 0.08);
  add(cap, turned([[0, -0.12], [0.25, -0.12], [0.24, 0.05], [0.18, 0.11], [0, 0.12]]), enamel());
  group.add(cap);
  return { group, ends: ENDS, show: ([power]) => { cap.position.y = 0.36 - power! * 0.11; } };
}
