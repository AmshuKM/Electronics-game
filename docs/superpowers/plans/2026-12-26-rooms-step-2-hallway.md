# Rooms 2 and 3, step 2: the hallway. Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A finished second room: four repairs, a porch light to design, the door and the floor plan that lead there and back, and the reading lamp coming back dim.

**Architecture:** Each thing in the hallway is a `Gadget` with `rails: true`. One trial per gadget, its *job*, runs an imagined mat through the whole event and says what happened. That answer decides "mended", and the cards and the porch light's bars read their facts from it. A room is still a description, and now builds its scene as a generator, so the stage can make it in slices while a door swings. What the main download has to know about the hallway is only its list of names.

**Tech Stack:** As now: TypeScript 7, Vite 8, Vitest 5, three.js. No new packages.

**Spec:** [Hallway and kitchen design](../specs/2026-12-26-hallway-and-kitchen-design.md). It is the authority. This is step 2 under "The order of building". The [step 1 plan](2026-12-26-rooms-step-1-simulator-and-mat.md) says what is already there.

**Where this stops.** Not here: anything of the kitchen but a door that says it isn't built, the notebook, the finer meter, the second pen, and the porch light's printed page, which waits until someone has built one.

## Global Constraints

Everything in the Global Constraints of [step 1](2026-12-26-rooms-step-1-simulator-and-mat.md#global-constraints) still holds, except that the record's number goes up. For this step:

- A card, hint, remark, label, bar or meter never says anything untrue of the circuit on the mat, whatever order things are done in. Words never carry a live number. They may quote a reading only as something that happened.
- "Always", "never", "stopped" and "mended" come from a trial. Until its answer is in, the words are true either way. Eight trials a card at most.
- A reason given is the real reason, or none is given.
- No card assumes that another gadget has been mended.
- A number that fails is never rounded to look like a pass.
- Nothing flashes more than three times a second. Nothing depends on hearing.
- The living room plays as it does now, but for its door and the lamp coming back. `src/sim/solve.ts` doesn't change. Nothing under `embedded systems/` changes, and what it shares from `src/` is only added to.
- The hallway: at most 250 shapes, 100,000 triangles and 40 KB compressed, built in small slices.
- Everything can be reached at 360 by 740 without zooming, by touch, mouse and keyboard, and works with reduced motion.
- The repository is public: no names, addresses or folder paths. Files end lines with LF.

## Decisions made here

- **The record becomes version 6.** A corroded switch needs a number of its own (`ohms`), and a version 5 game would throw it away. That is the rule the number has always followed.
- **The names in the record:** `night-light`, `doorbell`, `stair-light`, `door-alarm`, `porch-light` and `lamp-dim`, and the room `hallway`.
- **What counts as lit or heard:** an LED above 5 mA and a bulb above 50, as on the try-out mat. A chime carries on for as long as it's at half its volume or more, which is 15 mA.
- **The stair light's trial presses twice,** the second time after it has gone out. A light that only works once isn't mended.
- **The evening's trial begins with twenty minutes of daylight that aren't counted,** since putting the battery in may set a timer off once.
- **Posts that a card names have letters,** as on the reading lamp's mat.
- **A what-if that leaves a circuit unmended offers "Put them back".**
- **In the room, things that look after themselves are asked to do it,** and not turned on and off: "Ring the bell", "Press the button", "Open the cupboard".
- **On a phone "Rooms" is a picture of a floor plan,** since "Room" is already on the button beside it.

## Review Focus

1. **No connection at the door, or on opening the game in the hallway:** they stay where they are, or get the living room, and it says so without guessing why. The saved room isn't forgotten. (Task 6)
2. **Doing something else while a door swings:** a second tap, "Rooms", Escape, a reload. One trip at a time, and it ends in a room that works. (Task 6)
3. **A porch light nobody meant:** one that blinks all night, one with no sensor, two sensors, no chip, a dead LED. The bars finish quickly and say what happened. (Task 5)
4. **Arriving out of order:** the hallway before the living room, the last repair first, the hallway finished with the lamp never mended. (Tasks 6 and 9)
5. **Leaving a mat in the middle of a what-if and coming back:** the card fits the mat that's there. (Tasks 3, 4 and 11)

## Files

| File | What it's for |
|---|---|
| `src/mat/evening.ts` | New: how light it is, second by second, through a day |
| `src/mat/board.ts`, `rails.ts`, `src/save/record.ts` | A switch that holds current back; version 6 |
| `src/gadgets/jobs.ts` | New: the trial for each thing in the hallway |
| `src/gadgets/hall.ts` | New: words about any repair on a mat with rails, and what's different about it from how it was found |
| `src/gadgets/nightlight.ts`, `doorbell.ts`, `stairlight.ts`, `alarm.ts`, `porch.ts` | New: the five stories |
| `src/gadgets/dimlamp.ts` | New: the reading lamp coming back |
| `src/gadgets/house.ts` | What's in every room, by name; doors; what a room's card says |
| `src/game/game.ts` | A job's answer as "mended"; bars; choices that remind and that run an evening |
| `src/rooms/hallway.ts`, `rooms.ts`, `living.ts`, `tryout.ts` | The hallway as a description; scenes made in slices |
| `src/scene/furniture.ts`, `roomView.ts` | Pieces both rooms use; the door; the dim lamp |
| `src/scene/hallway.ts`, `hallwayView.ts` | New: the hallway, and what moves and lights in it |
| `src/scene/stage.ts` | Going from one room to another |
| `src/ui/plan.ts`, `remind.ts` | New: the floor plan; the two schematics to look back at |
| `src/ui/app.ts`, `panel.ts`, `tags.ts`, `bars.ts`, `style.css`, `strip.css`, `index.html`, `src/main.ts` | Doors, rooms, bars for any gadget, labels on a phone |
| `src/bench/judge.ts`, `hall.hunt.test.ts` | The truth hunt's judge, for any gadget; the hallway's hunt |

---

### Task 1: A second opinion on the two joins that let the porch light down

**Files:** a Python script in the notes folder, outside the repository. Modify the design. Test: `src/mat/hallway.test.ts`.

- [x] **Step 1:** Work out both circuits from hand-written balances of current, with no circuit engine and no game code.
- [x] **Step 2:** Compare with the design. Sensor on the timer's legs: 8.8 minutes at dusk, and on again at dawn (design: 9, and again at dawn). The night light's transistor powering the timer: about 340 and 360 starts before it holds, then 2.6 and 1.1 minutes with 33,000 and 47,000 ohms (design: again and again, then 1 to 3). They agree.
- [x] **Step 3:** Say in the design that both have been checked, and how. Commit.
- [ ] **Step 4: Failing test,** with the game's own engine and both layouts from the design's tools: `the sensor straight to the timer's legs is on for 8 to 10 minutes at dusk, and again at dawn`; `the night light's transistor powering the timer makes it start over 50 times in one dusk`. Once by hand, that the light then lasts 1 to 3 minutes, since that takes long.

### Task 2: What each thing has to do

**Files:** Create `src/mat/evening.ts`, `src/gadgets/jobs.ts`, `jobs.test.ts`. Modify `src/game/game.ts`, `src/mat/board.ts`, `src/mat/rails.ts`, `src/save/record.ts` and their tests.

**Interfaces:** Produces:

```ts
// evening.ts
export const DAY: readonly (readonly [seconds: number, lux: number])[];   // the design's "porch's evening"
export function luxAt(seconds: number): number;                            // of the day it's in
// jobs.ts. Each is a Trial. ends: what gave out on the way, in words
export interface Job { works: boolean; ends?: string }
export const nightJob: Trial;      // Job & { day: number; dark: number }            most amps through any light, in each
export const ringJob: Trial;       // Job & { before: boolean; lasts: number }       sounding before the press; seconds at half volume or more
export const stairJob: Trial;      // Job & { lit: boolean; lasts: number | null; again: boolean }   null: still on after 60 s
export const alarmJob: Trial;      // Job & { before: boolean; open: boolean; shut: boolean; quiet: boolean }
export interface Spell { from: number; to: number | null; lux: number }    // seconds since the first day began
export interface Evenings extends Job { spells: Spell[]; nights: number; waits: number; lights: number; most: number; trouble?: 'restarts' | 'blinks' }
export const eveningJob: Trial;    // waits, lights: mAh a day. most: most amps any light got, as a share of what counts as lit
export const LIT: Record<'led' | 'bulb', number>;                          // 0.005, 0.05
// game.ts: found.mended counts when it's true, or a Job that works
// board.ts: a switch gains ohms?: number
```

- [ ] **Step 1: Failing tests, in `jobs.test.ts`:** for each circuit in `circuits.ts`, mended works and as found doesn't. The design's "What counts as mended" table line by line: a night light with 220 ohms fails, 100 ohms passes or fails as 15 mA says; 47 µF fails and 470 µF passes; 40,000 ohms on the stair light (4.4 s) fails, 47,000 passes (5.2 s), 560,000 (62 s) fails; the found alarm fails on `shut`. Wired another way and still counted: a doorbell whose capacitor feeds the transistor through 22,000 ohms. A lamp that comes on by day only, one that latches on after the first dark, a chime that never stops, a stair light with leg 7 off its wire (works once): none works. A mat with no battery, no chip or no sensor gives an answer in under 2000 steps.
- [ ] **Step 2: Failing tests for `eveningJob`:** the nine rows of the design's table: `works` for the first six and not for the last three, with lux, minutes and nights within 4% or half the last digit; which of the four things fails is the one the design names. `restarts` for the transistor that powers the timer. `blinks` for a timer that repeats every second. Each answer in under 40,000 steps.
- [ ] **Step 3: Failing tests, the rest:** a switch with 40 ohms passes 60 mA on the reading lamp and 2.4 V across it, on both simulators; `isWire` is false for it. Versions 1 to 5 open as version 6 with everything mended; a version 7 record is `'newer'`; a switch's `ohms` comes back, and a senseless one drops its own gadget only. `isFixed` is true for `{ works: true }`, and the last card is `CHANGED` for `{ works: false }`.
- [ ] **Step 4:** Implement, pass, commit.

### Task 3: The night light and the door alarm

**Files:** Create `src/gadgets/hall.ts`, `nightlight.ts`, `alarm.ts`, `nightlight.test.ts`, `alarm.test.ts`. Modify `src/game/game.ts` (`lays` with `did`).

**Interfaces:** Produces, in `hall.ts`:

```ts
export function on(g: Game, ...posts: PostId[]): boolean;                  // the leads are on these two, going by wires, red first
export function blocked(g: Game): Card | null;                             // fuse, battery box, or something that has given out
export function changed(g: Game, besides: string[]): Card | null;          // what's off, extra, moved or turned, as facts, with how to put it right
export function fitting(g: Game, old: string, say: { name: string; why: string }): Card;   // the new part's card, however far they've got
export function remarks(g: Game, action: Action, known: (g: Game) => string | null): string | null;
export function story(card: (g: Game) => Card): Pick<Step, 'title' | 'body' | 'hints'>;
export const railed: Pick<Gadget, 'rails' | 'meter' | 'amps' | 'readouts' | 'flips' | 'lit' | 'fixed' | 'test'>;
```

Steps, and what ends each. **Night light:** `try` (shaded), `middle` (its middle point read in the light and in the dark), `blame`, `across` (0 V across the transistor in daylight, or it tested off the mat: `found`), `mend`, `works`, `guess`, `swap` (on by day and off in the dark), `answer`, `end`. **Door alarm:** `try` (opened, then shut), `measure` (A read while it sounds: `found`), `blame`, `mend`, `works`, `guess`, `power` (it was sounding with the door shut, and after the battery it's silent), `answer`, `end`.

- [ ] **Step 1: Failing tests** for each: `every card can be reached, in order` with its title; `the fault causes the complaint and the repair cures it`; `mended before the fault is found, it asks how they knew`; `with a part off, one extra, one turned, the fuse popped or the box off, the card says that and no more`; `a new part in the wrong way round is said to be so`; `the what-if ends as the design says, and "Put them back" mends it again`; `every wrong answer gets a reason that is true`.
- [ ] **Step 2:** Implement, pass, commit.

### Task 4: The doorbell and the stair light

**Files:** Create `src/gadgets/doorbell.ts`, `stairlight.ts` and their tests.

**Interfaces:** Consumes `hall.ts` and `jobs.ts`.

Steps. **Doorbell:** `try` (pressed), `paper` (the leads on the capacitor as its line falls), `blame`, `test` (`found`), `mend`, `works`, `guess`, `swap` (470 µF, and rung), `answer`, `end`. Clock: real time and 10 times slower. **Stair light:** `try` (pressed), `paper` (leg 6 above 2.8 V, and it stays below 4), `blame`, `test` (`found`), `mend`, `works`, `guess`, `tired` (the tired pack, and it has gone out by itself), `answer`, `end`. Clock: real time and 60 times faster.

- [ ] **Step 1: Failing tests** as in Task 3, and: `a capacitor that's too small is told how long it rang, never rounded up to pass`; `one put in backwards bursts, and the card says to fit another with its plus side to B`; `pressing again half way through is said not to start it over, and only when that's so`; `at 60 times faster and at 10 times slower the story still moves on`.
- [ ] **Step 2:** Implement, pass, commit.

### Task 5: The porch light

**Files:** Create `src/gadgets/porch.ts`, `porch.test.ts`, `src/ui/remind.ts`. Modify `src/game/game.ts`, `src/ui/bars.ts`, `bars.test.ts`, `app.ts`, `index.html`, `style.css`.

**Interfaces:** Produces:

```ts
// game.ts
export interface Bar { id: string; name: string; short: string; is: 'pass' | 'fail' | 'waiting'; fill: number | null; says: string; full: string }  // fill: null for a bar with no scale
// Gadget gains bars?(g: Game): Bar[] and reminders?: { name: string; placed: Placed[] }[]
// Choice gains remind?: true; evening?: true
// remind.ts
export function createRemind(symbols: () => Symbols | undefined): { open(of: NonNullable<Gadget['reminders']>): void };
```

`start`: the 6 V pack, the timer and its three power wires. Tray: both packs, light sensor, transistor, LED, bulb, wire, 100, 470 and 1000 µF, and 68, 150, 1000, 4700, 10,000, 33,000, 47,000, 68,000, 100,000, 270,000, 560,000 and 2,700,000 ohms. Bars: `dusk`, `minutes`, `dark`, `winter`. The second hint, until it works, is the design's: join them with the timing capacitor itself, which passes on the change and not the level.

- [ ] **Step 1: Failing tests:** each known design's bars, pass and fail, as the design's table says; `The timer keeps restarting at dusk` for the one that does; bars wait with no number while the trial runs, and with nothing to judge; a card for each thing that can be wrong, in this order: nothing gives light, it blinks or restarts, comes on too early, too late or not at all, too short, too long, on at other times, too few nights; the passing card's two figures come from its own trial (about 8 and 1.5 mAh for the 47,000 ohm design); 149.6 nights isn't shown as 150; the book light's bars read as they did.
- [ ] **Step 2: Failing tests in the app:** "Remind me" opens the two schematics with their names, closes with Escape, and gives focus back.
- [ ] **Step 3:** Implement, pass, commit.

### Task 6: From room to room

**Files:** Modify `src/gadgets/house.ts`, `src/scene/stage.ts`, `furniture.ts`, `roomView.ts`, `src/rooms/*.ts`, `src/ui/app.ts`, `panel.ts`, `tags.ts`, `index.html`, `style.css`, `src/main.ts`. Create `src/ui/plan.ts`, `src/ui/rooms.test.ts`.

**Interfaces:** Produces:

```ts
// house.ts
export interface RoomPlan { id: string; name: string; things: { id: string; name: string; brief?: true }[]; built: boolean }
export const HOUSE: RoomPlan[];                                            // living, hallway, kitchen
export interface Door { id: string; to: string }                          // Place gains doors: Door[]
export const finished: (save: Save, room: string) => boolean;
// RoomCard's buttons: does: 'open' | 'toggle' | 'go' | 'play' | 'stop' | 'again' | 'mat'
// rooms.ts: Room.view(calm): Generator<void, RoomScene<string>>; Room.sky?: string
// stage.ts: HouseStage.enter(room: Room, by?: string): Promise<void>; a room view may have swing?(by: number): void
// roomView.ts: RoomState gains ready?: true (its door stands ajar) and playing?: string[]
// plan.ts: createPlan(go: (room: string) => void): { show(save: Save, here: string): void }
```

- [ ] **Step 1: Failing tests:** the living room's door has a label, and its card says "This one's easier after the living room." until it's finished; "Go through" ends in the hallway, with the record's room `hallway`, and a reload opens there; "Rooms" opens the plan from the room and from a mat, says what's mended in each, and goes there by keyboard; the kitchen can't be gone to, and says it isn't built; `a hallway that can't be fetched leaves you where you are, says so, and works the next time`; `the same on opening the game: the living room, a line saying so, and the saved room kept`; `a second tap while a door swings does nothing`; the hallway is fetched ahead once its door stands ajar, and not before; the try-out mat has no "Rooms"; the living room's scene is the same picture as before.
- [ ] **Step 2:** Implement, pass, commit.

### Task 7: The hallway

**Files:** Create `src/scene/hallway.ts`, `hallwayView.ts`, `hallwayView.test.ts`, `src/rooms/hallway.ts`. Modify `src/rooms/rooms.ts`, `rooms.test.ts`.

**Interfaces:** Consumes `RoomScene`, `Place`. Produces `hallwayRoom: Room`, with `kit`, and `buildHallway(): Generator<void, Hallway>`.

- [ ] **Step 1: Failing tests:** at most 250 shapes and 100,000 triangles, counted from the scene; each thing has a place on the screen and can be picked, and so can the kitchen door; nothing glows until it's mended; the mouse is out with the night light, the postcard is there once the bell is mended, the cat is gone while the alarm sounds, the lantern is lit; with reduced motion one tick is enough; leaving frees every shape.
- [ ] **Step 2:** Implement from the [mockup](../../../mockups/hallway.jpg), with the stairs, tiles and rails each joined into one shape. Look at it at both sizes. Commit.

### Task 8: What mended things do, and an evening in twenty seconds

**Files:** Modify `src/gadgets/house.ts`, `src/rooms/hallway.ts`, `rooms.ts`, `src/ui/app.ts`, `src/scene/hallwayView.ts` and tests.

**Interfaces:** `Thing` gains `plays?: { label: string; seconds?: number; stop?: string; voice?: 'chime' | 'buzzer' }`. `Room` gains `evening?(found: unknown, at: number): { lux: number; lit: boolean; card: RoomCard } | null`, with `at` in seconds up to `EVENING = 20`.

- [ ] **Step 1: Failing tests:** the bell rings and stops; the stair lamp goes out by itself after 30 seconds, longer than on the mat; the alarm goes on until "Press quiet", or until they leave; coming back from mending something it does its thing once; nothing sounds with the sound off, or before anything has been pressed. "Run an evening" shows the lantern coming on and going out where the trial says, for a passing design and for one that's on at dawn; it can be run again, and leads back to the mat; before the trial has answered it says so. With reduced motion the sky changes in steps, once a second.
- [ ] **Step 2:** Implement, pass, commit.

### Task 9: The lamp by the armchair again

**Files:** Create `src/gadgets/dimlamp.ts`, `dimlamp.test.ts`. Modify `src/gadgets/house.ts`, `src/scene/roomView.ts`, `src/ui/app.ts`, `plan.ts` and tests.

**Interfaces:** `Thing` gains `back?: { id: string; gadget: Gadget; first: string; again: string }`. Produces `cameBack(save: Save): boolean`.

- [ ] **Step 1: Failing tests:** the design's two rows (0.0 V, 6.0 V, 100 mA, 0.60 W; 2.4 V, 3.6 V, 60 mA, 0.22 W); it comes back when the lamp has been mended and the hallway is finished, or anything in the kitchen is, and never before; the plan says so beside the living room; the room's lamp is dim, everything else is as it was, and the hallway's door still opens; the card is only the complaint, with two hints; a new switch mends it, a wire across the old one doesn't; afterwards the lamp offers "The snapped wire" and "The corroded switch".
- [ ] **Step 2:** Implement, pass, commit.

### Task 10: Labels on a phone, and the README

**Files:** Modify `src/ui/tags.ts`, `style.css`, `strip.css`, `rails.test.ts`, `README.md`, `docs/course-map.md`.

- [ ] **Step 1: Failing tests** at 360 wide, with real label sizes given to the pretend browser: a resistor's label keeps its ohm sign unless that would make it cover another label, a post or the edge; no two labels overlap on any of the hallway's five mats, mended or as found; none covers a post that a card names.
- [ ] **Step 2:** Implement, pass. Measure the same thing on the built game at 360 by 740 and 812 by 375. Commit.

### Task 11: The truth hunt

**Files:** Create `src/bench/judge.ts`, `hall.hunt.test.ts`. Modify `hunt.test.ts` to use the first.

- [ ] **Step 1:** Move the hunt's judge and its walk into `judge.ts`, taking the gadget, its extra sentences and its helpful next moves. The try-out mat's hunt passes as before.
- [ ] **Step 2:** For each of the five, and the lamp: walks that follow the story most of the time and wander the rest, from a random point in it, with reloads. Every sentence said has a line that works out from the board, and from an engine of its own, whether it's so. A sentence with no line fails. The judge imports nothing from `src/gadgets/`.
- [ ] **Step 3:** 60 walks each in the suite, and 20 times that once by hand. Mend what turns up, each with its own test. Commit.

### Task 12: Play it

- [ ] All five at 1280 by 800 and at 360 by 740 with real touch events, then by keyboard alone, then with reduced motion: start to finish, wrong turns, out of order, reloading halfway, through the door and back.
- [ ] Hit-test every post, leg, label and button at 360 wide on each mat.
- [ ] Records from versions 1 to 5 in the built game, and a version 6 record in `main`'s build.
- [ ] Sizes, shapes and triangles against the limits. Going through the door, the porch light's trial and each room's frame rate, slowed 4 times. Fix what turns up, test first. Commit.

### Task 13: A fresh review

- [ ] One fresh reviewer reads the design, this plan and the branch, and tries to make it say something untrue. Fix what it finds, test first. Join the newest `main`. Record figures and rulings here. Commit. Merge nothing.

## As built

Built on 26 December 2026. Everything here was measured in Chrome on one computer, with the built game.

| | Limit in the design | Now |
|---|---|---|
| The hallway's download, compressed | 40 KB | 25.3 KB |
| Shapes in the hallway | 250 | 89 |
| Triangles in the hallway | 100,000 | 39,594 |
| The living room's script | shouldn't grow | 227.0 KB, from 221.8 after step 1 |

The living room's script grew by 5 KB. The dim lamp, the doors, the floor plan and the words for a room that didn't arrive are all needed there.

| | Here | Slowed 4 times |
|---|---|---|
| Through the door, from the tap until the next room can be used | 2.2 to 2.5 s, of which 1.5 is the door | 2.3 to 2.6 s |
| Back to the living room by the floor plan | 2.5 to 3.2 s | 2.6 to 3.3 s |
| The porch light's two evenings, worked out | 0.09 s | 0.44 s |
| Pictures a second, hallway | 165 | 160 |
| Pictures a second, stair light running | 165 | 55 |

One picture is held up for 0.2 to 1 second on each trip, while the new room's paints are made ready. The screen is dark then.

**The second opinion** agrees with the design on both ways of joining the porch light that let you down. It was worked out in Python from hand-written balances of current, outside this repository.

**What changed in the design: the porch light's table.** Its sky changed every 15 seconds. A light that should have come on or gone out in between had to wait for the next change, so most lasted a little too long. With a sky smooth enough not to matter, and with hand-written balances for three of the designs, they come out like this. Nothing passes or fails differently.

| Design | Said before | Says now |
|---|---|---|
| 33,000 ohms with the sensor | 43 lux, 4.7 min | 44 lux, 4.6 min |
| 47,000 ohms | 26 lux, 4.6 min | the same |
| 68,000 ohms | 15 lux, 4.6 min | 16 lux, 4.6 min |
| 560,000 ohms and 470 µF | 27 lux, 4.6 min | 27 lux, 4.5 min |
| 2,700,000 ohms and 100 µF | 27 lux, 4.7 min | 27 lux, 4.6 min |
| 4.5 V pack, 68 ohms for the LED | 17 lux, 4.8 min | 17 lux, 4.6 min |
| Fails: 10,000 ohms with the sensor | 240 lux, 4.7 min | 240 lux, 4.6 min |
| Fails: 100,000 ohms with the sensor | 9 lux, 4.6 min | the same |
| Fails: 10,000 ohms holding up the first transistor | 22 lux, 4.6 min | the same |
| Lighting, a day | 1.5 mAh | 1.6 mAh |

**What playing it found, that no test had:**

- No finger could pick a wire on the new mats at 360 wide, where the posts are 48 pixels apart and took every tap. The door alarm's whole repair is one wire. A tap that's off a post's middle and right on a wire now means the wire.
- A wire's menu opened under the post it was picked by, and the meter's mark took the tap meant for "Lift off".
- The banner for a part in hand lay over the bottom rail, and the names of other wires took taps meant for posts.
- The finished porch light glowed in the middle of the night, with a button to turn it off. It waits in the dark now, and "Let it be dusk" shows it.
- "Rooms" pushed the last button onto a row of its own on the book light's mat at 1280 wide.

**What the truth hunt found:** more than twenty untrue sentences, each now with its own test. The commonest kind was a sentence written for the mat as it's found, said of one that had changed. It also asks the judge about every fixed sentence, whether a walk gets to it or not. That found a wrong answer's reply that no walk had reached.

**Decisions made while building,** besides those above:

- What counts as lit is 5 mA through an LED and 50 mA through a bulb, and as heard, half volume. A light that's on for less than 0.02 seconds hasn't come on.
- The stair light's trial presses twice, and a doorbell has to stop within a minute.
- The porch light's trial begins with 20 minutes of daylight that don't count. A light that's on for more than an hour isn't given a time.
- A trial on a mat that can't be worked out gives no answer, and can't wait for ever.
- A part in hand is shown where the tray was. With a mouse, another can't be picked up until that one is put back.
- Cards on a phone have a steady height, so that the mat doesn't move between two taps.
- The kitchen's door doesn't glow, since it leads nowhere yet.
- The lamp by the armchair comes back only if it was mended before.
- There's no page to print for the porch light until somebody has built one from real parts.

**The fresh review** found one fault that broke the mat, nine that said something untrue or gave advice that couldn't help, and a dozen smaller ones. The worst was a porch light that only comes on at dawn, which is what the night light's own what-if leads to: its card, bars and meter stopped working. All are mended, each with a test that failed first, but for these two:

- Someone who finishes the hallway before the living room sees the reading lamp go dim as soon as they first mend it. The design's words allow it.
- If the engine ever gave up on a mat, the card would go on saying that it's being tried out. No mat has made it give up.

It also showed that the hunt's judge asked the story's own memory about the past, and never read the bars. It now keeps a memory of its own, reads all four bars, and begins from the porch lights that people are likely to build first.

**After the review,** a last hunt over all five found two more, both mended with a test that failed first: the dotted line on the paper was drawn from when something last happened, which showed in slow motion, and a wire moved to A was called off the mat. The living room's tray no longer shows at the ends of the banner for a part in hand on a phone, which step 1 had noted.

**After a second check,** three more were mended, each with a test that failed first:

- Time alone could make a remark untrue. The stair light's "It's still on from the last press" stayed up after the light had gone out. The hunt now judges what is on show again after time has passed.
- The door alarm said "It has forgotten" when the player had silenced it before the battery went off.
- On small screens the button on a room's card could be out of sight, with nothing to say so. It stays in view now, and the note fades out behind it. All 28 cards were checked at 740 by 360, 667 by 375, 568 by 320 and 320 by 568. At 360 by 740 and 1280 by 800 they look as they did.

The hunt could also wait for ever on a mat whose timer flips without a rest. That was in the hunt's own stopwatch, and the game plays such a mat without stopping.

**Not checked:** real parts, a real phone, a beginner or a teacher.
