# Stage 1: Simulator, Mat and Reading Lamp Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A web page where someone finds and fixes the reading lamp's hidden fault on a mat whose parts can all be moved, with every reading coming from a real circuit calculation.

**Architecture:** Three layers of plain functions with no drawing in them: the simulator (parts in, voltages and currents out), the board (what sits where on the mat) and the game (one state, one `play(game, action)` function, and a gadget described as data). A three.js view and a thin HTML layer draw that state and send actions back. Everything a learner can do is therefore testable without a browser.

**Tech Stack:** TypeScript 7.1.2, Vite 8.4.6, Vitest 5.1.2, three.js 0.188.0 with @types/three 0.188.0, and the current versions of @fontsource/londrina-solid and @fontsource/atkinson-hyperlegible. No interface framework.

**Spec:** [Living room design](../specs/2026-12-25-living-room-design.md). Look and feel: [the mockup](../../../mockups/living-house.html), which is there to look at, not to copy code from.

**Where this stops.** Stage 1 opens straight onto the lamp's mat. These belong to later stages and must not be started here: the room, notes, saving, the flip side, resistance and current on the meter, bulbs blowing, LEDs dying, accounts. The simulator does handle LEDs now, because its test values already exist.

## Global Constraints

- Meters show voltage to one decimal place and current to the nearest milliamp. Tests allow 0.05 V and 1 mA either way.
- Battery pack: its voltage behind 0.1 ohm. Wire and closed switch: 0.01 ohm. LED: blocks until 2.9 V, then acts like 10 ohms, blocks completely when reversed.
- A post connected to nothing reads 0 V, not an error. The game never shows an invented number.
- More than 2 A from the pack pops the fuse.
- The rest of the game asks the simulator only three things: here's the circuit, the voltage at this post, the current through this part.
- Most parts sit between two neighbouring posts. A wire can join any two posts.
- Nothing sensible is refused. Safety habits are suggested and never block.
- A fault stays with its part, wherever that part goes.
- Everything works by touch, mouse and keyboard. Labels on the mat are real buttons. Colour is never the only signal.
- With reduced motion on, things change without moving, and current is shown with arrows in place of moving dots.
- Works from 360 pixels wide. Whole download under 1 MB compressed. Nothing loads from another site.
- Plain words, sentence case, straight apostrophes in source. Voltage is introduced as "push" and current as what flows.
- Exact dependency versions in `package.json`, no `^` or `~`.

## Review Focus

1. **A wire straight across the battery**, even with the switch off: the fuse pops, the page keeps working, and resetting with the short still there pops it again. (Tasks 2 and 3)
2. **A wire that skips the switch:** the lamp lights but doesn't count as fixed, and the card says why. (Task 3)
3. **Rebuilding the lamp somewhere else on the grid:** it counts as fixed, because nothing depends on which posts are used. (Task 3)
4. **Measuring with the battery lifted off or the fuse popped:** the meter reads 0.0, never blank, "-0.0" or "NaN", and it doesn't count as progress. (Tasks 1 and 3)
5. **Turning the phone or resizing with a part in hand:** labels stay on their parts and the part stays in hand. (Task 6)

## Files

| File | Responsibility |
|---|---|
| `src/sim/solve.ts` | The simulator. Imports nothing |
| `src/mat/board.ts` | What sits where, the placing rules, the fuse |
| `src/game/game.ts` | Game state, actions, steps, hints |
| `src/gadgets/lamp.ts` | The reading lamp as data |
| `src/scene/paint.ts` | Painted materials and shape helpers |
| `src/scene/models.ts` | One 3D model per kind of part, plus the meter |
| `src/scene/matView.ts` | Draws a `Game`, places the camera, says what was tapped |
| `src/ui/hands.ts` | Turns taps into actions |
| `src/ui/panel.ts` | Card, tray, readouts |
| `src/ui/tags.ts` | Buttons that sit on posts and parts |
| `src/ui/sound.ts` | Short sounds |
| `src/main.ts`, `src/style.css`, `index.html` | Joins it all up |

Tests sit beside the file they test, as `*.test.ts`.

---

### Task 1: Project and simulator

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `.gitignore`, `src/sim/solve.ts`
- Test: `src/sim/solve.test.ts`

**Interfaces:**
- Produces:

```ts
export type PostId = string;
export type SimPart = { id: string; a: PostId; b: PostId } & (
  | { kind: 'pack'; volts: number }       // a is the plus side
  | { kind: 'resistance'; ohms: number }
  | { kind: 'led' }                       // current can only go a to b
  | { kind: 'open' });
export interface Reading {
  volts(post: PostId): number;            // measured from the pack's minus side
  amps(id: string): number;               // a to b; for a pack, out of its plus side
}
export function solve(parts: SimPart[]): Reading | null;  // null: could not be solved
export const PACK_OHMS = 0.1, WIRE_OHMS = 0.01, LED_VOLTS = 2.9, LED_OHMS = 10;
```

- [ ] **Step 1: Set up the repository.** In `F:\Learn Electronics` run `git init -b main`. `.gitignore` holds `node_modules/`, `dist/`, `.impeccable/`. Commit the existing `docs/`, `mockups/` and `.claude/launch.json` as "Add design, course map and mockup".

- [ ] **Step 2: Set up the project.** `package.json`: private, `"type": "module"`, scripts `dev: vite`, `build: tsc && vite build`, `test: vitest run`. `tsconfig.json`: `strict`, `noEmit`, `noUncheckedIndexedAccess`, target `ES2022`, `moduleResolution: bundler`, libs `ES2022` and `DOM`, include `src`. `vite.config.ts` sets `base: './'` and nothing else. Install the versions listed under Tech Stack.

- [ ] **Step 3: Write the failing tests** in `src/sim/solve.test.ts`

