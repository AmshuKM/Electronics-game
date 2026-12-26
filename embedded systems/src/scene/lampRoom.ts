// The top of the lighthouse: the great lamp in its glass room, and the gallery round it, with the last few machines on it.
import { AddEquation, CustomBlending, CylinderGeometry, DoubleSide, Group, MeshBasicMaterial, MeshStandardMaterial, OneFactor, SphereGeometry, SrcAlphaFactor, TorusGeometry, Vector3, ZeroFactor, type Object3D } from 'three';
import { glowSprite } from '../../../src/scene/models';
import { add, ball, brass, canvasTexture, paint, rod, softBox, turned } from '../../../src/scene/paint';
import type { MachineId, Part } from '../game/game';
import { machine } from '../machines/lighthouse';
import { deviceFor } from './models';
import type { Show } from './towerRoom';

type Id = Extract<MachineId, 'controller' | 'remote' | 'fog' | 'great' | 'own'>;
const FULL = Math.PI * 2, REACH = 13; // how far the beam can be seen

/** `deck` is how high the gallery is, and `facing` the side it's looked at from. */
export function lampRoom(tower: Group, deck: number, facing: number): { show: Record<Id, Show>; at: Record<Id, Vector3> } {
  const wood = paint('#93592e', { angle: 0, wobble: 0.1 }), dark = paint('#7a4a27', { angle: 0, wobble: 0.2 }), partOf = (id: Id, kind: Part['kind']) => machine(id).parts.find(p => p.kind === kind)!;
  const set = (parent: Object3D, x: number, y: number, z: number) => { const g = new Group(); g.position.set(x, y, z); parent.add(g); return g; };

  // the great lamp: a bulb, with a cage of glass that turns round it and gathers its light into two beams
  const optic = set(tower, 0, deck + 0.3, 0), bulb = new MeshStandardMaterial({ color: '#e9dcc0', emissive: '#ffcf7a', emissiveIntensity: 0, roughness: 0.3 });
  const glass = new MeshStandardMaterial({ color: '#8fb9b9', emissive: '#ffd58c', emissiveIntensity: 0, roughness: 0.08, metalness: 0.25, transparent: true, opacity: 0.6, side: DoubleSide });
  add(optic, turned([[0.03, 0.1], [0.075, 0.2], [0.095, 0.34], [0.07, 0.46], [0, 0.5]], 24), bulb);
  add(optic, rod(0.05, 0.09, 0.14, 20), brass, 0, 0.07, 0);
  const cage = set(optic, 0, 0, 0);
  add(cage, turned([[0.17, 0.02], [0.26, 0.17], [0.29, 0.34], [0.26, 0.5], [0.16, 0.65], [0, 0.68]], 30), glass).castShadow = false;
  for (const [y, r] of [[0.04, 0.18], [0.14, 0.252], [0.24, 0.282], [0.44, 0.282], [0.54, 0.25], [0.64, 0.18]] as const) add(cage, new TorusGeometry(r, 0.009, 6, 44), brass, 0, y, 0).rotation.x = Math.PI / 2;
  const fades = canvasTexture(8, 256, g => {
    const fade = g.createLinearGradient(0, 0, 0, 256); // bright by the lamp, and gone at the far end
    fade.addColorStop(0, '#fff');
    fade.addColorStop(0.4, '#4a4a4a');
    fade.addColorStop(1, '#000');
    g.fillStyle = fade;
    g.fillRect(0, 0, 8, 256);
  }), beams = [0, Math.PI].map(turn => {
    // it only ever adds light, and leaves alone how solid the picture is there, because the page shows through behind it
    const light = new MeshBasicMaterial({ color: '#ffe3a6', transparent: true, opacity: 0, depthWrite: false, side: DoubleSide, map: fades, blending: CustomBlending, blendEquation: AddEquation, blendSrc: SrcAlphaFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor });
    const arm = set(cage, 0, 0.34, 0);
    arm.rotation.y = turn;
    const eye = add(arm, new SphereGeometry(0.15, 26, 16), glass, 0, 0, 0.23);
    eye.scale.z = 0.35;
    eye.castShadow = false;
    add(arm, new TorusGeometry(0.152, 0.014, 8, 36), brass, 0, 0, 0.245);
    for (const r of [0.05, 0.1]) add(arm, new TorusGeometry(r, 0.005, 6, 30), brass, 0, 0, 0.285);
    const beam = add(arm, new CylinderGeometry(0.11, 1.15, REACH, 40, 1, true), light, 0, 0, 0.3 + REACH / 2);
    beam.rotation.x = -Math.PI / 2;
    beam.castShadow = beam.receiveShadow = false;
    return { beam, light, turn };
  }), halo = glowSprite();
  halo.position.set(0, 0.36, 0);
  halo.scale.setScalar(2.6);
  optic.add(halo);

  /** A place on the gallery, this far round from the front of it, turned to face whoever is looking. */
  const onDeck = (round: number, r = 0.77) => { const a = facing + round, g = set(tower, Math.sin(a) * r, deck + 0.08, Math.cos(a) * r); g.rotation.y = facing + round * 0.35; return g; };
  const small = (place: Object3D, part: Part, size: number, x = 0, y = 0, z = 0) => { const device = deviceFor(part); device.group.scale.setScalar(size); device.group.position.set(x, y, z); place.add(device.group); return device; };
  const HIGH = 0.31;
  /** A box to stand something on, high enough to be seen over the rail. */
  const stand = (place: Object3D, wide: number) => { add(place, softBox(wide, HIGH, 0.19, 0.015), wood, 0, HIGH / 2, 0); add(place, softBox(wide + 0.02, 0.016, 0.205, 0.006), dark, 0, HIGH, 0); return HIGH + 0.008; };

  const left = onDeck(-1.02), lens = small(left, partOf('controller', 'motor'), 0.17, 0.02, stand(left, 0.24));
  const near = onDeck(-0.48, 0.79), keeper = small(near, partOf('remote', 'remote'), 0.13, -0.075, stand(near, 0.32)), jetty = small(near, partOf('remote', 'lamp'), 0.13, 0.08, HIGH + 0.008);
  const middle = onDeck(0.12, 0.81), top = stand(middle, 0.34), made = small(middle, partOf('own', 'lamp'), 0.13, -0.085, top), rings = small(middle, partOf('own', 'bell'), 0.13, 0.085, top);
  add(middle, ball(0.012, 8), brass, 0, 0.22, 0.1); // its drawer
  const right = onDeck(0.74), sees = small(right, partOf('fog', 'eye'), 0.17, -0.09, stand(right, 0.4)), horn = small(right, partOf('fog', 'horn'), 0.14, 0.1, HIGH + 0.008);

  let was = 0, round = 0;
  const show: Record<Id, Show> = {
    controller: ([pull], time, chip, world) => lens.show([pull!], time, chip, world),
    remote: ([lit], time, chip, world) => { keeper.show([], time, chip, world); jetty.show([lit!], time); },
    fog: ([, sounds], time, chip, world) => { sees.show([], time, chip, world); horn.show([sounds!], time); },
    own: ([rung, lit], time, chip, world) => { rings.show([rung!], time, chip, world); made.show([lit!], time); },
    great: ([lit = 0], time, _, { place = 0 } = {}) => {
      const still = time <= 0.1; // with reduced motion the beams stand still, to either side
      round += (((place - was) % 1) + 1) % 1;
      was = place;
      cage.rotation.y = still ? facing + 1.35 : round * FULL;
      bulb.emissiveIntensity = lit * 2.4;
      glass.emissiveIntensity = lit * 0.55;
      let flash = 0;
      for (const { beam, light, turn } of beams) {
        const towards = Math.cos(cage.rotation.y + turn); // 1 when it's coming straight at whoever is looking. Then it's a flash, and not a beam
        light.opacity = lit * 0.42 * Math.min(1, Math.max(0, (0.8 - towards) / 0.45));
        beam.visible = light.opacity > 0.004;
        flash = Math.max(flash, towards);
      }
      halo.material.opacity = lit * 0.95;
      halo.scale.setScalar(2.4 + (still ? 0 : 2.2 * Math.max(0, flash) ** 10));
    },
  };
  const at = (of: Object3D, up = HIGH + 0.08) => { tower.updateWorldMatrix(true, true); return of.getWorldPosition(new Vector3()).add(new Vector3(0, up, 0)); };
  return { show, at: { controller: at(left), remote: at(near), fog: at(right), own: at(middle), great: at(halo, 0) } };
}
