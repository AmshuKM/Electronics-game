// The engine room's parts: things that move, and the switches and gauges that feel them move. What they do comes from the world outside the chip.
import { BoxGeometry, CylinderGeometry, DoubleSide, Group, MeshStandardMaterial, SphereGeometry, TorusGeometry, Vector3, type Object3D } from 'three';
import { add, ball, brass, darkWire, paint, redWire, rod, softBox, steel, turned } from '../../../src/scene/paint';
import { base, cream, ENDS, WIDE_PART, type Device } from './models';

const tomato = () => paint('#d63f2b', { contrast: 0.04 }, 0.5), teal = () => paint('#1f6d6a', { contrast: 0.05 }), wood = () => paint('#93592e', { angle: 0, wobble: 0.1 }), dark = () => paint('#26363a', { contrast: 0.03 }), white = () => paint('#f4ead6', { contrast: 0.03 });
const sea = () => new MeshStandardMaterial({ color: '#3b8fa3', roughness: 0.2 });
const FULL = Math.PI * 2;

function set(parent: Object3D, x: number, y: number, z: number): Group {
  const g = new Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
/** A little boat, with its middle at the waterline and its bow to the right. */
function boat(parent: Object3D, size: number): Group {
  const all = set(parent, 0, 0, 0), skin = tomato().clone();
  skin.side = DoubleSide;
  add(all, new SphereGeometry(1, 24, 12, 0, FULL, Math.PI / 2, Math.PI / 2), skin, 0, 0.1, 0).scale.set(0.5, 0.26, 0.24);
  const rim = add(all, new TorusGeometry(1, 0.06, 8, 36), white(), 0, 0.1, 0);
  rim.rotation.x = Math.PI / 2;
  rim.scale.set(0.5, 0.24, 0.6);
  for (const x of [-0.18, 0.14]) add(all, softBox(0.09, 0.03, 0.4, 0.01), wood(), x, 0.08, 0);
  all.scale.setScalar(size);
  return all;
}
/** A rope that can be stretched between two places. */
function rope(parent: Object3D, thick = 0.014) {
  const line = add(parent, new CylinderGeometry(thick, thick, 1, 8), darkWire), along = new Vector3(), up = new Vector3(0, 1, 0);
  return (from: Vector3, to: Vector3) => {
    along.subVectors(to, from);
    line.position.addVectors(from, to).multiplyScalar(0.5);
    line.scale.y = Math.max(0.001, along.length());
    line.quaternion.setFromUnitVectors(up, along.normalize());
  };
}

/** A slope with the sea at the bottom, a drum at the top, and a boat on the rope between them. */
export function winch(): Device {
  const group = new Group(), low = new Vector3(-0.62, 0.3, 0.06), high = new Vector3(0.28, 0.68, 0.06), lean = Math.atan2(high.y - low.y, high.x - low.x);
  base(group, dark(), ENDS, WIDE_PART);
  add(group, softBox(0.5, 0.05, 0.74, 0.02), sea(), -0.64, 0.215, 0.06);
  const slope = set(group, (low.x + high.x) / 2 + 0.03, (low.y + high.y) / 2 - 0.06, 0.06);
  slope.rotation.z = lean;
  for (const z of [-0.2, 0.2]) add(slope, softBox(1.12, 0.05, 0.05, 0.015), wood(), 0, 0, z);
  for (let i = 0; i < 9; i++) add(slope, softBox(0.07, 0.03, 0.52, 0.01), white(), -0.5 + i * 0.125, 0.025, 0);
  for (const z of [-0.2, 0.2]) add(group, softBox(0.06, 0.42, 0.06, 0.015), wood(), 0.42, 0.41, 0.06 + z);
  for (const z of [-0.22, 0.22]) add(group, softBox(0.16, 0.62, 0.05, 0.02), teal(), 0.68, 0.5, 0.06 + z);
  const drum = set(group, 0.68, 0.74, 0.06), craft = boat(group, 0.62), pull = rope(group), from = new Vector3(), to = new Vector3(0.6, 0.82, 0.06);
  add(drum, rod(0.11, 0.11, 0.36, 24), brass).rotation.x = Math.PI / 2;
  for (const z of [-0.17, 0.17]) add(drum, rod(0.17, 0.17, 0.03, 28), steel, 0, 0, z).rotation.x = Math.PI / 2;
  add(drum, softBox(0.05, 0.3, 0.04, 0.015), tomato(), 0, 0.08, 0.25);
  add(drum, ball(0.04, 12), brass, 0, 0.22, 0.27);
  return {
    group, ends: ENDS,
    show(_, time, __, { place = 0, trouble = 0 } = {}) {
      const shake = trouble * Math.sin(time * 70) * 0.014, afloat = place < 0.02;
      craft.position.lerpVectors(low, high, place);
      craft.position.y += shake + (afloat ? Math.sin(time * 2.1) * 0.012 : 0);
      craft.rotation.z = afloat ? Math.sin(time * 1.6) * 0.05 : lean * Math.min(1, place * 8);
      drum.rotation.z = -place * 14 + shake * 2;
      drum.position.x = 0.68 - trouble * 0.012 + shake;
      pull(from.copy(craft.position).add(new Vector3(0.28 * Math.cos(craft.rotation.z), 0.07 + 0.28 * Math.sin(craft.rotation.z), 0)), to);
    },
  };
}

/** A switch with a lever, for something to push against when it gets to the end. A broken one has its wires hanging loose. */
export function limitSwitch(): Device {
  const group = new Group(), arm = set(group, -0.2, 0.5, 0.1), loose = set(group, 0, 0, 0);
  base(group, cream());
  add(group, softBox(0.56, 0.26, 0.3, 0.04), dark(), 0, 0.33, 0.1);
  add(group, rod(0.035, 0.035, 0.07, 14), tomato(), 0.06, 0.48, 0.1);
  for (const x of [-0.18, 0.18]) add(group, rod(0.03, 0.03, 0.02, 14), steel, x, 0.34, 0.255).rotation.x = Math.PI / 2;
  add(arm, softBox(0.5, 0.025, 0.1, 0.01), steel, 0.24, 0, 0);
  add(arm, rod(0.07, 0.07, 0.1, 22), brass, 0.48, 0.03, 0).rotation.x = Math.PI / 2;
  for (const [x, tilt] of [[-0.12, 0.5], [0.12, -0.7]] as const) add(loose, rod(0.022, 0.022, 0.26, 8), redWire, x, 0.32, 0.34).rotation.set(1.1, 0, tilt);
  return {
    group, ends: ENDS,
    show(_, __, ___, { place = 0, broken } = {}) {
      arm.rotation.z = place >= 1 ? 0.06 : 0.32;
      loose.visible = broken === 'switch';
    },
  };
}

/** A motor lying on its side, with a gear on the end that turns as the lens does. */
export function motor(): Device {
  const group = new Group(), gear = set(group, 0.36, 0.46, 0.1);
  base(group, cream());
  for (const x of [-0.24, 0.14]) add(group, softBox(0.09, 0.2, 0.42, 0.02), dark(), x, 0.28, 0.1);
  add(group, rod(0.21, 0.21, 0.56, 36), teal(), -0.05, 0.46, 0.1).rotation.z = Math.PI / 2;
  for (const x of [-0.33, 0.23]) add(group, rod(0.17, 0.17, 0.05, 32), steel, x, 0.46, 0.1).rotation.z = Math.PI / 2;
  add(group, rod(0.03, 0.03, 0.2, 14), steel, 0.32, 0.46, 0.1).rotation.z = Math.PI / 2;
  add(gear, rod(0.16, 0.16, 0.06, 28), brass).rotation.z = Math.PI / 2;
  for (let i = 0; i < 10; i++) { const a = (i / 10) * FULL; add(gear, new BoxGeometry(0.055, 0.05, 0.05), brass, 0, Math.cos(a) * 0.18, Math.sin(a) * 0.18).rotation.x = a; }
  add(gear, ball(0.02, 10), tomato(), 0.04, 0.11, 0); // so that it can be seen to turn
  let was = 0, round = 0;
  return {
    group, ends: ENDS,
    show(_, __, ___, { place = 0 } = {}) {
      round += (((place - was) % 1) + 1) % 1; // it goes round, and never back
      was = place;
      gear.rotation.x = round * FULL * 3;
    },
  };
}

/** The lens on its turntable, with a slotted wheel under it. The wind can be seen going by. */
export function lens(): Device {
  const group = new Group(), table = set(group, 0, 0.27, 0.08), glass = new MeshStandardMaterial({ color: '#9fd0cf', roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.72, side: DoubleSide });
  base(group, dark());
  add(group, softBox(0.12, 0.13, 0.12, 0.02), teal(), 0.42, 0.27, 0.2); // what the slots go through
  add(table, rod(0.4, 0.4, 0.025, 48), brass);
  for (let i = 0; i < 20; i++) { const a = (i / 20) * FULL; add(table, new BoxGeometry(0.03, 0.03, 0.09), dark(), Math.sin(a) * 0.35, 0.004, Math.cos(a) * 0.35).rotation.y = a; }
  add(table, rod(0.2, 0.26, 0.08, 32), dark(), 0, 0.05, 0);
  add(table, turned([[0.17, 0.1], [0.24, 0.2], [0.27, 0.36], [0.24, 0.52], [0.15, 0.62], [0, 0.64]], 28), glass).castShadow = false;
  for (const y of [0.22, 0.36, 0.5]) add(table, new TorusGeometry(y === 0.36 ? 0.272 : 0.246, 0.012, 6, 40), brass, 0, y, 0).rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) { const eye = add(table, new SphereGeometry(0.13, 24, 14), glass, 0, 0.36, s * 0.23); eye.scale.z = 0.4; eye.castShadow = false; add(table, new TorusGeometry(0.13, 0.016, 8, 32), brass, 0, 0.36, s * 0.25); }
  add(table, ball(0.04, 12), brass, 0, 0.66, 0);
  const air = [0, 1, 2, 3, 4].map(i => {
    const skin = new MeshStandardMaterial({ color: '#fff6da', emissive: '#fff6da', emissiveIntensity: 0.5, transparent: true, opacity: 0, depthWrite: false }), streak = add(group, softBox(0.34, 0.012, 0.012, 0.004), skin);
    streak.castShadow = false;
    return { streak, skin, i };
  });
  return {
    group, ends: ENDS,
    show(_, time, __, { place = 0, wind = 0 } = {}) {
      table.rotation.y = place * FULL;
      for (const { streak, skin, i } of air) {
        const along = (time * 1.7 + i * 0.37) % 1;
        streak.position.set(-0.75 + along * 1.5, 0.45 + ((i * 0.29) % 0.5), 0.4 - i * 0.16);
        skin.opacity = wind * Math.sin(along * Math.PI) * 0.8;
        streak.visible = wind > 0.02;
      }
    },
  };
}