```ts
import { expect, test } from 'vitest';
import { solve, WIRE_OHMS, type SimPart } from './solve';

const pack = (volts: number, a = 'P', b = 'N'): SimPart => ({ id: 'pack', kind: 'pack', a, b, volts });
const r = (id: string, a: string, b: string, ohms: number): SimPart => ({ id, kind: 'resistance', a, b, ohms });
const wire = (id: string, a: string, b: string) => r(id, a, b, WIRE_OHMS);
const led = (id: string, a: string, b: string): SimPart => ({ id, kind: 'led', a, b });
const open = (id: string, a: string, b: string): SimPart => ({ id, kind: 'open', a, b });
const run = (...parts: SimPart[]) => { const s = solve(parts); if (!s) throw new Error('not solved'); return s; };
const V = (actual: number, expected: number) => expect(Math.abs(actual - expected)).toBeLessThanOrEqual(0.05);
const mA = (amps: number, expected: number) => expect(Math.abs(amps * 1000 - expected)).toBeLessThanOrEqual(1);

test('reading lamp', () => {
  const lamp = (volts: number, bc: SimPart) => run(pack(volts), wire('sw', 'P', 'B'), bc, r('bulb', 'C', 'N', 60));
  const broken = lamp(6, open('bc', 'B', 'C'));
  V(broken.volts('B'), 6); V(broken.volts('C'), 0); mA(broken.amps('bulb'), 0);
  const fixed = lamp(6, wire('bc', 'B', 'C'));
  V(fixed.volts('C'), 6); V(fixed.volts('N'), 0); mA(fixed.amps('bulb'), 100); mA(fixed.amps('pack'), 100);
  mA(lamp(3, wire('bc', 'B', 'C')).amps('bulb'), 50);
});

const string = (n: string, second: (id: string, a: string, b: string) => SimPart) => [
  r(n + 0, 'P', n + 'x', 15), second(n + 1, n + 'x', n + 'y'), r(n + 2, n + 'y', n + 'z', 15), r(n + 3, n + 'z', 'N', 15)];
const good = (id: string, a: string, b: string) => r(id, a, b, 15);

test('fairy lights', () => {
  const found = run(pack(6), ...string('a', good), ...string('b', open));
  V(found.volts('bx') - found.volts('by'), 6); V(found.volts('P') - found.volts('bx'), 0);
  V(found.volts('P') - found.volts('ax'), 1.5); mA(found.amps('pack'), 100);
  mA(run(pack(6), ...string('a', good), ...string('b', good)).amps('pack'), 199);
  mA(run(pack(6), ...string('a', good), ...string('b', good), ...string('c', good)).amps('pack'), 299);
  const bridged = run(pack(6), ...string('a', good), ...string('b', wire));
  V(bridged.volts('P') - bridged.volts('bx'), 2); mA(bridged.amps('pack'), 232);
});

test('torch', () => {
  const torch = (ohms: number) => run(pack(4.5), r('r', 'P', 'M', ohms), led('led', 'M', 'N'));
  for (const [ohms, expected] of [[WIRE_OHMS, 158], [10, 80], [68, 20], [100, 15], [1000, 2]] as const) mA(torch(ohms).amps('led'), expected);
  V(torch(68).volts('M'), 3.1);
  mA(run(pack(4.5), r('r', 'P', 'M', 68), led('led', 'N', 'M')).amps('led'), 0);
  mA(run(pack(4.5), led('one', 'P', 'M'), led('two', 'M', 'N')).amps('one'), 0);
});

test('toy train gauge', () => {
  const middle = (volts: number, lower: SimPart, ...extra: SimPart[]) => run(pack(volts), r('motor', 'P', 'N', 30),
    r('top', 'P', 'M', 10_000), lower, r('trim', 'L', 'N', 3300), r('gauge', 'M', 'N', 1e6), ...extra).volts('M');
  const cracked = open('low', 'M', 'L'), whole = r('low', 'M', 'L', 6800);
  V(middle(6, cracked), 5.9); V(middle(4.4, cracked), 4.3);
  V(middle(6, whole), 3); V(middle(4.4, whole), 2.2);
  V(middle(6, whole, r('old meter', 'M', 'N', 10_000)), 2);
});

test('book light: two LEDs with 68 ohms each draw 41 mA', () => {
  const s = run(pack(4.5), r('r1', 'P', 'x', 68), led('l1', 'x', 'N'), r('r2', 'P', 'y', 68), led('l2', 'y', 'N'));
  mA(s.amps('pack'), 41); mA(s.amps('l1'), 20);
});

test('awkward circuits give plain zeros, never errors', () => {
  expect(run().volts('anywhere')).toBe(0);
  expect(run(r('bulb', 'X', 'Y', 60)).volts('X')).toBe(0);             // no pack
  const loose = run(pack(6), r('bulb', 'X', 'Y', 60));                  // part joined to nothing
  expect(Math.abs(loose.volts('X'))).toBeLessThan(0.001);
  expect(loose.amps('missing')).toBe(0);
});

test('a short is a large current, not a failure', () => {
  expect(run(pack(6), wire('w', 'P', 'N')).amps('pack')).toBeGreaterThan(50);
});
```

- [ ] **Step 4: Run** `npm test`. Expected: FAIL, cannot find `./solve`.

- [ ] **Step 5: Implement `solve`.** Nodal analysis with Gaussian elimination and partial pivoting. Ground is the pack's `b` post; with no pack, everything reads 0. Treat the pack as `volts / PACK_OHMS` amps beside `PACK_OHMS`, and a conducting LED the same way with its own constants. Add 1e-9 siemens from every post to ground so loose posts read 0. Start with every LED conducting, solve, set each LED to conducting only if the voltage across it exceeds `LED_VOLTS`, and repeat until nothing changes. After 50 passes return `null`.

- [ ] **Step 6: Run** `npm test`. Expected: PASS, 7 tests.

- [ ] **Step 7: Commit** as "Add circuit simulator".

---

### Task 2: The board

