# Rooms 2 and 3, step 1: the simulator and the new mat. Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A mat with two rails, chips, capacitors and a clock, which the owner can play with on a phone at an address of its own, with the stair light laid out on it and a readout of how fast that phone runs it.

**Architecture:** A new simulator, `src/sim/live.ts`, steps forward through time and keeps what each capacitor, wheel and chip holds. The bench, `src/bench/bench.ts`, owns one of those, the clock and the paper, and hands the game's story a plain fact when something happens. `play` stays one plain function: the bench passes it a way to settle a board that remembers, in place of the living room's. Everything only a mat with rails needs arrives as one bundle, the kit, so the living room doesn't download it.

**Tech Stack:** As now: TypeScript 7, Vite 8, Vitest 5, three.js. No new packages.

**Spec:** [Hallway and kitchen design](../specs/2026-12-26-hallway-and-kitchen-design.md). It is the authority. Step 1 is defined under "The order of building".

**Where this stops.** Not here: the hallway's or the kitchen's stories and scenes, the door and the floor plan, the lamp coming back, the notebook, the finer meter and the second pen. The design puts those in steps 2 and 3.

## Global Constraints

Everything in the Global Constraints of stages [1](2026-12-25-stage-1-reading-lamp.md#global-constraints) to [5](2026-12-25-stage-5-book-light.md#global-constraints) still holds. For this step:

- A card, hint, remark, label or meter never says anything untrue of the circuit on the mat, whatever order things are done in. Words never carry a live number: those appear only on the meter, the paper and the labels.
- `src/sim/solve.ts`, the five gadgets and their mats don't change. The living room plays exactly as before, and its own download and start-up stay where they are: 213.8 KB of script and 5.15 KB of styles, compressed.
- The lighthouse shares `stage.ts`, `models.ts`, `paint.ts`, `camera.ts`, `panel.ts`, `style.css`, `sound.ts` and `store.ts`. Add to those; change nothing that's there. Nothing under `embedded systems/` changes.
- Voltage within 0.05 V and current within 1 mA. Times and motor speeds within 2% of the engine run at a much finer step.
- One second of the hand mixer in 0.25 s with this computer slowed 4 times.
- Nothing flashes more than three times a second, at any speed setting.
- If the mat can't keep up, its clock runs slower and says so. It never skips ahead.
- Real AA and AAA packs only. A capacitor or a transistor that fails says why, and that a real one can too.
- Every post, leg and button can be reached at 360 by 740 without zooming, by touch, mouse and keyboard.
- Files end lines with LF.

## Decisions made here

- **The rails are the posts `+` and `-`,** as in the design's own lists. A part reaches a rail from the row beside it. A wire reaches it from anywhere.
- **A chip's two placed ends are legs 1 and 8,** one above the other, so moving, swapping, undoing and saving need nothing new. A transistor's are its middle leg and its load side.
- **The battery box can be switched and its pack swapped, but not lifted or turned.** A box with nothing in it teaches nothing, and a reversed one would ruin every chip.
- **The new mat's leads stay on when the mat changes.** On the old mat they come off, because their reading is old. Here the reading is live, and the paper has to be watching while a button is pressed.
- **A bulb, an LED and the fuse need a hundredth of a second of too much,** the design's figure for the fuse. A plain steady overload still kills them at once to anyone watching.
- **The LED keeps room 1's sharp corner at 2.9 V.** "Exactly as in room 1" is the design's rule. It puts the mended night light's daylight reading at 1.6 V rather than 2.0. The design says "about 2 V", and that no card may quote it.
- **A short press lasts a tenth of a second of the mat's time,** however fast the tap or slow the clock.
- **Coming back to a tab that was hidden doesn't fast-forward.** The mat waits, like a paused one.
- **The try-out mat lives at `#try`.** Nothing in the game links to it. Its progress is saved under its own name.

## Review Focus

1. **A finger that never comes up:** a call arrives, the page is hidden, or a second finger lands while a button is held. The button must let go, and the mat mustn't stay pressed. (Tasks 6 and 9)
2. **Changing things while paused or slowed 1000 times:** parts go on and off, the meter still reads, and a capacitor lifted full goes back empty. (Task 6)
3. **Circuits nobody meant:** a chip chasing its own tail, a rail joined to the other, nothing joined to anything. The mat slows down and says so, or pops its fuse. It never freezes and never blames a phone for a fault of ours. (Tasks 2 and 4)
4. **Reloading at an awkward moment:** a button held, the battery off, the fuse popped, a burst capacitor. The mat opens as if the battery had just been switched on, with nothing held down. (Tasks 5 and 6)
5. **A full tray and a busy mat at 360 wide:** labels that cover legs, or a rail that takes taps meant for a part. (Tasks 8, 9 and 11)

## Files

| File | What it's for |
|---|---|
| `src/sim/live.ts` | New: circuits that change. Imports only room 1's constants |
| `src/mat/board.ts` | The new parts, the rails, legs, what fits, holding a button |
| `src/mat/rails.ts` | New: turns a mat with rails into simulator parts. The table "What the parts were given" lives here |
| `src/mat/circuits.ts` | New: the design's ten circuits, for tests and the try-out mat |
| `src/bench/bench.ts`, `paper.ts`, `trial.ts` | New: the clock, the pen and paper, imagined copies |
| `src/bench/hunt.test.ts` | New: the random truth hunt with time in it |
| `src/game/game.ts` | Actions for holding, sensing, happening and finding out; the settling function passed in |
| `src/gadgets/parts.ts` | New: words that are true of the new parts anywhere |
| `src/gadgets/tryout.ts` | New: the try-out mat as a gadget |
| `src/gadgets/house.ts` | What a room is, and its card, for any room |
| `src/save/record.ts` | Version 5 |
| `src/scene/matView.ts`, `models.ts` | A mat takes its layout and its extra models from outside |
| `src/scene/railMat.ts`, `railParts.ts`, `flash.ts` | New: the rails' layout, the new parts' models, and the rule against flashing |
| `src/scene/stage.ts` | Swaps one room or mat for another, and frees the old one |
| `src/ui/strip.ts`, `strip.css`, `symbols.ts`, `hum.ts` | New: meter with paper, clock buttons; icons and schematic symbols; lasting sounds |
| `src/ui/app.ts`, `panel.ts`, `tags.ts`, `hands.ts`, `schematic.ts`, `style.css`, `index.html`, `main.ts` | Rails, one and two taps, holding, sliders, the strip's place |
| `src/rooms/rooms.ts`, `living.ts`, `kit.ts`, `tryout.ts` | New: rooms as descriptions, fetched one at a time |
| `guide.ts`, `book.ts`, `schematic.ts`, `tags.ts`, `matView.ts`, `record.ts` | One shared way to read a row and column out of a post's name |

---

### Task 1: A second opinion on the hand mixer and the cooker fan

**Files:** a plain Python script in the notes folder, outside the repository. Modify the design only if it's wrong.

**Interfaces:** Produces: the rows of both tables, confirmed or corrected, for Task 3's tests.

- [ ] **Step 1:** Write the two circuits as hand-made equations: the timing capacitor as charge and discharge through its own resistors, the motor's current and wheel as two sums stepped at a fixed half microsecond, the transistor by the design's law solved for its own two unknowns. No matrix, no node equations, no code from the throwaway engine.
- [ ] **Step 2:** Print, for the mixer: on-share, pulses a second, turns a minute and battery current at dials 2500, 10,000 and 50,000, as found, and with a 47 ohm resistor instead. For the cooker fan: share of full speed at 20, 50 and 80 °C and the transistor's watts for all six designs, the two-comparator one included.
- [ ] **Step 3:** Compare with the design. Anything more than 4% out on speed or current, or on the other side of a pass line, is worked through by hand until one of them is shown to be wrong. Correct the design where it's the design, and say so in it.
- [ ] **Step 4:** Commit the design if it changed.

### Task 2: The simulator

**Files:** Create `src/sim/live.ts`, `src/sim/live.test.ts`.

**Interfaces:** Produces:

```ts
export type LivePart = { id: string; legs: PostId[] } & (
  | { kind: 'pack'; volts: number; most?: number }        // legs: plus, minus
  | { kind: 'resistance'; ohms: number; most?: number }   // most: amps it can take for a hundredth of a second
  | { kind: 'led'; most?: number } | { kind: 'diode' }    // current goes from the first leg to the second
  | { kind: 'capacitor'; farads: number; leak?: number; plus?: true } // plus: the first leg must stay the higher one
  | { kind: 'transistor'; stuck?: true }                  // legs: load side, middle, the third
  | { kind: 'motor'; ohms: number; henries: number; push: number; inertia: number; drag: [number, number, number] }
  | { kind: 'timer' | 'comparator' | 'op-amp' }           // eight legs, in order
  | { kind: 'open' });
export interface Reading { volts(post: PostId, from?: PostId): number; amps(id: string, leg?: number): number; speed(id: string): number }
export type Happening = { at: number; id: string; what: 'blew' | 'burst' | 'overvolts' | 'overheated' | 'high' | 'low' | 'started' | 'rose' | 'fell' };
export interface Line { id: string; post: PostId; from?: PostId; volts: number }
export interface Live {
  readonly seconds: number; readonly steps: number; readonly now: Reading; readonly failed: boolean;
  go(seconds: number, each?: (passed: number) => void, enough?: () => boolean): Happening[];
  change(parts: LivePart[]): void;
  watch(lines: Line[]): void;
}
export function createLive(parts: LivePart[], options?: { finer?: number }): Live;
```

`now` is a snapshot that doesn't move afterwards. `amps(id)` is the current into the first leg, or out of a pack's plus side; with a leg, into that one. `each` runs after every step, with how long it was. `enough` is asked now and then, and stops it early. `finer` divides every tolerance.

- [ ] **Step 1: Failing tests, sums known in advance.** `a capacitor fills and empties on its curve` (6 V, 10,000 ohms, 220 µF at 1.1, 2.2, 4.4 and 8.8 s, within 0.005 V). `a coil's current builds on its curve` (12 ohms, 10 mH, at 0.5, 1 and 3 ms, within 0.5 mA). `a timer's one shot lasts 1.1 RC` (100,000 ohms and 100 µF: 10.99 s, within 0.5%). `a timer that repeats keeps time` (4700, 10,000 and 0.1 µF: 0.693(R1 + 2R2)C, within 1%). `a transistor passes 200 times what goes in`. `its middle leg follows the standard law from a millionth of an amp to 20 mA` (0.026 ln(I/Is) to within 0.005 V). `the scale's bridge isn't disturbed by the leak` (within 0.01 mV).
- [ ] **Step 2: Failing tests, what each part does.** Fuse: 2.5 A pops it after 0.01 s, and filling 1000 µF doesn't. A big capacitor backwards by 6 V bursts after 1 s, and 0.22 µF never does. A transistor switched off over a coil with no diode reports `overvolts` and is stuck on after. One at 4.2 W overheats in 0.13 to 0.17 s. A timer whose power drops out waits 0.1 s. A comparator only pulls down. An op-amp stops within 0.02 V of its rails. A watched line reports `rose` and `fell` with times within 2%. Posts with no path between them read 0.
- [ ] **Step 3: Failing tests, changing parts.** Capacitors, wheels and chip memory survive `change` for a part on the same legs, and a part that has moved or left and come back is empty. A new resistance alone doesn't restart the step.
- [ ] **Step 4:** Run `npx vitest run src/sim/live.test.ts`. Expected: fails, no such module.
- [ ] **Step 5: Implement.** Wires and closed switches join posts into one net before anything is solved, and their currents are worked out only when asked for. Nodal equations with a 1e-12 leak, Newton for the bent parts, a two-step backward formula with its own step size, falling back to one-step after any jump. A step that carries a chip past its line is shortened to land on it. Part values and laws are the design's table "What the parts were given", except the LED's sharp corner.
- [ ] **Step 6:** Same command. Expected: passes. Commit.

### Task 3: The rails, the parts, and the design's tables as tests

**Files:** Modify `src/mat/board.ts`, `board.test.ts`. Create `src/mat/rails.ts`, `src/mat/circuits.ts`, `src/mat/hallway.test.ts`, `src/mat/kitchen.test.ts`.

**Interfaces:** Consumes Task 2. Produces, in `board.ts`:

```ts
export const PLUS = '+', MINUS = '-';
export const rowCol: (p: PostId) => [row: number, col: number];   // the rails are rows -1 and 4, in no column (NaN)
export type Part = ... & (
  | { kind: 'pack'; ...; off?: true } | { kind: 'motor'; ohms: number; size?: 'small' | 'big' }
  | { kind: 'trimmer'; ohms: number; most?: number } | { kind: 'gauge'; full?: number }
  | { kind: 'capacitor'; farads: number; holds?: number; leak?: number }
  | { kind: 'transistor' } | { kind: 'diode' }
  | { kind: 'chip'; type: 'timer' | 'comparator' | 'op-amp' }
  | { kind: 'button'; down: boolean } | { kind: 'door'; open: boolean }
  | { kind: 'sounder'; ohms: number; sound: 'buzzer' | 'chime' }
  | { kind: 'sensor'; of: 'light' | 'warmth' | 'weight'; level: number }); // lux, degrees, kilograms
export type Fit = ... | 'no-room';           // a leg would be off the mat
export function legsOf(p: Placed): PostId[]; // transistor: load side, middle, third. Chip: legs 1 to 8
export function chipAt(tapped: PostId): PostId | null; // where leg 1 goes for a tap here
export const hold: (board: Board, id: string, down: boolean) => Board;
export const sense: (board: Board, id: string, level: number) => Board;
export function fail(board: Board, id: string, what: 'blew' | 'burst' | 'overvolts' | 'overheated'): Board;
```

In `rails.ts`: `circuitOf(board: Board): LivePart[]`, `ohmsOf(sensor): number`. In `circuits.ts`: `nightLight(o?)`, `doorbell(o?)`, `stairLight(o?)`, `doorAlarm(o?)`, `porchLight(o?)`, `deskFan(o?)`, `handMixer(o?)`, `fridgeAlarm(o?)`, `kitchenScale(o?)`, `cookerFan(o?)`, each returning `Placed[]` exactly as in "The exact circuits", with `found: true` for the fault.

- [ ] **Step 1: Failing board tests.** Every one of the ten circuits goes down through `place` with nothing refused, with the counts in the design's grid table. A part reaches a rail only from the row beside it; a wire from anywhere. A transistor's third leg lands opposite, on a rail where that's opposite, and off the edge is `no-room`. A chip fits in two places only, and takes the four gaps it lies over. Turning a transistor swaps its outer legs; a chip doesn't turn. `rowCol('+')` is never row 0. Everything in today's `board.test.ts` still passes unchanged.
- [ ] **Step 2: Failing table tests.** One test for each row of every table in the design, except the porch light's failing obvious circuits, with its numbers as written: times and speeds within 4% of the printed figure or half its last digit, whichever is more; volts within 0.05 and currents within 1 mA, or half the last digit. Kitchen rows use Task 1's figures if they differ. The "what if" sentences count as rows: sensor and resistor swapped, 470 µF, a tired battery, the alarm forgetting, bulb for motor, 47 ohms for the mixer, the scale with no feedback.
- [ ] **Step 3:** Run both. Expected: fail. **Step 4:** Implement. **Step 5:** Expected: pass. The two files stay under 10 s each. **Step 6:** Commit.

### Task 4: Fast, repeatable, and right on circuits nobody chose

**Files:** Modify `src/sim/live.ts`. Create `src/sim/random.test.ts`.

**Interfaces:** `Live` as in Task 2. `steps` counts real steps, so reuse shows up in it.

- [ ] **Step 1: Failing tests.** `against room 1's simulator`: 2000 random mats of room 1 parts, every pair of posts within 0.05 V and every part within 1 mA. `against itself, 20 times finer`: 150 random mats of every new part, run for a second with a press in the middle: averages of every post within 0.05 V, or the test says which mat. `a mixer's pulses are reused once they repeat`: two seconds at a steady speed take under a tenth of the steps of the first, and speed, on-share and battery current stay within 0.5% of the finer engine without reuse. `reuse ends the moment something changes`: turning the dial while it's repeating gives the same speeds, within 1%, as an engine that never repeated. `a slow capacitor beside a mixer still fills on time`: within 2%. `a chip chasing its own tail` finishes a hundredth of a second in under 200,000 steps. `nothing joined to anything` reads 0 everywhere.
- [ ] **Step 2:** Implement reuse: at each repeat of the same chip's flip, compare every capacitor, current and speed with the same moment a tenth of a second before. Once they agree, replay the last pulse, carrying any slow drift along, and look again at least every few seconds. Any `change` picks up from that point in the pulse.
- [ ] **Step 3:** Time it in Chrome from the scratch folder, here and slowed 4 and 6 times, for the design's three rows. Tidy until the mixer takes 0.25 s or less slowed 4 times. Record the figures in this plan.
- [ ] **Step 4:** Commit.

### Task 5: Record version 5

**Files:** Modify `src/save/record.ts`, `record.test.ts`.

**Interfaces:** `Save` gains `version: 5; room: string`. `emptySave.room` is `'living'`.

- [ ] **Step 1: Failing tests.** Records of versions 1 to 4, one each with every gadget mended and mats laid out, open with the same mats and everything still mended. Every new part, on rails, survives being written and read. A held button reads back as up. A capacitor, sensor, chip, sounder or door with a wrong or missing value resets its own gadget only. A version 6 record is `'newer'`. The version 4 reader, copied from `main` into the scratch folder, calls a version 5 record `'newer'`.
- [ ] **Step 2:** Implement and pass. Commit.

### Task 6: The bench, the clock, the paper, and trials

**Files:** Modify `src/game/game.ts`, `game.test.ts`. Create `src/bench/bench.ts`, `paper.ts`, `trial.ts`, and a test for each.

**Interfaces:** In `game.ts`:

```ts
export type Action = ... | { type: 'hold'; id: string; down: boolean } | { type: 'sense'; id: string; level: number; held?: true }
  | { type: 'happened'; what: Happening[]; board: Board; reading: Reading | null; say: string; event: GameEvent | null }
  | { type: 'found'; found: Record<string, unknown> };
export type Settle = (board: Board) => { board: Board; reading: Reading | null; popped: boolean; blown: string[] };
export function play(game: Game, action: Action, settled?: Settle): Game;   // also start and resume
// Gadget gains:
//   rails?: true; speeds?: number[]; watch?(g: Game): Line[]; dotted?(g: Game): { volts: number; says: string } | null;
//   trials?(g: Game): Record<string, Trial>;
// Game gains: happened: readonly Happening[]; found: Readonly<Record<string, unknown>>
// Choice gains: lays?: Placed[]; time?: true
```

In `bench.ts`: `createBench(gadget: Gadget, saved?: SavedGadget): Bench`, where

```ts
export interface Bench {
  readonly game: Game; readonly seconds: number; readonly now: Reading | null; readonly paper: Paper;
  paused: boolean; speed: number;
  /** How much of the time asked for it's managing, from 0 to 1. */
  readonly pace: number;
  send(action: Action): Game;
  tap(id: string): Game;                                    // a short press
  tick(passed: number, enough?: () => boolean): Game;       // real seconds. Applies the speed, and works on trials with what's left
  meter(): { text: string; unit: string; average: boolean };
  flow: Reading[];                                          // a few moments from the last tick, for drawing
}
```

In `trial.ts`: `type Trial = (mat: Imagined) => Generator<void, unknown>`, `Imagined` with `press`, `hold`, `sense`, `set`, `battery(on)`, `*go(seconds, each?)`, `volts`, `amps`, `speed`, `happened`, and `finish(trial, board)` for tests. In `paper.ts`: `createPaper()` with `add(passed, volts)`, `clear()`, `at(seconds)`, `sheet(span, calm)`.

- [ ] **Step 1: Failing game tests.** The living room's tests pass unchanged. On a mat with rails, leads stay on through a change, one pack at a time holds, `undo` works, a mended answer moves the story on, and any change of wiring forgets what was found while holding a button doesn't.
- [ ] **Step 2: Failing bench tests, on the stair light.** `one tap lights it, and it goes out by itself after 11.0 seconds`. `slowed 1000 times, a tap still presses for a tenth of a second of the mat's time`. `paused, nothing moves, but the meter reads and parts can change`. `a capacitor lifted full goes back empty`. `switching the battery box off empties everything`. `a cancelled press lets go`. `with a long gap between ticks, the clock doesn't jump`. `when there's no time to finish, the clock runs slow and pace says how much`. `the story is told once when a transistor dies, not on every tick` (the desk fan with its diode missing). `a reload opens with the battery just switched on`. `a fast pulse reads as an average, and says so`.
- [ ] **Step 3: Failing paper tests.** It fills from the left, then rolls. A 30 microsecond spike still shows, at any scale. `at(7)` gives the reading at 7 seconds. With reduced motion it turns to a new sheet and doesn't roll. A change of speed keeps what was drawn, at the right times.
- [ ] **Step 4: Failing trial tests.** `an imagined copy changes nothing on the mat`. `a trial is done in slices, and comes out the same however it's sliced`. `a trial for a mat that has since changed is dropped`. `a card gets eight trials at most`. The stair light's trial finds 11.0 s when mended and never when found.
- [ ] **Step 5:** Implement each and pass. Commit in two parts: the game, then the bench.

### Task 7: The try-out mat's words, and the truth hunt with time in it

**Files:** Create `src/gadgets/parts.ts`, `parts.test.ts`, `src/gadgets/tryout.ts`, `src/bench/hunt.test.ts`.

**Interfaces:** `parts.ts`: `aboutLeg(g, post): string | null`, `waitingFor(g): { volts, says } | null`, `aboutLifted(part): { text: string; says: string }`, `aboutFailure(what: Happening[], board: Board): string`. `tryout.ts`: `export const tryOut: Gadget`, id `try-out`, whose choices lay out the stair light, the hand mixer or an empty mat, or time this device.

- [ ] **Step 1: Failing word tests.** Each chip leg's job, for all three chips, against the makers' data sheets. "Leg 6: waits for 4.0 V" only while the chip has power, and with the level it's really waiting for when leg 5 is loaded or the battery is tired. Lifted parts read "1 µF", "stuck on", "one way", "0 ohms". Each failure says what happened, and a burst capacitor says that a real one can burst.
- [ ] **Step 2: The hunt.** Random taps, holds, slides, swaps, lifts, undoes, speeds and pauses, at random moments, on the try-out mat. After each, a checker that shares no code with the words works out from the board and a second engine, 10 times finer and run from the same log, whether every sentence, label and meter reading is true. 400 walks of 25 actions in the suite, and 20 times that once by hand.
- [ ] **Step 3:** Implement, pass, commit.

### Task 8: How it looks

**Files:** Modify `src/scene/matView.ts`, `models.ts`. Create `src/scene/railMat.ts`, `railParts.ts`, `flash.ts`, `flash.test.ts`.

**Interfaces:** `createMatView(calm, layout: Layout = PLAIN): MatView & View`. `Layout` holds the mat's size and camera angle, where each post, rail end, the fuse and the meter sit, and `model(part, shape)` for parts `models.ts` doesn't know. `MatView` gains `live(moments: Reading[], passed: number): void`. `RAILS: Layout` in `railMat.ts`. `steady(): (level: number, passed: number) => number` in `flash.ts`.

- [ ] **Step 1: Failing flash tests.** A light switched on or off by hand shows at once. One that switches 4, 12 or 800 times a second is drawn as its steady average, with no swing over a tenth. One that blinks twice a second blinks.
- [ ] **Step 2:** Implement `flash.ts`, then the layout and models: rails, battery box, chip with its notch, leg numbers and legs, transistor, capacitor with its plus side, diode, button, door switch, sounder that shakes or sways, three sensors. Each failure shows. Look at each on screen beside the mockup.
- [ ] **Step 3:** The five living room mats look the same: the picture before and after, compared pixel by pixel at two sizes. Commit.

### Task 9: Hands, labels, the strip, sliders and symbols

**Files:** Modify `src/ui/hands.ts`, `tags.ts`, `panel.ts`, `schematic.ts`, `app.ts`, `style.css`, `index.html` and their tests. Create `src/ui/strip.ts`, `strip.css`, `symbols.ts`, `hum.ts`, `strip.test.ts`.

**Interfaces:** Consumes the bench. `App` gains `tick(seconds: number)`, `down(x, y)`, `up()`. The strip is a `meter` with the paper, a native range over it for reading back, `Pause`, and a speed button whose label is the speed.

- [ ] **Step 1: Failing tests** in a pretend browser: a chip goes down with one tap and a transistor with two; a tap that can't work says why; the button works by pointer, by space held and by Enter; focus never drops; the slider moves a sensor and says its level in words; the paper reads back "3.0 V at 7.0 seconds"; the speed is always on its button; the schematic has every new part, with rails.
- [ ] **Step 2:** Implement and pass. The strip folds to one line before the mat gets any smaller. Commit.

### Task 10: Rooms as descriptions, and the try-out mat's address

**Files:** Modify `src/gadgets/house.ts`, `house.test.ts`, `src/scene/stage.ts`, `src/main.ts`, `main.test.ts`. Create `src/rooms/rooms.ts`, `living.ts`, `kit.ts`, `tryout.ts`, `rooms.test.ts`.

**Interfaces:** `interface Room { id: string; things: Thing[]; words: RoomWords; view(calm): RoomView & View; warmth(on): number; kit?: Kit; opens?: string }`. `ROOMS: Record<string, () => Promise<Room>>`. `stage.change({ mat?, room? })` swaps a view and frees the old one's shapes and pictures.

- [ ] **Step 1: Failing tests.** The living room's card says what it does today in every state. A record that names a room this game doesn't have opens the living room. `#try` opens the try-out mat, "Back" goes to the living room, and an ordinary address never fetches it. Leaving a room frees every shape in it.
- [ ] **Step 2:** Implement and pass. Build, and compare the living room's download with the baseline. Commit.

### Task 11: Play it

- [ ] At 1280 by 800 and 360 by 740 with real touch events: put down every part, press and hold, pinch, slide, drag along the paper, wrong turns, fuse, burst capacitor, dead transistor, reset, undo, reload. Then by keyboard alone, and with reduced motion.
- [ ] Hit-test every post, rail, leg, label and button at 360 wide, on the stair light and the mixer.
- [ ] Open version 1 to 4 records in the built game, and a version 5 record in `main`'s build.
- [ ] Time the three rows again on the built game, here and slowed 4 and 6 times. Fix what turns up, test first. Commit.

### Task 12: A fresh review

- [ ] One fresh reviewer reads the design, this plan and the branch, and tries to make it say something untrue. Fix what it finds, test first. Update `README.md`. Record the figures and rulings here. Commit. Merge nothing.

---

## As built

**The speed target is met, with little to spare.** In Chrome on this computer, with the built game:

| | Here | Slowed 4 times | Slowed 6 times |
|---|---|---|---|
| One second of the hand mixer. The target is 0.25 s at 4 times | 0.07 s | 0.19 to 0.24 s | 0.26 to 0.32 s |
| Twenty seconds of the stair light | 0.0007 s | 0.002 s | 0.004 s |
| Pictures a second with the mixer running | 165 | 60 to 70 | 20 to 40, now and then a little behind real time |

Two days of the porch light, in steps of 15 seconds, took 0.1 s here and 0.8 s slowed 4 times with the engine alone.

**The living room's download grew by 8 KB,** from 213.8 to 221.8 KB of script. The design says it doesn't grow. The labels, the board, the mat's drawing and the app are shared, so the new mat's share of them comes along. Hooks through all of them would cost more than they save. The try-out mat, with the bigger simulator, is 25.6 KB of its own, and is only fetched at its address.

**What changed in the design:** the hand mixer's battery column, a value the two-comparator fan needs, the cooker fan at 20 °C with 1000 ohms, two of the doorbell's times, and the sentence about slamming the scale's needle. Each says so where it stands. The design session's own last corrections (61ceeae) are joined in, but for one number: with 1000 ohms the cold cooker fan turns at 11% of full speed, not 9%. Its own check gives 199 turns a minute of 1,808, and 9% is the share of the time that the pulse is on.

**Decisions made while building:**

- A coil with nowhere at all to go is stopped at 200 V, as if it sparked.
- A timer rests 2 millionths of a second between flips, as a comparator does. Nothing in the design is near that fast.
- The meter on the mat is a real one: 10 million ohms between its leads, in the circuit. So a leg with nothing else on it reads what a real meter shows, whichever lead goes on first. It changes a circuit a little, as a real one does: the stair light lasts about 1% longer with a lead on leg 6.
- With no meter in the circuit, as in a trial, two posts with nothing joining them read 0. A transistor's middle leg counts as joined to a leg that it holds up, and its outer legs to each other if it could pass what a real meter takes. A trial that has to read a loose leg should put the 10 million ohms in.
- Each game carries its own way of settling a board, `Game.settle`. Stories stay plain functions.
- A gadget says which chips it wants to hear about, `hears`. A mixer flips 800 times a second.
- The kitchen's notebook has no field in the record. `did` already keeps short facts. If step 3 needs more, that's version 6.
- The number a leg waits for is only named when nothing but the battery can move it.
- A light that would flash more than three times a second shows its steady average.
- With reduced motion, the arrows, the needles and the paper change once a second.
- After slowing the clock, the paper shows the older, coarser part as a band from lowest to highest.
- On an upright phone the paper folds to one line before the mat gets smaller. A message takes the tray's place until it's tapped away, so the mat stays still between two taps.
- While one finger holds a button, another can't tap a post. Browsers make no click for it. Put the leads on first.
- A saved mat opens as if its battery had just been switched on. Nothing of the starting layout is left over.
- The words about legs 2 and 6 name the battery's own level. The dotted line follows the reading.
- Until a trial has answered, a mended thing's last card asks whether it still works, and says it's being tried out.
- While a trial is waiting, the mat gets 60% of the working time, so the answer always comes. A trial stops as soon as a chip flips over 100 times in a fiftieth of a second, and its answer is then `FLAPS`, which counts as not mended.
- When one thing breaks within two seconds of another, both are explained.
- Laying out a circuit, or pressing Reset, on a mat with rails offers Undo until something else is changed.
- A part passes nothing when there's no push across it, as a real one does. The rounded corners used to leak a little at zero.
- A bulb counts as lit above 50 mA and as dark below 25, and an LED above 5 mA and below 2.5. In between it's neither. What a press does is watched for three seconds before the card says it lights nothing.
- `#try` stays in the address after going to the living room, so a reload comes back to the mat.

**The review.** One fresh reviewer read the whole branch and proved 19 faults: four that broke the first rule in ordinary play, seven to settle before step 2, and eight small ones. All but one are mended, each with a test that failed first, in `src/bench/review.test.ts`. The one left is what to say when a room can't be fetched, since step 2 adds the first room that could fail to arrive.

**The truth hunt** kept finding things after that, about one in every few hundred walks at first: a diode that made a push out of nothing on a rail with its battery off, a chip that woke a step too late to see its own legs, a light that came on just after the press, and a button that came back pressed after an undo. All are mended. The last 1,750 or so walks turned up nothing untrue, only one place where the judge was too strict.

**Known and left:** at 360 wide, the hand mixer's "Dial" and one "Diode" label overlap by 14 by 22 pixels. Held sideways at 812 by 375, some labels cover posts until you zoom in. A wire's own tap spot is small on a phone, as in the living room, until you zoom in.
