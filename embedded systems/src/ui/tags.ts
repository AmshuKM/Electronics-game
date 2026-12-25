// Labels that sit on the mat and in the lighthouse. The ones that do something are real buttons, so they work by keyboard, touch and screen reader.
import { button } from '../../../src/ui/panel';
import type { Chip } from '../chip/chip';
import type { Game, MachineId, Part } from '../game/game';
import { floorOf, MACHINES, otherFloor, stairs, suggested, type Floor } from '../machines/lighthouse';
import { handOf, numberOn } from '../machines/shared';
import type { Save } from '../save/record';
import type { LightStage } from './app';

const setPlace = (el: HTMLElement, at: { x: number; y: number } | null) => { if (at) el.style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, -50%)`; };
const put = (el: HTMLElement, text: string) => { if (el.textContent !== text) el.textContent = text; };
const COLOURS = ['red', 'white', 'green'];

/** What a part is doing, in words, and whether that's worth lighting up its label. */
export function saysOf({ kind, name, pins }: Part, chip: Pick<Chip, 'level' | 'now' | 'rises' | 'began'>): [says: string, on: boolean] {
  if (kind === 'board') { const n = numberOn(chip, pins); return [`${name}: ${n}`, n > 0]; }
  if (kind === 'signal') {
    const lit = COLOURS.filter((_, i) => chip.level(pins[i]!));
    return [`${name}: ${lit.length === COLOURS.length ? 'all three' : lit.join(', ') || 'all dark'}`, lit.length > 0];
  }
  if (kind === 'clock') {
    const { hand, right } = handOf(chip, pins[0]!), late = right - hand;
    return [`${name}: ${late ? `${Math.abs(late)} s ${late > 0 ? 'behind' : 'ahead'}` : 'on time'}`, !late && chip.rises(pins[0]!) > 0];
  }
  const on = chip.level(pins[0]!) === 1;
  return [`${name}: ${on ? 'on' : 'off'}`, on];
}

export interface Finger { down(): void; up(): void; tap(): void }

export function createTags(stage: LightStage, finger: Finger) {
  const layer = document.getElementById('tags')!, press = button('Button', 'pill press', () => {});

  // held for as long as a finger, the mouse or a key is down
  let handled = false;
  const down = () => { handled = true; finger.down(); };
  press.addEventListener('pointerdown', e => { if (e.button === 0) { press.setPointerCapture(e.pointerId); down(); } });
  press.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) down(); });
  press.addEventListener('pointerup', finger.up);
  for (const end of ['pointercancel', 'blur']) press.addEventListener(end, () => { handled = false; finger.up(); }); // no click follows these
  press.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') finger.up(); });
  press.addEventListener('contextmenu', e => e.preventDefault()); // a long press on a phone
  press.addEventListener('click', () => { if (!handled) finger.tap(); handled = false; }); // a screen reader only sends the click

  let built: MachineId | null = null, tags: { part: Part; main: HTMLElement; wires: HTMLElement }[] = [];
  function build({ machine }: Game) {
    built = machine.id;
    tags = machine.parts.map(part => {
      const main = part.kind === 'button' ? press : document.createElement('span'), wires = document.createElement('span');
      if (main !== press) main.className = 'pill';
      wires.className = 'pill small pin';
      return { part, main, wires };
    });
    layer.replaceChildren(...tags.flatMap(t => [t.main, t.wires]));
  }
  const live = (g: Game) => {
    if (built !== g.machine.id) build(g);
    for (const { part, main, wires } of tags) {
      if (main === press) {
        put(press, `${part.name}: ${g.held ? 'down' : 'up'}`);
        press.setAttribute('aria-pressed', String(g.held));
      } else {
        const [says, on] = saysOf(part, g.chip);
        put(main, says);
        main.classList.toggle('on', on);
      }
      const { pins } = part;
      put(wires, `${pins.length > 1 ? `pins ${pins[0]}\u2013${pins.at(-1)}` : `pin ${pins[0]}`}: ${pins.map(g.chip.level).join('')}`);
      wires.classList.toggle('on', pins.some(p => g.chip.level(p)));
    }
  };
  stage.onFrame(() => {
    if (layer.hidden) return;
    tags.forEach(({ main, wires }, i) => { setPlace(main, stage.mat.where(i)); setPlace(wires, stage.mat.where(i, true)); });
  });
  return { live };
}

/** Labels on the things in the lighthouse, for the floor that's in view, and the stairs to the other one. */
export function createThings(stage: LightStage, pick: (id: MachineId) => void, climb: (to: Floor) => void) {
  const layer = document.getElementById('things')!;
  let floor: Floor = 'boathouse';
  const tags = MACHINES.map(({ id, name, brief }) => {
    const main = button(name[0]!.toUpperCase() + name.slice(1), 'pill', () => pick(id));
    return { id, main, brief };
  }), steps = button('', 'pill stairs', () => climb(otherFloor(floor)));
  layer.append(...tags.map(t => t.main), steps);
  const follow = () => {
    if (layer.hidden) return;
    for (const { id, main } of tags) if (!main.hidden) setPlace(main, stage.room.where(id));
    setPlace(steps, stage.room.where('stairs'));
  };
  stage.onFrame(follow);
  return {
    show(save: Save, on: Floor, next: MachineId | null, picked: MachineId | null) {
      floor = on;
      for (const { id, main, brief } of tags) {
        const m = save.machines[id];
        main.hidden = floorOf(id) !== floor;
        main.setAttribute('aria-label', `${main.textContent}, ${m?.mended === undefined ? (brief ? 'not made yet' : 'broken') : m.on ? 'mended and on' : 'mended and off'}${id === next ? ', best to do next' : ''}`);
        main.setAttribute('aria-pressed', String(id === picked));
        main.classList.toggle('next', id === next);
      }
      put(steps, floor === 'boathouse' ? 'Clock room \u2191' : 'Boathouse \u2193');
      steps.setAttribute('aria-label', stairs(floor));
      steps.classList.toggle('next', !next && suggested(save, otherFloor(floor)) !== null);
      follow();
    },
  };
}