**Files:**
- Create: `src/mat/board.ts`
- Test: `src/mat/board.test.ts`

**Interfaces:**
- Consumes: `solve`, `Reading`, `SimPart`, `PostId`, `WIRE_OHMS` from Task 1
- Produces:

```ts
export const ROWS = 4, COLS = 5, FUSE_AMPS = 2;
export const post = (row: number, col: number): PostId => `r${row}c${col}`;
export type Part = { id: string; name: string; fault?: 'open' } & (
  | { kind: 'pack'; volts: number } | { kind: 'wire' }
  | { kind: 'switch'; on: boolean } | { kind: 'bulb'; ohms: number });
export interface Placed { part: Part; a: PostId; b: PostId }
export interface Board { placed: Placed[]; fuse: 'ok' | 'popped' }
export type Fit = 'ok' | 'same-post' | 'too-far' | 'taken';
export function canPlace(board: Board, part: Part, a: PostId, b: PostId): Fit;
export function place(board: Board, part: Part, a: PostId, b: PostId): Board;  // throws unless canPlace is 'ok'
export function lift(board: Board, id: string): Board;
export function turn(board: Board, id: string): Board;                         // swaps a and b
export function swap(board: Board, id: string, part: Part): Board;             // same posts, new part
export function press(board: Board, id: string): Board;                        // toggles a switch
export function withSwitches(board: Board, on: boolean): Board;
export function resetFuse(board: Board): Board;
export function settle(board: Board, solver?: typeof solve): { board: Board; reading: Reading | null; popped: boolean };
```

All functions return new boards and never change the one passed in. 5 columns by 4 rows is enough for the fairy lights' three strings and the book light's three LEDs with a resistor each.

- [ ] **Step 1: Write the failing tests** in `src/mat/board.test.ts`

```ts
import { expect, test } from 'vitest';
import { canPlace, lift, place, post, press, resetFuse, settle, swap, turn, withSwitches, type Board, type Part } from './board';

const empty: Board = { placed: [], fuse: 'ok' };
const pack: Part = { id: 'pack', name: '6 V pack', kind: 'pack', volts: 6 };
const wire = (id: string, fault?: 'open'): Part => ({ id, name: 'Wire', kind: 'wire', ...(fault && { fault }) });
const bulb: Part = { id: 'bulb', name: 'Bulb', kind: 'bulb', ohms: 60 };
const sw: Part = { id: 'sw', name: 'Switch', kind: 'switch', on: false };
const P = post(1, 0), N = post(2, 0), X = post(1, 1), Y = post(2, 1);
// pack P-N, switch P-X, bulb X-Y, wire Y-N
const loop = place(place(place(place(empty, pack, P, N), sw, P, X), bulb, X, Y), wire('w'), Y, N);
const bulbAmps = (b: Board) => settle(b).reading!.amps('bulb');

test('placing rules', () => {
  expect(canPlace(empty, bulb, P, P)).toBe('same-post');
  expect(canPlace(empty, bulb, post(0, 0), post(0, 2))).toBe('too-far');
  expect(canPlace(empty, bulb, post(0, 0), post(1, 1))).toBe('too-far');
  expect(canPlace(empty, wire('w'), post(0, 0), post(3, 4))).toBe('ok');
  expect(canPlace(loop, { ...bulb, id: 'b2' }, Y, X)).toBe('taken');
  expect(canPlace(loop, wire('w2'), X, Y)).toBe('ok');       // a wire may bridge a part
  expect(canPlace(loop, wire('w2'), N, Y)).toBe('taken');    // but not lie on another wire
  expect(() => place(empty, bulb, P, P)).toThrow();
});

test('switch opens and closes the loop', () => {
  expect(bulbAmps(loop)).toBeCloseTo(0, 6);
  expect(bulbAmps(press(loop, 'sw'))).toBeCloseTo(0.0998, 3);
  expect(bulbAmps(withSwitches(loop, true))).toBeCloseTo(0.0998, 3);
});

test('a fault travels with its part, and swapping cures it', () => {
  const bad = swap(withSwitches(loop, true), 'w', wire('bad', 'open'));
  expect(bulbAmps(bad)).toBeCloseTo(0, 6);
  expect(bulbAmps(place(lift(bad, 'bad'), wire('bad', 'open'), N, Y))).toBeCloseTo(0, 6);
  expect(bulbAmps(swap(bad, 'bad', wire('new')))).toBeCloseTo(0.0998, 3);
});

test('turning the pack round moves its minus side', () => {
  const r = settle(turn(withSwitches(loop, true), 'pack')).reading!;
  expect(r.volts(P)).toBe(0);
  expect(r.volts(N)).toBeCloseTo(5.99, 2);
});

test('a short pops the fuse, even with the switch off, and again after a reset', () => {
  const first = settle(place(loop, wire('short'), P, N));
  expect(first.popped).toBe(true);
  expect(first.board.fuse).toBe('popped');
  expect(first.reading!.volts(P)).toBe(0);
  expect(settle(first.board).popped).toBe(false);            // already popped: nothing new happens
  expect(settle(resetFuse(first.board)).popped).toBe(true);
  expect(settle(resetFuse(lift(first.board, 'short'))).popped).toBe(false);
});

test('an unsolvable circuit is reported, not hidden', () => {
  expect(settle(loop, () => null).reading).toBeNull();
});

test('boards are never changed in place', () => {
  const before = JSON.stringify(loop);
  press(loop, 'sw'); lift(loop, 'bulb'); turn(loop, 'pack'); settle(place(loop, wire('short'), P, N));
  expect(JSON.stringify(loop)).toBe(before);
});
```

- [ ] **Step 2: Run** `npm test`. Expected: FAIL, cannot find `./board`.

- [ ] **Step 3: Implement `board.ts`.** Neighbours are one step apart along a row or a column. `taken` compares both orders of the two posts, and only against parts of the same class (wire or not wire). Inside `settle`, a part becomes `open` when it has a fault, is a switch that's off, or is a pack behind a popped fuse. If the pack's current is over `FUSE_AMPS`, pop the fuse and solve once more.

