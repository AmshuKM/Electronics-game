// The watch room's parts: a screen, the sea on both sides of the rocks, the daylight, and a battery with a meter. What they show comes from the world outside the chip.
import { Color, Group, MeshStandardMaterial, PlaneGeometry, Vector3, type Object3D } from 'three';
import { add, ball, brass, canvasTexture, paint, redWire, rod, softBox, steel, turned } from '../../../src/scene/paint';
import { FULL } from '../machines/watch';
import { base, cream, ENDS, type Device } from './models';

const tomato = () => paint('#d63f2b', { contrast: 0.04 }, 0.5), teal = () => paint('#1f6d6a', { contrast: 0.05 }), dark = () => paint('#26363a', { contrast: 0.03 }), white = () => paint('#f4ead6', { contrast: 0.03 });

function set(parent: Object3D, x: number, y: number, z: number): Group {
  const g = new Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

const ROWS = 9;
/** What a screen shows of a text that begins again from the top at each row of dashes: the newest rows, over what's left of the last lot. */
export function rowsOf(text: string): string[] {
  const lots = text.split(/^(?=---)/m).slice(-2).map(lot => lot.split('\n')), now = lots.at(-1) ?? [], was = lots.length > 1 ? lots[0]! : [];
  return Array.from({ length: ROWS }, (_, i) => (i < now.length && (now[i] || i < now.length - 1) ? now[i]! : was[i] ?? ''));
}
/** A small screen in a rounded case, tipped back so that it can be read. */
export function screen(): Device {
  const group = new Group(), W = 512, H = 360, map = canvasTexture(W, H, blank), glass = new MeshStandardMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.55, roughness: 0.25 }), box = set(group, 0, 0.56, 0.12);
  let shown = '';
  function blank(g: CanvasRenderingContext2D) { g.fillStyle = '#10282a'; g.fillRect(0, 0, W, H); }
  base(group, cream());
  box.rotation.x = -0.72;
  add(box, softBox(1, 0.74, 0.26, 0.08), teal(), 0, 0, -0.06);
  add(box, softBox(0.9, 0.64, 0.05, 0.05), dark(), 0, 0, 0.065);
  add(box, new PlaneGeometry(0.82, 0.57), glass, 0, 0, 0.094);
  add(group, rod(0.09, 0.16, 0.24, 24), brass, 0, 0.3, 0.02);
  return {
    group, ends: ENDS,
    show(_, __, chip, world) {
      const text = chip ? world?.printer?.text(chip.now) ?? '' : '';
      if (text === shown) return;
      shown = text;
      const g = (map.image as HTMLCanvasElement).getContext('2d')!;
      blank(g);
      g.fillStyle = '#ffc46b';
      g.font = '700 25px monospace';
      rowsOf(text).forEach((row, i) => g.fillText(row, 18, 38 + i * 38));
      map.needsUpdate = true;
    },
  };
}

const APART = 100, ALONG = 0.42; // milliseconds between two ships, and how far apart that puts them
/** The rocks, with the sea on both sides, and a sensor on a post by each. */
export function channel(): Device {
  const group = new Group(), ends = [new Vector3(0, 0.1, -0.42), new Vector3(0.24, 0.1, -0.42), new Vector3(-0.24, 0.1, -0.42)], sea = new MeshStandardMaterial({ color: '#3b8fa3', roughness: 0.2 });
  base(group, dark(), ends);
  add(group, softBox(0.98, 0.05, 0.62, 0.02), sea, 0, 0.21, 0.13);
  for (const [x, w] of [[-0.3, 0.11], [-0.06, 0.15], [0.2, 0.12], [0.38, 0.08]] as const) add(group, ball(w, 12), paint('#7c867c', { contrast: 0.1, wobble: 2 }), x, 0.22, 0.13).scale.set(1.2, 0.8, 0.62);
  const lanes = [-0.06, 0.34].map((z, side) => {
    add(group, rod(0.014, 0.018, 0.34, 8), steel, 0, 0.38, side ? 0.24 : 0.03);
    add(group, softBox(0.07, 0.07, 0.07, 0.02), brass, 0, 0.56, side ? 0.24 : 0.03);
    return Array.from({ length: 3 }, () => {
      const ship = set(group, 0, 0.25, z);
      add(ship, softBox(0.2, 0.06, 0.09, 0.03), side ? tomato() : teal());
      add(ship, softBox(0.07, 0.07, 0.06, 0.015), white(), -0.03, 0.055, 0);
      add(ship, rod(0.012, 0.014, 0.09, 8), dark(), 0.03, 0.07, 0);
      return ship;
    });
  });
  return {
    group, ends,
    show(_, time, chip) {
      const ms = (chip?.now ?? 0) / 1000 - 60, still = time <= 0.1; // with reduced motion they lie at anchor
      lanes.forEach((ships, side) => ships.forEach((ship, i) => {
        const passed = still || !chip ? 0 : (ms % 1000) / APART, x = still || !chip ? (i - 1) * 0.32 : ((((i - passed) % 3) + 3) % 3 - 1) * -ALONG;
        ship.position.x = side ? -x : x;
        ship.visible = still || !chip || (Math.abs(x) < 0.45 && ms % 1000 > 0 && ms % 1000 < 850);
        ship.position.y = 0.25 + (still ? 0 : Math.sin(time * 3 + i * 2 + side) * 0.006);
      }));
    },
  };
}