/** A gauge that looks down with two round eyes, one that calls and one that listens. Foam can get in its way. */
export function gauge(): Device {
  const group = new Group(), ends = [new Vector3(0.24, 0.1, -0.42), new Vector3(0, 0.1, -0.42), new Vector3(-0.24, 0.1, -0.42)], foam = set(group, 0, 0, 0), bubble = new MeshStandardMaterial({ color: '#fffaf0', roughness: 0.4 });
  base(group, cream(), ends);
  const board = set(group, 0, 0.36, 0.08);
  board.rotation.x = -0.75; // tipped back, so its face can be seen
  add(board, softBox(0.86, 0.46, 0.05, 0.02), paint('#1d5a8a', { contrast: 0.04 }));
  for (const x of [-0.22, 0.22]) {
    add(board, rod(0.16, 0.16, 0.18, 32), steel, x, 0, 0.1).rotation.x = Math.PI / 2;
    add(board, rod(0.125, 0.125, 0.01, 28), dark(), x, 0, 0.19).rotation.x = Math.PI / 2;
  }
  add(board, softBox(0.1, 0.05, 0.05, 0.01), steel, 0, 0.13, 0.04);
  for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 0.09 + (i % 4) * 0.09; add(foam, ball(0.075 + (i % 3) * 0.03, 14), bubble, Math.cos(a) * r * 1.25, 0.56 + (i % 5) * 0.03, 0.2 + Math.sin(a) * r * 0.7); }
  let shown = 0;
  return {
    group, ends,
    show(_, __, ___, world) {
      shown += (+!!world?.foam - shown) * 0.2;
      foam.visible = shown > 0.02;
      foam.scale.setScalar(0.4 + shown * 0.6);
      foam.position.y = (1 - shown) * 0.25;
    },
  };
}

