// Joins the city, the game and what's on screen. Every tap, stroke and key comes through here.
import type { Rect } from '../../../src/scene/camera';
import type { Stage } from '../../../src/scene/stage';
import { pinched, WHOLE } from '../../../src/scene/zoom';
import type { Store } from '../../../src/save/store';
import { circuitOf, settle, valueOf } from '../chip/circuit';
import type { Spot } from '../chip/drawing';
import { chip, chipsIn, cityCard, isAwake, startsIn, suggested, type CityCard } from '../chips/city';
import { describe, isMended, outputOf, play, resume, start, sizeFor, type Action, type ChipId, type District, type Game, type GameEvent } from '../game/game';
import { emptySave, merge, pack, type Save } from '../save/record';
import type { CityView } from '../scene/cityView';
import { brightness } from '../scene/models';
import type { TileView } from '../scene/tileView';
import { createPanel } from './panel';
import { createTags, createThings } from './tags';
import { createTray } from './tray';

export type CityStage = Stage<TileView, CityView, ChipId>;
export type SoundName = GameEvent | 'bell';
interface Point { x: number; y: number }
export interface App {
  down(x: number, y: number): void;
  /** The pointer has moved. A mouse shows which square it's over, even when it isn't drawing. */
  move(x: number, y: number, isMouse: boolean): void;
  up(): void;
  /** A second finger has landed, so the first one wasn't drawing after all. */
  cancel(): void;
  /** Two fingers, or the wheel: what was at one place in the window goes to another, this many times bigger. */
  pinch(at: Point, to: Point, times: number): void;
  click(x: number, y: number): void;
  /** Whether there's something to tap here. */
  over(x: number, y: number): boolean;
  free(): Rect;
}

const WONT_SAVE = "This browser won't save your progress, so it will be gone when you close the page.";
const STARTED_OVER = 'The city was started over in another tab, so this is back to how you first found it.';
const DAWN = [0, 0.08, 0.16, 0.24, 0.32, 1]; // how light it is, for each chip that's awake: halfway there is a muddy colour

/** The squares between two, one step at a time and never cornerwise, so that a quick stroke leaves no gaps. */
export function between([ax, ay]: Spot, [bx, by]: Spot): Spot[] {
  const spots: Spot[] = [], wide = Math.abs(bx - ax), tall = Math.abs(by - ay), sx = Math.sign(bx - ax), sy = Math.sign(by - ay);
  for (let x = 0, y = 0; x < wide || y < tall;) {
    if ((x + 0.5) * tall < (y + 0.5) * wide) x++; else y++;
    spots.push([ax + x * sx, ay + y * sy]);
  }
  return spots;
}