const NIGHT = new Color('#16243c'), DAYTIME = new Color('#9fd0dc');
/** A light sensor under a small painted sky. The sun goes down behind it and the moon comes up. */
export function daylight(): Device {
  const group = new Group(), sky = new MeshStandardMaterial({ color: DAYTIME.clone(), roughness: 0.9 }), wheel = set(group, 0, 0.3, 0.02), sun = new MeshStandardMaterial({ color: '#ffd35c', emissive: '#ffb12e', emissiveIntensity: 0.8 }), moon = new MeshStandardMaterial({ color: '#f1ecda', emissive: '#cfd8e6', emissiveIntensity: 0.4 });
  base(group, dark());
  add(group, rod(0.5, 0.5, 0.05, 48), sky, 0, 0.3, -0.03).rotation.x = Math.PI / 2 - 0.5;
  wheel.rotation.x = -0.5;
  const hands = set(wheel, 0, 0, 0.05);
  add(hands, ball(0.1, 22), sun, 0, 0.32, 0).scale.z = 0.4;
  add(hands, ball(0.085, 22), moon, 0, -0.32, 0).scale.z = 0.4;
  add(group, softBox(1.02, 0.34, 0.3, 0.05), cream(), 0, 0.24, 0.32);
  add(group, rod(0.13, 0.13, 0.06, 28), brass, 0, 0.43, 0.32);
  add(group, rod(0.105, 0.105, 0.03, 28), paint('#c9925a', { contrast: 0.02 }), 0, 0.465, 0.32);
  for (let i = 0; i < 4; i++) add(group, softBox(0.15 - (i % 2) * 0.02, 0.012, 0.014, 0.003), redWire, 0, 0.485, 0.27 + i * 0.034); // the zigzag that light gets through
  return {
    group, ends: ENDS,
    show(_, __, ___, { dark: is = 0 } = {}) {
      hands.rotation.z = is * Math.PI;
      hands.children.forEach((c, i) => { c.visible = i ? is > 0.3 : is < 0.7; });
      sky.color.lerpColors(DAYTIME, NIGHT, is);
    },
  };
}

const SWEEP = 2; // radians from one end of the meter to the other
/** One big cell in a holder, with a meter that shows what's being taken from it. */
export function battery(): Device {
  const group = new Group(), cell = set(group, 0, 0.36, 0.34), face = set(group, 0, 0.4, -0.02), needle = set(face, 0, -0.13, 0.05), map = canvasTexture(256, 160, g => {
    g.fillStyle = '#fffdf4';
    g.fillRect(0, 0, 256, 160);
    g.strokeStyle = g.fillStyle = '#17302f';
    g.lineCap = 'round';
    g.textAlign = 'center';
    g.font = '700 26px sans-serif';
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8 - 0.5) * SWEEP, out = 118, long = i % 2 ? 9 : 18, at = (r: number): [number, number] => [128 + Math.sin(a) * r, 150 - Math.cos(a) * r];
      g.lineWidth = i % 2 ? 4 : 7;
      g.beginPath(); g.moveTo(...at(out)); g.lineTo(...at(out - long)); g.stroke();
      if (i % 4 === 0) g.fillText(String((i / 8) * FULL), ...at(out - 40));
    }
    g.fillText('mA', 128, 118);
  });
  let at = 0;
  base(group, dark());
  cell.rotation.z = Math.PI / 2;
  add(cell, rod(0.17, 0.17, 0.74, 36), paint('#e9b02e', { contrast: 0.04 }, 0.5));
  add(cell, rod(0.174, 0.174, 0.2, 36), teal(), 0, 0.24, 0);
  add(cell, rod(0.06, 0.06, 0.07, 20), steel, 0, 0.4, 0);
  add(cell, rod(0.172, 0.172, 0.02, 36), steel, 0, -0.375, 0);
  for (const x of [-0.45, 0.45]) add(group, softBox(0.05, 0.3, 0.3, 0.02), brass, x, 0.32, 0.34);
  face.rotation.x = -0.62;
  add(face, softBox(0.62, 0.42, 0.07, 0.05), cream());
  add(face, new PlaneGeometry(0.54, 0.34), new MeshStandardMaterial({ map, roughness: 0.8 }), 0, 0, 0.041);
  add(needle, softBox(0.014, 0.24, 0.008, 0.003), redWire, 0, 0.12, 0);
  add(face, turned([[0.03, 0], [0.024, 0.02], [0, 0.026]], 16), brass, 0, -0.13, 0.044).rotation.x = Math.PI / 2;
  return {
    group, ends: ENDS,
    show(_, __, ___, world) {
      at += (Math.min(1, (world?.mA ?? 0) / FULL) - at) * 0.25;
      needle.rotation.z = -(at - 0.5) * SWEEP;
    },
  };
}
