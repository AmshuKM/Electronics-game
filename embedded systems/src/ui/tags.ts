// Labels that sit on the mat and in the lighthouse. The ones that do something are real buttons, so they work by keyboard, touch and screen reader.
import { button } from '../../../src/ui/panel';
import type { Chip } from '../chip/chip';
import type { World } from '../chip/world';
import { canPress, isDesign, type Game, type MachineId, type Part } from '../game/game';
import { elsewhere, floorOf, MACHINES, nextTo, stairs, STOREYS, waiting, type Floor } from '../machines/lighthouse';
import { handOf, numberOn } from '../machines/shared';
import type { Save } from '../save/record';
import type { LightStage } from './app';

const setPlace = (el: HTMLElement, at: { x: number; y: number } | null) => { if (at) el.style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, -50%)`; };
const put = (el: HTMLElement, text: string) => { if (el.textContent !== text) el.textContent = text; };
const COLOURS = ['red', 'white', 'green'];

/** What a part is doing, in words, and whether that's worth lighting up its label. */
export function saysOf({ kind, name, pins, scale, tells }: Part, chip: Pick<Chip, 'level' | 'now' | 'rises' | 'began' | 'edges'>, world: World = {}): [says: string, on: boolean] {
  if (tells) return tells(chip, world);
  if (kind === 'switch') { const shut = world.broken !== 'switch' && (world.place ?? 0) >= 1; return [`${name}: ${world.broken === 'switch' ? 'cut' : shut ? 'shut' : 'open'}`, shut]; }
  if (kind === 'needle') return [`${name}: ${(chip.level(pins[0]!) * scale!.full).toFixed(1)} ${scale!.unit}`, chip.level(pins[0]!) > 0];
  if (kind === 'printer' || kind === 'screen') { const busy = chip.now - lastChange(chip.edges, pins[0]!) < 60_000; return [`${name}: ${!busy ? 'quiet' : kind === 'screen' ? 'drawing' : 'printing'}`, busy]; }
  if (kind === 'board') { const n = numberOn(chip, pins); return [`${name}: ${n}`, n > 0]; }
  if (kind === 'signal') {
    const lit = COLOURS.filter((_, i) => chip.level(pins[i]!));
    return [`${name}: ${lit.length === COLOURS.length ? 'all three' : lit.join(', ') || 'all dark'}`, lit.length > 0];
  }
  if (kind === 'clock') {
    const { hand, right } = handOf(chip, pins[0]!), late = right - hand;
    return [`${name}: ${late ? `${Math.abs(late)} s ${late > 0 ? 'behind' : 'ahead'}` : 'on time'}`, !late && chip.rises(pins[0]!) > 0];
  }
  const level = chip.level(pins[0]!);
  return [`${name}: ${level === 0 ? 'off' : level === 1 ? 'on' : percent(level)}`, level > 0];
}
const lastChange = (edges: Chip['edges'], pin: number) => { for (let i = edges.length - 1; i >= 0; i--) if (edges[i]!.pin === pin) return edges[i]!.at; return -Infinity; };
const percent = (level: number) => `${Math.round(level * 100)}%`;
/** What's on a part's wires. */
function wiresOf({ kind, pins }: Part, chip: Chip, world: World): string {
  if (kind === 'battery') return `VSYS: ${(world.mA ?? 0).toFixed(1)} mA`;
  if (!pins.length) return '';
  const name = pins.length > 1 ? `pins ${pins[0]}\u2013${pins.at(-1)}` : `pin ${pins[0]}`;
  if (kind === 'lens' && (world.speed ?? 0) > 5) return `${name}: ticking`;
  if (kind === 'probe' || kind === 'swell' || kind === 'daylight' || kind === 'heat' || kind === 'eye') return `${name}: ${((world.millivolts?.(pins[0]!) ?? 0) / 1000).toFixed(2)} V`;
  return `${name}: ${chip.counter(pins[0]!) ? percent(chip.level(pins[0]!)) : pins.map(chip.level).join('')}`;
}

export interface Finger { down(): void; up(): void; tap(): void }

export function createTags(stage: LightStage, finger: Finger) {
  const layer = document.getElementById('tags')!, press = button('Button', 'pill press', () => {});

  // held for as long as a finger, the mouse or a key is down
  let handled = false;
  const down = () => { handled = true; finger.down(); };
  press.addEventListener('pointerdown', e => { if (e.button === 0) { press.setPointerCapture(e.pointerId); down(); } });
  press.addEventListener('keydown', e => {
    if (e.repeat) { if (e.key === 'Enter') e.preventDefault(); } // or the browser clicks again and again, for as long as it's held
    else if (e.key === ' ' || e.key === 'Enter') down();
  });
  press.addEventListener('pointerup', finger.up);
  for (const end of ['pointercancel', 'blur']) press.addEventListener(end, () => { handled = false; finger.up(); }); // no click follows these
  press.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') finger.up(); });
  press.addEventListener('contextmenu', e => e.preventDefault()); // a long press on a phone
  press.addEventListener('click', () => { if (!handled) finger.tap(); handled = false; }); // a screen reader only sends the click

  let built: MachineId | null = null, tags: { part: Part; main: HTMLElement; wires: HTMLElement }[] = [];
  function build({ machine }: Game) {
    built = machine.id;
    tags = machine.parts.map(part => {
      const main = canPress(part) ? press : document.createElement('span'), wires = document.createElement('span');
      if (main !== press) main.className = 'pill';
      wires.className = 'pill small pin';
      wires.hidden = part.kind === 'remote'; // nothing joins it to the board
      return { part, main, wires };
    });
    layer.replaceChildren(...tags.flatMap(t => [t.main, t.wires]));
  }
  const live = (g: Game) => {
    if (built !== g.machine.id) build(g);
    for (const { part, main, wires } of tags) {
      if (main === press) {
        put(press, `${part.name}: ${g.broken === 'button' ? 'stuck down' : (part.states ?? ['up', 'down'])[+g.held]}`);
        press.setAttribute('aria-pressed', String(g.held));
      } else {
        const [says, on] = saysOf(part, g.chip, g.world);
        put(main, says);
        main.classList.toggle('on', on);
      }
      put(wires, wiresOf(part, g.chip, g.world));
      wires.classList.toggle('on', part.pins.some(p => g.chip.level(p)));
    }
  };
  stage.onFrame(() => {
    if (layer.hidden) return;
    const spots = tags.map((_, i) => stage.mat.where(i)), left = (i: number) => spots.filter(s => (s?.x ?? 0) < (spots[i]?.x ?? 0)).length;
    tags.forEach(({ main, wires }, i) => {
      setPlace(main, spots[i]!);
      setPlace(wires, stage.mat.where(i, true));
      main.classList.toggle('raised', tags.length > 3 && left(i) % 2 > 0); // on a phone, four don't fit in one row
    });
  });
  return { live };
}

/** Labels on the things in the lighthouse, for the floor that's in view, and the stairs up and down. */
export function createThings(stage: LightStage, pick: (id: MachineId) => void, climb: (to: Floor) => void) {
  const layer = document.getElementById('things')!;
  let floor: Floor = 'boathouse';
  const tags = MACHINES.map(m => {
    const { id, name } = m;
    const main = button(name[0]!.toUpperCase() + name.slice(1), 'pill', () => pick(id));
    return { id, main, design: isDesign(m) };
  }), steps = ([1, -1] as const).map(way => ({ way, el: button('', 'pill stairs', () => climb(nextTo(floor, way)!)) }));
  layer.append(...tags.map(t => t.main), ...steps.map(s => s.el));
  const follow = () => {
    if (layer.hidden) return;
    for (const { id, main } of tags) if (!main.hidden) setPlace(main, stage.room.where(id));
    for (const { way, el } of steps) if (!el.hidden) setPlace(el, stage.room.where(way > 0 ? 'up' : 'down'));
  };
  stage.onFrame(follow);
  return {
    show(save: Save, on: Floor, next: MachineId | null, picked: MachineId | null) {
      const again = waiting(save);
      floor = on;
      for (const { id, main, design } of tags) {
        const m = save.machines[id];
        main.hidden = floorOf(id) !== floor;
        main.setAttribute('aria-label', `${main.textContent}, ${m?.mended === undefined ? (design ? 'not made yet' : 'broken') : id === again ? 'mended, but it has gone wrong again' : m.on ? 'mended and on' : 'mended and off'}${id === next ? ', best to do next' : ''}`);
        main.setAttribute('aria-pressed', String(id === picked));
        main.classList.toggle('next', id === next);
        main.classList.toggle('again', id === again);
      }
      const onTo = next ? undefined : elsewhere(save, floor), rise = onTo && Math.sign(STOREYS.indexOf(onTo) - STOREYS.indexOf(floor));
      for (const { way, el } of steps) {
        const to = nextTo(floor, way);
        el.hidden = !to;
        if (!to) continue;
        put(el, `${to[0]!.toUpperCase()}${to.slice(1)} ${way > 0 ? '\u2191' : '\u2193'}`);
        el.setAttribute('aria-label', stairs(floor, to));
        el.classList.toggle('next', way === rise);
      }
      follow();
    },
  };
}
