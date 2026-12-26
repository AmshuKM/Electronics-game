// Joins the house, the game, the hands and what's on screen. Every tap and button comes through here.
import type { Bench } from '../bench/bench';
import { roomCard, suggested } from '../gadgets/house';
import { play, resume, start, stepOf, type Action, type Game } from '../game/game';
import type { Part, Placed } from '../mat/board';
import { living } from '../rooms/living';
import { roomCalled, type Room } from '../rooms/rooms';
import { emptySave, merge, pack, type Save } from '../save/record';
import type { openStore } from '../save/store';
import type { Rect } from '../scene/camera';
import { steady } from '../scene/flash';
import type { Spot } from '../scene/matView';
import type { HouseStage } from '../scene/stage';
import { asOurs, gaugeSays } from '../gadgets/gauge';
import { createBars } from './bars';
import { createGuide } from './guide';
import type { Hum, Voice } from './hum';
import { emptyHands, handsAfter, pickUp, tapPart, tapPost } from './hands';
import { createPanel } from './panel';
import type { createSound } from './sound';
import type { Strip } from './strip';
import { createTags, createThings } from './tags';
import { createZoom } from './zoom';

export interface App {
  click(x: number, y: number): void;
  /** A finger has gone down on the painting, or come up. */
  down(x: number, y: number): void;
  up(): void;
  /** Lets time pass on a mat that has a clock. */
  tick(seconds: number): void;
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

const BUDGET = 9; // milliseconds of each frame that a mat with a clock may spend on working itself out

export function createApp(stage: HouseStage, sound: ReturnType<typeof createSound>, store: ReturnType<typeof openStore>, now: () => number = Date.now, first: Room = living, fetchRoom = roomCalled): App {
  const stored = store.load();
  let save: Save = stored === 'newer' ? emptySave : stored;
  let room = first;
  let open: { id: string; game: Game; bench: Bench | null } | null = null; // what's on the mat, or null in the room. Only a mat with rails has a bench
  let strip: Strip | null = null, hum: Hum | null = null, glow = steady(), gauges = '', since = 0, handled = false; // handled: the finger that's down has already done what it was for
  let timing: (() => string | null) | null = null;
  let picked: string | null = null, hands = emptyHands, said: string | null = null, warned = stored === 'newer', warning = warned ? NEWER : '', flipped = false;
  let asked = 0; // which choice opened the building page
  let pressing = ''; // the painted button that a finger is on
  let knob: Placed | null = null; // the trimmer whose slider is open
  sound.on = save.sound;

  /** Stores the record, picking up anything another tab has done meanwhile. */
  function keep(next: Save) {
    const result = store.write(next);
    save = result === 'failed' ? next : result;
    if (open && save.run !== next.run) { // what's on this mat belongs to a house that has been cleared
      open = begin(open.id);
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
  const keepGadget = (id: string, game: Game) => keep({ ...save, gadgets: { ...save.gadgets, [id]: pack(game, now(), save.gadgets[id]) } });

  const send = (action: Action) => {
    if (!open) return;
    const was = open.game;
    const choice = action.type === 'choose' ? stepOf(was).choices?.[action.index] : undefined;
    if (choice?.leave) return leave();
    if (choice?.guide && action.type === 'choose') { asked = action.index; return guide.open(was.board); }
    if (choice?.times) { timing = room.kit!.timing(); return tell('Timing it. This takes a few seconds.'); }
    if (action.type === 'reset-fuse' || action.type === 'undo') flipped = false; // both happen on the front
    after(was, open.bench ? open.bench.send(action) : play(was, action), action);
  };
  /** What to do once an action has changed the game. */
  const after = (was: Game, game: Game, action: Action) => {
    if (!open) return;
    open = { ...open, game };
    hands = handsAfter(hands, action, game);
    if ((action.type === 'set' || action.type === 'sense') && action.held) return showCircuit(game); // nothing is saved, and the card stays as it was, until they let go
    said = null;
    warning = '';
    if (game.board !== was.board || game.aside !== was.aside || game.stepId !== was.stepId || game.did.size !== was.did.size) keepGadget(open.id, game);
    if (game.event) sound.play(game.event);
    show();
  };
  /** A button on the mat that's held for as long as a finger or a key is down. */
  const finger = {
    down: (id: string) => send({ type: 'hold', id, down: true }), up: (id: string) => send({ type: 'hold', id, down: false }),
    tap(id: string) { if (open?.bench) after(open.game, open.bench.tap(id), { type: 'hold', id, down: false }); },
  };
  /** Nobody can be holding anything once the page is out of sight. */
  const letGo = () => { if (open?.bench) after(open.game, open.bench.letGo(), { type: 'hold', id: '', down: false }); };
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

  function begin(id: string) {
    const { gadget } = room.things.find(t => t.id === id)!, was = save.gadgets[id];
    if (!gadget.rails) return { id, game: was ? resume(gadget, was) : start(gadget), bench: null };
    const bench = room.kit!.bench(gadget, was);
    strip ??= room.kit!.strip({ pause(is) { if (open?.bench) { open.bench.paused = is; show(); } }, speed(to) { if (open?.bench) { open.bench.speed = to; show(); } } });
    hum ??= room.kit!.hum();
    glow = steady();
    return { id, game: bench.game, bench };
  }
  function enter(id: string) {
    refresh();
    open = begin(id);
    move('mat', id);
  }
  /** Goes to another room. The one that was here is freed. */
  async function visit(id: string) {
    const to = await fetchRoom(id);
    stage.enter(to);
    room = to;
    if (save.room !== to.id) keep({ ...save, room: to.id });
    move('room');
  }
  function leave() {
    const id = open?.id;
    open = null;
    picked = null;
    timing = null;
    hum?.play(new Map());
    if (room.only) return void visit(room.only.back);
    move('room', id);
  }
  function move(to: 'room' | 'mat', by?: string) {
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

  function pick(id: string) {
    picked = id;
    warning = '';
    show();
  }
  function toggle(id: string) {
    refresh();
    const g = save.gadgets[id];
    if (!g) return show();
    keep({ ...save, gadgets: { ...save.gadgets, [id]: { ...g, on: !g.on, changed: Math.max(now(), g.changed + 1) } } });
    sound.play('press');
    show();
  }
  function startOver() {
    warning = '';
    keep({ ...emptySave, sound: save.sound, room: save.room, run: Math.max(now(), save.run + 1) });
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

  const panel = createPanel({ send, hold, test, leave, setSound, startOver, open: enter, toggle, flip, step: times => zooming.step(times), whole: () => zooming.reset() }), tags = createTags(stage, tap, send, finger), things = createThings(stage, pick);
  const guide = createGuide(() => panel.focusChoice(asked)), bars = createBars(tell), zooming = createZoom({
    box: () => (!open || stage.moving ? null : flipped ? panel.back() : stage.mat.box()),
    free: panel.free,
    show(zoom) { stage.mat.zoom(zoom); panel.showZoom(zoom); },
  });
  const isOn = (id: string) => !!save.gadgets[id]?.on;
  /** The game with what the mat reads now, for anything that's written down. */
  const asItIs = (game: Game): Game => (open?.bench ? { ...game, reading: open.bench.steady } : game);
  /** The mat, its labels, and the trimmer's slider if that's open. */
  function showCircuit(at: Game) {
    const game = asItIs(at);
    stage.mat.show(game);
    const was = knob;
    knob = game.board.placed.find(p => p.part.id === hands.selected && (p.part.kind === 'trimmer' || p.part.kind === 'sensor')) ?? null;
    const left = panel.showTurning(game, knob);
    tags.show(game, hands);
    if (left && was) tags.focus(was, hands);
  }
  function show() {
    if (open) {
      panel.showMat(asItIs(open.game), hands, [said ?? open.game.say, warning].filter(Boolean).join(' '), flipped, room.kit?.symbols);
      showCircuit(open.game);
    } else if (!room.only) panel.showRoom(roomCard(save, picked, room), warning);
    strip?.show(open?.bench ?? null);
    bars.show(open?.game ?? null);
    const next = suggested(save, room), ids = room.things.map(t => t.id);
    stage.room.show({ on: ids.filter(isOn), next, ...(room.things.some(t => t.brief && save.gadgets[t.id]?.fixed) && { made: true as const }) });
    if (!room.only) things.show(save, next, picked, room);
    panel.showSound(sound.on);
    if (!open?.bench) warm(open ? open.game.gadget.warmth(open.game) : room.warmth(isOn)); // where there's a clock, tick() sees to it
  }
  const warm = (warmth: number) => document.documentElement.style.setProperty('--warmth', warmth.toFixed(3));

  /** What can be heard on the mat: louder with more current, and higher as a motor turns faster. */
  function voices({ game, flow }: Bench): Map<string, Voice> {
    const all = new Map<string, Voice>(), mean = (of: (r: Bench['flow'][number]) => number) => flow.reduce((sum, r) => sum + of(r), 0) / Math.max(1, flow.length);
    for (const { part } of game.board.placed) {
      if (part.kind === 'sounder') { const amps = mean(r => Math.abs(r.amps(part.id))); if (amps > 0.005) all.set(part.id, { kind: part.sound, level: amps / 0.029, hertz: part.sound === 'chime' ? 523 : 410 }); }
      if (part.kind === 'motor') { const speed = Math.abs(mean(r => r.speed?.(part.id) ?? 0)); if (speed > 8) all.set(part.id, { kind: 'motor', level: speed / 200, hertz: 55 + speed * 0.7 }); }
    }
    return all;
  }
  function tick(passed: number) {
    if (!open?.bench || stage.moving) return;
    const { bench } = open, was = open.game, from = performance.now(), enough = (share = 1) => performance.now() - from > BUDGET * share;
    if (timing) { // the mat waits, so that the two don't get in each other's way
      let says: string | null = null;
      while (!says && !enough()) says = timing();
      if (says) { timing = null; tell(says); }
      return;
    }
    const game = bench.tick(passed, enough);
    if (game !== was) {
      open = { ...open, game };
      if (game.board !== was.board || game.stepId !== was.stepId || game.did.size !== was.did.size || game.found.mended !== was.found.mended) keepGadget(open.id, game);
      if (game.event && game.event !== was.event) sound.play(game.event);
      show();
    }
    stage.mat.live(game, bench.flow, passed, bench.paused ? 0 : bench.speed);
    strip!.tick(passed);
    hum!.play(sound.on && !bench.paused && bench.speed >= 1 ? voices(bench) : new Map());
    warm(glow(bench.now ? game.gadget.warmth({ ...game, reading: bench.now }) : 0, passed));
    if ((since += passed) < 0.25) return;
    since = 0;
    const reads = game.board.placed.flatMap(({ part, a, b }) => (part.kind === 'gauge' ? [gaugeSays(asOurs(bench.steady?.volts(a, b) ?? 0, part.full))] : [])).join();
    if (reads !== gauges || flipped) { gauges = reads; show(); } // a gauge's label says what it shows, and so does the back of the mat
  }
  if (first.only) enter(first.only.opens); else show();
  addEventListener('blur', letGo);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { letGo(); hum?.play(new Map()); } });

  return {
    tick,
    down(x, y) {
      handled = false;
      if (!open?.bench || stage.moving || flipped || hands.holding) return;
      const spot = stage.mat.pick(x, y), part = spot && 'part' in spot ? open.game.board.placed.find(p => p.part.id === spot.part)?.part : null;
      if (part?.kind === 'button') { handled = true; pressing = part.id; finger.down(part.id); }
    },
    up() { if (pressing) { const id = pressing; pressing = ''; finger.up(id); } },
    click(x, y) {
      if (stage.moving || handled) return void (handled = false);
      if (open) { const spot = stage.mat.pick(x, y); if (spot) tap(spot); return; }
      const id = stage.room.pick(x, y);
      if (id) pick(id);
    },
    over: (x, y) => !stage.moving && !flipped && !!(open ? stage.mat.pick(x, y) : stage.room.pick(x, y)),
    escape: () => { if (guide.isOpen) guide.close(); else if (open) { panel.putAway(); hold(null); } },
    free: panel.free,
  };
}
