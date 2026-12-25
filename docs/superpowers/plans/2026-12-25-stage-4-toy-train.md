# Stage 4: The Toy Train Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Someone opens the toy train, catches its battery gauge lying with a tired pack, finds the cracked resistor that feeds it, sets the gauge right with a trimmer, learns that a meter can change what it measures, and sees the train run round the rug while the cat watches.

**Architecture:** Three new kinds of part (motor, trimmer, gauge) join the board; the simulator needs no change. The game gains two actions, turning a trimmer and swapping meters, and the old meter is worked out as one more resistor for as long as it touches. The train is then one more gadget described as data, whose cards are found by trying repairs on an imagined mat, as the torch's are.

**Tech Stack:** As stage 3. No new packages.

**Spec:** [Living room design](../specs/2026-12-25-living-room-design.md): "4. Toy train", "The meter", "How it works inside" and "What the learner experiences".

**Where this stops.** Not started here: the book light and its bars, the printable page, accounts, the hallway door opening.

**How the numbers and words were checked.** The layout, readings, step order and Tasks 1 to 3's test code were all run in a throwaway copy outside the repository, including 12,000 random states. That copy isn't something to look for or copy from. Tests for saving, drawing, the slider and the room are described from reading the code, not run.

## Before starting

- [ ] **The pinch-to-zoom work must be merged into `main` first.** It's on branch `claude/torch-build-d7ca5d`, and changes `matView.ts`, `panel.ts`, `app.ts`, `style.css` and `index.html`, which this plan also changes. Then merge `main` into this branch and read those five files again. This plan adds no other way of zooming.
- [ ] Run the tests and write down how many pass. The zoom branch had 234 when this was written. Tasks below say how many each one adds.

## Global Constraints