/** A pump with a flywheel, and the glass tank that it fills. What doesn't fit ends up on the floor. */
export function pump(): Device {
  const group = new Group(), oil = new MeshStandardMaterial({ color: '#d99019', roughness: 0.18 }), HIGH = 0.66;
  base(group, dark());
  add(group, softBox(0.3, 0.3, 0.34, 0.05), tomato(), -0.3, 0.35, 0.12);
  const wheel = set(group, -0.3, 0.38, 0.33);
  add(wheel, new TorusGeometry(0.15, 0.028, 10, 32), steel);
  for (let i = 0; i < 3; i++) add(wheel, softBox(0.28, 0.03, 0.03, 0.01), steel).rotation.z = (i / 3) * Math.PI;
  add(wheel, ball(0.035, 12), brass, 0.15, 0, 0.02);
  add(group, rod(0.035, 0.035, 0.56, 14), brass, -0.3, 0.72, 0.12);
  add(group, rod(0.035, 0.035, 0.5, 14), brass, -0.07, 0.99, 0.12).rotation.z = Math.PI / 2;
  for (const x of [-0.3, 0.17]) add(group, ball(0.045, 14), brass, x, 0.99, 0.12);
  add(group, rod(0.035, 0.035, 0.1, 14), brass, 0.17, 0.94, 0.12);
  const tank = set(group, 0.22, 0.24, 0.12), inside = add(tank, rod(0.225, 0.225, 1, 36), oil), pour = add(tank, rod(0.022, 0.022, 1, 10), oil, -0.05, 0, 0);
  const glass = add(tank, new CylinderGeometry(0.25, 0.25, HIGH, 36, 1, true), new MeshStandardMaterial({ color: '#cfe9e8', transparent: true, opacity: 0.28, roughness: 0.05, side: DoubleSide, depthWrite: false }), 0, HIGH / 2, 0);
  glass.castShadow = false;
  for (const y of [0, HIGH]) add(tank, new TorusGeometry(0.25, 0.018, 8, 40), brass, 0, y, 0).rotation.x = Math.PI / 2;
  const puddle = add(group, rod(1, 1, 0.012, 48), oil, 0.1, 0.01, 0.1), drips = [0, 1, 2].map(i => add(tank, ball(0.026, 10), oil, Math.cos(i * 1.1 + 0.4) * 0.27, 0, Math.sin(i * 1.1 + 0.4) * 0.27));
  let turn = 0, was = 0;
  return {
    group, ends: ENDS,
    show([power], time, _, { place = 0, trouble = 0 } = {}) {
      turn += Math.min(0.1, Math.max(0, time - was)) * power! * 9;
      was = time;
      wheel.rotation.z = -turn;
      inside.scale.y = Math.max(0.001, place * HIGH);
      inside.position.y = (place * HIGH) / 2;
      pour.visible = power! > 0.3;
      pour.scale.y = Math.max(0.001, 0.66 - place * HIGH);
      pour.position.y = (0.66 + place * HIGH) / 2;
      puddle.visible = trouble > 0;
      puddle.scale.set(0.45 + trouble * 0.42, 1, 0.4 + trouble * 0.32); // it runs out from under the base
      drips.forEach((drip, i) => { drip.visible = place >= 1 && power! > 0.3; drip.position.y = HIGH * (1 - ((time * 1.4 + i / 3) % 1)); });
    },
  };
}