- [ ] **Step 4: Run** `npm test`. Expected: PASS, 14 tests in total.

- [ ] **Step 5: Commit** as "Add mat board rules and fuse".

---

### Task 3: The game and the reading lamp

**Files:**
- Create: `src/game/game.ts`, `src/gadgets/lamp.ts`
- Test: `src/gadgets/lamp.test.ts`

**Interfaces:**
- Consumes: everything Task 2 produces
- Produces:

```ts
// src/game/game.ts
export type Action =
  | { type: 'press'; id: string } | { type: 'lift'; id: string } | { type: 'turn'; id: string }
  | { type: 'place'; part: Part; a: PostId; b: PostId } | { type: 'swap'; id: string; part: Part }
  | { type: 'measure'; post: PostId } | { type: 'choose'; index: number }
  | { type: 'stuck' } | { type: 'reset-fuse' } | { type: 'undo' } | { type: 'again' };
export type GameEvent = 'press' | 'place' | 'lift' | 'probe' | 'fuse' | 'lit' | 'wrong';
export interface Choice { label: string; did?: string; reply?: string; again?: true }
export interface Step {
  id: string; title: string | ((g: Game) => string); body: string | ((g: Game) => string);
  hints: [string, string]; choices?: Choice[]; done(g: Game): boolean;
}
export interface Spare { id: string; label: string; make(): Part }
export interface Gadget {
  id: string; labels: Record<PostId, string>; start: Placed[]; spares: Spare[];
  steps: Step[]; early: Step;
  fixed(board: Board): boolean; lit(board: Board): boolean; warmth(g: Game): number;
  remark(g: Game, action: Action): string | null;
}
export interface Game {
  gadget: Gadget; board: Board; aside: Part[]; before: Pick<Game, 'board' | 'aside'> | null;
  reading: Reading | null; shown: Record<PostId, number>; did: ReadonlySet<string>;
  stepId: string; say: string; hint: 0 | 1 | 2; event: GameEvent | null;
}
export function start(gadget: Gadget): Game;
export function play(game: Game, action: Action): Game;
export function stepOf(game: Game): Step;
export function showVolts(volts: number): string;    // "6.0", never "-0.0"
export function showMilliamps(amps: number): string; // "100"

// src/gadgets/lamp.ts
export const lamp: Gadget;
```

**How `play` works.** Any board change stores `before`, settles the board, and clears `shown`, because old readings no longer describe the circuit. Then steps advance: while the current step's `done` is true, move to the next. Steps never go backwards.

- `press` adds `switched-on` to `did` when it turns a switch on.
- `lift` moves an original part (one in `gadget.start`) to `aside`. A spare just disappears. `place` and `swap` take the part out of `aside` if it's there, and `swap` treats the part it removes the way `lift` does.
- `measure` records `shown[post]`. It also adds `measured:<label>` to `did`, but only when the post has a label, a switch is on, a pack is on the mat and the fuse is fine.
- `choose` adds the choice's `did`, or shows its `reply`, or restarts if `again` is set.
- `stuck` moves `hint` from 0 to 1 to 2 and shows that hint. A new step sets it back to 0.
- After steps advance, if the gadget is lit and `fixed`, the current step comes before `works`, and `did` lacks `blamed`, go to `early`. When `early` is done, go to `works` and advance from there.
- `undo` restores `before` and then clears it. `again` returns `start(gadget)`.
- `event` is what the action did (`turn` and `swap` count as `place`; a `reply` is `wrong`), except that a fuse popping gives `fuse`, and a dark gadget lighting up gives `lit`.
- `say` is, in order of priority: the fuse message if it popped on this action, the could-not-solve message, a hint or a choice's reply, the gadget's remark, or empty.

Fixed messages: fuse popped, "The fuse popped. Something let the battery's push straight round with nothing to slow it down. Take that away, then press the fuse." Could not solve, "The mat can't work this circuit out, so it's gone quiet. Undo your last change and try another way."

**The lamp's layout.** Labels: A `r0c1`, B `r0c2`, C `r1c4`, D `r2c4`.

| Part id | Kind | From | To |
|---|---|---|---|
| `pack` | 6 V pack | `r1c0` (plus) | `r2c0` |
| `wire-a` | wire | `r1c0` | A |
| `switch` | switch, off | A | B |
| `old-wire` | wire, fault `open` | B | C |
| `bulb` | 60 ohm bulb | C | D |
| `wire-back` | wire | D | `r2c0` |

Spares: `wire` "New wire", `pack6` "6 V pack", `pack3` "3 V pack", `bulb` "New bulb" (60 ohm), `switch` "New switch" (off). Each `make()` returns a fresh id built from the spare's id and a random suffix. Don't use `crypto.randomUUID()`: it's missing when a phone opens the dev server over the home network.

`lit`: more than 0.04 A through any bulb. `fixed`: lit with switches on and not lit with switches off. `warmth`: total bulb power divided by 0.6, limited to 0 to 1.

**The lamp's steps.** Text is final unless it reads badly in place.

