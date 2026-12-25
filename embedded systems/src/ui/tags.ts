// Labels that sit on the mat and in the lighthouse. The ones that do something are real buttons, so they work by keyboard, touch and screen reader.
import { button } from '../../../src/ui/panel';
import { buttonOf, outputOf, type Game, type MachineId } from '../game/game';
import { MACHINES } from '../machines/lighthouse';
import type { Save } from '../save/record';
import type { LightStage } from './app';

const setPlace = (el: HTMLElement, at: { x: number; y: number } | null) => { if (at) el.style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, -50%)`; };
const put = (el: HTMLElement, text: string) => { if (el.textContent !== text) el.textContent = text; };

export interface Finger { down(): void; up(): void; tap(): void }

export function createTags(stage: LightStage, finger: Finger) {
  const layer = document.getElementById('tags')!, press = button('Button', 'pill press', () => {}), output = document.createElement('span'), pins = [0, 1].map(() => document.createElement('span'));
  output.className = 'pill';
  for (const p of pins) p.className = 'pill small pin';
  layer.append(press, output, ...pins);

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

  let game: Game | null = null;
  const live = (g: Game) => {
    game = g;
    const out = outputOf(g.machine), hasButton = !!buttonOf(g.machine), on = g.chip.level(out.pin) === 1;
    press.hidden = !hasButton;
    put(press, g.held ? 'Button: down' : 'Button: up');
    press.setAttribute('aria-pressed', String(g.held));
    put(output, `${out.name}: ${on ? 'on' : 'off'}`);
    output.classList.toggle('on', on);
    pins.forEach((tag, i) => {
      const part = g.machine.parts[i];
      tag.hidden = !part;
      if (!part) return;
      put(tag, `pin ${part.pin}: ${g.chip.level(part.pin)}`);
      tag.classList.toggle('on', g.chip.level(part.pin) === 1);
    });
  };
  const follow = () => {
    if (layer.hidden || !game) return;
    setPlace(press, stage.mat.where('button'));
    setPlace(output, stage.mat.where('output'));
    game.machine.parts.forEach((part, i) => setPlace(pins[i]!, stage.mat.where(part.kind === 'button' ? 'button pin' : 'output pin')));
  };
  stage.onFrame(follow);
  return { live, follow };
}

/** Labels on the things in the lighthouse. */
export function createThings(stage: LightStage, pick: (id: MachineId) => void) {
  const layer = document.getElementById('things')!;
  const tags = MACHINES.map(({ id, name, brief }) => {
    const main = button(name[0]!.toUpperCase() + name.slice(1), 'pill', () => pick(id));
    layer.append(main);
    return { id, main, brief };
  });
  const follow = () => { if (!layer.hidden) for (const { id, main } of tags) setPlace(main, stage.room.where(id)); };
  stage.onFrame(follow);
  return {
    show(save: Save, next: MachineId | null, picked: MachineId | null) {
      for (const { id, main, brief } of tags) {
        const m = save.machines[id];
        main.setAttribute('aria-label', `${main.textContent}, ${m?.mended === undefined ? (brief ? 'not made yet' : 'broken') : m.on ? 'mended and on' : 'mended and off'}${id === next ? ', best to do next' : ''}`);
        main.setAttribute('aria-pressed', String(id === picked));
        main.classList.toggle('next', id === next);
      }
      follow();
    },
  };
}
