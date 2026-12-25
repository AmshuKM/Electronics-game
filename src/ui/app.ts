// Joins the house, the game, the hands and what's on screen. Every tap and button comes through here.
import { roomCard, suggested, THINGS, type ThingId } from '../gadgets/house';
import { play, resume, start, stepOf, type Action, type Game } from '../game/game';
import type { Part, Placed } from '../mat/board';
import { emptySave, merge, pack, type Save } from '../save/record';
import type { openStore } from '../save/store';
import type { Rect } from '../scene/camera';
import type { Spot } from '../scene/matView';
import type { Stage } from '../scene/stage';
import { createBars } from './bars';
import { createGuide } from './guide';
import { emptyHands, handsAfter, pickUp, tapPart, tapPost } from './hands';
import { createPanel } from './panel';
import type { createSound } from './sound';
import { createTags, createThings } from './tags';
import { createZoom } from './zoom';

export interface App {
  click(x: number, y: number): void;
  /** Whether there's something to tap here. */
  over(x: number, y: number): boolean;
  escape(): void;
  free(): Rect;
}

const WONT_SAVE = "This browser won't save your progress, so it will be gone when you close the page.";
const NEWER = 'Your progress was saved by a newer version of the game. Reload this page to get it back. Until then, nothing you do here is saved.';
const NOT_CLEARED = "Your saved progress couldn't be cleared, so it will be back when you reload this page.";
const STARTED_OVER = 'The house was started over in another tab, so this is back to how you first found it.';
const NOTHING_TO_TEST = 'Lift a part off the mat to test it here.';