Everything in the Global Constraints of [stage 1](2026-12-25-stage-1-reading-lamp.md#global-constraints), [stage 2](2026-12-25-stage-2-living-room.md#global-constraints) and [stage 3](2026-12-25-stage-3-torch.md#global-constraints) still holds, including: a card, remark or meter may only state something that is true of the circuit on the mat, or that it has just checked. Added for this stage:

- Motor 30 ohms. Trimmer 0 to 5000 ohms. Gauge 1 million ohms, and it says full at 3.0 V. Within 0.1 V of 3.0 V on a fresh pack counts as set.
- Fresh pack 6 V, tired pack 4.4 V. Grandad's meter is 10,000 ohms. The modern meter stays perfect in the simulator, as now: its real 10 million ohms would change no reading here by more than 0.006 V.
- The train shows no numbers along the top, and nothing shows the trimmer's ohms while it's on the mat. Turning it and watching is the point.
- Ohms are written plainly up to four figures and with a comma from 10,000: "680", "1000", "6800", "10,000".
- One hint per situation. Every card has its own title, body, first hint and second hint, as in `torch.ts`.
- **The lighthouse course** on branch `lighthouse` has changed `src/save/store.ts`, `src/scene/stage.ts`, `src/ui/sound.ts`, `package.json`, `tsconfig.json`, `README.md` and `.claude/launch.json`. Nothing here needs any of the seven, so leave them alone. It also uses `src/style.css`, everything in `paint.ts` and `camera.ts`, `matModel` and `glowSprite` from `models.ts`, and `button` from `panel.ts`: add to those files, but don't change what's there. Never write in the main folder `F:\Learn Electronics`.
- Tests: `npx vitest run --dir src`. To run several files at once, call `node node_modules/vitest/vitest.mjs run <file>`, because several `npx` at once stalled on this computer.

## Review Focus

1. **Blaming the gauge,** the most natural first guess: a new one can be fitted, it says full as well, and the story carries on. (Task 3)
2. **Sliding straight through full to the far end:** passing the right spot doesn't play the chord, move the card, or save the train as mended. Letting go too far says why it's wrong. (Tasks 2, 3 and 6)
3. **The trimmer hard against its end, at 0 ohms:** the mat still works, and it saves and comes back. (Tasks 1 and 4)
4. **Setting the gauge at the wrong moment:** with the tired pack still on, with the switch off, or while the cracked resistor is still there. (Task 3)
5. **The battery, gauge or motor back to front:** the card names the right one. A backwards motor just runs backwards. (Task 3)

## The mat

Nineteen parts: seven, and twelve wires. In the trial it kept the schematic square, and at 360 pixels wide every post was at least 34 pixels across, with no label over another. Labels do touch the edges of the empty posts in column c3, as they do on the other mats.

```
      c0          c1          c2          c3          c4
r0    +--switch---+-----------+
      |           |         10,000
r1  + |           |           +-----------+-----------+
     pack         |          6800                     |
r2  - |           +           +                       +
      |         motor      trimmer                  gauge
r3    +-----------+-----------+-----------+-----------+
```

| Part | From | To |
|---|---|---|
| `pack` "6 V pack" | `r1c0` (plus) | `r2c0` |
| `switch`, off | `r0c0` | `r0c1` |
| `motor` "Motor" | `r2c1` | `r3c1` |
| `upper` "10,000 ohm resistor" | `r0c2` | `r1c2` |
| `lower` "6800 ohm resistor", **fault `open`** | `r1c2` | `r2c2` |
| `trimmer` "Trimmer", at 1000 ohms | `r2c2` | `r3c2` |
| `gauge` "Gauge" | `r2c4` (plus) | `r3c4` |
| `w1` to `w4` | `r1c0`-`r0c0`, `r0c1`-`r0c2`, `r0c1`-`r1c1`, `r1c1`-`r2c1` | |
| `w5` to `w7`, to the gauge | `r1c2`-`r1c3`, `r1c3`-`r1c4`, `r1c4`-`r2c4` | |
| `w8` to `w12`, home | `r3c4`-`r3c3`, `r3c3`-`r3c2`, `r3c2`-`r3c1`, `r3c1`-`r3c0`, `r3c0`-`r2c0` | |

Worked out on this mat, with the switch on:

| Across the gauge | Fresh pack | Tired pack |
|---|---|---|
| As found | 5.91 V | 4.34 V |
| New 6800 ohm resistor, trimmer still at 1000 | 2.61 V | 1.91 V |
| Trimmer at 0, at 5000 | 2.41 V, 3.22 V | |
| Trimmer at 3300, which is set | 2.99 V | 2.19 V |
| The same, with Grandad's meter on it | 1.99 V | 1.46 V |

It counts as set from 2800 to 4100 ohms. A 10,000 ohm resistor in place of the 6800 also works, from 0 to about 900. A 680 never gets past 2.16 V. The pack gives 199 mA fresh and 146 mA tired, and the column takes 0.3 mA of it.

**One trap, avoided on purpose:** Grandad's meter on the unmended train reads 2.97 V, which looks exactly right. So it isn't in the tray until the story brings it out, after the repair.

## Files

| File | Change |
|---|---|
| `src/mat/board.ts` | Motor, trimmer, gauge; turning a trimmer |
| `src/gadgets/gauge.ts` | New: what the gauge says for a voltage |
| `src/game/game.ts` | Turning a trimmer, two meters, testing the new parts |
| `src/gadgets/train.ts` | New: the train as data |
| `src/gadgets/shared.ts`, `torch.ts` | Words that assumed a light; "read current" remarks shared |
| `src/save/record.ts` | Record version 3 |
| `src/scene/models.ts`, `matView.ts` | The new parts, the old meter, a trickle of current |
| `src/ui/schematic.ts`, `tags.ts`, `panel.ts`, `hands.ts`, `app.ts`, `index.html`, `src/style.css` | Symbols, labels, tray icons, the slider, swapping meters |
| `src/gadgets/house.ts`, `src/scene/furniture.ts`, `roomView.ts` | The train opens; it runs, and the cat watches |

---

### Task 1: The motor, the trimmer and the gauge

**Files:** Modify `src/mat/board.ts`. Create `src/gadgets/gauge.ts`. Test: `src/mat/board.test.ts`, `src/gadgets/gauge.test.ts`

**Interfaces:**
- Produces:

```ts
// Part gains
| { kind: 'motor'; ohms: number }       // current from a to b turns it forwards
| { kind: 'trimmer'; ohms: number }     // as it's turned now, 0 to TRIMMER_MOST
| { kind: 'gauge' }                     // a is its plus side
export const TRIMMER_MOST = 5000, GAUGE_OHMS = 1e6;
export function set(board: Board, id: string, ohms: number): Board; // turns a trimmer, stopping at its ends; leaves anything else alone
/** How many cells a pack holds. One that isn't a whole number of 1.5 V cells is a tired pack of four. */
export const cellsIn: (volts: number) => number;
// gauge.ts
export const FULL = 3;
export const needle: (volts: number) => number; // 0 at empty, 1 at full, and it stops at both
export type Says = 'empty' | 'a quarter' | 'half' | 'three quarters' | 'nearly full' | 'full';
export function gaugeSays(volts: number): Says; // full from 2.9 V, nearly full from 0.85 of full, then to the nearest quarter
```

- [ ] **Step 1: Write the failing tests.** In `board.test.ts`:

```ts
/** A battery's push shared out by two resistors and a trimmer, with a gauge on the point between them. */
const divider = (ohms: number): Board => ([
  [{ id: 'pack', name: '6 V pack', kind: 'pack', volts: 6 }, post(0, 0), post(1, 0)],
  [{ id: 'upper', name: '10,000 ohm resistor', kind: 'resistor', ohms: 10_000 }, post(0, 0), post(0, 1)],
  [{ id: 'lower', name: '6800 ohm resistor', kind: 'resistor', ohms: 6800 }, post(0, 1), post(0, 2)],
  [{ id: 'trimmer', name: 'Trimmer', kind: 'trimmer', ohms }, post(0, 2), post(1, 2)],
  [{ id: 'gauge', name: 'Gauge', kind: 'gauge' }, post(0, 1), post(1, 1)],
  [wire('g'), post(1, 1), post(1, 0)], [wire('home'), post(1, 2), post(1, 1)],
] as [Part, string, string][]).reduce((b, [part, a, z]) => place(b, part, a, z), empty);

test('a trimmer works all the way from one end to the other', () => {
  const volts = [0, 3300, 5000].map(ohms => settle(divider(ohms)).reading!.volts(post(0, 1), post(1, 1)));
  [2.4, 3.0, 3.2].forEach((v, i) => expect(Math.abs(volts[i]! - v)).toBeLessThan(0.05));
});
test('a trimmer stops at its ends, and nothing else can be turned', () => {
  const ohms = (b: Board, id = 'trimmer') => { const { part } = b.placed.find(p => p.part.id === id)!; return 'ohms' in part && part.ohms; };
  expect([9000, -5, 1200].map(n => ohms(set(divider(0), 'trimmer', n)))).toEqual([5000, 0, 1200]);
  expect(ohms(set(divider(0), 'upper', 5), 'upper')).toBe(10_000);
});
test('a motor takes its share, and a gauge takes almost nothing', () => {
  const b = place(divider(3300), { id: 'motor', name: 'Motor', kind: 'motor', ohms: 30 }, post(1, 0), post(2, 0)), { reading } = settle(place(b, wire('up'), post(2, 0), post(0, 0)));
  expect(Math.round(Math.abs(reading!.amps('motor')) * 1000)).toBe(199); expect(reading!.amps('gauge')).toBeLessThan(0.00001);
});
test('a tired pack has as many cells as a fresh one', () => {
  expect([6, 4.5, 3, 4.4].map(cellsIn)).toEqual([4, 3, 2, 4]);
});
```

In `gauge.test.ts`:

```ts
test('the gauge in words', () => {
  expect([5.9, 3, 2.9, 2.6, 2.2, 1.5, 0.75, 0, -3].map(gaugeSays)).toEqual(['full', 'full', 'full', 'nearly full', 'three quarters', 'half', 'a quarter', 'empty', 'empty']);
  expect([5.9, 1.5, -3].map(needle)).toEqual([1, 0.5, 0]);
});
```

- [ ] **Step 2: Run** the tests. Expected: the five new tests FAIL.
- [ ] **Step 3: Implement.** In the circuit all three are plain resistances. A trimmer is never less than `WIRE_OHMS`, or 0 ohms could not be solved. Add plain stand-in drawings wherever a `switch` over the kinds stops the type check; Task 5 replaces them.
- [ ] **Step 4: Run** the tests and `npx tsc --noEmit`. Expected: 5 more pass, no type errors.
- [ ] **Step 5: Commit** as "Add a motor, a trimmer and a gauge".

---

### Task 2: Turning the trimmer, and a second meter

**Files:** Modify `src/game/game.ts`. Test: `src/game/game.test.ts`

**Interfaces:**
- Consumes: Task 1
- Produces:

```ts
// Gadget gains
oldMeter?(g: Game): boolean;            // whether Grandad's meter is in the tray yet; gadgets without this never have it
// Action gains
| { type: 'set'; id: string; ohms: number; held?: true }  // held: the slider is still under a finger
| { type: 'meter' }                                       // swaps one meter for the other
// Game gains
meter: 'modern' | 'old';                // starts modern, and isn't saved
export const OLD_METER_OHMS = 1e4;
export const showOhms: (ohms: number) => string;          // "6800", "10,000"
```

**Rules.**

- While Grandad's meter has both leads down, `g.reading` is the circuit with 10,000 ohms joined between them, so the gauge on the mat drops too. `g.board` never changes. Lifting a lead, or swapping meters, brings the plain reading back.
- `set` leaves the leads where they are, and the meter follows. Every other change to the circuit still clears them.
- With `held`, only the board and the readings change. The step, the message and the hint stay as they were, and there is no event. Without it, the story moves on as usual, and the event is `lit` if that's what brought it to a new step with the gadget working, and otherwise none.
- `meter` takes the leads off, and does nothing where `oldMeter` is missing or says no.
- `test` and `current` always bring the modern meter back, because the old one only reads volts.
- Testing a part: a gauge gives "1 million ohms", which the meter shows as "1 million". A trimmer gives its ohms as it's turned now. A motor gives its ohms.

- [ ] **Step 1: Write the failing tests.** Copy `divider`, `empty` and `wire` from `board.test.ts` into this file.

```ts
const shares: Gadget = { ...lamp, meter: 'two leads', amps: true, oldMeter: () => true, start: divider(3300).placed }, M = post(0, 1), G = post(1, 1);

test('the leads stay on while the trimmer turns, and the meter follows', () => {
  const g = run(start(shares), at(M), at(G)), held = play(g, { type: 'set', id: 'trimmer', ohms: 0, held: true });
  expect(meterShows(g).text).toBe('3.0'); expect(meterShows(held).text).toBe('2.4');
  expect(held).toMatchObject({ leads: g.leads, stepId: g.stepId, say: g.say, event: null });
});
test("Grandad's meter changes what it measures, but only while it's touching", () => {
  const before = start(shares), old = run(before, { type: 'meter' }, at(M), at(G));
  expect(meterShows(old)).toEqual({ text: '2.0', unit: 'V' }); expect(old.reading!.volts(M, G)).toBeCloseTo(2, 1); expect(old.board).toBe(before.board);
  expect(play(old, at(post(0, 0))).reading!.volts(M, G)).toBeCloseTo(3, 1); // one lead lifted
  expect(play(old, { type: 'meter' })).toMatchObject({ meter: 'modern', leads: { red: null, black: null } });
});
test('ohms and current are read on the modern meter, and not every gadget has an old one', () => {
  const old = run(start(shares), { type: 'meter' }, at(M), at(G));
  for (const action of [{ type: 'test', part: wire('w') }, { type: 'current', id: 'home' }] as Action[]) { const g = play(old, action); expect(g.meter).toBe('modern'); expect(g.reading!.volts(M, G)).toBeCloseTo(3, 1); }
  const plain = start(lamp); expect(play(plain, { type: 'meter' })).toBe(plain);
});
test('testing the new parts off the mat', () => {
  const shown = (part: Part) => { const g = play(start(shares), { type: 'test', part }); return [g.tested!.text, meterShows(g).text, meterShows(g).unit]; };
  expect(shown({ id: 'r', name: 'r', kind: 'resistor', ohms: 10_000 })).toEqual(['10,000 ohms', '10000', 'ohm']);
  expect(shown({ id: 'r', name: 'r', kind: 'resistor', ohms: 6800, fault: 'open' })).toEqual(['no path', 'no path', '']);
  expect(shown({ id: 't', name: 't', kind: 'trimmer', ohms: 1000 })).toEqual(['1000 ohms', '1000', 'ohm']);
  expect(shown({ id: 'other', name: 'Gauge', kind: 'gauge' })).toEqual(['1 million ohms', '1 million', 'ohm']);
});
```

- [ ] **Step 2: Run** the tests. Expected: the four new tests FAIL.
- [ ] **Step 3: Implement.** One private function puts the leads somewhere and works out the reading from the meter in use; `measure`, `set`, `meter`, `test` and `current` all go through it. `meterShows` reads "10,000 ohms" with a plain `parseFloat` today, which would give 10.
- [ ] **Step 4: Run** the tests and the type check. Expected: 4 more pass.
- [ ] **Step 5: Commit** as "Turn a trimmer, and measure with an old meter".

---

### Task 3: The toy train

**Files:** Create `src/gadgets/train.ts`. Modify `src/gadgets/shared.ts`, `src/gadgets/torch.ts`. Test: `src/gadgets/train.test.ts`

**Interfaces:**
- Consumes: Tasks 1 and 2
- Produces: `export const train: Gadget` with id `train`, name "toy train", two leads, `amps: true`, `readouts: []`, `flips: true`, `labels: {}`, and `oldMeter` true once `did` has `carry-on`. `warmth` is always 0.
- In `shared.ts`: `aboutCurrent(g)` moves here from `torch.ts` unchanged. `switchWords`, and `aboutSwitch`'s fallback line, take the words that name what comes on, with the light's as the default. `fuseWords` says "nothing can work until you press it".

**Spares,** in this order: "6 V pack", "Tired pack" (4.4 V), "680 ohm resistor", "6800 ohm resistor", "10,000 ohm resistor", "New trimmer" (at 0), "New gauge", "New wire", "New switch". There's no spare motor, because nothing points to it; the original can always go back.

**Note:** "The gauge said full yesterday too, right up until the train stopped dead."

**Definitions**

| Name | Meaning |
|---|---|
| `runs` | A motor is carrying 50 mA or more, either way |
| `lit` | It runs now, and every gauge on the mat gets 2.9 to 3.1 V now |
| `fixed` | With switches on and **every pack counted as a fresh one**, it runs and every gauge gets 2.9 to 3.1 V. With switches off it doesn't run. So a tired pack never makes a mended train look broken |
| `cured` | As `fixed`, but for some position of the trimmer. Compare the two ends: it's enough that 2.9 to 3.1 V lies between them. With no trimmer on the mat, the same as `fixed` |
| `crack` | `lower` is on the mat, `cured` is false, and swapping `lower` for a good 6800 would make it true. Only then do the cards say what the readings prove |
| "at the gauge" | The two leads are on posts at the same voltage as the gauge's two ends, to 0.03 V, either way round. So reading at the resistors counts as well as at the gauge itself |

`notice`: "found" once `lower` has been tested off the mat, or when the reading across it in place is 90% or more of the only pack's voltage; "fooled" when it runs on the tired pack with the gauge at 2.9 V or more; "overfull" when the reading at the gauge is 90% or more of the pack's. The readings count only while `crack` holds. "swayed" when Grandad's meter reads above 0 at the gauge and the train is `fixed`.

**Steps.** `!` marks the ones that also end once `lower` is off the mat or `cured` is true.

| Step | Title | Body | Done when |
|---|---|---|---|
| `try` | The gauge always says full | The motor turns the wheels. Beside it, a gauge shows how full the battery is, fed by three parts in a column. Press the switch. | `switched-on` |
| `tired` ! | Full. But is it? | The train runs, and the gauge says full. The tray has a tired pack that's nearly run down. Swap it for the one on the mat, and see what the gauge says. | `fooled`, `overfull` or `found` |
| `measure` ! | What is the gauge being told? | A gauge only shows the push it's given, and this one says full at 3 V. Read the push across it: tap the post at each end of it. | `overfull` or `found` |
| `share` ! | Far more than full | Full is 3 V, and with the switch on the gauge gets **4.3** V: nearly the battery's whole push. Its wire comes from the point between the two resistors. The push should be shared out all the way down that column, so what would leave nearly all of it there? | `blamed` or `found` |
| `test` | Two parts to check | Below that point come the 6800 ohm resistor and the trimmer. One of them lets nothing through. Switch off, lift them off one at a time, and test each on the meter. | `found` or `cured` |
| `mend` | Fit a new resistor | See "The repair card" | `cured` |
| `set` | Set it to full | A fresh pack should read full, and full is 3.0 V. Put the meter across the gauge, then tap the trimmer and turn it until the meter says 3.0 V. | `fixed`, with only 6 V packs on the mat |
| `power` | Try the switch | The gauge is set. Turn the switch on and see. | `lit` |
| `works` | Now full means full | There are **10,000** ohms above the gauge's wire and **10,100** below it, so the push splits about in half: the gauge gets **3.0** V of the **6** V. That's a **voltage divider**. Now the gauge follows the battery. Swap in the tired pack and see. | `carry-on` |
| `guess` | Would an old meter agree? | Grandad's meter has a needle, and it's older than the train. If you read the push across the gauge with that one, what will it say? | a guess, or `swayed` |
| `old` | Now find out | Tap Grandad's meter in the tray to swap meters. Then read the push across the gauge again. | `swayed` |
| `answer` | Less. You called it. / It says less | The modern meter says **3.0** V there, and Grandad's says **2.0**. Neither is wrong. Grandad's is only 10,000 ohms inside, so it gives the current another way down, and the push really does drop while it's touching. The gauge drops with it. The modern one is 10 million ohms, so it changes almost nothing. | `finish` |
| `end` | The train works again | The gauge was never broken. It only showed the push it was given. When a reading looks wrong, check what feeds it, and what you're measuring it with. | never |
| `early` | That fixed it. How did you know? | It works, and it counts. To see what was wrong, test the old 6800 ohm resistor on the meter. (If it's still on the mat: "switch off, lift the old 6800 ohm resistor off, and test it on the meter.") | `early-seen` |

Numbers in bold come from the mat. `works` leaves out its first sentence unless every starting place holds a part of the same kind and nothing has been added, and says instead "The column shares the push out, and the gauge gets about half." With the tired pack on, its last two sentences become "This pack is tired, and now the gauge says so."

**How each card behaves when the mat isn't as it was.** In every card from `try` to `set`, the first row that applies wins.

| On the mat | Card |
|---|---|
| Fuse popped | The shared fuse card |
| It runs with the switch off, or with no switch | "It runs, but the switch doesn't work" or "It runs, but there's no switch", with the shared advice |
| Mended already, or one turn of the trimmer from it, at `try` | "Did that do it?": "You've changed something. Press the switch and see what the gauge says." |
| No switch, and it isn't running | `try`: "There's no switch on the mat. Put one back where it was, then press it." Later: "The switch is off the mat." |
| Battery or gauge back to front | "The 6 V pack is the wrong way round" or "The gauge is the wrong way round". Turning either one would do, so it names the one that isn't lying as it was at the start |
| Motor back to front | No card. A remark says "The train is running backwards, because current is going through the motor the other way." It still counts as mended |
| Old resistor off the mat, not tested | `test`: "Check the old resistor", "The old 6800 ohm resistor is off the mat, so test it on the meter." |
| Old resistor swapped for one that will do | Straight to `set`, then `early` |
| Another part missing or bypassed, or something added | Before the fault is found: "Something has changed", naming one missing part, counting several, or "This isn't how the train was when you found it. Put things back, or press Reset." After: the repair card |
| Tired pack at `tired` | "The tired pack is in. Turn the switch on, and see what the gauge says." |
| Switch off at `measure` | "Turn the switch back on, then read the push across it: tap the post at each end of it." |
| Tired pack at `set` | "Put a fresh pack in": "The gauge can follow the battery now. Full should mean a fresh battery, so swap the 6 V pack back in before you set it." |
| Switch off at `set` | "The gauge can follow the battery now. Turn the switch on, and you can set it." |
| Over 3.1 V at `set` | "More than full": "The needle stops at full. With this much push, it would go on saying full while the battery ran down. Turn the trimmer until the gauge gets 3.0 V." |
| Not `fixed` at `works` or `end` | The game's own "It isn't working properly now" |
| Not `fixed` at `old` or `answer` | The `set` card if `cured`, otherwise the repair card |
| Switch off at `old` | "Turn the switch on first, so there is something to read." |
| Grandad's meter in use at `old` | "Grandad's meter is ready. Read the push across the gauge: tap the post at each end of it." |

**The repair card,** first that applies, after the fuse and the switch. The order matters: in the trial, a different order told people to change a good part.

1. Turning the battery or the gauge is all that's needed: the "wrong way round" card.
2. Lifting off one part that isn't of the kind that started there is all that's needed: "One part too many": "There's an extra wire on the mat, and it changes what the gauge gets. Lift it off."
3. The place where `lower` was. Use `oneNewPart` with `cured` standing in for `fixed`, on the mat as it is and with the battery or the gauge turned.
   - The cracked one is there: "Nothing gets through the old resistor. Its stripes say 6800 ohms, so swap it for a new one from the tray."
   - Another resistor is there: "Try another resistor": "With the 680 ohm resistor there, the gauge can't be set to 3 V, however far you turn the trimmer. Try a bigger one." ("smaller" if it's over 6800.)
   - A gap: "Take a resistor from the tray, then tap the two posts in the gap. The old one was 6800 ohms."
   - A wire: "There's a wire where a resistor should be. Lift it off, then fit a resistor from the tray."
4. An original part is missing: `putRight`, under "Put the rest right".
5. A resistor somewhere else is the trouble: the "Try another resistor" card, naming that one.
6. `putRight` with "Something else is different from how you found it. Put it right, or press Reset."

**Choices.** `share`: "The battery is too strong" replies "Not the battery. This train is made for 6 V." "The gauge is broken" replies "Not the gauge. Your meter read the same push, so it's only showing what it's given." "Nothing gets through above that point" replies "Not above. That is the way the push reaches the gauge." "Nothing gets through below that point" gives `blamed`. `works`: "What would Grandad's old meter say?" gives `carry-on`. `guess`: "The same" and "More" are wrong, "Less" is right. `answer`: "Finish". `end` and `early`: as the torch's.

**Hints,** nudge then answer: `try` "It's the red rocker." / "Tap Switch: off." `tired` "What should the gauge say when the battery is nearly flat?" / "Tap Tired pack, then tap the pack on the mat." `measure` "One lead goes on each side of the gauge." / "Tap the post at each end of the gauge, with the switch on." `share` "The push gets as far as that point. Does it get any further?" / "Nothing gets through below that point." `test` "They have to come off the mat first." / "Tap the 6800 ohm resistor, then Lift off, then Test it." `mend` "The old one's stripes said what it was meant to be." / "Tap 6800 ohm resistor, then tap the old one." `set` "Turn it one way, then the other, and watch the meter." / "Tap the post at each end of the gauge. Then tap the trimmer, and slide it until the meter says 3.0 V." `power` "What did you do the very first time?" / "Tap Switch: off." `guess` "Where does a meter get what it needs to move its needle?" / "Pick any answer. You'll find out either way." `old` "It's at the start of the tray." / "Tap Grandad's meter, then tap the post at each end of the gauge." `answer` "Try both meters and watch the gauge." / `PICK`. The rest: "Try it and compare." / `PICK`. Every row of the table above has two hints of its own, and says how to do what the card asks.

**Remarks,** first match wins, each only when true:

1. A reading across the cracked resistor: "5.9 V across the 6800 ohm resistor. Nearly the whole push is stuck here."
2. Grandad's meter with its leads backwards: "The needle is pushing against its stop, below 0. This meter needs its red lead on the plus side, so swap the leads round." Any other reading with it: "Grandad's meter says 2.0 V", adding ", and the gauge has dropped too" only if the gauge is at least 0.3 V lower for it.
3. At the gauge: over 3.1 V, "5.9 V. The gauge says full at 3, so its needle is hard against the stop." Otherwise "2.2 V, so the gauge says three quarters." Go by the gauge's own voltage, plus side to minus side: back to front, its needle is at empty whatever the meter reads.
4. Other readings, and current: `aboutLeads` and `aboutCurrent`.
5. A test: cracked resistor "No path. Its stripes say 6800 ohms, but nothing gets through. It's cracked inside." Trimmer "1000 ohms, the way it's turned now. It goes from 0 to 5000, so this one's fine." Gauge "1 million ohms. It takes almost no current, which is just what a gauge should do. This one's fine." These go in `aboutTest`, which today would say a cracked resistor has "no path, just as its stripes say".
6. The trimmer turned, but the gauge would read the same at both its ends, while it runs: "The gauge takes no notice of the trimmer."
7. Running on the tired pack with one gauge: at 2.9 V or more, "The train crawls, but the gauge still says full." If `fixed`, "The train crawls, and now the gauge says so: three quarters."
8. Running backwards, as above. Then the switch, as the torch: "It runs, but the switch can't stop it any more. The push has found a way round it." and "It runs, but there's no switch to stop it."

- [ ] **Step 1: Write the failing tests.** `run`, `spare`, `choose`, `ends`, `across`, `press`, `lift`, `fill`, `swap`, `testOld`, `title` and `body` are as in `torch.test.ts`.

```ts
const turn = (id: string): Action => ({ type: 'turn', id }), says = (g: Game) => meterShows(g).text;
const slide = (ohms: number, held?: true): Action => ({ type: 'set', id: 'trimmer', ohms, ...(held && { held }) });
const packId = (g: Game) => g.board.placed.find(p => p.part.kind === 'pack')!.part.id;
const on = () => play(start(train), press);
/** Knows the resistor is cracked. It's off the mat, the tired pack is in, and the switch is off. */
const found = () => testOld(run(on(), swap('pack', 'tired'), press, lift('lower')));
/** A new resistor and a fresh pack are in, switched on, with the meter across the gauge. */
const ready = () => { const g = run(found(), fill('r6800', 'lower')); return run(g, swap(packId(g), 'pack'), press, ...across('gauge')); };
const mended = () => play(ready(), slide(3300));
const withOld = () => run(choose(choose(mended(), "What would Grandad's old meter say?"), 'Less'), { type: 'meter' });

test('the whole story', () => {
  let g = play(on(), swap('pack', 'tired')); expect(g.say).toBe('The train crawls, but the gauge still says full.'); expect(g.stepId).toBe('measure');
  g = run(g, ...across('gauge')); expect(says(g)).toBe('4.3'); expect(g.stepId).toBe('share'); expect(body(g)).toContain('4.3 V');
  g = choose(g, 'The gauge is broken'); expect(g.event).toBe('wrong');
  g = choose(g, 'Nothing gets through below that point'); expect(g.stepId).toBe('test');
  g = testOld(run(g, press, lift('lower'))); expect(g.say).toContain('cracked inside'); expect(g.stepId).toBe('mend');
  g = play(g, fill('r6800', 'lower')); expect(g.stepId).toBe('set'); expect(title(g)).toBe('Put a fresh pack in');
  g = run(g, swap(packId(g), 'pack'), press, ...across('gauge')); expect(says(g)).toBe('2.6');
  g = play(g, slide(3300)); expect(says(g)).toBe('3.0'); expect(g.stepId).toBe('works'); expect(g.event).toBe('lit'); expect(body(g)).toContain('10,000 ohms above'); expect(body(g)).toContain('10,100 below');
  g = play(g, swap(packId(g), 'tired')); expect(g.say).toBe('The train crawls, and now the gauge says so: three quarters.'); expect(says(run(g, ...across('gauge')))).toBe('2.2');
  g = choose(choose(play(g, swap(packId(g), 'pack')), "What would Grandad's old meter say?"), 'The same'); expect(g.stepId).toBe('old');
  g = run(g, { type: 'meter' }, ...across('gauge')); expect(says(g)).toBe('2.0'); expect(g.say).toBe("Grandad's meter says 2.0 V, and the gauge has dropped too."); expect(g.stepId).toBe('answer');
  g = choose(g, 'Finish'); expect(g.stepId).toBe('end'); expect(body(g)).toContain('The gauge was never broken');
});
test('as found, the gauge gets nearly everything, and the trimmer makes no difference', () => {
  expect(says(run(on(), ...across('gauge')))).toBe('5.9'); expect(says(run(on(), ...across('trimmer')))).toBe('0.0');
  expect(play(on(), slide(5000)).say).toBe('The gauge takes no notice of the trimmer.');
  const g = run(on(), ...across('lower')); expect(g.say).toContain('5.9 V across the 6800 ohm resistor'); expect(g.stepId).toBe('mend'); // that finds it
});
test('blaming the gauge gets a fair try: a new one says full as well', () => {
  const g = play(on(), swap('gauge', 'gauge')); expect(g.stepId).toBe('tired'); expect(body(g)).toContain('the gauge says full');
  expect(play(g, swap('pack', 'tired')).stepId).toBe('measure');
});
test('sliding past full does not count, and letting go there says why', () => {
  const by = run(ready(), slide(3300, true)); expect(by.stepId).toBe('set'); expect(by.event).toBeNull();
  const past = run(by, slide(5000, true), slide(5000)); expect(past.stepId).toBe('set'); expect(title(past)).toBe('More than full'); expect(says(past)).toBe('3.2');
  expect(play(past, slide(3400)).event).toBe('lit');
});
test('it has to be set on a fresh pack, with the switch able to stop it', () => {
  expect(title(run(found(), fill('r6800', 'lower'), press, slide(3300)))).toBe('Put a fresh pack in');
  expect(run(ready(), press, slide(3300)).stepId).toBe('power');
  expect(train.fixed(run(mended(), fill('wire', 'switch')).board)).toBe(false);
});
test('which resistors will do', () => {
  const fit = (id: string, ohms: number) => train.fixed(run(on(), swap('lower', id), slide(ohms)).board);
  expect([fit('r6800', 2700), fit('r6800', 2800), fit('r6800', 4100), fit('r6800', 4200)]).toEqual([false, true, true, false]);
  expect([fit('r10000', 0), fit('r10000', 3300), fit('r680', 5000)]).toEqual([true, false, false]);
  const small = run(found(), fill('r680', 'lower')); expect(title(small)).toBe('Try another resistor'); expect(body(small)).toContain('bigger');
});
test('mended without finding the fault leads to the early card', () => {
  const g = run(on(), swap('lower', 'r6800'), slide(3300)); expect(g.stepId).toBe('early'); expect(testOld(g).stepId).toBe('works');
});
test('whatever is back to front is named, and a backwards motor does no harm', () => {
  expect(title(play(on(), turn('gauge')))).toBe('The gauge is the wrong way round'); expect(title(play(on(), turn('pack')))).toBe('The 6 V pack is the wrong way round');
  const g = play(mended(), turn('motor')); expect(g.say).toContain('running backwards'); expect(train.fixed(g.board)).toBe(true);
  expect(run(on(), turn('gauge'), ...across('gauge')).say).not.toContain('hard against');
});
test('the repair card names what is really wrong', () => {
  const g = run(found(), fill('r6800', 'lower'));
  expect(title(play(g, fill('wire', 'trimmer')))).toBe('One part too many');
  expect(body(play(g, lift('upper')))).toContain('The 10,000 ohm resistor is off the mat'); expect(body(play(g, lift('motor')))).toContain('The motor is off the mat');
  expect(body(run(found(), fill('wire', 'lower')))).toContain('wire where a resistor should be');
  expect(title(play(g, fill('wire', 'pack')))).toBe('The fuse has popped');
});
test('a tired pack never makes a mended train look broken, but moving the trimmer does', () => {
  const g = mended(); expect(title(play(g, swap(packId(g), 'tired')))).toBe('Now full means full'); expect(title(play(g, slide(0)))).toBe("It isn't working properly now");
});
test("Grandad's meter the wrong way round, and somewhere it makes no difference", () => {
  const back = run(withOld(), ...across('gauge', true)); expect(back.say).toContain('below 0'); expect(back.stepId).toBe('old');
  expect(run(withOld(), ...across('pack')).say).toBe("Grandad's meter says 6.0 V.");
  expect(run(mended(), { type: 'meter' }).meter).toBe('modern'); // it isn't in the tray until the story brings it out
});
```

- [ ] **Step 2: Write the random walk,** copying the shape of the one in `torch.test.ts` and keeping it under 10 seconds. Start games from `start`, `on`, the tired pack in, `found`, `ready`, `mended`, `withOld`, and `withOld` with its leads on. Add turning the trimmer to 0, 1000, 3000, 3300, 3600 and 5000, and swapping meters. In every state:
  - "still says full" and "the gauge says full": some gauge is at 2.9 V or more. "Hard against the stop" and "More than full": over 3.1 V.
  - "The train runs" and "It runs, but": it runs. "Crawls": on the tired pack. "Backwards": a motor's current goes from b to a.
  - "Now the gauge says so", "splits about in half" and "gets about half": `fixed`.
  - "Can't be set to 3 V": not `cured`. "Its needle can't rise": not `fixed`.
  - "Tap Switch: off" and "turn the switch on": a switch is off. "Swap the 6 V pack back in": the tired pack is on the mat.
  - "The … is off the mat": it is. "Dropped too": Grandad's meter is in use.
  - No "NaN", "undefined", "null" or "-0.0". Here "-0.1 V" is a real reading, so the torch's `-0\b` check needs narrowing.
  - Every step is reached, and `early`.
- [ ] **Step 3: Run** the tests. Expected: FAIL, cannot find `./train`.
- [ ] **Step 4: Implement.** Reuse `shared.ts` wherever the torch does, and check the torch's tests still pass untouched.
- [ ] **Step 5: Run** the tests and the type check. Expected: 12 more pass.
- [ ] **Step 6: Commit** as "Add the toy train".

---

### Task 4: Saving the new parts safely

**Files:** Modify `src/save/record.ts`. Test: `src/save/record.test.ts`, `src/save/store.test.ts`, `src/ui/app.test.ts`

**Interfaces:**
- Produces: `Save` with `version: 3`. `parse` reads versions 1, 2 and 3, always returns 3, and returns `'newer'` for anything above 3.

**Why the number goes up:** the stage 3 game throws away any part it doesn't know, and the whole gadget with it. With version 3, an old tab sees "newer", says so, and leaves the record alone.

- [ ] **Step 1: Write the failing tests.** A half-finished train comes back exactly: the cracked resistor set aside, the tired pack in, the gauge turned round, and the trimmer at 0. A version 2 record keeps its lamp, lights and torch and becomes version 3. A trimmer at -100, 5001 or "half", or a motor of 0 ohms, drops only that gadget. Add `train` to the test that does random things to every mat.
- [ ] **Step 2: Run** the tests. Expected: the three new tests FAIL.
- [ ] **Step 3: Implement.** A trimmer may be 0, which `isAmount` refuses. Update the older tests that write version 2 or treat 3 as newer: two in `record.test.ts`, one in `store.test.ts` and two in `app.test.ts`.
- [ ] **Step 4: Run** the tests and the type check. Expected: 3 more pass.
- [ ] **Step 5: Commit** as "Save the train's parts".

---

### Task 5: Drawing the train's mat

**Files:** Modify `src/scene/models.ts`, `src/scene/matView.ts`, `src/ui/schematic.ts`, `src/ui/tags.ts`, `src/ui/panel.ts` (tray icons only), `src/style.css`. Test: `src/ui/schematic.test.ts`

- [ ] **Step 1: 3D models.** `Model` gains `face?`, which is turned to stay upright for the reader whichever way the part lies, and `dial?`, `needle?` and `wheel?`, which move.
  - Motor: a steel can with a red wheel that has pale spokes, so its turning shows. The wheel is at full speed at 0.2 A and about a third of that at 0.15 A, so the tired pack plainly crawls, and it turns backwards when the current does. With reduced motion it stays still.
  - Trimmer: a blue block with a pale dial, a dark slot and a red pointer. It turns three quarters of the way round from 0 to 5000. Its ohms are not part of the key that rebuilds a model, or it would be rebuilt at every step.
  - Gauge: a red box with a cream dial, "E" and "F", and a needle placed by `needle()` from the voltage between its a and b posts. It stops at both ends.
  - The cracked resistor looks like a good one until it has been tested, then shows a dark crack. The tired pack has four duller cells: use `cellsIn` here and in the tray icon, where 4.4 V would otherwise draw three.
- [ ] **Step 2: Grandad's meter.** When `game.meter` is `old`, a black meter with a round cream dial marked 0 to 10 V takes the modern one's place and uses the same two leads. Its needle rests against its stop below 0 and past 10. The modern meter's screen must fit five figures, for "10000", and "1 million".
- [ ] **Step 3: A trickle of current.** The column carries 0.3 mA, which today is drawn as nothing and described as "no current", and that's untrue. From 1 microamp up to 0.5 mA, a part shows a single mark creeping along. The schematic draws it as live and says "a trickle of current". As found, that's the gauge's wire and not the two parts below it, which is a fair clue, like the dark string of fairy lights.
- [ ] **Step 4: The schematic.** Write failing tests first. The cracked resistor is drawn exactly like a good one. A trimmer is a resistor with an arrow through it, marked "5000 Ω". A motor is a circle with M. A gauge is a circle with V and a plus on its plus side. 0.3 mA is "a trickle of current", and live. Beside an upright part, long numbers start clear of it: "10,000 Ω" is wider than the 54 units they're centred on now.
- [ ] **Step 5: Labels.** An upright part's label goes to the right, unless another upright part stands beside it there, or it's in the last column and not between the bottom two rows, because the meter is there. Then it goes left. If a part stands there too, it goes where it does today. This leaves the other three gadgets as they are. On small screens, "ohm" goes as well from four figures up: "6800", "10,000". The gauge's label is "Gauge: full", or "full" on small screens, with ¼, ½ and ¾ there for the quarters; its spoken name uses the words. It starts clear of the dial, which its label covered in the trial. A post with parts both above and below it puts its + or − to the left.
- [ ] **Step 6: Tray icons** for the trimmer, the gauge and the motor (for "Old motor"). "10,000 Ω" must fit its tile.
- [ ] **Step 7: Check in the browser** at 1280 by 800, 360 by 740 and 812 by 375, and zoomed in at 360. The room can't open the train until Task 6, so add it to `house.ts` for this check and don't commit that. Expected: no label covers another, a dial or the zoom buttons, and the back is square and readable.
- [ ] **Step 8: Run** the tests and `npx vite build`. Expected: 4 more pass, build succeeds.
- [ ] **Step 9: Commit** as "Draw the train's parts".

---

### Task 6: The trimmer's slider, and swapping meters

**Files:** Modify `index.html`, `src/style.css`, `src/ui/panel.ts`, `src/ui/tags.ts`, `src/ui/hands.ts`, `src/ui/app.ts`, `src/gadgets/house.ts`. Test: `src/ui/hands.test.ts`, `src/ui/app.test.ts`, `src/gadgets/house.test.ts`

**Why a slider below the mat.** Tapping the trimmer opens a banner in the tray's place: a full-width slider, the gauge and meter in words, "Lift off" and "Done". A finger there hides nothing it's changing, it's wide enough to be exact on a phone, and it can't be mistaken for dragging the zoomed mat. It's the browser's own `<input type="range">`, so touch, mouse, arrow keys and screen readers all work already.

**Interfaces:**
- Consumes: `set`, `meter`, `oldMeter`, `gaugeSays`, `meterShows`
- Produces: `#turning` in the shelf, holding `#turned` (the words), `#slide` (0 to 5000 in steps of 100, right for more), `#lift-trimmer` and `#done`.

**Rules.**

- Selecting the trimmer shows the banner and moves focus to the slider. The trimmer has no buttons under its label: "Turn round" beside a part you turn would only confuse. "Done", Escape, or tapping it again closes the banner and puts focus back on its label.
- The words are "Gauge: nearly full. Meter: 2.9 V.", with the meter only while both leads are on. The slider's `aria-valuetext` is the same words after how far round it is: "66 percent round."
- `handsAfter` keeps the trimmer selected after `set`, and after `measure`, so the leads can go on with the slider open.
- The slider's `input` sends `set` with `held`; its `change` sends it without. Losing focus or the window counts as letting go. Only write to the slider when its value differs.
- **While it's held, nothing is saved, and the card, message and tray don't change.** The banner sits on top of the card on a phone, so a card that changed height would move the slider under the finger.
- Grandad's meter is a tile at the very front of the tray wherever `oldMeter` says so, reading "Grandad's meter", or "Modern meter" while the old one is out. Pressing it sends `meter`. Its spoken name says "Swap to".
- The train opens from the room: `Thing.gadget` is no longer optional, and the "isn't ready yet" words go from `house.ts` and `tags.ts`. With all four mended the card says "Four things work again" and "The book light is still being made."

- [ ] **Step 1: Write the failing tests.** In `hands.test.ts`: the trimmer stays selected after `set` and `measure`, and other parts still don't. In `app.test.ts`, for the train:
  - Tapping the trimmer shows the slider with focus on it, and hides the tray. Escape hides it, and focus is on the trimmer's label.
  - With the leads across the gauge, an `input` event changes `#turned` and `aria-valuetext`, but not the card's title, the message, or the stored text.
  - With everything else mended, `input` events through 3300 to 5000 and then `change` at 5000 leave `saved().gadgets.train.fixed` false; `change` at 3300 makes it true.
  - "Lift off" in the banner puts the trimmer in hand.
  - "Grandad's meter" isn't in the tray at the start, is after the choice on `works`, and pressing it turns it into "Modern meter". The lamp, lights and torch never have it.
  - Mending the train turns it on in the room, where it can be switched off and on.

  In `house.test.ts`: the train is suggested after the torch, shows its note, and the card with four mended is as above. Replace the older tests this makes untrue: the one in each of `house.test.ts` and `app.test.ts` that says the train isn't ready, and the two in `house.test.ts` that expect nothing to follow the torch.
- [ ] **Step 2: Run** the tests. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.** On a wide screen the banner is one row, so it doesn't cover the fuse. On a phone the words and buttons share the first row and the slider has the second to itself, at least 280 pixels wide at 360. Its handle is at least 44 pixels tall. No post is covered at any size.
- [ ] **Step 4: Check in the browser** at all three sizes, with the mat zoomed in, by touch emulation and by keyboard alone.
- [ ] **Step 5: Run** the tests and the build. Expected: all pass, about 8 more.
- [ ] **Step 6: Commit** as "Turn the trimmer with a slider, and swap meters".

---

### Task 7: The train in the room

**Files:** Modify `src/scene/furniture.ts`, `src/scene/roomView.ts`, `index.html`. No automatic tests, as with the room's other drawing.

**Interfaces:**
- Produces: `Room` gains `train: { place(angle: number): void; engine: Group; lamp: MeshStandardMaterial }`. `place` puts the engine and its truck at an angle round the track.

- [ ] **Step 1: The train runs.** While `train` is on, it goes round at a steady speed, about 14 seconds a lap, and it slows to a stop within half a second of being switched off, wherever it is. Its headlamp glows while it's on. By the arithmetic the truck stands **in front of** the engine now, at `0.6 + 0.28`; put it behind.
- [ ] **Step 2: Its shadow.** The room redraws shadows only when `tick` returns `moving`, which would be every frame here. Give the train a soft dark patch that travels with it, let it cast no real shadow, and keep returning `lively`.
- [ ] **Step 3: The cat.** It's awake when the lamp **or** the train is on. Its head follows the engine as far as a cat's head would turn, then comes back to the front and waits for it to come round again.
- [ ] **Step 4: Reduced motion.** Nothing moves. Switched on, the train stands in front of the cat with its headlamp lit, and the cat is awake and looking at it.
- [ ] **Step 5: Tapping it.** Its label stays where it is, beside the track, so nobody has to chase it. Tapping the moving train works as well.
- [ ] **Step 6: What's simplified.** Add to the About words, after the batteries: "Real motors take more current while they start."
- [ ] **Step 7: Check in the browser** at all three sizes: the train alone in the dark, everything on, and each switched off. Follow it for a whole lap: it must clear the armchair, the table, the cabinet and the cat.
- [ ] **Step 8: Run** the tests and the build. Expected: all pass.
- [ ] **Step 9: Commit** as "Run the train round the rug".

---

### Task 8 (optional): Three small faults left from stage 3

**The owner can say no to any of these.** Nothing in Tasks 1 to 7 needs them. Each is its own commit.

- [ ] **8a. Say how to put a part back.** With one part off the mat, the second hint says "Press Reset to put everything back where it was." Make it: "If it isn't in your hand, tap Old wire in the tray. Then tap the post on each side of the gap. Or press Reset.", naming the part as the tray does. It's in `putRight`, so every gadget gains it. Test it on the lights, the torch and the train. Commit as "Say how to put a part back".
- [ ] **8b. First cards without a switch.** The lamp's and the fairy lights' first cards say "Press the switch" when it's off the mat. Say "There's no switch on the mat. Put one back where it was, then press it.", with the torch's two hints for it. Test both. Commit as "Don't ask for a switch that isn't there".
- [ ] **8c. The slow repair card.** The torch's card works out the same answer up to four times for each state: title, body and both hints. Add to `shared.ts` a function that remembers a card for each `Game`, and wrap `mend` and `relighting` in it. States never change once made, so a `WeakMap` is enough:

```ts
/** Works something out once for each state of the game. */
export function once<T extends object>(work: (g: Game) => T): (g: Game) => T;
```

  In the trial, on 41 crowded mats of 33 to 35 parts, the slowest went from 224 to 81 ms here; remembering solved circuits as well gained nothing. A phone may take several times longer, so stage 5 should measure its own cards. Test that two reads of one state do the work once. Commit as "Work out each card once".

---

### Task 9: Finish and prove it

- [ ] **Step 1: Play it** at all three sizes, by mouse, by keyboard alone and with reduced motion: the whole story, then a new gauge first, every resistor, each part back to front, the trimmer hard over both ways, and a reload in the middle with the trimmer at 0.
- [ ] **Step 2: Old and new together.** Save train progress with this build, then open the same storage with a build of `main`. Expected: it says the progress is from a newer version, and the record is unchanged. Then open stage 3 progress with this build. Expected: everything mended is still mended.
- [ ] **Step 3: Limits.** Under 1 MB compressed, only our own server contacted, 30 frames a second or better in the room with all four on. Every state change while sliding takes under 16 ms here.
- [ ] **Step 4: Design document.** Its status line says stages 1 to 4 are built. Leave `README.md` alone.
- [ ] **Step 5: Run** the tests and the build. Expected: all pass.
- [ ] **Step 6: Commit** as "Finish stage 4".

---

## After this

Stop and let the owner play it on their phone. Things to learn: is the trimmer easy to set with a thumb, does "the gauge was never broken" land, is Grandad's meter a surprise or a puddle of numbers, and is this mat too crowded without zooming? Phone speed has still never been measured, and this is the first stage where something in the room is always moving.
