// Joins the lighthouse, the game and what's on screen. Every tap, key and tick of the clock comes through here.
import type { Rect } from '../../../src/scene/camera';
import type { Stage } from '../../../src/scene/stage';
import type { Store } from '../../../src/save/store';
import { createChip, type Chip } from '../chip/chip';
import { compile } from '../chip/compile';
import type { World } from '../chip/world';
import { buttonOf, isMended, outputsOf, pass, play, press, resume, start, type Action, type Game, type GameEvent, type MachineId } from '../game/game';
import { floorOf, MACHINES, machine, roomCard, startsOn, suggested, waiting, type Does, type Floor } from '../machines/lighthouse';
import { keptAs, returned, untouched } from '../machines/relief';
import { emptySave, merge, pack, type Save } from '../save/record';
import type { BenchView } from '../scene/benchView';
import type { TowerView } from '../scene/towerView';
import { createFigures } from './figures';
import { createPanel } from './panel';
import { createSheet } from './sheet';
import { createStrip } from './strip';
import { createTags, createThings } from './tags';

export type LightStage = Stage<BenchView, TowerView, MachineId>;
export type SoundName = GameEvent | 'bell' | 'horn';
export interface App {
  /** Time going by, in seconds. */
  tick(seconds: number): void;
  click(x: number, y: number): void;
  down(x: number, y: number): void;
  up(): void;
  /** Whether there's something to tap here. */
  over(x: number, y: number): boolean;
  free(): Rect;
}

const WONT_SAVE = "This browser won't save your progress, so it will be gone when you close the page.";
const STARTED_OVER = 'The lighthouse was started over in another tab, so this is back to how you first found it.';
const LONGEST_TICK = 0.1; // seconds: a tab that's been in the background carries on, it doesn't catch up
const TAP = 130_000, VISIT = 400_000, SPELL = 4_000_000; // microseconds a quick tap lasts, a press from the lighthouse, and a spell of blowing or warming
const DAWN = [0, 0.08, 0.16, 0.24, 0.32, 1]; // how light it is outside, for each machine that's awake on this floor: halfway there is a muddy colour
const AGAIN = 0.6; // seconds between one ring and the next, for as long as the pin stays on