export function createApp(stage: Stage, sound: ReturnType<typeof createSound>, store: ReturnType<typeof openStore>, now: () => number = Date.now): App {
  const stored = store.load();
  let save: Save = stored === 'newer' ? emptySave : stored;
  let open: { id: ThingId; game: Game } | null = null; // what's on the mat, or null in the room
  let picked: ThingId | null = null, hands = emptyHands, said: string | null = null, warned = stored === 'newer', warning = warned ? NEWER : '', flipped = false;
  let asked = 0; // which choice opened the building page
  let knob: Placed | null = null; // the trimmer whose slider is open
  sound.on = save.sound;

  /** Stores the record, picking up anything another tab has done meanwhile. */
  function keep(next: Save) {
    const result = store.write(next);
    save = result === 'failed' ? next : result;
    if (open && save.run !== next.run) { // what's on this mat belongs to a house that has been cleared
      open = { ...open, game: start(open.game.gadget) };
      hands = emptyHands;
      said = STARTED_OVER;
    }
    if (result === 'failed' && !warned) { warned = true; warning = store.load() === 'newer' ? NEWER : WONT_SAVE; }
  }
  /** Another tab may have moved things on since this one last looked. */
  function refresh() {
    const latest = store.load();
    if (latest !== 'newer') save = merge(latest, save);
  }
  const keepGadget = (id: ThingId, game: Game) => keep({ ...save, gadgets: { ...save.gadgets, [id]: pack(game, now(), save.gadgets[id]) } });

  const send = (action: Action) => {
    if (!open) return;
    const was = open.game;
    const choice = action.type === 'choose' ? stepOf(was).choices?.[action.index] : undefined;
    if (choice?.leave) return leave();
    if (choice?.guide && action.type === 'choose') { asked = action.index; return guide.open(was.board); }
    if (action.type === 'reset-fuse' || action.type === 'undo') flipped = false; // both happen on the front
    const game = play(was, action);
    open = { ...open, game };
    hands = handsAfter(hands, action, game);
    if (action.type === 'set' && action.held) return showCircuit(game); // nothing is saved, and the card stays as it was, until they let go
    said = null;
    warning = '';
    if (game.board !== was.board || game.aside !== was.aside || game.stepId !== was.stepId || game.did.size !== was.did.size) keepGadget(open.id, game);
    if (game.event) sound.play(game.event);
    show();
  };
  const tell = (what: string) => { said = what; show(); };
  const tap = (spot: Spot) => {
    if (!open || flipped) return;
    const { game } = open;
    if ('fuse' in spot) {
      if (game.board.fuse === 'popped') send({ type: 'reset-fuse' });
      return;
    }
    if ('meter' in spot) return test();
    const t = 'post' in spot ? tapPost(game, hands, spot.post) : tapPart(game, hands, spot.part);
    if (t.action) return send(t.action);
    hands = t.hands;
    said = t.say;
    show();
  };
  const hold = (part: Part | null) => {
    hands = part ? pickUp(hands, part) : emptyHands;
    said = null;
    show();
  };
  const test = () => {
    if (open?.game.gadget.meter !== 'two leads') return;
    if (hands.holding) send({ type: 'test', part: hands.holding });
    else tell(NOTHING_TO_TEST);
  };

  function enter(id: ThingId) {
    const { gadget } = THINGS.find(t => t.id === id)!;
    refresh();
    const was = save.gadgets[id];
    open = { id, game: was ? resume(gadget, was) : start(gadget) };
    move('mat', id);
  }
  function leave() {
    const id = open?.id;
    open = null;
    picked = null;
    move('room', id);
  }
  function move(to: 'room' | 'mat', by?: ThingId) {
    flipped = false;
    zooming.reset();
    hands = emptyHands; // an original part that was in hand is also in the tray, so nothing is lost
    said = null;
    warning = '';
    stage.go(to, by);
    document.body.classList.toggle('moving', stage.moving); // labels wait until they have something to sit on
    sound.play('place');
    show();
    panel.focus();
  }

  function pick(id: ThingId) {
    picked = id;
    warning = '';
    show();
  }
  function toggle(id: ThingId) {
    refresh();
    const g = save.gadgets[id];
    if (!g) return show();
    keep({ ...save, gadgets: { ...save.gadgets, [id]: { ...g, on: !g.on, changed: Math.max(now(), g.changed + 1) } } });
    sound.play('press');
    show();
  }
  function startOver() {
    warning = '';
    keep({ ...emptySave, sound: save.sound, run: Math.max(now(), save.run + 1) });
    const left = store.load();
    if (left === 'newer' || Object.keys(left.gadgets).length) warning = NOT_CLEARED;
    picked = null;
    show();
    panel.focus();
  }
  function flip() {
    flipped = !flipped;
    zooming.reset();
    show();
  }
  function setSound(on: boolean) {
    sound.on = on;
    keep({ ...save, sound: on });
    show();
  }

  const panel = createPanel({ send, hold, test, leave, setSound, startOver, open: enter, toggle, flip, step: times => zooming.step(times), whole: () => zooming.reset() }), tags = createTags(stage, tap, send), things = createThings(stage, pick);
  const guide = createGuide(() => panel.focusChoice(asked)), bars = createBars(tell), zooming = createZoom({
    box: () => (!open || stage.moving ? null : flipped ? panel.back() : stage.mat.box()),
    free: panel.free,
    show(zoom) { stage.mat.zoom(zoom); panel.showZoom(zoom); },
  });
  const isOn = (id: ThingId) => !!save.gadgets[id]?.on;
  /** The mat, its labels, and the trimmer's slider if that's open. */
  function showCircuit(game: Game) {
    stage.mat.show(game);
    const was = knob;
    knob = game.board.placed.find(p => p.part.id === hands.selected && p.part.kind === 'trimmer') ?? null;
    const left = panel.showTurning(game, knob);
    tags.show(game, hands);
    if (left && was) tags.focus(was, hands);
  }
  function show() {
    if (open) {
      panel.showMat(open.game, hands, [said ?? open.game.say, warning].filter(Boolean).join(' '), flipped);
      showCircuit(open.game);
    } else panel.showRoom(roomCard(save, picked), warning);
    bars.show(open?.game ?? null);
    const next = suggested(save), ids = THINGS.map(t => t.id);
    stage.room.show({ on: ids.filter(isOn), next, ...(save.gadgets.book?.fixed && { made: true as const }) });
    things.show(save, next, picked);
    panel.showSound(sound.on);
    const warmth = open ? open.game.gadget.warmth(open.game) : Math.min(1, +isOn('lamp') + +isOn('lights') * 0.3);
    document.documentElement.style.setProperty('--warmth', warmth.toFixed(3));
  }
  show();

  return {
    click(x, y) {
      if (stage.moving) return;
      if (open) { const spot = stage.mat.pick(x, y); if (spot) tap(spot); return; }
      const id = stage.room.pick(x, y);
      if (id) pick(id);
    },
    over: (x, y) => !stage.moving && !flipped && !!(open ? stage.mat.pick(x, y) : stage.room.pick(x, y)),
    escape: () => { if (guide.isOpen) guide.close(); else if (open) hold(null); },
    free: panel.free,
  };
}
