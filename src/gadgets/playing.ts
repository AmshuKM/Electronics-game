// Plays a gadget on a bench of its own, the way a player would. Only tests use this.
import { createBench } from '../bench/bench';
import { helpFor, read, stepOf, type Action, type Gadget } from '../game/game';
import type { Part, PostId } from '../mat/board';
import { pack } from '../save/record';

export function open(gadget: Gadget, from = createBench(gadget)) {
  let b = from;
  const player = {
    get g() { return b.game; }, get bench() { return b; }, get step() { return stepOf(b.game).id; },
    get title() { return read(stepOf(b.game).title, b.game); }, get body() { return read(stepOf(b.game).body, b.game); }, get hints() { return stepOf(b.game).hints.map(h => read(h, b.game)); }, get say() { return b.game.say; },
    /** The card as one piece of text. */
    get card() { return `${player.title} | ${player.body}`; },
    wait(seconds = 0.2) { for (let t = 0; t < seconds - 1e-9; t += 1 / 60) b.tick(1 / 60); return player; },
    /** Lets the trials answer, with the mat's own clock stopped. */
    think() { const { paused } = b; b.paused = true; for (let i = 0; i < 3; i++) b.tick(1 / 60); b.paused = paused; return player; },
    do(...actions: Action[]) { for (const a of actions) b.send(a); return player.think(); },
    measure(red: PostId, black: PostId) { if (b.game.leads.red && !b.game.leads.black) b.send({ type: 'measure', post: b.game.leads.red }); return player.do({ type: 'measure', post: red }, { type: 'measure', post: black }); },
    choose(label: string) { const index = stepOf(b.game).choices?.findIndex(c => c.label === label) ?? -1; if (index < 0) throw new Error(`no "${label}" on "${player.title}"`); return player.do({ type: 'choose', index }); },
    make(id: string): Part { return b.game.gadget.spares.find(s => s.id === id)!.make(); },
    /** Swaps a part for a new one of its kind from the tray. */
    swap(old: string, spare: string) { return player.do({ type: 'swap', id: old, part: player.make(spare) }); },
    put(spare: string, a: PostId, z: PostId) { return player.do({ type: 'place', part: player.make(spare), a, b: z }); },
    lift(...ids: string[]) { return player.do(...ids.map((id): Action => ({ type: 'lift', id }))); },
    test(id: string) { const part = b.game.aside.find(p => p.id === id) ?? b.game.before!.board.placed.find(p => p.part.id === id)!.part; return player.do({ type: 'test', part }); },
    press(id: string) { return player.do({ type: 'press', id }); },
    tap(id: string) { b.tap(id); return player; },
    /** A slide of the light, and the moment that it takes a transistor to follow. */
    sense(level: number) { b.send({ type: 'sense', id: b.game.board.placed.find(p => p.part.kind === 'sensor')!.part.id, level }); return player.wait(1 / 60).think(); },
    turn(ohms: number) { return player.do({ type: 'set', id: 'dial', ohms }); },
    blue(post: PostId | null) { return player.do({ type: 'blue', post }); },
    /** Asks for the next hint, and gives it. */
    stuck() { player.do({ type: 'stuck' }); return b.game.say; },
    walk(on = true) { return player.do({ type: 'walk', on }); },
    get offer() { return helpFor(b.game).says; }, get notes() { return b.game.gadget.notebook!(b.game); },
    /** With the clock 1000 times slower, for this many seconds on the wall. */
    slowly(seconds: number, first: () => void) { b.speed = 0.001; first(); player.wait(seconds); b.speed = 1; return player.think(); },
    amps: (id: string) => Math.abs(b.now!.amps(id)),
    /** Closes the page and opens it again. */
    reload() { b = createBench(gadget, JSON.parse(JSON.stringify(pack(b.game, 1)))); return player.think(); },
  };
  return player.think();
}