export function createApp(stage: CityStage, sound: { on: boolean; play(e: SoundName): void }, store: Store<Save>, now: () => number = Date.now): App {
  const stored = store.load();
  let save: Save = stored === 'newer' ? emptySave : stored;
  let open: Game | null = null; // what's on the mat, or null in the city
  let district = startsIn(save), zoom = WHOLE; // which part of the city is showing, and how close the mat is
  let picked: ChipId | null = null, said: string | null = null, warning = '', warned = false;
  let finger: Point | null = null; // where the pointer was a moment ago, while it's down
  let last: Spot | null = null, cursor: Spot | null = null; // where the pointer's stroke has got to, and the square that's marked
  const visiting = new Set<ChipId>(); // the ones whose inputs have been changed for a while, in the city
  sound.on = save.sound;

  /** Stores the record, picking up anything another tab has done meanwhile. */
  function keep(next: Save) {
    const result = store.write(next);
    save = result === 'failed' ? next : result;
    if (open && save.run !== next.run) { // what's on this mat belongs to a city that has been cleared
      open = start(open.chip);
      said = STARTED_OVER;
    }
    if (result === 'failed' && !warned) { warned = true; warning = WONT_SAVE; }
  }
  /** Another tab may have moved things on since this one last looked. */
  function refresh() {
    const latest = store.load();
    if (latest !== 'newer') save = merge(latest, save);
  }

  function send(action: Action) {
    if (!open) return;
    const was = open, game = open = play(open, action), { id } = game.chip;
    said = null;
    if (game.drawing !== was.drawing || game.stepId !== was.stepId || game.did.size !== was.did.size) {
      warning = '';
      keep({ ...save, chips: { ...save.chips, [id]: pack(game, now(), save.chips[id]) } });
    }
    if (game.event) sound.play(game.event);
    if (id === 'alarm' && game !== was && valueOf(outputOf(game)) === 1 && valueOf(outputOf(was)) !== 1) sound.play('bell');
    show();
  }
  function mark(spot: Spot | null) {
    if (cursor?.[0] === spot?.[0] && cursor?.[1] === spot?.[1]) return;
    cursor = spot;
    if (open) stage.mat.show(open, cursor);
  }
  const middle = ({ x, y, width, height }: Rect): Point => ({ x: x + width / 2, y: y + height / 2 });
  function setZoom(to: typeof WHOLE) {
    zoom = to;
    stage.mat.zoom(zoom);
    panel.showZoom(zoom);
  }
  /** Brings a square into view, for somebody drawing by keyboard on a mat that's zoomed in. */
  function reveal([x, y]: Spot) {
    if (!open || zoom.by === 1) return;
    const { wide, tall } = sizeFor(open.chip), tile = stage.mat.frame(), seen = panel.free(), at = { x: tile.x + ((x + 0.5) / wide) * tile.width, y: tile.y + ((y + 0.5) / tall) * tile.height };
    if (at.x < seen.x || at.x > seen.x + seen.width || at.y < seen.y || at.y > seen.y + seen.height) setZoom(pinched(zoom, seen, at, middle(seen), 1));
  }

  function enter(id: ChipId) {
    refresh();
    const was = save.chips[id];
    open = was ? resume(chip(id), was) : start(chip(id));
    move('mat', id);
  }
  function leave() {
    const id = open?.chip.id;
    open = null;
    picked = null;
    move('room', id);
  }
  function move(to: 'room' | 'mat', by?: ChipId) {
    said = null;
    warning = '';
    last = cursor = null;
    setZoom(WHOLE);
    stage.go(to, by);
    document.body.classList.toggle('moving', stage.moving); // labels wait until they have something to sit on
    sound.play('place');
    show();
    panel.focus();
  }

  function pick(id: ChipId) {
    picked = id;
    warning = '';
    show();
  }
  function does({ does: what, to }: CityCard['buttons'][number]) {
    if (what === 'go') {
      district = to as District;
      picked = null;
      sound.play('press');
      return show();
    }
    const id = to as ChipId;
    if (what === 'open') return enter(id);
    if (!visiting.delete(id)) visiting.add(id);
    sound.play('press');
    if (id === 'alarm' && worked(id)! > 0) sound.play('bell');
    show();
  }
  function startOver() {
    warning = '';
    keep({ ...emptySave, sound: save.sound, run: Math.max(now(), save.run + 1) });
    picked = null;
    district = 1;
    visiting.clear();
    show();
    panel.focus();
  }
  function setSound(on: boolean) {
    sound.on = on;
    keep({ ...save, sound: on });
    show();
  }

  /** How brightly the learner's own drawing works its thing in the city, or undefined if it's still broken. */
  function worked(id: ChipId): number | undefined {
    const mended = save.chips[id]?.mended, { pads, usually, visit } = chip(id);
    if (mended === undefined) return undefined;
    const circuit = circuitOf(mended, pads);
    return brightness(outputOf({ circuit, now: settle(circuit, visiting.has(id) ? visit.inputs : usually) }));
  }

  const panel = createPanel({ send, leave, does, startOver, setSound, zoom(times) { const free = panel.free(); setZoom(times ? pinched(zoom, free, middle(free), middle(free), times) : WHOLE); } }), tray = createTray(send), told = document.getElementById('told')!;
  const tags = createTags(stage, index => send({ type: 'input', index }), {
    draw: (spots, begins) => send({ type: 'draw', spots, start: begins }),
    at(spot) {
      mark(spot);
      if (spot) reveal(spot);
      if (spot && open) told.textContent = `Row ${spot[1] + 1}, square ${spot[0] + 1}. ${describe(open, spot)}`;
    },
  });
  const things = createThings(stage, pick);
  function show() {
    const awake = chipsIn(district).map(c => c.id).filter(id => isAwake(save, id)), next = suggested(save, district);
    if (open) {
      stage.mat.show(open, cursor);
      tray.show(open);
      tags.show(open);
      panel.showMat(open, [said ?? open.say, warning].filter(Boolean).join(' '));
    } else panel.showRoom(cityCard(save, district, picked, visiting), district, warning);
    stage.room.show({ district, next, awake, power: Object.fromEntries(awake.map(id => [id, worked(id)!])) });
    things.show(save, district, next, picked);
    panel.showSound(sound.on);
    document.documentElement.style.setProperty('--warmth', String(open ? +isMended(open) : DAWN[awake.length]));
  }
  show();

  return {
    down(x, y) {
      if (stage.moving || !open) return;
      finger = { x, y };
      const spot = stage.mat.spotAt(x, y);
      if (spot) {
        last = spot;
        mark(spot);
        return send({ type: 'draw', spots: [spot], start: true });
      }
      const index = stage.mat.leverAt(x, y);
      if (index !== null) send({ type: 'input', index });
    },
    move(x, y, isMouse) {
      if (stage.moving || !open || (!last && !isMouse)) return;
      if (finger && zoom.by > 1 && open.tool === 'look') { // looking only takes a tap, so a drag moves the mat, for anybody who can't use two fingers
        setZoom(pinched(zoom, panel.free(), finger, { x, y }, 1));
        finger = { x, y };
        return;
      }
      const spot = stage.mat.spotAt(x, y);
      if (last && spot && (spot[0] !== last[0] || spot[1] !== last[1])) {
        const spots = between(last, spot);
        last = spot;
        send({ type: 'draw', spots, start: false });
      }
      mark(spot);
    },
    up() { last = finger = null; },
    cancel() {
      if (last && open?.marked) send({ type: 'undo' });
      last = finger = null;
      mark(null);
    },
    pinch(at, to, times) { if (open && !stage.moving) setZoom(pinched(zoom, panel.free(), at, to, times)); },
    click(x, y) {
      if (stage.moving || open) return;
      const id = stage.room.pick(x, y);
      if (id) pick(id);
    },
    over: (x, y) => !stage.moving && (open ? stage.mat.spotAt(x, y) !== null || stage.mat.leverAt(x, y) !== null : stage.room.pick(x, y) !== null),
    free: panel.free,
  };
}