| id | Title | Body | Done when |
|---|---|---|---|
| `try` | Three parts and some wire | That's all this lamp is. The battery pushes, the switch lets the push through, and the bulb glows. Press the switch and see what happens. | `did` has `switched-on` |
| `measure` | Nothing. So where does the push stop? | Something is broken where you can't see it. Your meter reads **voltage**: how hard the battery is pushing at one spot. Touch it to A, B, C and D. | all four `measured:` entries |
| `blame` | B has 6 V. C has nothing. | The push gets as far as B, then disappears before C. Which piece is to blame? | `did` has `blamed`, or `old-wire` is off the mat |
| `off` | A snapped wire | The red plastic looked fine, but the copper inside had broken. You found it without seeing it. Switch the lamp off before you swap the wire. It's a good habit for any repair. | no switch is on, or `fixed` |
| `mend` | Fit a new wire | Take a new wire from the tray, then tap the old one to swap them. | `fixed` |
| `power` | Try the switch again | The loop is whole again: battery, switch, wire, bulb, and back to the battery. | lit |
| `works` | Let there be lamp | The dots show **current**, going out of the battery, through the bulb and back. It has to be a full loop. Break it anywhere and everything stops at once. | `did` has `carry-on` |
| `guess` | Guess before you look | Here's a pack with half the batteries: 3 V in place of 6 V. How bright will the bulb be? | `did` has `guess:right` or `guess:wrong`, or lit with a 3 V pack |
| `swap-pack` | Now find out | Switch off, swap in the 3 V pack, then switch on and watch the numbers at the top. | lit with a 3 V pack |
| `answer` | Right guess: Much dimmer. You called it. Wrong: Dimmer than that. No guess: Much dimmer. | Half the push moves half the current: 50 mA. Bulb power is push times current, and both have halved. So the bulb gets a **quarter** of the power. A real bulb's filament changes as it cools, so its numbers would differ a little. | `did` has `finish` |
| `end` | The lamp works again | You found the fault by measuring, not guessing. That's how real repairs go: follow the push until it stops. | never |
| `early` | That fixed it. How did you know? | The lamp works, and it counts. To see how you could have been sure, put the old wire back and measure B and C. | `did` has `carry-on` |

Choices:

- `blame`: "Battery pack" replies "Not the battery. A reads 6 V, so it's pushing just fine." "Switch" replies "Not the switch. The push goes in at A and comes out at B." "Wire from B to C" gives `blamed`. "Bulb" replies "The bulb might be fine. C reads 0 V, so no push has reached it yet."
- `works`: "What if I change the battery?" gives `carry-on`.
- `guess`: "Just as bright" and "Half as bright" give `guess:wrong`. "Much dimmer than half" gives `guess:right`.
- `answer`: "Finish" gives `finish`. `end`: "Break it again" has `again`.
- `early`: "Carry on" gives `carry-on`. "Let me see" has `again`.

Hints, nudge then answer:

- `try`: "The switch is the red rocker at the top." / "Tap the label that says Switch: off."
- `measure`: "Start at A and follow the wire round." / "With the switch on, tap A, B, C and D."
- `blame`: "Which piece sits between B and C?" / "It's the wire from B to C."
- `off`: "Use the same switch as before." / "Tap Switch: on."
- `mend`: "The tray has everything you need." / "Tap New wire, then tap the old wire."
- `power`: "What did you do the very first time?" / "Tap Switch: off."
- `works`, `early`: "Follow the dots all the way round." / "Pick an answer below when you're ready."
- `guess`: "Think about both the push and the current." / "Pick any answer. You'll find out either way."
- `swap-pack`: "The tray has a 3 V pack." / "Tap 3 V pack, then tap the pack on the mat. Then turn the switch on."
- `answer`, `end`: "Try both packs and compare." / "Pick an answer below when you're ready."

Remarks, first match wins:

1. Lit with switches off: "It lights, but the switch can't turn it off any more. The push has found a way round it."
2. `lift`, `swap` or `turn` when `before.board` was lit: "That works, but switch off first next time. It's a good habit for any repair."
3. `measure` with the fuse popped: "Nothing anywhere: the fuse has popped."
4. `measure` with no pack on the mat: "Nothing anywhere: there's no battery."
5. `measure` with every switch off, reading 0 at a labelled post: "0 V, but the switch is off, so no push gets past it. Turn it on and try again."
6. `measure` at a labelled post while `old-wire` is on the mat: A "6 V at A. The battery is pushing." B "6 V at B. The switch lets it through." C "0 V at C. No push here." D "0 V at D. This side goes back to the battery, so 0 is right." Use these only when the reading matches; otherwise fall through.
7. Any other `measure`: the reading and nothing more, such as "3.0 V here."

- [ ] **Step 1: Write the failing tests** in `src/gadgets/lamp.test.ts`

