// The chip's board, and one model for each kind of part that can be wired to it.
import { BoxGeometry, CircleGeometry, Color, Group, MeshStandardMaterial, PlaneGeometry, TorusGeometry, Vector3, type Mesh, type Object3D } from 'three';
import { glowSprite } from '../../../src/scene/models';
import { add, ball, brass, canvasTexture, darkWire, paint, redWire, rod, softBox, steel, strokes, turned } from '../../../src/scene/paint';
import type { Chip } from '../chip/chip';
import type { Part } from '../game/game';
import { handOf } from '../machines/shared';

const cream = () => paint('#f0dcb4', { contrast: 0.03 }), enamel = () => paint('#d63f2b', { contrast: 0.03 }, 0.36), charcoal = () => paint('#26363a', { contrast: 0.03 });

// ---- the board, lying on its side with its plug to the left

const LONG = 4, WIDE = 1.64, PITCH = (LONG * 48.26) / 51 / 19; // 20 legs along each edge, spaced as on the real one
const FRONT = 'GP0 GP1 GND GP2 GP3 GP4 GP5 GND GP6 GP7 GP8 GP9 GND GP10 GP11 GP12 GP13 GND GP14 GP15'.split(' ');
const BACK = 'VBUS VSYS GND 3V3EN 3V3 VREF GP28 GND GP27 GP26 RUN GP22 GND GP21 GP20 GP19 GP18 GND GP17 GP16'.split(' ');
const across = (i: number) => (i - 9.5) * PITCH;

/** Where a leg on the front edge is, from the middle of the board. `nth` picks between the grounds, counting from the right. */
export function leg(name: string, nth = 0): Vector3 {
  const at = FRONT.map((n, i) => ({ n, i })).filter(l => l.n === name).reverse()[nth];
  if (!at) throw new Error(`There's no ${name} on the front edge`);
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
  show(power: number[], time: number, chip?: Chip): void;
}

const WIDE_PART = 1.84;
export const widthOf = (kind: Part['kind']) => (kind === 'board' || kind === 'signal' ? WIDE_PART : 1.05);

const ENDS: Device['ends'] = [new Vector3(0.3, 0.1, -0.42), new Vector3(-0.3, 0.1, -0.42)];
function base(group: Group, material = charcoal(), ends = ENDS, wide = 1.05) {
  add(group, softBox(wide, 0.95, 0.2, 0.05, 0.14), material, 0, 0.1, 0).rotation.x = -Math.PI / 2;
  const thin = ends.length > 2 ? 0.7 : 1;
  for (const { x, z } of ends) { add(group, rod(0.06 * thin, 0.075 * thin, 0.12), brass, x, 0.22, z + 0.06); add(group, ball(0.06 * thin, 12), brass, x, 0.29, z + 0.06); }
}

export function deviceFor({ kind, pins }: Pick<Part, 'kind' | 'pins'>): Device {
  switch (kind) {
    case 'lamp': return lamp();
    case 'bell': return bell();
    case 'horn': return horn();
    case 'button': return pushButton();
    case 'board': return lampRow(['8', '4', '2', '1'].map(name => ({ name, glass: '#4b5957' })));
    case 'signal': return lampRow([{ name: 'red', glow: '#ff4326', glass: '#7d2f25' }, { name: 'white', glow: '#ffedc9', glass: '#8b918a' }, { name: 'green', glow: '#2fd07a', glass: '#235c42' }]);
    case 'clock': return dial(pins[0]!);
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

/** A clock with two hands: its own, which each pulse moves on by a second, and a thin red one for the true time. */
function dial(pin: number): Device {
  const group = new Group(), face = new Group(), R = 0.46;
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
    g.font = '700 58px sans-serif';
    for (let s = 0; s < 60; s++) {
      const a = (s / 60) * Math.PI * 2, long = s % 10 === 0 ? 34 : s % 5 === 0 ? 24 : 12;
      g.lineWidth = s % 5 ? 4 : 9;
      g.beginPath(); g.moveTo(Math.sin(a) * 240, -Math.cos(a) * 240); g.lineTo(Math.sin(a) * (240 - long), -Math.cos(a) * (240 - long)); g.stroke();
      if (s % 10 === 0) g.fillText(String(s || 60), Math.sin(a) * 168, -Math.cos(a) * 168);
    }
  });
  add(face, new CircleGeometry(R, 56), new MeshStandardMaterial({ map, roughness: 0.7 }), 0, 0.103, 0).rotation.x = -Math.PI / 2;
  add(face, new TorusGeometry(R + 0.01, 0.03, 8, 56), brass, 0, 0.105, 0).rotation.x = Math.PI / 2;
  const hand = new Group(), right = new Group();
  add(hand, softBox(0.06, 0.02, 0.4, 0.008), darkWire, 0, 0.13, -0.14);
  add(right, softBox(0.03, 0.014, 0.46, 0.005), redWire, 0, 0.155, -0.16);
  add(face, rod(0.045, 0.045, 0.08, 20), brass, 0, 0.14, 0);
  face.add(hand, right);
  group.add(face);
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