/** A crane on its post, with a hook that goes up and comes down. A crate comes off at the top. */
export function crane(): Device {
  const group = new Group(), hook = set(group, 0.24, 0, 0.16), crate = set(hook, 0, 0, 0), line = rope(group, 0.012), from = new Vector3(0.24, 1.06, 0.16), to = new Vector3();
  base(group, cream());
  add(group, softBox(0.26, 0.1, 0.26, 0.03), dark(), -0.28, 0.24, 0.1);
  add(group, softBox(0.1, 0.9, 0.1, 0.02), teal(), -0.28, 0.7, 0.1);
  add(group, softBox(0.76, 0.08, 0.09, 0.02), teal(), 0.02, 1.1, 0.13).rotation.y = -0.1;
  add(group, softBox(0.4, 0.05, 0.05, 0.015), teal(), -0.16, 0.93, 0.1).rotation.z = 0.75;
  add(group, rod(0.06, 0.06, 0.1, 20), brass, 0.24, 1.08, 0.16).rotation.x = Math.PI / 2;
  add(hook, new TorusGeometry(0.035, 0.012, 8, 16, Math.PI * 1.5), steel, 0, 0.25, 0);
  add(crate, softBox(0.27, 0.21, 0.24, 0.02), wood(), 0, 0.1, 0);
  for (const y of [0.035, 0.165]) add(crate, softBox(0.285, 0.035, 0.255, 0.01), white(), 0, y, 0);
  for (const [x, z] of [[0.1, 0.38], [0.4, 0.34]] as const) add(group, softBox(0.2, 0.15, 0.18, 0.02), wood(), x, 0.27, z).rotation.y = x;
  let was = 0;
  return {
    group, ends: ENDS,
    show(_, __, ___, { place = 0 } = {}) {
      if (place !== was) crate.visible = place > was || place <= 0; // it goes up full, and comes down empty
      was = place;
      hook.position.y = 0.22 + place * 0.5;
      line(from, to.set(0.24, hook.position.y + 0.27, 0.16));
    },
  };
}