```ts
import { expect, test } from 'vitest';
import { play, showMilliamps, showVolts, start, stepOf, type Action, type Game } from '../game/game';
import { post } from '../mat/board';
import { lamp } from './lamp';

const A = post(0, 1), B = post(0, 2), C = post(1, 4), D = post(2, 4);
const run = (g: Game, ...actions: Action[]) => actions.reduce(play, g);
const spare = (id: string) => lamp.spares.find(s => s.id === id)!.make();
const press: Action = { type: 'press', id: 'switch' };
const at = (p: string): Action => ({ type: 'measure', post: p });
const choose = (g: Game, label: string) => play(g, { type: 'choose', index: stepOf(g).choices!.findIndex(c => c.label === label) });
const newWire = (): Action => ({ type: 'swap', id: 'old-wire', part: spare('wire') });
const found = () => choose(run(start(lamp), press, at(A), at(B), at(C), at(D)), 'Wire from B to C');
const mended = () => run(found(), press, newWire(), press);

test('the whole story, start to finish', () => {
  let g = start(lamp);
  expect(g.stepId).toBe('try');
  g = play(g, press); expect(g.stepId).toBe('measure');
  g = run(g, at(A), at(B), at(C)); expect(g.stepId).toBe('measure');
  expect([A, B, C].map(p => showVolts(g.shown[p]!))).toEqual(['6.0', '6.0', '0.0']);
  g = play(g, at(D)); expect(g.stepId).toBe('blame');
  g = choose(g, 'Bulb'); expect(g.stepId).toBe('blame'); expect(g.say).toContain('C reads 0 V'); expect(g.event).toBe('wrong');
  g = choose(g, 'Wire from B to C'); expect(g.stepId).toBe('off');
  g = play(g, press); expect(g.stepId).toBe('mend');
  g = play(g, newWire()); expect(g.stepId).toBe('power');
  g = play(g, press); expect(g.stepId).toBe('works'); expect(g.event).toBe('lit');
  expect(showMilliamps(g.reading!.amps('bulb'))).toBe('100'); expect(lamp.warmth(g)).toBeCloseTo(1, 1);
  g = choose(g, 'What if I change the battery?'); expect(g.stepId).toBe('guess');
  g = choose(g, 'Half as bright'); expect(g.stepId).toBe('swap-pack');
  g = run(g, press, { type: 'swap', id: 'pack', part: spare('pack3') }, press); expect(g.stepId).toBe('answer');
  expect(showMilliamps(g.reading!.amps('bulb'))).toBe('50'); expect(lamp.warmth(g)).toBeCloseTo(0.25, 2);
  g = choose(g, 'Finish'); expect(g.stepId).toBe('end');
  g = choose(g, 'Break it again'); expect(g.stepId).toBe('try'); expect(lamp.lit(g.board)).toBe(false);
});

test('fixing it before measuring counts, and the card catches up', () => {
  let g = run(start(lamp), newWire(), press);
  expect(lamp.fixed(g.board)).toBe(true); expect(g.stepId).toBe('early');
  g = choose(g, 'Carry on'); expect(g.stepId).toBe('guess');
});

test('the old wire goes to one side and can go back, still broken', () => {
  let g = run(start(lamp), newWire());
  expect(g.aside.map(p => p.id)).toEqual(['old-wire']);
  const fitted = g.board.placed.find(p => p.a === B && p.b === C)!.part.id;
  g = play(g, { type: 'swap', id: fitted, part: g.aside[0]! });
  expect(g.aside).toEqual([]); expect(lamp.fixed(g.board)).toBe(false);
});

test('a wire that skips the switch lights the lamp but is not a repair', () => {
  const g = play(start(lamp), { type: 'place', part: spare('wire'), a: A, b: C });
  expect(lamp.lit(g.board)).toBe(true); expect(lamp.fixed(g.board)).toBe(false);
  expect(g.stepId).toBe('try'); expect(g.say).toContain("the switch can't turn it off");
});

test('rebuilt somewhere else on the grid, it still counts', () => {
  const put = (id: string, a: string, b: string): Action => ({ type: 'place', part: spare(id), a, b });
  const g = run(start(lamp), ...lamp.start.map((p): Action => ({ type: 'lift', id: p.part.id })),
    put('pack6', post(3, 0), post(3, 1)), put('switch', post(3, 0), post(2, 0)), put('bulb', post(2, 0), post(2, 1)), put('wire', post(2, 1), post(3, 1)));
  expect(lamp.fixed(g.board)).toBe(true);
});

test('measuring with no battery or a popped fuse reads 0.0 and is not progress', () => {
  const noPack = run(start(lamp), press, { type: 'lift', id: 'pack' }, at(A));
  expect(showVolts(noPack.shown[A]!)).toBe('0.0'); expect(noPack.say).toContain('no battery');
  expect(noPack.did.has('measured:A')).toBe(false);
  const shorted = play(start(lamp), { type: 'place', part: spare('wire'), a: post(1, 0), b: post(2, 0) });
  expect(shorted.event).toBe('fuse'); expect(shorted.say).toContain('The fuse popped');
  const after = play(shorted, at(A));
  expect(showVolts(after.shown[A]!)).toBe('0.0'); expect(after.say).toContain('the fuse has popped');
  expect(play(shorted, { type: 'reset-fuse' }).event).toBe('fuse');
  expect(showVolts(-0.0001)).toBe('0.0');
});

test('measuring with the switch off explains itself and does not count', () => {
  const g = run(start(lamp), press, press, at(B));
  expect(g.say).toContain('the switch is off'); expect(g.did.has('measured:B')).toBe(false);
});

test('changing the circuit clears old readings', () => {
  expect(run(start(lamp), press, at(A), press).shown).toEqual({});
});

test('swapping while lit is allowed, with a nudge', () => {
  const g = play(mended(), { type: 'swap', id: 'pack', part: spare('pack3') });
  expect(lamp.lit(g.board)).toBe(true); expect(g.say).toContain('switch off first');
});

test('hints go nudge, then answer, and start again on a new step', () => {
  let g = play(start(lamp), { type: 'stuck' }); expect(g.say).toBe(lamp.steps[0]!.hints[0]);
  g = run(g, { type: 'stuck' }, { type: 'stuck' }); expect(g.say).toBe(lamp.steps[0]!.hints[1]);
  expect(play(g, press).hint).toBe(0);
});

test('undo puts back the last change, including what was set aside', () => {
  const g = run(start(lamp), { type: 'lift', id: 'bulb' }, { type: 'undo' });
  expect(g.board.placed.map(p => p.part.id).sort()).toEqual(lamp.start.map(p => p.part.id).sort());
  expect(g.aside).toEqual([]);
});
```

- [ ] **Step 2: Run** `npm test`. Expected: FAIL, cannot find `../game/game`.

- [ ] **Step 3: Implement `game.ts`** to the rules above. It imports nothing from `gadgets/`, `scene/` or `ui/`.

- [ ] **Step 4: Implement `lamp.ts`** from the tables above.

- [ ] **Step 5: Run** `npm test`. Expected: PASS, 25 tests in total.

- [ ] **Step 6: Commit** as "Add game rules and the reading lamp".

---

### Task 4: The mat in 3D

**Files:**
- Create: `index.html`, `src/scene/paint.ts`, `src/scene/models.ts`, `src/scene/matView.ts`, `src/main.ts`
- Modify: `.claude/launch.json`

**Interfaces:**
- Consumes: `Game`, `start`, `play` (Task 3), `ROWS`, `COLS`, `post`, `Part` (Task 2), `lamp`
- Produces:

