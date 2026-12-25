# Stage 3: The Torch Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Someone opens the torch, watches a new LED die in a flash, finds the resistor that failed to protect it, picks a good one, and sees the beam throw the plant's shadow across the living room wall.

**Architecture:** Two new kinds of part, resistors and LEDs, join the board; the simulator already handles both. The meter gains its third use, reading current through a wire. The torch is then one more gadget described as data, and the room gains its beam.

**Tech Stack:** As stage 2. No new packages.

**Spec:** [Living room design](../specs/2026-12-25-living-room-design.md): "3. Torch", "The meter" and "How it works inside".

**Where this stops.** Not started here: the trimmer, needle meter, motor, toy train, book light, accounts.

## Global Constraints

Everything in the Global Constraints of [stage 1](2026-12-25-stage-1-reading-lamp.md#global-constraints) and [stage 2](2026-12-25-stage-2-living-room.md#global-constraints) still holds. Added for this stage:

- An LED blocks until 2.9 V, then acts like 10 ohms. It blocks completely when reversed, and dies above 30 mA.
- The torch shows no numbers along the top. The meter is the only way to know.
- Current is read by letting the meter take a wire's place in the loop. It never changes the circuit on the mat.
- Turning an LED round never harms it, and no card may call a reversed LED dead.
- **Another session is working in the main folder** on a lighthouse course, with unsaved changes to `src/save/store.ts`, `src/scene/stage.ts`, `src/ui/sound.ts`, `package.json`, `tsconfig.json`, `README.md` and `.claude/launch.json`. Work only in this worktree, on branch `stage-3-torch`, and leave those seven files alone unless a task can't be done without them. If one must change, keep it tiny and list it in the final message, so the two can be joined without a tangle.

## Review Focus

1. **A tab still running the stage 2 game** when this one has saved torch progress: it must say the progress is from a newer version, and never wipe it. (Task 4)
2. **A plain wire or the 10 ohm resistor in place of the right one:** every new LED dies, spares never run out, and the message gives the true reason each time. (Tasks 1 and 3)
3. **An LED in backwards at any point,** including the very first new one: it stays dark, unharmed, and the card says why it might be dark without calling it dead. (Task 3)
4. **Extra parts:** two LEDs in a row stay dark, two side by side share the current, and two good resistors in a row still count if the light is right. (Tasks 1 and 3)
5. **Reading current** with the switch off, through a wire that isn't in the loop, or with the loop broken: 0 mA, never "-0", and never progress. (Task 2)

## Files

| File | Change |
|---|---|
| `src/mat/board.ts` | Resistors, LEDs, a bridged fault, LEDs that die |
| `src/game/game.ts` | Reading current; testing the new parts |
| `src/gadgets/torch.ts` | New: the torch as data |
| `src/gadgets/stripes.ts` | New: a resistor's coloured stripes |
| `src/gadgets/house.ts`, `shared.ts` | The torch opens; shared words cover the new parts |
| `src/save/record.ts` | Record version 2 |
| `src/scene/models.ts`, `matView.ts`, `roomView.ts` | The new parts, the leads at a wire's ends, the beam |
| `src/ui/schematic.ts`, `panel.ts`, `tags.ts`, `app.ts` | Symbols, tray icons, "Read current" |

Totals below start from the 159 tests on `main`.

---

### Task 1: Resistors and LEDs on the mat

**Files:** Modify `src/mat/board.ts`. Create `src/gadgets/stripes.ts`. Test: `src/mat/board.test.ts`, `src/gadgets/stripes.test.ts`

**Interfaces:**
- Produces:

```ts
// Part gains
| { kind: 'resistor'; ohms: number }
| { kind: 'led' }                       // current can only go from its a post to its b post
fault?: 'open' | 'bridged';             // bridged: current goes straight past it
export const LED_LIMIT = 0.03;          // amps
// settle's blown now lists LEDs that died as well as bulbs that blew
// stripes.ts
export type Stripe = 'black' | 'brown' | 'red' | 'orange' | 'yellow' | 'green' | 'blue' | 'violet' | 'grey' | 'white' | 'gold';
export function stripes(ohms: number): [Stripe, Stripe, Stripe, Stripe]; // two digits, how many zeros, gold for 5%
```

- [ ] **Step 1: Write the failing tests.** In `board.test.ts`:

```ts
const led = (id = 'led'): Part => ({ id, name: 'LED', kind: 'led' });
const resistor = (ohms: number, fault?: 'bridged'): Part => ({ id: 'r', name: `${ohms} ohm resistor`, kind: 'resistor', ohms, ...(fault && { fault }) });
const pack45: Part = { id: 'pack', name: '4.5 V pack', kind: 'pack', volts: 4.5 };
// pack, resistor, LED and a wire home, round four neighbouring posts
const torch = (r: Part, light: Part = led()) => place(place(place(place(empty, pack45, post(1, 0), post(0, 0)), r, post(1, 0), post(1, 1)), light, post(1, 1), post(0, 1)), wire('home'), post(0, 1), post(0, 0));
const mA = (b: Board, id = 'pack') => Math.round(settle(b).reading!.amps(id) * 1000);

test('a resistor sets the current through an LED', () => {
  expect([68, 100, 1000].map(ohms => mA(torch(resistor(ohms))))).toEqual([20, 15, 2]);
  expect(settle(torch(resistor(68))).blown).toEqual([]);
});
test('too much current kills an LED, whatever let it through', () => {
  for (const r of [resistor(10), resistor(68, 'bridged'), wire('r')]) {
    const s = settle(torch(r));
    expect(s.blown).toEqual(['led']); expect(s.reading!.amps('pack')).toBeCloseTo(0, 6);
    expect(s.board.placed.find(p => p.part.id === 'led')!.part).toMatchObject({ name: 'Dead LED', fault: 'open' });
  }
});
test('a reversed LED is dark and unharmed, even with nothing to protect it', () => {
  const s = settle(turn(torch(wire('r')), 'led'));
  expect(s.blown).toEqual([]); expect(s.reading!.amps('pack')).toBeCloseTo(0, 6);
});
```

In `stripes.test.ts`: `stripes(68)` is blue, grey, black, gold. 10 is brown, black, black, gold. 100 is brown, black, brown, gold. 1000 is brown, black, red, gold.

- [ ] **Step 2: Run** `npx vitest run --dir src`. Expected: the four new tests FAIL.
- [ ] **Step 3: Implement.** In the circuit, `open` means no path and `bridged` means `WIRE_OHMS`. LEDs over the limit die in the same pass that bulbs blow, and take the name "Dead LED".
- [ ] **Step 4: Run** the tests and `npx tsc --noEmit`. Expected: 163 pass, no type errors.
- [ ] **Step 5: Commit** as "Add resistors and LEDs".

---

### Task 2: Reading current, and testing the new parts

**Files:** Modify `src/game/game.ts`. Test: `src/game/game.test.ts`

**Interfaces:**
- Consumes: Task 1
- Produces:

```ts
// Gadget gains
amps: boolean;                                   // whether the meter can take a wire's place; false for the lamp and the lights
// Action gains
| { type: 'current'; id: string }
// Game gains
through: { id: string; amps: number } | null;    // the wire the meter stands in for, while that reading holds
// meterShows can now return unit 'mA'
```

**Rules.**

- `current` works only on a wire, and only where `amps` is true. The meter stands in for the wire, so a faulty wire's own fault doesn't count. It shows the size of the current, never a minus.
- The meter shows one thing at a time: `current` clears `leads`, `across` and `tested`, and each of those clears `through`. Any change to the circuit clears them all.
- Testing a part off the mat: a good resistor gives its ohms, a bridged one "0 ohms", a dead LED "no path", and a good LED "one way".
- When something dies, the message fits what died. Bulbs keep theirs. LED: "The LED died in a flash. It can take 30 mA, and far more than that went through it." Both at once: both messages.

- [ ] **Step 1: Write the failing tests**

```ts
const amped = { ...lamp, amps: true };
const lit = () => run(start(amped), { type: 'swap', id: 'old-wire', part: spare('wire') }, { type: 'press', id: 'switch' });

test('reading current through a wire', () => {
  const before = lit(), g = play(before, { type: 'current', id: 'wire-a' });
  expect(meterShows(g)).toEqual({ text: '100', unit: 'mA' }); expect(g.board).toBe(before.board); expect(g.event).toBe('probe');
  expect(play(g, { type: 'press', id: 'switch' }).through).toBeNull();
  expect(play(g, { type: 'measure', post: A }).through).toBeNull();
});
test('no current is a plain 0, and only wires can be read, only where the meter does that', () => {
  expect(meterShows(run(start(amped), { type: 'current', id: 'wire-back' })).text).toBe('0');
  expect(play(lit(), { type: 'current', id: 'bulb' }).through).toBeNull();
  expect(run(start(lamp), { type: 'current', id: 'wire-a' }).through).toBeNull();
});
test('testing a resistor or an LED off the mat', () => {
  const said = (part: Part) => play(start(amped), { type: 'test', part }).tested!.text;
  const r = { id: 'r', name: '68 ohm resistor', kind: 'resistor', ohms: 68 } as const, led = { id: 'l', name: 'LED', kind: 'led' } as const;
  expect([said(r), said({ ...r, fault: 'bridged' }), said(led), said({ ...led, fault: 'open' })]).toEqual(['68 ohms', '0 ohms', 'one way', 'no path']);
});
```

Also one test that an LED dying in the game gives event `blown` and the LED message.

- [ ] **Step 2: Run** the tests. Expected: the four new tests FAIL.
- [ ] **Step 3: Implement.** Add `amps: false` to the lamp and the lights.
- [ ] **Step 4: Run** the tests and the type check. Expected: 167 pass.
- [ ] **Step 5: Commit** as "Read current through a wire".

---

### Task 3: The torch

**Files:** Create `src/gadgets/torch.ts`. Modify `src/gadgets/shared.ts`. Test: `src/gadgets/torch.test.ts`

**Interfaces:**
- Consumes: Tasks 1 and 2
- Produces: `export const torch: Gadget` with id `torch`, two leads, `amps: true`, `readouts: []`, `flips: true`

**Layout.** One loop of neighbouring posts, so the schematic comes out square.

| Part | From | To |
|---|---|---|
| `pack` "4.5 V pack" | `r1c1` (plus) | `r2c1` |
| `w1` wire | `r1c1` | `r0c1` |
| `switch`, off | `r0c1` | `r0c2` |
| `resistor` "68 ohm resistor", **fault `bridged`** | `r0c2` | `r0c3` |
| `w2` wire | `r0c3` | `r1c3` |
| `led` "LED", **fault `open`** | `r1c3` | `r2c3` |
| `w3`, `w4` wires | `r2c3`-`r2c2`, `r2c2`-`r2c1` | |

The dead LED looks like a good one that's off. The blob of solder on the resistor is there to see from the start, but nothing mentions it until the resistor has been tested. Spares: "New LED", "10 ohm resistor", "68 ohm resistor", "100 ohm resistor", "1000 ohm resistor", "New wire", "4.5 V pack", "New switch".

**Definitions.** `lit`: an LED is carrying 10 to 30 mA. `fixed`: lit with switches on, and no light with switches off. `warmth`: 0.2 when lit. `notice`: "traced" when the reading across `led` is over 4 V either way round, with `led` still in place and dark; "burnt" once any LED other than `led` has died; "found" once `resistor` has been tested off the mat.

**Note:** "I treated myself to a new LED. It worked for about a second."

| Step | Title | Body | Done when |
|---|---|---|---|
| `try` | The torch won't light | A battery, a switch, a resistor and an LED, the little light. There are no numbers along the top this time, so the meter is the only way to know. Press the switch. | `switched-on` |
| `measure` | Is the push getting to the LED? | It's switched on, but dark. Read the push across the LED: tap the post at each end of it. | `traced`, or `led` is off the mat, or `fixed` |
| `dead` | All that push, and no light | The LED had the battery's whole push across it and stayed dark. What does that tell you? | `blamed`, or `led` is off the mat |
| `relight` | Fit a new LED | Swap in a new LED from the tray, then switch on. | `burnt`, `found` or `fixed` |
| `why` | That one died too | Two in a row isn't bad luck. Something is letting far too much current through. One part's whole job is to hold current back. Which one? | `suspect`, `found`, or `resistor` is off the mat |
| `test` | Check the resistor | Its stripes say 68 ohms. Switch off, lift it off, and test it on the meter. | `found` or `fixed` |
| `mend` | Choose a resistor | Fit a resistor from the tray and a new LED, then switch on. The bigger the number, the less current it lets through. This LED can take 30 mA. | `fixed` |
| `power` | Try the switch | The resistor and the LED are both in place. | `lit` |
| `works` | There's the beam | See below | `carry-on` |
| `guess` | What if the LED goes in backwards? | An LED has a right way round. What happens if you turn it? | a guess, or an LED is reversed |
| `turn` | Now find out | Switch off, tap the LED and choose Turn round, then switch on. | switched on, dark, with a good LED reversed |
| `answer` | Dark, but not dead | An LED only lets current through one way. Backwards, it blocks, and no harm is done. Turn it back round and it will light again. | `fixed` again |
| `end` | The torch works again | The LED was what died, but the resistor was what broke. When something fails, ask what was meant to protect it. | never |
| `early` | That fixed it. How did you know? | It works, and it counts. To see what went wrong, put the old resistor back with a new LED, and watch. | `early-seen` |

**`works` uses the real numbers on the mat:** "The battery gives 4.5 V. The LED takes about 3 of it, which leaves about 1.4 V across the resistor. 1.4 V across 68 ohms lets 20 mA through. That's **Ohm's law**: current is push divided by ohms. Tap a wire and choose Read current to check." The volts, ohms and mA come from the reading. If the loop isn't one resistor and one LED, leave out the sum and keep the last two sentences.

**`mend` fits the mat,** first that applies: a dead LED is on the mat, "There's a dead LED on the mat. Swap it for a new one as well, or nothing can light."; an LED is reversed, "The LED is the wrong way round, so it's blocking. Tap it and choose Turn round."; too dim, "It's holding back too much. Try a smaller number."; the bridged resistor or a plain wire is where a resistor should be, "Nothing there is holding the current back yet."; otherwise the table's text. `relight` also says so if the new LED is in backwards.

Choices: `dead`: "The battery is flat" replies "Not flat. You read its whole push across the LED." "The LED is dead" gives `blamed`. "The switch is broken" replies "Not the switch. The push got through it to the LED." `why`: "Battery pack", "Switch" and "LED" reply "Not that one. It isn't there to hold current back." "Resistor" gives `suspect`. `works`: "What if the LED goes in backwards?" gives `carry-on`. `guess`: "It lights just the same" and "It dies" are wrong, "It stays dark" is right. `end`: "Back to the room", "Break it again". `early`: as the lights'.

Hints, nudge then answer: `try` "It's at the top." / "Tap Switch: off." `measure` "One lead goes on each side of the LED." / "Tap the posts above and below the LED, with the switch on." `dead` "Plenty of push, no light." / "The LED is dead." `relight` "The tray has as many as you need." / "Tap New LED, tap the old one, then switch on." `why` "Which part is measured in ohms?" / "It's the resistor." `test` "It has to come off the mat first." / "Tap the resistor, then Lift off, then Test it." `mend` "Its stripes said what it was meant to be." / "Fit the 68 ohm resistor and a new LED." `power` "Same switch as before." / "Tap Switch: off." The rest: "Try it and compare." / "Pick an answer below when you're ready."

Remarks, first match wins, each only when true:

1. An LED carries over 0 but under 10 mA: "It glows, but barely: 2 mA. That resistor is holding back too much." The number comes from the reading.
2. Light with switches off, and changing parts while lit: as the other gadgets.
3. Current: 0 is "0 mA. Nothing is flowing." Otherwise "20 mA through this wire." Add "It's the same all the way round the loop." only when every part carrying current carries the same.
4. A test: bridged resistor "0 ohms, but its stripes say 68. Current is going straight past it, through that blob of solder." Good resistor "68 ohms, just as its stripes say." Dead LED "No path, either way round. This LED is dead." Good LED "It lets current through one way only, which is just what an LED should do."
5. Across a dark LED with every part as found and the switch on: "4.5 V across the LED, and it's still dark."
6. Any other pair of posts, and the switch being off: as the lights.

- [ ] **Step 1: Write the failing tests** (helpers as in `lights.test.ts`)

```ts
test('the whole story, two dead LEDs and all', () => {
  let g = run(start(torch), press, ...across('led')); expect(g.stepId).toBe('dead'); expect(g.say).toBe("4.5 V across the LED, and it's still dark.");
  g = choose(g, 'The battery is flat'); expect(g.event).toBe('wrong');
  g = choose(g, 'The LED is dead'); expect(g.stepId).toBe('relight');
  g = play(g, { type: 'swap', id: 'led', part: spare('led') }); expect(g.event).toBe('blown'); expect(g.stepId).toBe('why');
  g = run(choose(g, 'Resistor'), press, { type: 'lift', id: 'resistor' }); expect(g.stepId).toBe('test');
  g = play(g, { type: 'test', part: g.aside.find(p => p.id === 'resistor')! }); expect(g.say).toContain('its stripes say 68'); expect(g.stepId).toBe('mend');
  expect(body(g)).toContain('dead LED on the mat');
  g = run(g, put('r68', post(0, 2), post(0, 3)), { type: 'swap', id: ledId(g), part: spare('led') }); expect(g.stepId).toBe('power');
  g = play(g, press); expect(g.stepId).toBe('works'); expect(body(g)).toContain('1.4 V across 68 ohms lets 20 mA through');
  g = play(g, { type: 'current', id: 'w3' }); expect(g.say).toBe("20 mA through this wire. It's the same all the way round the loop.");
  g = choose(choose(g, 'What if the LED goes in backwards?'), 'It stays dark'); expect(g.stepId).toBe('turn');
  g = run(g, press, { type: 'turn', id: ledId(g) }, press); expect(g.stepId).toBe('answer');
  g = run(g, press, { type: 'turn', id: ledId(g) }, press); expect(g.stepId).toBe('end'); expect(body(g)).toContain('the resistor was what broke');
});
test('which resistors will do', () => {
  const fit = (id: string) => run(start(torch), { type: 'swap', id: 'resistor', part: spare(id) }, { type: 'swap', id: 'led', part: spare('led') }, press);
  expect(['r10', 'r68', 'r100', 'r1000'].map(id => torch.fixed(fit(id).board))).toEqual([false, true, true, false]);
  expect(fit('r10').event).toBe('blown'); expect(fit('r1000').say).toContain('barely: 2 mA');
});
test('a new LED the wrong way round is explained, and never called dead', () => {
  const g = run(start(torch), press, ...across('led'), { type: 'choose', index: 1 }, press, { type: 'swap', id: 'led', part: spare('led') });
  const back = run(g, { type: 'turn', id: ledId(g) }, press);
  expect(back.event).not.toBe('blown'); expect(back.stepId).toBe('relight'); expect(body(back)).toContain('wrong way round'); expect(body(back)).not.toContain('dead');
});
test('mended without finding the fault leads to the early card', ...)       // good resistor and LED fitted first; stepId 'early'
test('two good resistors in a row still count', ...)                          // the bridged 68 stays, a good 68 replaces w2: fixed
test('nothing claims a push or a current that is not there', ...)             // switch off: across the LED blames the switch; current says "0 mA. Nothing is flowing."
test('the sum only appears when it is the sum for this circuit', ...)         // two LEDs side by side and lit: body of works has no "ohms lets"
```

- [ ] **Step 2: Run** the tests. Expected: FAIL, cannot find `./torch`.
- [ ] **Step 3: Implement.** Reuse `shared.ts` wherever the lights already do; widen `mending` and `aboutTest` rather than copying them. Before you finish, walk every card against these states and fix any sentence that isn't true: switch off, LED reversed, LED missing, resistor missing, plain wire for the resistor, second pack added, switch bypassed.
- [ ] **Step 4: Run** the tests and the type check. Expected: 174 pass.
- [ ] **Step 5: Commit** as "Add the torch".

---

### Task 4: Saving the new parts safely

**Files:** Modify `src/save/record.ts`. Test: `src/save/record.test.ts`, `src/save/store.test.ts`

**Interfaces:**
- Produces: `Save` with `version: 2`. `parse` reads versions 1 and 2, always returns 2, and returns `'newer'` for anything above 2.

**Why the number goes up:** the stage 2 game throws away any part it doesn't know. With version 2, an old tab sees "newer", says so, and leaves the record alone.

- [ ] **Step 1: Write the failing tests.** A half-finished torch comes back exactly, including the bridged resistor, a dead LED, a reversed LED and the parts set aside. A version 1 record keeps its lamp and lights and becomes version 2. `parse('{"version":3}')` is `'newer'`. A resistor of -5 ohms, or a fault called "melted", drops only that gadget.
- [ ] **Step 2: Run** the tests. Expected: the four new tests FAIL.
- [ ] **Step 3: Implement**, updating older tests that wrote version 1 or treated 2 as newer. Only accept `bridged` on a resistor.
- [ ] **Step 4: Run** the tests and the type check. Expected: 178 pass.
- [ ] **Step 5: Commit** as "Save resistors and LEDs".

---

### Task 5: Drawing the new parts

**Files:** Modify `src/scene/models.ts`, `src/scene/matView.ts`, `src/ui/schematic.ts`, `src/ui/panel.ts`. Test: `src/ui/schematic.test.ts`

- [ ] **Step 1: 3D models.** A resistor: a tan body with its four stripes from `stripes()`, fat enough to read at phone size. The bridged one has a visible shiny blob of solder along it. An LED: a clear dome with a flat edge and a longer leg on its plus side, so its direction doesn't rely on colour. It glows cool white by its current, full at 20 mA. An LED that died in front of the learner is dark and smoky; the one there at the start just looks off. A 4.5 V pack holds three cells.
- [ ] **Step 2: The meter.** For `through`, both leads rest on the wire's two ends, and the screen shows "20" with "mA".
- [ ] **Step 3: The schematic.** Write failing tests first: a resistor is a rectangle with its ohms beside it; an LED is a triangle and bar pointing from a to b, with two small arrows, and turns round when the LED does; **the bridged resistor is drawn exactly like a good one**, so flipping never gives the answer away; a dead LED that died in front of the learner has a gap. Then implement.
- [ ] **Step 4: Tray icons** for the LED and resistors, with the ohms written on each, since four look alike.
- [ ] **Step 5: Check in the browser** at 1280 by 800, 360 by 740 and 812 by 375. Expected: eight parts, nothing overlapping, stripes and the LED's direction readable at 360 wide.
- [ ] **Step 6: Run** the tests and `npx vite build`. Expected: 181 pass, build succeeds.
- [ ] **Step 7: Commit** as "Draw resistors and LEDs".

---

### Task 6: The torch in the room

**Files:** Modify `src/gadgets/house.ts`, `src/scene/roomView.ts`, `src/ui/app.ts`, `src/ui/tags.ts`. Test: `src/gadgets/house.test.ts`, `src/ui/app.test.ts`

- [ ] **Step 1: Write the failing tests.** The torch can be opened, and is suggested after the lamp and the lights. With all three mended the card says "Three things work again" and "The toy train is still being made." Tapping a wire on the torch's mat offers "Read current", and choosing it shows the current; the lamp and the lights don't offer it. The torch's mat shows no numbers along the top. Mending it turns it on in the room, and it can be switched off and on. Update the older test that says the torch isn't ready.
- [ ] **Step 2: Run** the tests. Expected: the new tests FAIL.
- [ ] **Step 3: Implement** the cards and controls.
- [ ] **Step 4: The beam.** With the torch on, a cool white beam crosses to the wall and throws the plant's shadow large across it. It must be clear with the lamp off and still visible with it on. Moving the torch or plant slightly to get a good shadow is fine. With reduced motion it simply appears.
- [ ] **Step 5: Check in the browser** at all three sizes: the torch alone in a dark room, all three on, and each switched off.
- [ ] **Step 6: Run** the tests and the build. Expected: all pass, about 187.
- [ ] **Step 7: Commit** as "Light the torch in the room".

---

### Task 7: Finish and prove it

- [ ] **Step 1: Play it** at all three sizes, by mouse, by keyboard alone and with reduced motion: the whole story, then every wrong resistor, an LED backwards at each stage, and a reload in the middle.
- [ ] **Step 2: Old and new together.** Save torch progress with this build, then open the same storage with a build of `main`. Expected: it says the progress is from a newer version, and the record is unchanged.
- [ ] **Step 3: Limits.** Under 1 MB compressed, only our own server contacted, 30 frames a second or better in the room with all three on.
- [ ] **Step 4: Design document.** Its status line says stages 1 to 3 are built. Leave `README.md` alone, for the reason in Global Constraints.
- [ ] **Step 5: Run** the tests and the build. Expected: all pass.
- [ ] **Step 6: Commit** as "Finish stage 3".

---

## After this

Stop and let the owner play it. Things to learn: does the second LED dying feel like a clue or a punishment, does Ohm's law land, and do people notice the blob of solder? Then merge, taking care that the lighthouse session's work in the main folder is saved first.