/** A frame with a lifeboat hanging from it, and the sea underneath. */
export function hoist(): Device {
  const group = new Group(), craft = set(group, 0, 0, 0.14), ropes = [rope(group, 0.012), rope(group, 0.012)], from = new Vector3(), to = new Vector3();
  base(group, dark());
  add(group, softBox(0.94, 0.05, 0.56, 0.02), sea(), 0, 0.215, 0.16);
  for (const x of [-0.43, 0.43]) {
    add(group, softBox(0.07, 1, 0.07, 0.02), white(), x, 0.7, -0.14);
    add(group, softBox(0.07, 0.07, 0.36, 0.02), white(), x, 1.18, 0.01);
  }
  add(group, rod(0.045, 0.045, 0.94, 18), teal(), 0, 1.18, 0.14).rotation.z = Math.PI / 2;
  const drum = set(group, 0, 1.18, 0.14);
  add(drum, rod(0.09, 0.09, 0.2, 24), brass).rotation.z = Math.PI / 2;
  add(drum, ball(0.025, 10), tomato(), 0.05, 0.09, 0);
  boat(craft, 0.72);
  return {
    group, ends: ENDS,
    show(_, time, __, { place = 0, trouble = 0, snapped = false } = {}) {
      const shake = trouble * Math.sin(time * 70) * 0.014, afloat = place < 0.02;
      craft.position.y = 0.24 + place * 0.62 + shake + (afloat ? Math.sin(time * 2.1) * 0.012 : 0);
      craft.rotation.z = snapped ? 0.32 : afloat ? Math.sin(time * 1.6) * 0.05 : 0;
      drum.rotation.x = -place * 11;
      ropes.forEach((stretch, i) => {
        const x = i ? 0.26 : -0.26;
        stretch(from.set(x, 1.18, 0.14), snapped ? to.set(x * 1.2, 0.98 - i * 0.12, 0.16) : to.set(x, craft.position.y + 0.09, 0.14));
      });
    },
  };
}
