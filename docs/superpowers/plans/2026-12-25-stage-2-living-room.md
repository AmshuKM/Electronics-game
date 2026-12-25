# Stage 2: The Room, Saving and the Fairy Lights Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Someone opens a link to a dark living room, mends the reading lamp and the fairy lights in any order, sees each one come alive in the room, and finds everything as they left it when they come back.

**Architecture:** The rules layer grows first and stays free of drawing: two-point voltage, bulbs that blow, testing a lifted part, and a second gadget described as data. A new pure module holds the saved record and how two copies are combined. Then one shared 3D stage draws either the room or the mat, and the app moves between them.

**Tech Stack:** As stage 1: TypeScript 7.1.2, Vite 8.4.6, Vitest 5.1.2, three.js 0.188.0, happy-dom 21.0.4 for tests. No new packages.

**Spec:** [Living room design](../specs/2026-12-25-living-room-design.md), stage 2 of its "Order of work". Look and feel: [the mockup](../../../mockups/living-house.html).

**Where this stops.** The torch and toy train are in the room, but opening them says they're not ready. Not started here: LEDs, measuring current, the trimmer, the book light, accounts, the hallway door opening, and naming who runs the site.

## Global Constraints

Everything in [stage 1's Global Constraints](2026-12-25-stage-1-reading-lamp.md#global-constraints) still holds. Added for this stage:

- A card, remark or meter may only state something that is true of the circuit on the mat, or that it has just checked.
- A bulb blows above one and a half times its normal voltage. Normal is 6 V for the lamp and 1.5 V for a fairy light.
- Resistance is only ever measured on a part that has been lifted off. It shows ohms, or "no path".
- The fairy lights show only voltage and current along the top.
- The back of the mat is for looking. Changes and measurements happen on the front.
- Nothing in the room is locked. The suggested next gadget glows, and the others say what's best to do first.
- Taking a fixed gadget apart again never undoes its place in the room.
- If the browser won't save, the game still works and says so once.
- "Start over" clears the whole house and asks first. Resetting one gadget never touches the others.

## Review Focus

1. **The game open in two tabs:** an old tab must not wipe out a repair made in the newer one. (Tasks 4 and 6)
2. **A damaged or unfamiliar saved record:** a broken entry resets only that gadget. A record from a newer version is never overwritten. Nothing ever stops the page opening. (Task 4)
3. **Closing the page mid-repair,** with a popped fuse, a blown bulb or a part in hand: the mat reopens as it was, and an original part that was in hand is in the tray. (Tasks 4 and 6)
4. **Meter leads the other way round:** a minus reading is explained and still counts as evidence. (Task 3)
5. **Bridging bulbs until the rest blow:** the card says what happened, and the learner can recover with spares alone. (Tasks 1 and 3)

## Files

| File | Change |
|---|---|
| `src/sim/solve.ts` | Voltage between any two posts |
| `src/mat/board.ts` | Bulbs know their normal voltage, and blow |
| `src/game/game.ts` | Two free leads, testing a part, choices that add parts or leave |
| `src/gadgets/lamp.ts` | Name, note, meter and readouts; "Reset" wording |
| `src/gadgets/lights.ts` | New: the fairy lights as data |
| `src/gadgets/house.ts` | New: what's in the room, in order, and what the room's card says |
| `src/save/record.ts`, `src/save/store.ts` | New: the saved record, and the browser's storage |
| `src/scene/stage.ts` | New: owns the canvas, and shows the room or the mat |
| `src/scene/roomView.ts` | New: the living room |
| `src/scene/matView.ts`, `models.ts` | Drawn by the stage; second lead; blown bulbs |
| `src/ui/schematic.ts` | New: the back of the mat |
| `src/ui/app.ts`, `panel.ts`, `tags.ts`, `hands.ts` | Moving between room and mat, and the new controls |

---

### Task 1: Voltage between two posts, and bulbs that blow

**Files:** Modify `src/sim/solve.ts`, `src/mat/board.ts`, `src/gadgets/lamp.ts`. Test: `src/sim/solve.test.ts`, `src/mat/board.test.ts`

**Interfaces:**
- Produces:

```ts
// Reading
volts(post: PostId, from?: PostId): number; // from defaults to the first pack's minus side; 0 if the two posts aren't joined
// Part, bulb kind
{ kind: 'bulb'; ohms: number; volts: number } // volts is what it's made for
// settle now also returns the ids of bulbs that blew
export function settle(board: Board, solver?: typeof solve): { board: Board; reading: Reading | null; popped: boolean; blown: string[] };
export const BLOWS_AT = 1.5; // times its normal voltage
```

- [ ] **Step 1: Write the failing tests.** In `solve.test.ts`:

```ts
test('voltage between any two joined posts', () => {
  const s = run(pack(6), r('a', 'P', 'M', 60), r('b', 'M', 'N', 60));
  V(s.volts('P', 'M'), 3); V(s.volts('M', 'P'), -3); V(s.volts('P'), 6);
  const apart = run(pack(6), { ...pack(3, 'X', 'Y'), id: 'other' }, r('bulb', 'X', 'Y', 60));
  V(apart.volts('X', 'Y'), 3);                 // a real reading, on its own island
  expect(apart.volts('X', 'P')).toBe(0);       // nothing joins these two
});
```

In `board.test.ts` (existing bulbs gain `volts: 6`):

```ts
const fairy = (id: string): Part => ({ id, name: `Bulb ${id}`, kind: 'bulb', ohms: 15, volts: 1.5 });
// four in a row along row 0, fed by a pack on row 1 and two wires
const string = (...parts: Part[]) => parts.reduce((b, p, i) => place(b, p, post(0, i), post(0, i + 1)),
  place(place(place(empty, pack, post(1, 0), post(1, 1)), wire('l'), post(1, 0), post(0, 0)), wire('r'), post(1, 1), post(0, 4)));

test('bulbs blow above one and a half times their normal voltage', () => {
  expect(settle(string(fairy('1'), fairy('2'), fairy('3'), fairy('4'))).blown).toEqual([]);
  expect(settle(string(fairy('1'), wire('x'), fairy('3'), fairy('4'))).blown).toEqual([]);      // 2 V each: too bright, but they last
  const two = settle(string(fairy('1'), wire('x'), wire('y'), fairy('4')));                       // 3 V each
  expect(two.blown).toEqual(['1', '4']);
  expect(two.board.placed.filter(p => p.part.fault === 'open').map(p => p.part.name)).toEqual(['Blown bulb 1', 'Blown bulb 4']);
  expect(two.reading!.amps('pack')).toBeCloseTo(0, 6);
  expect(settle(two.board).blown).toEqual([]);                                                    // already blown: nothing new
});
```

- [ ] **Step 2: Run** `npm test`. Expected: both new tests FAIL.
- [ ] **Step 3: Implement.** `volts` finds the group of joined posts that contains `from`. In `settle`, after the fuse check, any bulb over its limit gets `fault: 'open'` and its name becomes "Blown " plus the old name in lower case; then solve again, and repeat until no more blow. The lamp's bulbs, start and spare, get `volts: 6`.
- [ ] **Step 4: Run** `npm test && npx tsc --noEmit`. Expected: 55 tests pass, no type errors.
- [ ] **Step 5: Commit** as "Measure between any two posts, and let bulbs blow".

---

### Task 2: Two leads, testing parts, and lifting into the hand

**Files:** Modify `src/game/game.ts`, `src/gadgets/lamp.ts`, `src/ui/hands.ts`. Test: `src/game/game.test.ts` (new), `src/ui/hands.test.ts`

**Interfaces:**
- Consumes: Task 1
- Produces:

```ts
// Gadget gains
name: string;                                  // 'reading lamp'
note: string;                                  // from whoever lives here
meter: 'one lead' | 'two leads';
readouts: ('battery' | 'current' | 'power')[];
flips: boolean;
// Choice gains
adds?: Placed[];                               // parts this choice puts on the mat
leave?: true;                                  // back to the room; the app handles it
// Action gains
| { type: 'test'; part: Part }
// GameEvent gains
| 'blown'
// Game gains
leads: { red: PostId | null; black: PostId | null };
across: Record<string, number>;                // part id -> red minus black, while the reading stands
tested: { id: string; text: string } | null;   // '15 ohms', '0 ohms' or 'no path'
export function meterShows(g: Game): { text: string; unit: 'V' | 'ohm' | '' }; // '--' when there's nothing to show
```

**Rules.**

- With two leads, the first tap puts red on a post and the second puts black. Tapping red's post again takes it off. Once both are on, the next tap starts again with red. When both leads sit on a part's two ends, `across` records it for that part.
- `test` works only on a part that isn't on the mat. A faulted part and an open switch give "no path", a wire or closed switch "0 ohms", a bulb its ohms. A battery gives no reading and says "Measure a battery in volts, not ohms." It adds `tested:<id>` to `did`.
- Any change to the circuit clears `leads`, `across` and `tested`, as it already clears `shown`.
- `adds` places all its parts or none. If any won't fit: "There isn't room for that yet. Clear the posts it needs first."
- A blown bulb gives event `blown` and says "That was too much push for a bulb, and it blew. Find out what let so much through, then take a new one from the tray."
- **Lifting a part now leaves it in your hand,** in both gadgets, ready to place, test or put back. An original part is also in `aside`, so it can't be lost.
- Every "press Start over" in the lamp's text becomes "press Reset", because "Start over" will mean the whole house.
- Lamp: name "reading lamp", note "It just stopped one night. I've been reading by torch, and now that's gone too.", one lead, all three readouts, `flips: false`. Its `end` step gains a first choice "Back to the room" with `leave: true`.

- [ ] **Step 1: Write the failing tests.** `src/game/game.test.ts`, using the lamp with two leads so it doesn't depend on Task 3:

```ts
const two = { ...lamp, meter: 'two leads' as const };
const run = (g: Game, ...actions: Action[]) => actions.reduce(play, g);
const at = (p: string): Action => ({ type: 'measure', post: p });
const PLUS = post(1, 0), MINUS = post(2, 0), A = post(0, 1), B = post(0, 2);

test('two leads: red, then black, then red again', () => {
  let g = run(start(two), at(PLUS));
  expect(g.leads).toEqual({ red: PLUS, black: null }); expect(meterShows(g).text).toBe('--');
  g = play(g, at(MINUS)); expect(meterShows(g)).toEqual({ text: '6.0', unit: 'V' }); expect(g.across.pack).toBeCloseTo(6, 1);
  g = play(g, at(A)); expect(g.leads).toEqual({ red: A, black: null });
  expect(play(g, at(A)).leads).toEqual({ red: null, black: null });
  expect(meterShows(run(start(two), at(MINUS), at(PLUS))).text).toBe('-6.0');
});
test('changing the circuit takes the leads off', () => {
  expect(run(start(two), at(PLUS), at(MINUS), { type: 'press', id: 'switch' })).toMatchObject({ leads: { red: null, black: null }, across: {}, tested: null });
});
test('testing a lifted part', () => {
  const lifted = (id: string) => { const g = play(start(two), { type: 'lift', id }); return play(g, { type: 'test', part: g.aside[0]! }); };
  expect(lifted('old-wire').tested).toEqual({ id: 'old-wire', text: 'no path' });
  expect(lifted('wire-a').tested!.text).toBe('0 ohms');
  expect(lifted('bulb').tested!.text).toBe('60 ohms'); expect(lifted('bulb').did.has('tested:bulb')).toBe(true);
  expect(lifted('pack').tested).toBeNull(); expect(lifted('pack').say).toContain('in volts');
});
test('a bulb that blows says why', () => {
  // a second 6 V pack in series puts 12 V across a 6 V bulb
  const g = run(start(lamp), { type: 'swap', id: 'old-wire', part: spare('wire') }, { type: 'lift', id: 'wire-a' }, { type: 'press', id: 'switch' },
    { type: 'place', part: spare('pack6'), a: post(0, 0), b: PLUS }, { type: 'place', part: spare('wire'), a: post(0, 0), b: A });
  expect(g.event).toBe('blown'); expect(g.say).toContain('too much push');
});
```

Also a test that `adds` places everything or nothing, using a one-step gadget made in the test. In `hands.test.ts`, replace the `lift` case: `handsAfter(emptyHands, { type: 'lift', id: 'bulb' }, play(g, { type: 'lift', id: 'bulb' })).holding!.id` is `'bulb'`.

- [ ] **Step 2: Run** `npm test`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement**, then fix the tests that quoted "Start over". `handsAfter` finds the lifted part in `game.before`.
- [ ] **Step 4: Run** `npm test && npx tsc --noEmit`. Expected: 60 tests pass.
- [ ] **Step 5: Commit** as "Free both meter leads, test lifted parts".

---

### Task 3: The fairy lights

**Files:** Create `src/gadgets/lights.ts`. Test: `src/gadgets/lights.test.ts`

**Interfaces:**
- Consumes: Tasks 1 and 2
- Produces: `export const lights: Gadget` with id `lights`, two leads, readouts battery and current, `flips: true`. `export const THIRD: Placed[]`

**Layout.** Every wire joins neighbouring posts, so the schematic comes out square.

| Parts | Where |
|---|---|
| `switch` (off) | `r0c1` to `r0c0` |
| `pack`, 6 V | `r0c1` (plus) to `r0c2` |
| `w1` to `w6` | `r0c2`-`r0c3`, `r0c3`-`r0c4`, `r0c4`-`r1c4`, `r1c4`-`r2c4`, `r0c0`-`r1c0`, `r1c0`-`r2c0` |
| `b1` to `b4` "Bulb 1" to "Bulb 4", 15 ohm, 1.5 V | row 1, left to right |
| `b5` to `b8` | row 2, left to right. **`b6` has fault `open`** and looks and is named like the rest |
| `THIRD`: `w7` `r2c0`-`r3c0`, `w8` `r2c4`-`r3c4`, `b9` to `b12` | row 3 |

No post has a letter; the bulbs' numbers are how the card refers to things. Spares: "New bulb" (15 ohm, 1.5 V), "Lamp bulb" (60 ohm, 6 V, believable but wrong), "New wire", "6 V pack", "New switch".

**Definitions.** A bulb is right when it has 0.8 to 1.2 times its normal voltage. `lit`: at least eight fairy bulbs are right. `fixed`: lit with switches on, and nothing glowing with switches off. `warmth`: 0.4 times the share of eight that are right, at most 0.4, since fairy lights are gentle. `notice`: "found" when the reading across `b6` is over 5 V either way round, with `b6` still in place; also "traced" when another dark bulb has also been read at 0 V.

**Note:** "Half of these went dark last winter. I never did find the bad one."

| Step | Title | Body | Done when |
|---|---|---|---|
| `try` | Half the string is dark | Two strings of bulbs share one battery. Press the switch and see which ones light. | `switched-on` |
| `measure` | One string works. One doesn't. | They sit side by side, so each string has the battery to itself. That's why one can fail alone. Both meter leads are free now. Tap one end of a dark bulb, then the other, to read the push **across** it. Try all four. | `traced`, or `found` and `fixed` |
| `blame` | One bulb had all the push | The others had nothing across them. Which one is broken? | `blamed`, or `b6` is off the mat |
| `test` | Make sure | Switch off, lift bulb 6, and test it on the meter. A good bulb lets current through. A broken one has no path. | `tested:b6`, or `fixed` |
| `mend` | Fit a new bulb | Fits the mat, like the lamp's: swap it, tap the two posts in the gap, or "Something else has moved" | `fixed` |
| `power` | Light them up | Both strings are whole again. | `lit` |
| `works` | All eight | In a string, the bulbs share the push: 1.5 V each. Side by side, each string gets the full 6 V. Press Flip to see the same circuit the way engineers draw it. | `carry-on` |
| `guess` | Would a third string dim the others? | Here's another four bulbs, to hang beside the first two strings. | a guess, or `THIRD` lit |
| `hang` | Now find out | Hang it up and look at the first eight. | twelve bulbs right |
| `answer` | They don't change | Every string still gets the whole 6 V. But the battery now feeds three strings: about 300 mA in place of 200. It works harder, so it runs down sooner. | `finish` |
| `end` | The fairy lights work again | As the lamp's: praise measuring only if they measured | never |
| `early` | That fixed it. How did you know? | They work, and it counts. To see how you could have been sure, put the old bulb back and read the push across each dark one. | `early-seen` |

Choices: `blame` offers Bulb 5, 6, 7, 8; 6 gives `blamed`, the others reply "Not that one. A good bulb with no current through it has 0 V across it." `works`: "What about a third string?" gives `carry-on`. `guess`: "They'd get dimmer" and "They'd get brighter" are wrong, "They'd stay the same" is right. `hang`: "Hang the third string" has `adds: THIRD`. `end`: "Back to the room" leaves, "Break it again" resets.

Hints, nudge then answer: `try` "It's at the top left." / "Tap Switch: off." `measure` "Start with bulb 5." / "Tap the post on each side of bulb 6." `blame` "Which one had 6 V across it?" / "It's bulb 6." `test` "It has to come off the mat first." / "Tap Bulb 6, then Lift off, then Test it." `mend` as the lamp's, naming the bulb. `power` "Same switch as before." / "Tap Switch: off." The rest: "Try it and compare." / "Pick an answer below when you're ready."

Remarks, first match wins, each only when true:

1. Eight or more glow but one or more has over 1.2 times its voltage: "They light, but some are too bright. Those bulbs each get 2.0 V, and they're made for 1.5. They'd burn out early. Fit a bulb there, not a wire." The number comes from the reading.
2. Glowing with switches off, and changing parts while lit: as the lamp's.
3. After the first lead: "Red lead on. Now tap where the black lead goes."
4. Across a bulb, with every part as found and the switch on: 6 V "6 V across bulb 6. The whole push is here." 0 V "0 V across bulb 5. No current is flowing through it." 1.5 V "1.5 V across bulb 2. That's its share of the 6 V."
5. Reading 0 that would change with the switch on: "0 V, but the switch is off. Turn it on and try again."
6. Any other pair: "1.5 V between those posts."
7. After 4 or 6, if the reading is negative, add: "The minus sign only means the leads are the other way round."
8. A test result: "No path. Current can't get through bulb 6, so it's broken." or "15 ohms. Current can get through, so this one's fine."

- [ ] **Step 1: Write the failing tests**

```ts
const ends = (id: string) => lights.start.find(p => p.part.id === id)!;
const across = (id: string, flip = false): Action[] => { const { a, b } = ends(id); return (flip ? [b, a] : [a, b]).map(p => ({ type: 'measure', post: p })); };
const press: Action = { type: 'press', id: 'switch' };
const newBulb = (id = 'b6'): Action => ({ type: 'swap', id, part: spare('bulb') });
const bridge = (id: string): Action => ({ type: 'swap', id, part: { ...spare('wire') } });

test('as found: the good dark bulbs have nothing across them, the blown one has it all', () => {
  const g = run(start(lights), press, ...across('b2'), ...across('b5'), ...across('b6'));
  expect(['b2', 'b5', 'b6'].map(id => showVolts(g.across[id]!))).toEqual(['1.5', '0.0', '6.0']);
  expect(readouts(g).current).toBe('100 mA'); expect(g.say).toBe('6 V across bulb 6. The whole push is here.');
});
test('the whole story', () => {
  let g = run(start(lights), press); expect(g.stepId).toBe('measure');
  g = run(g, ...across('b5'), ...across('b6')); expect(g.stepId).toBe('blame');
  g = choose(g, 'Bulb 7'); expect(g.event).toBe('wrong');
  g = choose(g, 'Bulb 6'); expect(g.stepId).toBe('test');
  g = run(g, press, { type: 'lift', id: 'b6' }); g = play(g, { type: 'test', part: g.aside[0]! });
  expect(g.say).toContain('No path'); expect(g.stepId).toBe('mend');
  const { a, b } = ends('b6');
  g = run(g, { type: 'place', part: spare('bulb'), a, b }); expect(g.stepId).toBe('power');
  g = play(g, press); expect(g.stepId).toBe('works'); expect(readouts(g).current).toBe('199 mA');
  g = choose(choose(g, 'What about a third string?'), "They'd stay the same"); expect(g.stepId).toBe('hang');
  g = choose(g, 'Hang the third string'); expect(g.stepId).toBe('answer'); expect(readouts(g).current).toBe('298 mA');
  expect(read(stepOf(choose(g, 'Finish')).body, choose(g, 'Finish'))).toContain('by measuring');
});
test('leads the other way round still count, and the minus sign is explained', () => {
  const g = run(start(lights), press, ...across('b5'), ...across('b6', true));
  expect(showVolts(g.across.b6!)).toBe('-6.0'); expect(g.say).toContain('the other way round'); expect(g.stepId).toBe('blame');
});
test('a wire in place of the bulb lights them, but is not a repair', () => {
  const g = run(start(lights), bridge('b6'), press);
  expect(lights.fixed(g.board)).toBe(false); expect(g.say).toContain('2.0 V'); expect(readouts(g).current).toBe('232 mA');
});
test('bridging a second bulb blows the rest, and spares alone can recover it', () => {
  let g = run(start(lights), press, bridge('b6'), bridge('b7'));
  expect(g.event).toBe('blown'); expect(g.board.placed.filter(p => p.part.fault).map(p => p.part.id)).toEqual(['b5', 'b8']);
  const row = g.board.placed.filter(p => [p.a, p.b].every(e => e.startsWith('r2'))).map(p => p.part.id);
  g = run(g, press, ...row.map((id): Action => ({ type: 'lift', id })), ...[0, 1, 2, 3].map((c): Action => ({ type: 'place', part: spare('bulb'), a: post(2, c), b: post(2, c + 1) })), press);
  expect(lights.fixed(g.board)).toBe(true); expect(lights.lit(g.board)).toBe(true);
});
test('mended without measuring leads to the early card', () => {
  expect(run(start(lights), newBulb(), press).stepId).toBe('early');
});
test('nothing claims a push that is not there', () => {
  expect(run(start(lights), ...across('b6')).say).toContain('the switch is off');
  expect(run(start(lights), press, { type: 'lift', id: 'w6' }, ...across('b6')).say).toBe('0.0 V between those posts.');
});
```

- [ ] **Step 2: Run** `npm test`. Expected: FAIL, cannot find `./lights`.
- [ ] **Step 3: Implement `lights.ts`.** Move anything both gadgets need (which posts a gap has, "as found", the shared remarks) into small helpers in `src/gadgets/shared.ts` rather than copying them from the lamp. The design's table says 299 mA for three strings; this layout's wires make it 298, within the allowed 1 mA.
- [ ] **Step 4: Run** `npm test && npx tsc --noEmit`. Expected: 67 tests pass.
- [ ] **Step 5: Commit** as "Add the fairy lights".

---

### Task 4: The saved record

**Files:** Create `src/save/record.ts`, `src/save/store.ts`. Modify `src/game/game.ts`. Test: `src/save/record.test.ts`, `src/save/store.test.ts`

**Interfaces:**
- Produces:

```ts
// record.ts
export interface SavedGadget { changed: number; fixed: boolean; on: boolean; placed: Placed[]; fuse: 'ok' | 'popped'; aside: Part[]; did: string[]; step: string }
export interface Save { version: 1; run: number; sound: boolean; gadgets: Record<string, SavedGadget> } // run: when "Start over" was last pressed
export const emptySave: Save;
export function parse(text: string | null): Save | 'newer';     // never throws; anything unusable is left out
export function merge(a: Save, b: Save): Save;
export function pack(game: Game, now: number, was?: SavedGadget): SavedGadget;
// store.ts
export function openStore(storage: Storage | null): { load(): Save | 'newer'; write(save: Save): Save | 'failed' };
// game.ts
export function resume(gadget: Gadget, saved: SavedGadget): Game;
```

**Rules.** The key is `living-house`. `merge`: the record with the later `run` wins outright. With equal runs, a gadget fixed in either is fixed, and each mat comes from whichever changed last. `write` reads what's stored, merges, stores the result and returns it, which is how a second tab's work survives. If the stored record is from a newer version, `write` returns `'failed'` and leaves it alone. `parse` treats stored text as untrusted: post names, part kinds, numbers and strings are checked, and a gadget with anything wrong is dropped while the rest are kept. `resume` with a step name the gadget doesn't have starts that gadget afresh.

- [ ] **Step 1: Write the failing tests**

```ts
// record.test.ts
test('a half-finished mat comes back exactly, popped fuse and blown bulbs included', () => {
  const shorted = run(start(lamp), { type: 'place', part: spare(lamp, 'wire'), a: post(1, 0), b: post(2, 0) });
  const blown = run(start(lights), press, bridge('b6'), bridge('b7'), { type: 'lift', id: 'b1' });
  for (const g of [shorted, blown]) {
    const back = resume(g.gadget, parse(JSON.stringify({ ...emptySave, gadgets: { x: pack(g, 5) } })).gadgets.x!); // cast from 'newer' in the test
    expect(back).toMatchObject({ board: g.board, aside: g.aside, stepId: g.stepId }); expect([...back.did]).toEqual([...g.did]);
    expect(readouts(back)).toEqual(readouts(g));
  }
});
test('damaged records never stop the game, and only lose what is damaged', () => {
  for (const text of [null, '', '{', '[]', '7', '{"version":1}', '{"version":1,"gadgets":3}']) expect(parse(text)).toEqual(emptySave);
  const good = pack(start(lamp), 1), bad = { ...good, placed: [{ ...good.placed[0]!, a: 'r9c9' }] };
  expect(Object.keys((parse(JSON.stringify({ ...emptySave, gadgets: { lamp: good, lights: bad } })) as Save).gadgets)).toEqual(['lamp']);
  expect(parse('{"version":2}')).toBe('newer');
});
test('combining two copies', () => {
  const g = (changed: number, fixed: boolean, step: string) => ({ ...pack(start(lamp), changed), fixed, step });
  const save = (run: number, lampSave: SavedGadget): Save => ({ ...emptySave, run, gadgets: { lamp: lampSave } });
  const both = merge(save(0, g(1, true, 'end')), save(0, g(2, false, 'measure')));
  expect(both.gadgets.lamp).toMatchObject({ fixed: true, step: 'measure', changed: 2 });
  expect(merge(save(0, g(9, true, 'end')), { ...emptySave, run: 3 }).gadgets).toEqual({}); // started over since
});
// store.test.ts, with a small in-memory Storage
test('an old tab does not wipe out a newer repair', ...)      // store A and B both load; A writes lamp fixed; B writes a lights change; the stored record has both
test('storage that refuses is reported, not thrown', ...)      // setItem throws; also null storage: write returns 'failed'
test('a record from a newer version is left alone', ...)       // stored text is unchanged after write
```

- [ ] **Step 2: Run** `npm test`. Expected: FAIL, cannot find `./record`.
- [ ] **Step 3: Implement**, then run `npm test && npx tsc --noEmit`. Expected: 73 tests pass.
- [ ] **Step 4: Commit** as "Save progress in the browser".

---

### Task 5: The living room in 3D

**Files:** Create `src/scene/stage.ts`, `src/scene/roomView.ts`, `src/gadgets/house.ts`. Modify `src/scene/matView.ts`, `src/scene/models.ts`

**Interfaces:**
- Produces:

```ts
// house.ts
export type ThingId = 'lamp' | 'lights' | 'torch' | 'train';
export const THINGS: { id: ThingId; name: string; gadget?: Gadget }[]; // in suggested order; torch and train have no gadget yet
// roomView.ts
export interface RoomState { fixed: ThingId[]; on: ThingId[]; next: ThingId | null }
export interface RoomView { show(state: RoomState): void; where(thing: ThingId): { x: number; y: number } | null; pick(x: number, y: number): ThingId | null }
// stage.ts
export interface Stage { mat: MatView; room: RoomView; go(to: 'room' | 'mat', by?: ThingId): void; frame(free: Rect): void; onFrame(fn: () => void): void }
export function createStage(canvas: HTMLCanvasElement, calm: boolean): Stage; // throws if WebGL is missing
```

- [ ] **Step 1: One canvas, two scenes.** `stage.ts` owns the renderer, the frame loop and the "stop drawing when settled" rule. `matView.ts` becomes a scene and camera that the stage draws. Moving to the mat glides the room's camera towards the thing, then fades to the mat; coming back reverses it. When `calm`, it cuts.
- [ ] **Step 2: Clear the review's leftovers.** Redraw on `webglcontextrestored`. Dispose of geometry when a part's model is removed. A bulb's brightness is its power over its own normal power (`volts ** 2 / ohms`), so `FULL_POWER` leaves the shared view.
- [ ] **Step 3: Build the room** to match the mockup: wallpaper, moonlit window, curtains, rug, armchair, side table and lamp, shelf, cabinet, plant, clock, radio, sleeping cat. New: twelve fairy lights strung round the window frame, a torch on the cabinet, a track round the rug with a stopped train, and a closed hallway door at the right of the back wall. Moving the plant and picture to make room is fine.
- [ ] **Step 4: Bring it to life.** Lamp on: warm light, and the cat wakes. Fairy lights: all lit and twinkling slowly when on, none lit before they're fixed. The `next` thing has a slow glow; when `calm`, a steady one.
- [ ] **Step 5: The mat's new pieces.** A black lead that moves like the red one when the gadget has two. A blown bulb goes dark and smoky, but only once it has blown in front of the learner; `b6` as found looks like its neighbours. The meter can show "15.0" with an ohm sign and "no path".
- [ ] **Step 6: Check in the browser** at 1280 by 800, 360 by 740 and 812 by 375, by calling the stage from the console: dark room, lamp on, lights on, both on, then the fairy lights' mat. Expected: 16 parts on 20 posts with nothing overlapping, and no console errors.
- [ ] **Step 7: Run** `npm test && npm run build`. Expected: 73 tests pass, build succeeds.
- [ ] **Step 8: Commit** as "Draw the living room".

---

### Task 6: Moving between the room and the mat

**Files:** Modify `src/ui/app.ts`, `panel.ts`, `tags.ts`, `src/gadgets/house.ts`, `index.html`, `src/style.css`, `src/main.ts`. Test: `src/gadgets/house.test.ts` (new), `src/ui/app.test.ts`

**Interfaces:**
- Produces:

```ts
// house.ts
export function suggested(save: Save): ThingId | null;         // first thing with a gadget that isn't fixed
export interface RoomCard { title: string; body: string; note?: string; buttons: { label: string; does: 'open' | 'toggle'; thing: ThingId }[] }
export function roomCard(save: Save, picked: ThingId | null): RoomCard;
// app.ts
export function createApp(stage: Stage, sound: Sound, store: ReturnType<typeof openStore>, now?: () => number): App;
```

**What the room's card says.**

| When | Title | Body | Buttons |
|---|---|---|---|
| First visit | The reading lamp won't turn on | Everything in this house has stopped working. Open something up, find out why, and it comes back to life. | Open the reading lamp |
| One fixed | One thing works again | Next, the fairy lights (or whichever is suggested). | Open the fairy lights |
| Both fixed | Two things work again | The torch and the toy train are still being made. | |
| Picked, not fixed | The fairy lights | Its note. If an earlier thing isn't fixed: "This one's easier after the reading lamp." | Open them |
| Picked, fixed | The reading lamp works | | Turn it off / Turn it on, Open it again |
| Torch or train | The torch isn't ready yet | It's still being made. | |

**Rules.** On the mat, the top row has "Back to the room" and "Reset"; in the room it has "Start over" and "About and privacy". "Start over" opens a dialog: "Start the whole house again? Every repair and half-finished mat will be cleared from this browser." with "Keep my progress" first and "Start over". "About and privacy" says what the game is, that progress stays in this browser, and that nothing is tracked. Both use the browser's own `<dialog>`. The record is written after every action that changes something, and a gadget becomes `fixed` and `on` the first time it's lit and mended. If writing fails, say once: "This browser won't save your progress, so it will be gone when you close the page." While a part is in hand and the gadget has two leads, the banner offers "Test it"; tapping the meter does the same.

- [ ] **Step 1: Write the failing tests.** `house.test.ts` covers each row of the table and `suggested`. `app.test.ts` keeps its five tests, opening the lamp first, and adds:
  - mending the lamp then "Back to the room" shows "One thing works again", and the room state has the lamp fixed and on
  - reopening a fixed lamp and lifting its bulb leaves the lamp fixed in the room
  - a new app on the same storage opens a half-finished lamp as it was, and a part that was in hand is in the tray
  - "Reset" on the lamp leaves the fairy lights' progress alone
  - "Start over" does nothing until confirmed, then clears both
  - storage that refuses shows its message once, not after every action
  - "Test it" shows "no path" for bulb 6
  - focus goes to the card's title when moving between room and mat
- [ ] **Step 2: Run** `npm test`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.** Room labels are real buttons placed with `room.where`. `tags.ts` marks the two leads with "+" and "−" as well as colour, shows a reading on a bulb's label when the leads span it, and shortens "Bulb 6" to "6" on small screens. "Move", "Lift off" and "Turn round" name their part to screen readers, which clears the last of the review's leftovers.
- [ ] **Step 4: Run** `npm test && npx tsc --noEmit`. Expected: all pass, about 87 tests.
- [ ] **Step 5: Check in the browser** at all three sizes, by mouse and by keyboard alone: first visit, both repairs in either order, reload half way, two tabs open at once.
- [ ] **Step 6: Commit** as "Join the room and the mat".

---

### Task 7: The back of the mat

**Files:** Create `src/ui/schematic.ts`. Modify `src/ui/app.ts`, `index.html`, `src/style.css`. Test: `src/ui/schematic.test.ts`

**Interfaces:**
- Produces: `export function schematic(board: Board, reading: Reading | null): string` (SVG markup built only from numbers and fixed text)

**Drawing.** Post row r, column c is at x = 60 + 100c, y = 60 + 90r. Standard symbols: battery with a long plus plate and a short minus plate, open or closed switch, bulb as a circle with a cross, wire as a line. A dot marks posts where three or more things meet. Wires between posts in line are straight; any other wire is a straight diagonal. Parts carrying current are drawn in the accent colour and thicker.

- [ ] **Step 1: Write the failing tests.** Every placed part appears once with `data-id`. A part's ends are at its posts' positions. Parts with current have class `live`, and none do with the switch off. **Bulb 6 as found is drawn exactly like bulb 7,** so flipping never gives the answer away. A bulb that blew in front of the learner has a gap.
- [ ] **Step 2: Run** `npm test`. Expected: FAIL, cannot find `./schematic`.
- [ ] **Step 3: Implement**, with a "Flip" button on gadgets that flip. The mat turns over in half a second, or at once with reduced motion. While it's flipped, the mat's labels can't be used or focused, the button says "Flip back", and the drawing updates if something changes. The drawing has a text description listing what joins what.
- [ ] **Step 4: Run** `npm test && npm run build`. Expected: all pass, build succeeds.
- [ ] **Step 5: Check in the browser** at all three sizes. Expected: the drawing sits where the mat was, and every symbol is readable at 360 wide.
- [ ] **Step 6: Commit** as "Flip the mat over to see the schematic".

---

### Task 8: Finish and prove it

**Files:** Modify `src/ui/sound.ts`, `README.md`, `docs/superpowers/specs/2026-12-25-living-room-design.md`

- [ ] **Step 1: Sound.** Add a short pop for `blown`. The two gadgets share the rest.
- [ ] **Step 2: Whole room, start to finish.** At 1280 by 800, 360 by 740 and 812 by 375: first visit, lamp, back, lights, third string, back, turn both off and on, reload. Then by keyboard alone, then with reduced motion. Expected: no console errors, nothing overlapping, and focus always visible.
- [ ] **Step 3: Limits.** Build and serve `dist/`. Expected: under 1 MB compressed, only our own server contacted, room visible within 3 seconds, 30 frames a second or better in the room with everything on.
- [ ] **Step 4: Documents.** README: stage 2, and what `src/save` does. Design: status line now says stages 1 and 2 are built.
- [ ] **Step 5: Run** `npm test && npm run build`. Expected: all pass.
- [ ] **Step 6: Commit** as "Finish stage 2".

---

## After this

Stop and let the owner play it before planning the torch. Things to learn: is placing two leads by tapping twice clear, does "Flip" help or confuse, and does the room make people want to fix the next thing?
