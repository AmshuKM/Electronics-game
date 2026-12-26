// Owns the canvas and the frame loop. Shows the room or the mat, and moves between them.
import { ACESFilmicToneMapping, Light, MathUtils, Mesh, Sprite, Texture, WebGLRenderer, type Material, type Object3D } from 'three';
import { finish } from '../bench/slices';
import type { ThingId } from '../gadgets/house';
import type { Room } from '../rooms/rooms';
import type { Rect, View } from './camera';
import type { MatView } from './matView';
import type { RoomScene, RoomView } from './roomView';

export interface Stage<Mat = MatView, Room = RoomView, Thing = ThingId> {
  mat: Mat;
  room: Room;
  /** True from the moment something is opened or closed until it has arrived. */
  readonly moving: boolean;
  go(to: 'room' | 'mat', by?: Thing): void;
  /** Fits whichever is showing into this part of the window. */
  frame(free: Rect): void;
  /** Runs after each drawn frame. */
  onFrame(fn: () => void): void;
}

const TRIP = 1.1, CUT = 0.55; // seconds between room and mat, and how far along one gives way to the other
const OUT = 1.5, IN = 0.6; // seconds to go out of one room, and to come into the next
const SLICE = 5, HIDDEN = 24; // milliseconds of each frame that go on building the next room: while this one can be seen, and once it can't
const { smoothstep } = MathUtils;

/** The house's stage, which shows one room at a time and the kind of mat that goes with it. */
export type HouseStage = Stage<MatView, RoomView<string>, string> & { enter(room: Room, by?: string): Promise<void> };
/** Throws if the browser has no WebGL. */
export function createStage(canvas: HTMLCanvasElement, calm: boolean, room: Room): HouseStage {
  const stage = stageFor<MatView & View, string, RoomScene<string>>(canvas, calm, room.mat(calm), finish(room.view(calm)), room.only ? 1 : 0);
  function* made(to: Room) { const view = yield* to.view(calm); yield; return { mat: to.mat(calm), room: view }; }
  return Object.assign(stage, { enter: (to: Room, by?: string) => stage.pass(made(to), by) });
}

/** Lets go of every shape and picture in a scene. Paints are shared, and any that are used again are sent to the screen again by themselves. */
export function freeScene(scene: Object3D) {
  scene.traverse(o => {
    if (o instanceof Mesh || o instanceof Sprite) {
      o.geometry.dispose();
      for (const m of [o.material].flat() as Material[]) { for (const value of Object.values(m)) if (value instanceof Texture) value.dispose(); m.dispose(); }
    }
    if (o instanceof Light) o.dispose();
  });
}

