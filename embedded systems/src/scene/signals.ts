// The radio room's parts: a radio, the sea and a recorder that draws it, and buoys. What they show comes from the world outside the chip.
import { CylinderGeometry, DoubleSide, Group, MeshStandardMaterial, PlaneGeometry, TorusGeometry, Vector3, type Object3D } from 'three';
import { add, ball, brass, canvasTexture, paint, rod, softBox, steel, strokes, turned } from '../../../src/scene/paint';
import { base, cream, ENDS, glowing, soundRings, type Device } from './models';

const tomato = () => paint('#d63f2b', { contrast: 0.04 }, 0.5), teal = () => paint('#1f6d6a', { contrast: 0.05 }), wood = () => paint('#93592e', { angle: 0, wobble: 0.1 }), dark = () => paint('#26363a', { contrast: 0.03 }), white = () => paint('#f4ead6', { contrast: 0.03 });
const sea = () => new MeshStandardMaterial({ color: '#3b8fa3', roughness: 0.2 });

function set(parent: Object3D, x: number, y: number, z: number): Group {
  const g = new Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

/** A wooden wireless. Its dial glows, and rings come out of it, while a ship is talking. */
export function wireless(): Device {
  const group = new Group(), dial = new MeshStandardMaterial({ color: '#ffe9b0', emissive: '#ffb45e', emissiveIntensity: 0.12, roughness: 0.4 });
  base(group, dark());
  const box = set(group, 0, 0.46, 0.14);
  box.rotation.x = -0.35; // tipped back, so its face can be seen
  add(box, softBox(0.92, 0.58, 0.34, 0.09), wood());
  const cloth = new MeshStandardMaterial({ roughness: 1, map: canvasTexture(128, 128, g => { strokes(g, '#d9b877', { count: 160, contrast: 0.05 }); g.fillStyle = 'rgba(70,40,15,.35)'; for (let i = 0; i < 16; i++) for (let k = 0; k < 16; k++) g.fillRect(i * 8 + 2, k * 8 + 2, 3, 3); }) });
  add(box, rod(0.21, 0.21, 0.02, 40), cloth, -0.18, 0, 0.175).rotation.x = Math.PI / 2;
  add(box, new TorusGeometry(0.215, 0.02, 8, 44), brass, -0.18, 0, 0.18);
  add(box, softBox(0.3, 0.13, 0.03, 0.02), dial, 0.24, 0.12, 0.175);
  add(box, softBox(0.012, 0.12, 0.012, 0.003), tomato(), 0.27, 0.12, 0.196);
  for (const x of [0.15, 0.33]) add(box, rod(0.055, 0.06, 0.05, 22), brass, x, -0.12, 0.19).rotation.x = Math.PI / 2;
  add(group, rod(0.01, 0.014, 0.62, 8), steel, 0.36, 0.96, 0).rotation.z = -0.18;
  add(group, ball(0.025, 10), tomato(), 0.42, 1.27, 0);
  const mouth = set(box, -0.18, 0, 0.18);
  mouth.rotation.x = Math.PI / 2;
  const rings = soundRings(mouth, 0.02, 0.62);
  let on = 0;
  return {
    group, ends: ENDS,
    show(_, time, __, world) {
      on += (+!!world?.onAir - on) * 0.25;
      dial.emissiveIntensity = 0.12 + on * 1.2;
      rings(on, time);
    },
  };
}

/** A tank of sea with a float in it. The arm it's on turns a sensor. */
export function swell(): Device {
  const group = new Group(), water = add(group, softBox(0.74, 1, 0.42, 0.02), sea(), -0.08, 0, 0.12), arm = set(group, 0.38, 0.66, 0.12), HIGH = 0.52;
  base(group, cream());
  add(group, softBox(0.8, HIGH, 0.48, 0.03), new MeshStandardMaterial({ color: '#cfe9e8', transparent: true, opacity: 0.24, roughness: 0.05, depthWrite: false }), -0.08, 0.2 + HIGH / 2, 0.12).castShadow = false;
  add(group, softBox(0.09, 0.52, 0.12, 0.02), dark(), 0.42, 0.42, 0.12);
  add(group, rod(0.06, 0.06, 0.16, 22), brass, 0.38, 0.66, 0.12).rotation.x = Math.PI / 2;
  add(arm, rod(0.014, 0.014, 0.5, 8), steel, -0.24, 0, 0).rotation.z = Math.PI / 2;
  add(arm, ball(0.1, 22), tomato(), -0.48, 0, 0);
  add(arm, new TorusGeometry(0.1, 0.014, 8, 28), white(), -0.48, 0, 0).rotation.x = Math.PI / 2;
  return {
    group, ends: ENDS,
    show(_, __, ___, { place = 0.5 } = {}) {
      const level = 0.12 + place * 0.3;
      water.scale.y = level;
      water.position.y = 0.2 + level / 2;
      arm.rotation.z = Math.asin(Math.max(-0.9, Math.min(0.9, (0.66 - 0.2 - level) / 0.48))); // the ball sits on the water
    },
  };
}

const DOTS = 640, HIGH = 200, WIDE = 512;
/** A recorder with a long sheet of paper, and a pen that draws a line on it. */
export function recorder(): Device {
  const group = new Group(), map = canvasTexture(WIDE, HIGH, blank), paper = new MeshStandardMaterial({ map, roughness: 0.9, side: DoubleSide }), sheet = set(group, 0, 0.6, 0.14), pen = set(sheet, 0.47, 0, 0.03);
  let drawn = -1;
  function blank(g: CanvasRenderingContext2D) {
    g.fillStyle = '#fffdf4';
    g.fillRect(0, 0, WIDE, HIGH);
    g.strokeStyle = 'rgba(29,106,104,.22)';
    g.lineWidth = 1.5;
    for (let x = 0; x <= WIDE; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, HIGH); g.stroke(); }
    for (let y = 8; y < HIGH; y += 46) { g.beginPath(); g.moveTo(0, y); g.lineTo(WIDE, y); g.stroke(); }
  }
  base(group, dark());
  sheet.rotation.x = -0.72;
  add(sheet, new PlaneGeometry(0.94, 0.42), paper, 0, 0, 0.012);
  add(sheet, softBox(1, 0.5, 0.05, 0.02), wood(), 0, 0, -0.022);
  for (const x of [-0.5, 0.5]) add(sheet, rod(0.055, 0.055, 0.54, 22), brass, x, 0, 0.01);
  add(group, softBox(0.4, 0.26, 0.2, 0.03), teal(), 0, 0.32, 0.1);
  add(pen, softBox(0.05, 0.02, 0.02, 0.005), tomato(), -0.02, 0, 0);
  add(pen, ball(0.018, 10), tomato(), -0.045, 0, -0.004);
  return {
    group, ends: ENDS,
    show(_, __, ___, world) {
      const chart = world?.chart, total = chart?.total ?? 0;
      if (total === drawn) return;
      drawn = total;
      const g = (map.image as HTMLCanvasElement).getContext('2d')!, dots = chart?.drawn ?? [], y = (v: number) => HIGH - 8 - (v / 255) * (HIGH - 16);
      blank(g);
      g.strokeStyle = '#c93826';
      g.lineWidth = 4;
      g.lineJoin = 'round';
      g.beginPath();
      dots.forEach((v, i) => { const x = WIDE - ((dots.length - i) / DOTS) * WIDE; if (i) g.lineTo(x, y(v)); else g.moveTo(x, y(v)); });
      g.stroke();
      map.needsUpdate = true;
      pen.position.y = ((dots.at(-1) ?? 128) / 255 - 0.5) * 0.4;
    },
  };
}

