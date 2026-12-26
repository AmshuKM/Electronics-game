// The lamp room's own parts: the keeper's remote, and an eye that looks for fog.
import { Group, MeshStandardMaterial, TorusGeometry, Vector3, type Object3D } from 'three';
import { add, ball, brass, paint, rod, softBox, steel, turned } from '../../../src/scene/paint';
import { base, cream, ENDS, type Device } from './models';

const tomato = () => paint('#d63f2b', { contrast: 0.04 }, 0.5), teal = () => paint('#1f6d6a', { contrast: 0.05 }), dark = () => paint('#26363a', { contrast: 0.03 });
function set(parent: Object3D, x: number, y: number, z: number): Group {
  const g = new Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

/** A radio remote with one fat button. Nothing joins it to the board. */
export function remote(): Device {
  const group = new Group(), body = set(group, 0, 0.14, 0.05), cap = set(body, 0, 0.17, 0.14), light = new MeshStandardMaterial({ color: '#5d2a20', emissive: '#ff4326', emissiveIntensity: 0 });
  body.rotation.y = -0.22;
  add(body, softBox(0.62, 0.24, 1, 0.1), teal());
  add(body, softBox(0.54, 0.03, 0.9, 0.012), cream(), 0, 0.12, 0);
  add(body, rod(0.2, 0.21, 0.05, 32), steel, 0, 0.14, 0.14);
  add(cap, turned([[0, -0.04], [0.16, -0.04], [0.155, 0.04], [0.11, 0.08], [0, 0.085]]), tomato());
  add(body, ball(0.032, 12), light, 0.16, 0.145, -0.26);
  for (let i = 0; i < 3; i++) add(body, softBox(0.2, 0.012, 0.022, 0.004), dark(), -0.1, 0.142, -0.32 + i * 0.055);
  add(body, rod(0.014, 0.02, 0.62, 8), steel, -0.2, 0.3, -0.42).rotation.x = -0.35;
  add(body, ball(0.03, 10), tomato(), -0.2, 0.59, -0.53);
  return {
    group, ends: [new Vector3()],
    show([power = 0]) {
      cap.position.y = 0.17 - power * 0.05;
      light.emissiveIntensity = power * 2;
    },
  };
}

/** An eye on a post, with a hood to keep the rain off. What it sees comes and goes in front of it: spray in drops, and fog in a bank. */
export function eye(): Device {
  const group = new Group(), head = set(group, 0, 0.56, 0.06), iris = new MeshStandardMaterial({ color: '#12333a', emissive: '#7fe0d8', emissiveIntensity: 0.6, roughness: 0.08 });
  base(group, dark());
  add(group, rod(0.07, 0.12, 0.3, 20), brass, 0, 0.32, 0.02);
  head.rotation.x = -0.5; // tipped up, so that its glass can be seen
  add(head, rod(0.24, 0.24, 0.42, 36), cream()).rotation.x = Math.PI / 2;
  add(head, new TorusGeometry(0.225, 0.032, 10, 40), brass, 0, 0, 0.21);
  add(head, ball(0.19, 28), iris, 0, 0, 0.16).scale.z = 0.45;
  add(head, softBox(0.56, 0.035, 0.36, 0.015), tomato(), 0, 0.27, 0.14).rotation.x = 0.14;
  const mist = [[-0.3, 0.42, 0.42, 0.2], [0.02, 0.38, 0.5, 0.24], [0.32, 0.46, 0.4, 0.19], [0.14, 0.72, 0.44, 0.16], [-0.2, 0.74, 0.44, 0.15]].map(([x, y, z, r]) => {
    const skin = new MeshStandardMaterial({ color: '#eef4f2', transparent: true, opacity: 0, depthWrite: false, roughness: 1 }), puff = add(group, ball(r!, 18), skin, x, y, z);
    puff.castShadow = false;
    return { puff, skin, x: x! };
  });
  const drops = Array.from({ length: 7 }, (_, i) => { const drop = add(group, ball(0.03 + (i % 3) * 0.01, 10), new MeshStandardMaterial({ color: '#bfe3ea', roughness: 0.05 }), Math.sin(i * 2.4) * 0.26, 0.5 + Math.cos(i * 1.7) * 0.2, 0.42); drop.castShadow = false; return drop; });
  return {
    group, ends: ENDS,
    show([breath = 0], time, _, world) {
      const sees = Math.min(1, (world?.millivolts?.(26) ?? 2400) / 2400), spray = sees < 0.12, fog = Math.max(breath * 0.8, spray ? 0 : 1 - sees);
      iris.emissiveIntensity = 0.1 + sees * 0.7;
      mist.forEach(({ puff, skin, x }, i) => { skin.opacity = fog * 0.62; puff.visible = fog > 0.02; puff.position.x = x + Math.sin(time * 0.9 + i * 2) * 0.05; });
      for (const drop of drops) drop.visible = spray;
    },
  };
}