export function createApp(stage: LightStage, sound: { on: boolean; play(e: SoundName): void }, store: Store<Save>, now: () => number = Date.now): App {
  const stored = store.load();
  let save: Save = stored === 'newer' ? emptySave : stored;
  let open: { id: MachineId; as: string; game: Game } | null = null; // what's on the mat and what it's saved as, or null in the lighthouse
  let picked: MachineId | null = null, said: string | null = null, warning = '', warned = false;
  let holding = false, pressedAt = 0, letGo: number | null = null; // on the chip's clock: when the button went down, and when a tap is over
  let waking: Partial<Record<MachineId, { source: string; chip: Chip; world: World; letGo: number }>> = {}; // mended programs, running in the lighthouse
  let floor: Floor = startsOn(save); // which part of the lighthouse is in view
  const quietFor = new Map<string, number>();
  sound.on = save.sound;

  /** Stores the record, picking up anything another tab has done meanwhile. */
  function keep(next: Save) {
    const again = waiting(next);
    if (again && !next.machines[keptAs(again)]) next = { ...next, machines: { ...next.machines, [keptAs(again)]: untouched(machine(again), now()) } }; // so that no other can take its turn
    const result = store.write(next);
    save = result === 'failed' ? next : result;
    if (open && save.run !== next.run) { // what's on this mat belongs to a lighthouse that has been cleared
      open = { id: open.id, as: open.id, game: start(machine(open.id)) };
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
    // nobody can hold a button and press Run, so one that was left down while stepping comes back up
    if (open.game.held && (action.type === 'run' || action.type === 'load')) take(play(open.game, { type: 'button', down: false }));
    take(play(open.game, action));
    if (action.type !== 'button') letGo = null;
    show();
  }
  /** Makes this the game on the mat, and keeps whatever has changed. */
  function take(game: Game) {
    if (!open) return;
    const { id, as, game: was } = open;
    open = { id, as, game };
    said = null;
    if (game.sheet !== was.sheet || game.loaded !== was.loaded || game.stepId !== was.stepId || game.did.size !== was.did.size) {
      warning = '';
      const machines = { ...save.machines, [as]: pack(game, now(), save.machines[as]) }, first = machines[id];
      if (as !== id && first && isMended(game)) machines[id] = { ...first, mended: game.loaded, changed: Math.max(now(), first.changed + 1) }; // the lighthouse runs whatever worked last
      keep({ ...save, machines });
    }
    if (game.event) sound.play(game.event);
  }

  // the button on the mat: held while the chip runs, and pressed on and off while it's paused
  const finger = {
    down() {
      if (!open || !buttonOf(open.game.machine)) return;
      pressedAt = open.game.chip.now;
      holding = open.game.running;
      letGo = null;
      send({ type: 'button', down: !open.game.held });
    },
    up() {
      if (!open?.game.held || !holding) return;
      holding = false;
      if (!open.game.running) return send({ type: 'button', down: false }); // it stopped while the button was held
      letGo = Math.max(open.game.chip.now, pressedAt + TAP); // however quick the tap, the chip gets a fair look at it
    },
    tap() { finger.down(); finger.up(); },
  };

  /** Puts a machine on the mat: as it was first found, or as the relief keeper left it. */
  function enter(id: MachineId, as: string = id) {
    refresh();
    const was = save.machines[as], it = as === id ? machine(id) : returned(machine(id));
    floor = floorOf(id);
    open = { id, as, game: was ? resume(it, was) : start(it) };
    move('mat', id);
  }
  function leave() {
    const id = open?.id;
    open = null;
    picked = null;
    move('room', id);
  }
  function move(to: 'room' | 'mat', by?: MachineId) {
    said = null;
    warning = '';
    letGo = null;
    stage.go(to, by);
    document.body.classList.toggle('moving', stage.moving); // labels wait until they have something to sit on
    sound.play('place');
    show();
    panel.focus();
  }

  function pick(id: MachineId) {
    picked = id;
    warning = '';
    show();
  }
  function climb(to: Floor) {
    floor = to;
    picked = null;
    warning = '';
    refresh();
    sound.play('place');
    show();
    panel.focus();
  }
  function does(what: Does, id: MachineId) {
    if (what === 'open') return enter(id);
    if (what === 'open again') return enter(id, keptAs(id));
    if (what === 'stairs') return climb(floorOf(id));
    if (what === 'see') { climb(floorOf(id)); return pick(id); }
    if (what === 'press') {
      const w = waking[id], button = buttonOf(machine(id));
      if (w && button) { press(button, w.chip, true); w.letGo = w.chip.now + (button.kind === 'button' || button.kind === 'bucket' ? VISIT : SPELL); }
    } else if (what === 'restart') delete waking[id]; // showing it again gives it a fresh chip
    else if (what === 'put back') {
      refresh();
      const mended = save.machines[id]?.mended, theirs = save.machines[keptAs(id)] ?? untouched(machine(id), now());
      if (mended !== undefined) keep({ ...save, machines: { ...save.machines, [keptAs(id)]: { ...theirs, mended, changed: Math.max(now(), theirs.changed + 1) } } });
    }
    else {
      refresh();
      const m = save.machines[id];
      if (m) keep({ ...save, machines: { ...save.machines, [id]: { ...m, on: !m.on, changed: Math.max(now(), m.changed + 1) } } });
    }
    sound.play('press');
    show();
  }
  function startOver() {
    warning = '';
    keep({ ...emptySave, sound: save.sound, run: Math.max(now(), save.run + 1) });
    picked = null;
    floor = 'boathouse';
    show();
    panel.focus();
  }
  function setSound(on: boolean) {
    sound.on = on;
    keep({ ...save, sound: on });
    show();
  }

  /** Puts each mended program on a chip of its own, or the relief keeper's if they've been at it, and takes away any that are switched off. */
  function wake() {
    const next: typeof waking = {}, again = waiting(save);
    for (const { id, back } of MACHINES) {
      const m = save.machines[id];
      if (m?.mended === undefined || !m.on) continue;
      const source = id === again ? back!.program : m.mended, got = waking[id]?.source === source ? null : compile(source);
      if (!got) next[id] = waking[id];
      else if ('program' in got) { const world = machine(id).world?.(got.program) ?? {}; if ('evening' in world) world.evening = true; next[id] = { source, world, chip: createChip(got.program, world), letGo: 0 }; }
    }
    waking = next;
  }
  /** A bell or a horn sounds when its pin goes on, and again for as long as it stays on. */
  function ring(id: MachineId, chip: Chip, seconds: number) {
    for (const { kind, pins } of outputsOf(machine(id))) {
      if (kind !== 'bell' && kind !== 'horn') continue;
      const key = `${id} ${pins[0]}`, wait = quietFor.get(key) ?? 0, on = chip.level(pins[0]!) === 1;
      if (on && wait <= 0 && !chip.stopped) sound.play(kind);
      quietFor.set(key, !on ? 0 : wait <= 0 ? AGAIN : wait - seconds);
    }
  }

  const panel = createPanel({ send, leave, does, startOver, setSound }), sheet = createSheet(send), strip = createStrip(), figures = createFigures();
  const tags = createTags(stage, finger), things = createThings(stage, pick, climb);
  function show() {
    if (open) {
      const { game } = open;
      stage.mat.show(game);
      sheet.show(game);
      panel.showMat(game, [said ?? game.say, warning].filter(Boolean).join(' ')); // last, so a new card is brought into view
      sheet.tell(game); // after the card, so a screen reader hears what a line did and then what's next
      live(game);
    } else {
      wake();
      panel.showRoom(roomCard(save, picked, floor), warning);
    }
    const next = suggested(save, floor), awake = MACHINES.map(m => m.id).filter(id => save.machines[id]?.mended !== undefined);
    stage.room.show({ floor, next, awake, chips: Object.fromEntries(Object.entries(waking).map(([id, w]) => [id, w.chip])), worlds: Object.fromEntries(Object.entries(waking).map(([id, w]) => [id, w.world])) });
    things.show(save, floor, next, picked);
    panel.showSound(sound.on);
    document.documentElement.style.setProperty('--warmth', String(open ? +isMended(open.game) : DAWN[awake.filter(id => floorOf(id) === floor).length]));
  }
  function live(game: Game) {
    sheet.live(game);
    strip.draw(game);
    figures.live(game);
    tags.live(game);
    panel.live(game);
  }
  show();

  return {
    tick(passed) {
      const seconds = Math.min(LONGEST_TICK, passed), micros = Math.round(seconds * 1e6);
      if (!open) {
        for (const [id, w] of Object.entries(waking) as [MachineId, NonNullable<(typeof waking)[MachineId]>][]) {
          const button = buttonOf(machine(id));
          if (button && w.letGo && w.chip.now >= w.letGo) { press(button, w.chip, false); w.letGo = 0; }
          w.world.tick?.(w.letGo > 0, micros);
          w.chip.run(micros);
          if (w.chip.edges.length > 1000) w.chip.edges.splice(0, 500); // the lighthouse only needs the latest
          if (floorOf(id) === floor) ring(id, w.chip, seconds); // the other floor is out of earshot
        }
        return;
      }
      if (letGo !== null && open.game.chip.now >= letGo) {
        letGo = null;
        send({ type: 'button', down: false });
      }
      if (!open.game.running) return;
      const was = open.game, game = pass(was, micros);
      if (game !== was) { take(game); show(); } else live(game);
      ring(open.id, game.chip, seconds);
    },
    click(x, y) {
      if (stage.moving || open) return;
      const id = stage.room.pick(x, y);
      if (id) pick(id);
    },
    down(x, y) { if (!stage.moving && open && stage.mat.pick(x, y)) finger.down(); },
    up: () => finger.up(),
    over: (x, y) => !stage.moving && !!(open ? stage.mat.pick(x, y) : stage.room.pick(x, y)),
    free: panel.free,
  };
}