```ts
// src/scene/matView.ts
export type Spot = { post: PostId } | { part: string } | { fuse: true };
export interface Rect { x: number; y: number; width: number; height: number }
export interface MatView {
  show(game: Game): void;                              // call after every action
  frame(free: Rect): void;                             // fit the mat into this part of the window
  where(spot: Spot): { x: number; y: number } | null;  // window pixels, for labels
  pick(x: number, y: number): Spot | null;             // what's at this point
  onFrame(fn: () => void): void;                       // runs after each drawn frame
}
export function createMatView(canvas: HTMLCanvasElement, calm: boolean): MatView;  // throws if WebGL is missing
```

- [ ] **Step 1: Add a dev server entry.** Add `{ "name": "game", "runtimeExecutable": "npm", "runtimeArgs": ["run", "dev"], "port": 5173 }` to `configurations` in `.claude/launch.json`, keeping the `mockups` entry.

- [ ] **Step 2: Build `paint.ts` and `models.ts`.** Match the mockup's painted look: brush-stroked canvas textures, rounded boxes, brass posts, teal cutting mat with a pale grid, birch board, warm key light with soft shadows. `models.ts` exports `modelFor(part: Part): THREE.Group` for all four kinds, plus `meterModel()` and `fuseModel()`. A part with a hidden fault looks identical to a good one until `did` has `blamed`; from then on `old-wire` shows its broken ends. The switch rocker tilts with `on`, a 3 V pack holds two cells and a 6 V pack holds four.

- [ ] **Step 3: Build `matView.ts`.** All 20 posts are drawn, spaced 1.05 apart. The meter sits to the right of the grid and the fuse at the front edge, so neither covers a post. Wires arc higher the longer they are, so a wire that bridges a part stays visible. The meter's screen shows the latest `shown` value as seven-segment digits, or `--`. The probe moves to the last post measured. The bulb's glow and its light on the mat follow its power. Dots travel in the direction of each part's current, at a speed that follows its size; when `calm`, still arrows replace them and nothing glides.

- [ ] **Step 4: Join it up for now.** `main.ts` starts the lamp, creates the view and calls `show`. For this task only, a tap on the switch plays `press`, so the scene can be checked before the controls exist.

- [ ] **Step 5: Check it in the browser.** Start `game` and open it at 1280 by 800 and at 375 by 812. Expected: six parts in the layout from Task 3, all 20 posts visible, nothing overlapping the meter or fuse, the switch rocks when tapped, and no console errors. Then change `lamp.start` temporarily so `old-wire` has no fault. Expected: the switch lights the bulb and dots run from the pack's plus side, through the bulb and back. Undo that change.

- [ ] **Step 6: Run** `npm test && npm run build`. Expected: 25 tests pass and the build succeeds with no type errors.

- [ ] **Step 7: Commit** as "Draw the mat and its parts".

---

### Task 5: Controls, card and tray

**Files:**
- Create: `src/ui/hands.ts`, `src/ui/panel.ts`, `src/ui/tags.ts`, `src/style.css`
- Modify: `index.html`, `src/main.ts`
- Test: `src/ui/hands.test.ts`

**Interfaces:**
- Consumes: `Game`, `Action`, `play`, `stepOf`, `showVolts`, `showMilliamps` (Task 3), `MatView`, `Spot`, `Rect` (Task 4), `canPlace` (Task 2)
- Produces:

```ts
// src/ui/hands.ts
export interface Hands { holding: Part | null; first: PostId | null; selected: string | null }
export const emptyHands: Hands;
export interface Tap { hands: Hands; action: Action | null; say: string | null }
export function tapPost(game: Game, hands: Hands, at: PostId): Tap;
export function tapPart(game: Game, hands: Hands, id: string): Tap;
export function pickUp(hands: Hands, part: Part): Hands;   // from the tray or from aside

// src/ui/panel.ts
export function createPanel(send: (a: Action) => void, hold: (p: Part | null) => void): { show(g: Game, h: Hands, say: string | null): void; free(): Rect };
// src/ui/tags.ts
export function createTags(view: MatView, tap: (spot: Spot) => void, send: (a: Action) => void): { show(g: Game, h: Hands): void };
```

**How taps work.** With empty hands, a post is measured, a switch is pressed, and any other part is selected, which offers "Lift off" and "Turn round". A switch gets those two from a small "Move" button on its label. Holding a part, two posts place it, and tapping a part of the same kind swaps them. Escape or "Put it back" empties the hands.

- [ ] **Step 1: Write the failing tests** in `src/ui/hands.test.ts`

```ts
import { expect, test } from 'vitest';
import { start } from '../game/game';
import { lamp } from '../gadgets/lamp';
import { post } from '../mat/board';
import { emptyHands, pickUp, tapPart, tapPost } from './hands';

const g = start(lamp), B = post(0, 2), C = post(1, 4);
const wire = lamp.spares.find(s => s.id === 'wire')!.make();
const bulb = lamp.spares.find(s => s.id === 'bulb')!.make();

test('empty hands: posts are measured, switches pressed, other parts selected', () => {
  expect(tapPost(g, emptyHands, B).action).toEqual({ type: 'measure', post: B });
  expect(tapPart(g, emptyHands, 'switch').action).toEqual({ type: 'press', id: 'switch' });
  const t = tapPart(g, emptyHands, 'bulb');
  expect(t.action).toBeNull(); expect(t.hands.selected).toBe('bulb');
  expect(tapPart(g, t.hands, 'bulb').hands.selected).toBeNull();
});

test('holding a part: two posts place it', () => {
  const one = tapPost(g, pickUp(emptyHands, wire), B);
  expect(one.action).toBeNull(); expect(one.hands.first).toBe(B);
  const two = tapPost(g, one.hands, post(3, 3));
  expect(two.action).toEqual({ type: 'place', part: wire, a: B, b: post(3, 3) }); expect(two.hands).toEqual(emptyHands);
});

test('holding a part: tapping the same kind swaps it', () => {
  const t = tapPart(g, pickUp(emptyHands, wire), 'old-wire');
  expect(t.action).toEqual({ type: 'swap', id: 'old-wire', part: wire }); expect(t.hands).toEqual(emptyHands);
});

test('a part that will not fit explains itself and stays in hand', () => {
  const far = tapPost(g, tapPost(g, pickUp(emptyHands, bulb), post(3, 0)).hands, post(3, 3));
  expect(far.action).toBeNull(); expect(far.hands.holding).toBe(bulb); expect(far.hands.first).toBeNull();
  expect(far.say).toBe('That part only reaches the next post along. A wire can go further.');
  const taken = tapPost(g, tapPost(g, pickUp(emptyHands, wire), B).hands, C);
  expect(taken.say).toBe("There's already one between those posts. Tap it to swap them.");
  const same = tapPost(g, tapPost(g, pickUp(emptyHands, wire), B).hands, B);
  expect(same.hands.first).toBeNull(); expect(same.hands.holding).toBe(wire); expect(same.say).toBeNull();
  expect(tapPart(g, pickUp(emptyHands, wire), 'bulb').say).toBe('Pick two posts for this, or tap a part of the same kind to swap them.');
});
```

