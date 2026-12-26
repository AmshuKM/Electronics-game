// Painted-looking materials and rounded shapes, all made in code.
import {
  CanvasTexture, CatmullRomCurve3, Color, CylinderGeometry, ExtrudeGeometry, LatheGeometry, Mesh, MeshStandardMaterial,
  RepeatWrapping, Shape, SphereGeometry, SRGBColorSpace, TubeGeometry, Vector2, Vector3,
  type BufferGeometry, type Curve, type Material, type Object3D,
} from 'three';

// A fixed sequence, so the paintwork looks the same on every visit.
let seed = 11;
export const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

export function canvasTexture(width: number, height: number, draw: (g: CanvasRenderingContext2D) => void, repeat = 0): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  if (repeat) {
    texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.repeat.set(repeat, repeat);
  }
  return texture;
}

interface Brush { count?: number; angle?: number; wobble?: number; contrast?: number; length?: number }

/** Fills a canvas with overlapping brush strokes that join up at the edges. */
export function strokes(g: CanvasRenderingContext2D, colour: string, { count = 260, angle = 0.5, wobble = 0.5, contrast = 0.06, length = 46 }: Brush = {}) {
  const { width: w, height: h } = g.canvas, base = new Color(colour), c = new Color();
  g.fillStyle = colour;
  g.fillRect(0, 0, w, h);
  g.lineCap = 'round';
  g.globalAlpha = 0.42;
  for (let i = 0; i < count; i++) {
    c.copy(base).offsetHSL((random() - 0.5) * 0.03, (random() - 0.5) * 0.1, (random() - 0.5) * 2 * contrast);
    g.strokeStyle = `#${c.getHexString()}`;
    g.lineWidth = 3 + random() * 8;
    const x = random() * w, y = random() * h, a = angle + (random() - 0.5) * 2 * wobble, l = length * (0.4 + random());
    const dx = Math.cos(a) * l, dy = Math.sin(a) * l;
    for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
      g.beginPath();
      g.moveTo(x + ox, y + oy);
      g.quadraticCurveTo(x + ox + dx / 2 + 4, y + oy + dy / 2 - 4, x + ox + dx, y + oy + dy);
      g.stroke();
    }
  }
  g.globalAlpha = 1;
}

const paints = new Map<string, MeshStandardMaterial>();
export function paint(colour: string, brush: Brush = {}, roughness = 0.85): MeshStandardMaterial {
  const key = JSON.stringify([colour, brush, roughness]);
  let made = paints.get(key);
  if (!made) {
    made = new MeshStandardMaterial({ map: canvasTexture(256, 256, g => strokes(g, colour, brush), 0.7), roughness });
    paints.set(key, made);
  }
  return made;
}

export const brass = new MeshStandardMaterial({ color: '#d9a441', roughness: 0.32, metalness: 0.7 });
export const steel = new MeshStandardMaterial({ color: '#c9ced0', roughness: 0.3, metalness: 0.75 });
export const copper = new MeshStandardMaterial({ color: '#e08a4a', roughness: 0.35, metalness: 0.65 });
export const redWire = new MeshStandardMaterial({ color: '#d63f2b', roughness: 0.4 });
export const darkWire = new MeshStandardMaterial({ color: '#1c3038', roughness: 0.45 });
export const blueWire = new MeshStandardMaterial({ color: '#2a6fbf', roughness: 0.4 });

export function add(parent: Object3D, geometry: BufferGeometry, material: Material | Material[], x = 0, y = 0, z = 0): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/** A box with soft edges, centred on the origin. */
export function softBox(w: number, h: number, d: number, soft = 0.05, corner = soft * 1.6): BufferGeometry {
  const x = w / 2 - soft, y = h / 2 - soft, k = Math.min(corner, x, y);
  const s = new Shape();
  s.moveTo(-x + k, -y).lineTo(x - k, -y).quadraticCurveTo(x, -y, x, -y + k).lineTo(x, y - k).quadraticCurveTo(x, y, x - k, y);
  s.lineTo(-x + k, y).quadraticCurveTo(-x, y, -x, y - k).lineTo(-x, -y + k).quadraticCurveTo(-x, -y, -x + k, -y);
  return new ExtrudeGeometry(s, { depth: d - 2 * soft, bevelThickness: soft, bevelSize: soft, bevelSegments: 3, curveSegments: 6 }).translate(0, 0, soft - d / 2);
}
export const turned = (outline: [number, number][], sides = 36) => new LatheGeometry(outline.map(p => new Vector2(...p)), sides);
export const rod = (top: number, bottom: number, height: number, sides = 24) => new CylinderGeometry(top, bottom, height, sides);
export const ball = (radius: number, sides = 20) => new SphereGeometry(radius, sides, Math.ceil(sides * 0.7));
export const through = (...points: [number, number, number][]) => new CatmullRomCurve3(points.map(p => new Vector3(...p)));
export const tube = (path: Curve<Vector3>, radius: number, steps = 28) => new TubeGeometry(path, steps, radius, 9);

export const glowTexture = () => canvasTexture(128, 128, g => {
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,236,190,1)');
  r.addColorStop(0.25, 'rgba(255,205,120,.45)');
  r.addColorStop(1, 'rgba(255,180,80,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
});