/** A buoy on its own patch of sea. With two pins it's a whole other buoy, with a chip and a lamp of its own. */
export function buoy(pins: number): Device {
  const group = new Group(), ends = pins > 1 ? [new Vector3(0.24, 0.1, -0.42), new Vector3(0, 0.1, -0.42), new Vector3(-0.24, 0.1, -0.42)] : ENDS, body = set(group, 0, 0.24, 0.12);
  base(group, dark(), ends);
  add(group, rod(0.42, 0.44, 0.05, 48), sea(), 0, 0.22, 0.12);
  add(body, turned([[0, -0.06], [0.24, -0.05], [0.27, 0.03], [0.25, 0.1], [0.12, 0.17], [0, 0.18]], 32), tomato());
  add(body, new CylinderGeometry(0.262, 0.268, 0.035, 36, 1, true), white(), 0, 0.045, 0);
  for (let i = 0; i < 4; i++) { const a = (i + 0.5) * (Math.PI / 2), leg = add(body, rod(0.012, 0.012, 0.42, 6), steel, Math.cos(a) * 0.08, 0.36, Math.sin(a) * 0.08); leg.rotation.set(-Math.sin(a) * 0.16, 0, Math.cos(a) * 0.16); }
  add(body, rod(0.09, 0.1, 0.04, 24), brass, 0, 0.58, 0);
  const lamp = glowing(body, turned([[0.07, 0], [0.085, 0.06], [0.07, 0.13], [0, 0.16]], 20), 0, 0.6, 0, 1.5);
  add(body, rod(0.007, 0.01, 0.34, 6), steel, 0.08, 0.76, 0);
  add(body, ball(0.018, 8), tomato(), 0.08, 0.94, 0);
  return {
    group, ends,
    show(_, time, __, { place, other } = {}) {
      const waves = pins > 1 ? 0.13 : place ?? 0.13; // metres, out of ten
      body.position.y = 0.24 + Math.sin(time * 1.9) * (0.008 + waves * 0.09);
      body.rotation.set(Math.sin(time * 1.4) * (0.02 + waves * 0.2), 0, Math.cos(time * 1.7) * (0.02 + waves * 0.2));
      lamp(pins > 1 ? other?.level(15) ?? 0 : 0);
    },
  };
}