/** The same stage for any two views, so the lighthouse can share it. */
export function stageFor<Mat extends View, Thing, Room extends View & { towards(thing: Thing): void; approach(near: number): void; swing?(by: number): void }>(canvas: HTMLCanvasElement, calm: boolean, mat: Mat, room: Room, from: 0 | 1 = 0): Stage<Mat, Room, Thing> & { change(to: { mat: Mat; room: Room }): void; pass(make: Generator<void, { mat: Mat; room: Room }>, by?: Thing): Promise<void> } {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false; // only when shapes move, or a phone would redraw every shadow for a twinkle
  renderer.toneMapping = ACESFilmicToneMapping;

  const listeners: (() => void)[] = [];
  let trip: number = from, goal = from; // 0 is the room, 1 is the mat
  const waiting: { mat?: Mat; room?: Room } = {}; // to take the place of one that's still on show
  function swap(which: 'mat' | 'room') {
    if (which === 'mat' && waiting.mat) { freeScene(mat.scene); mat = waiting.mat; delete waiting.mat; }
    if (which === 'room' && waiting.room) { freeScene(room.scene); room = waiting.room; delete waiting.room; }
    wake();
  }
  /** On the way to another room, which is being built meanwhile. at runs from 0 to 1 on the way out, and then on to 2 on the way in. */
  let leaving: { at: number; door: boolean; make: Generator<void, { mat: Mat; room: Room }>; made?: { mat: Mat; room: Room }; done(): void; failed(why: unknown): void } | null = null;
  /** Moves the trip on, and builds a little more. */
  function journey(passed: number) {
    const l = leaving!, until = performance.now() + (l.at < 1 ? SLICE : HIDDEN);
    try { while (!l.made && performance.now() < until) { const { done, value } = l.make.next(); if (done) l.made = value; } }
    catch (why) { leaving = null; room.swing?.(0); wake(); return l.failed(why); }
    if (l.at < 1) {
      l.at = calm ? 1 : Math.min(1, l.at + Math.min(0.1, passed) / OUT);
      if (l.door) room.swing?.(smoothstep(l.at, 0.15, 0.85));
    } else if (l.made && trip >= 0) {
      if (waiting.mat || waiting.room || l.made.room !== room) { Object.assign(waiting, l.made); trip = goal = 0; swap('mat'); swap('room'); free = want; l.done(); }
      l.at = calm ? 2 : Math.min(2, l.at + Math.min(0.05, passed) / IN);
      if (l.at >= 2) leaving = null;
    }
    wake();
  }
  let free: Rect | null = null, want: Rect | null = null, sized = '', last = performance.now(), awake = true, fade = 1;
  const wake = () => { awake = true; };
  canvas.addEventListener('webglcontextrestored', wake);

  function frame(rect: Rect) {
    const size = `${innerWidth}x${innerHeight}`;
    want = rect;
    if (!free || calm || size !== sized) {
      if (size !== sized) renderer.setSize(innerWidth, innerHeight, false);
      sized = size;
      free = rect;
    }
    wake();
  }

  function draw(now: number) {
    requestAnimationFrame(draw);
    const passed = Math.max(0, now - last) / 1000, dt = Math.min(0.05, passed), was = trip < CUT ? room : mat;
    last = now;
    if (!free || !want) return;
    if (leaving) journey(passed);

    if (trip !== goal) {
      const step = calm ? 1 : Math.min(0.25, passed) / TRIP;
      trip = goal ? Math.min(1, trip + step) : Math.max(0, trip - step);
      wake();
    }
    if (waiting.mat && trip < CUT) swap('mat');
    if (waiting.room && trip >= CUT) swap('room');
    const view = trip < CUT ? room : mat;
    room.approach(calm ? 0 : leaving?.door && leaving.at < 1 ? smoothstep(leaving.at, 0, 1) * 0.9 : smoothstep(trip, 0, CUT));
    if (view !== was) free = want; // the card and tray have changed size meanwhile, and nobody can see the jump
    else if (free !== want) {
      const from = free, to = want, k = 1 - Math.exp(-dt * 9), part = (n: keyof Rect) => from[n] + (to[n] - from[n]) * k;
      const there = (['x', 'y', 'width', 'height'] as const).every(n => Math.abs(to[n] - from[n]) < 0.5);
      free = there ? to : { x: part('x'), y: part('y'), width: part('width'), height: part('height') };
      wake();
    }

    const how = view.tick(dt);
    if (!awake && how === 'still') return; // nothing is changing, so don't drain a phone's battery
    view.point(free);
    const shows = leaving ? (leaving.at < 1 ? 1 - smoothstep(leaving.at, 0.6, 1) : smoothstep(leaving.at, 1, 2)) : calm || trip === goal ? 1 : trip < CUT ? 1 - smoothstep(trip, CUT - 0.2, CUT) : smoothstep(trip, CUT, CUT + 0.3);
    if (shows !== fade) canvas.style.opacity = String((fade = shows));
    renderer.shadowMap.needsUpdate = awake || how === 'moving';
    awake = false;
    view.scene.updateMatrixWorld();
    renderer.render(view.scene, view.camera);
    for (const fn of listeners) fn();
  }
  requestAnimationFrame(draw);

  return {
    get mat() { return mat; }, get room() { return room; }, frame,
    /** Puts another mat and room in place of these. Whichever is on show stays until it's out of sight. */
    change(to) { Object.assign(waiting, to); swap(trip < CUT ? 'mat' : 'room'); },
    get moving() { return trip !== goal || !!leaving; },
    /** Out of this room and into another, by way of a door if there is one. It's built meanwhile, and nothing of this one goes until it's there. */
    pass(make, by) {
      if (leaving && leaving.made?.room !== room) return Promise.reject(new Error('already on the way')); // while the next room is only fading in, it can be left again
      return new Promise((done, failed) => { leaving = { at: 0, door: by !== undefined && trip < CUT, make, done, failed }; if (by !== undefined) room.towards(by); wake(); });
    },
    go(to, by) {
      swap(to); // it has to be the right one by the time it's in sight
      goal = to === 'mat' ? 1 : 0;
      if (by) room.towards(by);
      wake();
    },
    onFrame: fn => { listeners.push(fn); },
  };
}