- [ ] **Step 2: Run** `npm test`. Expected: FAIL, cannot find `./hands`.

- [ ] **Step 3: Implement `hands.ts`**, then run `npm test`. Expected: PASS, 29 tests in total.

- [ ] **Step 4: Build the panel.** The card shows the step's title, body, choices and a "Stuck?" button. `**word**` in the text becomes bold; all text is set safely, never as raw HTML. The message line shows the tap's `say` if there is one, otherwise the game's, and is `aria-live="polite"`. The tray lists the gadget's spares, then set-aside parts, with the lamp's faulty wire named "Old wire". While something is held, the tray shows its name with "Tap two posts, or tap a part to swap" and "Put it back". Readouts at the top show pack volts, current, and bulb power to two decimals. When `reading` is null an "Undo" button appears beside the message, and when the fuse has popped a "Press the fuse" button does. "Start over" sends `again`.

- [ ] **Step 5: Build the tags.** Every label is a real `<button>`. Labelled posts show their letter, then letter and reading once measured ("B: 6.0 V"). Other posts get a small unlabelled button named "Post, row 2, column 3" for screen readers. Parts show their name, and the switch shows "Switch: on" or "Switch: off". Tab order runs along the rows. Labels move with `onFrame`. Touch targets are at least 44 pixels, except the 20 plain posts, which are at least 32 so they don't overlap at 360 wide.

- [ ] **Step 6: Join it up.** `main.ts` keeps `game` and `hands`, passes both label presses and canvas taps through the same functions, and calls `show` on every piece after each change. Remove Task 4's temporary switch tap. If `createMatView` throws, the page says: "This needs 3D graphics, which this browser can't show. Try a current version of Chrome, Edge, Firefox or Safari."

- [ ] **Step 7: Check it in the browser.** Play the whole story by mouse at 1280 by 800, then by keyboard alone, then at 375 by 812. Expected: every step in Task 3's table appears in order, focus is always visible, and no console errors. Also fix it early, skip the switch, and short the battery, and see each message from Task 3.

- [ ] **Step 8: Run** `npm test && npm run build`. Expected: 29 tests pass, build succeeds.

- [ ] **Step 9: Commit** as "Make the lamp playable".

---

### Task 6: Finish and prove it

**Files:**
- Create: `src/ui/sound.ts`, `README.md`
- Modify: `src/style.css`, `src/main.ts`, `src/scene/matView.ts`

**Interfaces:**
- Consumes: `GameEvent` (Task 3)
- Produces: `export function createSound(): { play(e: GameEvent): void; on: boolean }`

- [ ] **Step 1: Finish the look.** Page colours as in the mockup, moving from dusk `#1b383f` to lamplight `#f2cf74` with `warmth`. Londrina Solid for titles, tools and numbers, Atkinson Hyperlegible for everything else, both from `@fontsource`. Card, chunky illustrated tray tools and readouts in the mockup's style. Text always sits on its own solid panel, so it stays readable at every warmth.

- [ ] **Step 2: Add sound.** Short sounds made with Web Audio, one per `GameEvent`, with a rising chord for `lit`. Start audio only after the first tap. A "Sound on" / "Sound off" button controls it. If audio is missing or refused, stay silent without errors.

- [ ] **Step 3: Check resizing with a part in hand.** In the browser, pick up the new wire, tap post B, then change from 812 by 375 to 375 by 812. Expected: every label sits on its own part, the wire is still in hand with B chosen, and tapping the post at row 4, column 4 places it.

- [ ] **Step 4: Check reduced motion.** With `prefers-reduced-motion: reduce`, play from start to `works`. Expected: nothing glides, spins or pulses, arrows show the current's direction, and the story is unchanged.

- [ ] **Step 5: Check size, speed of opening and privacy.** Run `npm run build`, serve `dist/`, and reload with the network list open. Expected: total compressed size under 1 MB, the mat visible within 3 seconds, and every request goes to the local server.

- [ ] **Step 6: Check smoothness.** Play at 375 by 812 with the lamp lit. Expected: 30 frames a second or better. If it's slower, lower the shadow map size first, then the pixel ratio. This computer isn't a phone, so a real phone check still belongs to stage 7.

- [ ] **Step 7: Write `README.md`.** What this is in two sentences, how to run, test and build it, and links to the course map, design and this plan. Under 30 lines.

- [ ] **Step 8: Run** `npm test && npm run build`. Expected: 29 tests pass, build succeeds.

- [ ] **Step 9: Commit** as "Finish stage 1".

---

## After this

Stop and let the owner play it before planning stage 2. Two things to learn from it: does moving parts by picking two posts feel natural, and do people understand the card's "early" step? Stages 2 to 7 each get their own plan, in the order the design gives.
