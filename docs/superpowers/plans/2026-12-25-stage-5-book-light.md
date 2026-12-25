# Stage 5: The Book Light Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Someone starts from an empty mat, designs a light that meets a note from the house, and sees it clipped to an open book on the armchair. If they like, they print a page for building it with real parts.

**Architecture:** The simulator needs no change. A new file, `measure.ts`, turns a mat into the numbers in the brief, and the bars, the cards and the printed page all read those same numbers. The book light is one more gadget, but one with no fault: its card always follows the mat, and every suggestion it makes has been tried on an imagined mat first. The printed page is worked out from the mat as data, then drawn.

**Tech Stack:** As stage 4. No new packages.

**Spec:** [Living room design](../specs/2026-12-25-living-room-design.md): "The commission: a book light", "What the learner experiences", "How it works inside", "Works for everyone" and "How we'll check it".

**Where this stops.** Not started here: accounts, other rooms.

**Built on 26 December 2026.** Some cards, hints, bars and reasons were reworded while building, wherever a wider search found a mat they weren't true of. The words in `src/` are the final ones.

**How the numbers and words were checked.** A throwaway copy outside the repository held the judging, cards, hints, bars, labels and page. That copy isn't something to look for or copy from. The test code written out in Tasks 1, 3 and 7 was taken from this page and run there, and it passed. The rules in Tasks 2 and 4 were tried there too. So were the cards: about 35,000 random states turned up one card that didn't belong, now ruled out, and nothing else untrue. From 2,400 mats, 1,444 of them one change away from a design that passes, doing what the second hint says always ended in a pass. Labels, bars and the book were looked at in Chrome at three sizes, and the page was printed to A4 and US Letter files. Not run: the tests that are only named, and anything on a real phone or a real printer.

## What the design says that doesn't quite hold

All five simple designs pass, and last the hours the design gives. These points need the owner's eye:

1. **"LEDs sharing one resistor pass" isn't true of a single resistor from this tray.** Up to 9 LEDs sharing one were tried on both packs. With 47 ohms or more they get 34 mA at most, too little light. With 10 ohms they die, or empty the bigger pack in 21 nights or fewer. Sharing does pass in other shapes, such as two pairs with 68 ohms each (43.7 mA, 30.5 nights on the small pack), so the note still has its moment.
2. **The bulb rule can be cheated.** Counting a tenth of every bulb's current lets one LED and twelve bulbs, all too dim to see, pass on the bigger pack. So a bulb counts only from 40 mA, which is when the reading lamp itself counts as lit.
3. **28 mA suits the game's LED, but not every real one.** The design allows 47 ohms. A white 5 mm LED on sale now is rated for [20 mA](https://mm.digikey.com/Volume0/opasdata/d220001/medias/docus/6283/LED5WHI.pdf), and new batteries at 1.6 V each would push 33 mA through 47 ohms. So 47 ohms passes in the game, and the printed page says 68 and why.
4. **Real light fades.** The game's pack pushes 4.5 V until it's empty. A real one's push drops as it empties, so the light gets dimmer over the month. The page says so.

## Rulings to check

- A dead LED on the mat fails "Nothing cooking" until it's lifted off or swapped.
- The bars describe the mat **as it is now**. Switched off, they say "off". They never show what would happen.
- The switch rule is judged with every switch off: less than 0.3 microamps may leave the pack. A design with a bright and a dim setting passes if either the way it's set now or everything on would pass.
- "Reset" says "Clear" here, and clearing can be undone. In the other gadgets Reset brings back a known mat. Here it would throw away the learner's own work.
- The printed page always builds loops side by side, each with one LED and one resistor. A design of any other shape gets its nearest relative that still passes, and the page says so at the top. The alternative is a page whose picture, list and steps don't match each other.
- LEDs are numbered as they go on, so a card can say which one it means.
- The hallway door opens a crack once all five are done, as the design says. No earlier stage could reach that.
- No "switch off first" remark on this mat. Changing a part with the light on is how you compare two designs. The printed page says to take the batteries out instead.

## Global Constraints

Everything in the Global Constraints of [stage 1](2026-12-25-stage-1-reading-lamp.md#global-constraints), [stage 2](2026-12-25-stage-2-living-room.md#global-constraints), [stage 3](2026-12-25-stage-3-torch.md#global-constraints) and [stage 4](2026-12-25-stage-4-toy-train.md#global-constraints) still holds, including: a card, remark or meter may only state something that is true of the circuit on the mat, or that it has just checked. That now covers bars, and the printed page. Added for this stage:

- Small pack: 4.5 V, three AAA, 1000 mAh. Bigger pack: 4.5 V, three AA, 2000 mAh. One pack at a time.
- Resistors of 10, 47, 68, 100, 220 and 1000 ohms. The bulb is the lamp's: 60 ohms, 6 V.
- Light on the page passes at 40 mA or more. Nights it lasts passes at 30, which is 22.5 hours at 45 minutes a night. Nothing cooking passes when every LED is at 30 mA or less.
- Hours are the pack's mAh divided by the current it supplies in mA.
- There's no score, and nothing says one design is better than another.
- The printed page is always optional, and says so.
- A number that fails is never rounded to look like a pass: 39.7 mA, not 40, and 29.6 nights, not 30.
- **The lighthouse course** on branch `lighthouse` has changed `src/save/store.ts`, `src/scene/stage.ts`, `src/ui/sound.ts`, `package.json`, `tsconfig.json`, `README.md` and `.claude/launch.json`. Nothing here needs any of the seven, so leave them alone. It also uses `src/style.css`, everything in `paint.ts` and `camera.ts`, `matModel` and `glowSprite` from `models.ts`, and `button` from `panel.ts`: add to those files, but don't change what's there. Never write in the main folder `F:\Learn Electronics`. Check the list again before starting: `git diff --name-only main...lighthouse -- . ":(exclude)embedded systems"`.
- Tests: `node node_modules/vitest/vitest.mjs run --dir src` after `npm install`. There are 293 now. To run several at once, split them by folder.
- Port 5190 on this computer may be serving the game to the owner's phone from another session. Don't stop it.

## Review Focus

1. **Parts laid out on the mat with no wires yet,** the likeliest place to get stuck: the card finds the gap, and each hint joins the next two parts. (Task 3)
2. **An LED facing the wrong way among others that light:** it's named by number, nothing is called broken, and turning it is the hint. (Task 3)
3. **"Clear" pressed by mistake,** in the top corner, where a thumb brushes it on a phone: Undo brings the whole design back. (Tasks 2 and 6)
4. **Trying the small pack because the card suggested it,** and falling short: the hint must not send them back to the bigger pack they came from. (Task 3)
5. **The phone's own Back button while the building page is open:** it goes back to the mat, not out of the game. (Task 8)

## How it goes for a learner

1. The room's card says four things work again, and that someone would like a light to read by. The book lies open on the armchair. As with the others, it can be opened at any time.
2. The mat is empty. The card gives the note's three wishes and one small goal: get **one LED** to light. That's the torch over again, and one LED can never pass, so nothing is given away.
3. The first four tray tiles on a phone are the two packs, the LED and the switch. A part in hand says which end goes down first: "Small pack: tap two posts next to each other, plus side first."
4. Once something lights, the bars fill. The card talks about one thing at a time, in this order: the switch, the light, the nights.
5. When all four pass, it plays its chord. The card says what's good about this design, offers one different thing to try, and has "Build it for real".

## Files

| File | Change |
|---|---|
| `src/mat/board.ts` | How much a pack holds; what a dead LED would have got |
| `src/gadgets/measure.ts` | New: how a design measures up |
| `src/gadgets/mats.ts` | New, for tests only: ready-made designs |
| `src/game/game.ts` | Gadgets with no fault, one pack, LED numbers, clearing |
| `src/gadgets/book.ts` | New: the book light as data |
| `src/save/record.ts` | Record version 4 |
| `src/gadgets/house.ts`, `src/scene/furniture.ts`, `roomView.ts` | It opens from the armchair; the light; the door |
| `src/ui/bars.ts`, `src/ui/arrange.ts` | New: the bars; where labels go on a mat the learner laid out |
| `src/ui/panel.ts`, `tags.ts`, `hands.ts`, `app.ts`, `schematic.ts`, `src/scene/models.ts`, `matView.ts`, `index.html`, `src/style.css` | Clear and Undo, words for the part in hand, two packs that look different, numbered LEDs |
| `src/gadgets/build.ts` | New: what to build for real, as data |
| `src/ui/guide.ts`, `src/ui/guide.css` | New: that page, on screen and on paper |

---

### Task 1: How a design measures up

**Files:** Modify `src/mat/board.ts`. Create `src/gadgets/measure.ts`, `src/gadgets/mats.ts`. Test: `src/gadgets/measure.test.ts`, `src/mat/board.test.ts`

**Interfaces:**
- Produces:

```ts
// board.ts: a pack gains
mah?: number // how much it holds, where that matters
/** The reading if no LED could die, with the dead ones whole again. */
export const unharmed: (board: Board) => Reading | null;
// blow() names a dead LED "Dead LED", or "Dead LED 2" for "LED 2". isBlown() knows both.

// measure.ts
export const LIGHT = 40, NIGHTS = 30, HOT = 30, NIGHT = 0.75; // mA, nights, mA, hours
export interface Measured {
  flows: boolean;                       // whether anything leaves the pack
  light: number; led: number; bulb: number; // mA. light is led plus a tenth of bulb. A bulb under 40 mA counts for nothing
  out: number; hours: number; nights: number; // both 0 while nothing flows
  hottest: number;                      // the most any one LED gets, in mA
  dead: number; would: number;          // how many LEDs have died, and the most a new one in their place would get
  leak: number; switches: number;       // mA leaving the pack with every switch off
}
export function measure(board: Board, reading: Reading | null): Measured; // the board must be settled already
export const now: (board: Board) => Measured;                             // settles it first
export const meets: (m: Measured) => boolean;                             // all four of the brief's demands
/** A whole number, or one decimal place where rounding would carry it over the line. */
export function shown(value: number, limit: number, kind?: 'least' | 'most'): string;
```

- [ ] **Step 1: Write the ready-made designs,** `src/gadgets/mats.ts`:

```ts
// Book lights to test with. Only tests use this.
let n = 0;
const lay = (part: object, a: PostId, b: PostId): Placed => ({ part: { id: `m${n++}`, ...part } as Part, a, b });
export const pack = (mah: number, a = post(1, 0), b = post(2, 0)) => lay({ name: mah === 1000 ? 'Small pack' : 'Bigger pack', kind: 'pack', volts: 4.5, mah }, a, b);
export const flick = (a: PostId, b: PostId, on = true) => lay({ name: 'Switch', kind: 'switch', on }, a, b);
export const wire = (a: PostId, b: PostId) => lay({ name: 'Wire', kind: 'wire' }, a, b);
export const ohms = (n: number, a: PostId, b: PostId) => lay({ name: `${n} ohm resistor`, kind: 'resistor', ohms: n }, a, b);
export const led = (a: PostId, b: PostId) => lay({ name: 'LED', kind: 'led' }, a, b);
export const bulb = (a: PostId, b: PostId) => lay({ name: 'Lamp bulb', kind: 'bulb', ohms: 60, volts: 6 }, a, b);
export const mat = (...placed: Placed[]): Board => ({ placed, fuse: 'ok' });
/** The pack on the left, the switch at the top, and a resistor and an LED down each column. */
export const rails = (mah: number, each: number[], on = true): Board => mat(
  pack(mah), wire(post(1, 0), post(0, 0)), flick(post(0, 0), post(0, 1), on), wire(post(2, 1), post(2, 0)),
  ...each.flatMap((o, i) => [...(i ? [wire(post(0, i), post(0, i + 1)), wire(post(2, i + 1), post(2, i))] : []), ohms(o, post(0, i + 1), post(1, i + 1)), led(post(1, i + 1), post(2, i + 1))]),
);
```

- [ ] **Step 2: Write the failing tests** in `measure.test.ts`, with `p = post`:

```ts
const near = (board: Board, light: number, nights: number, hottest: number) => { const m = now(board); expect(m.light).toBeCloseTo(light, 0); expect(m.nights).toBeCloseTo(nights, 0); expect(m.hottest).toBeCloseTo(hottest, 0); return m; };
/** One LED behind 47 ohms, with this many 1000 ohm resistors beside that. */
const warm = (many: number) => mat(...rails(2000, [47]).placed, ...Array.from({ length: many }, (_, i): Placed[] => [ohms(1000, p(0, i + 2), p(1, i + 2)), wire(p(0, i + 1), p(0, i + 2)), wire(p(1, i + 1), p(1, i + 2))]).flat());

test("the design's five simple designs pass, and last the hours it says", () => {
  for (const [leds, each, mah, hours, light, nights, hottest] of [[2, 68, 1000, 24, 40.9, 32.6, 20.4], [3, 100, 1000, 23, 43.5, 30.7, 14.5], [2, 47, 2000, 36, 55.9, 47.7, 27.9], [3, 47, 2000, 24, 83.6, 31.9, 27.9], [3, 68, 2000, 33, 61.2, 43.6, 20.4]] as const) {
    const m = near(rails(mah, Array(leds).fill(each)), light, nights, hottest); expect(Math.round(m.hours)).toBe(hours); expect(meets(m)).toBe(true);
  }
  for (const [leds, each] of [[2, 68], [3, 100]] as const) expect(meets(now(rails(2000, Array(leds).fill(each))))).toBe(true);
});
test('just short of each line fails for that reason alone, and just over it passes', () => {
  const dim = near(rails(1000, [68, 100, 1000, 1000]), 38.1, 35, 20.4), short = near(rails(1000, [100, 100, 100, 1000]), 45, 29.6, 14.5), cooked = now(warm(2));
  expect([dim, short].map(m => [m.light >= 40, m.nights >= 30, m.dead, meets(m)])).toEqual([[false, true, 0, false], [true, false, 0, false]]);
  expect(cooked).toMatchObject({ dead: 1, light: 0 }); expect(cooked.would).toBeCloseTo(30.14, 1); expect(meets(cooked)).toBe(false);
  near(warm(1), 29.1, 91.7, 29.1); expect(now(warm(1)).dead).toBe(0);
  expect([rails(1000, [68, 68]), rails(1000, [68, 68, 1000, 1000])].map(b => meets(now(b)))).toEqual([true, true]); // 40.9 mA, and 30.3 nights
});
test('the switch has to stop everything, however it is wired', () => {
  const good = rails(1000, [68, 68]).placed, without = good.filter(q => q.part.kind !== 'switch'), top = wire(p(0, 0), p(0, 1));
  const see = (...placed: Placed[]) => { const m = now(mat(...placed)); return [m.switches, Math.round(m.leak), meets(m)]; };
  expect(see(...good)).toEqual([1, 0, true]);
  expect(see(...without, top)).toEqual([0, 41, false]); // none
  expect(see(...good, top)).toEqual([1, 41, false]); // a wire round it
  expect(see(...without, top, flick(p(3, 3), p(3, 4)))).toEqual([1, 41, false]); // one that's joined to nothing
  expect(see(...without.filter(q => !(q.a === p(2, 1) && q.b === p(2, 0))), top, flick(p(2, 0), p(2, 1)))).toEqual([1, 0, true]); // on the battery's minus side
  expect(see(...rails(1000, [68]).placed, wire(p(1, 0), p(0, 3)), ohms(68, p(0, 3), p(0, 2)), wire(p(0, 2), p(1, 2)), led(p(1, 2), p(2, 2)), wire(p(2, 2), p(2, 1)))).toEqual([1, 20, false]); // it stops one LED of two
});
test('sharing: one tray resistor between them never does it, and two pairs do', () => {
  const together = (mah: number, each: number, many: number) => mat(pack(mah, 'p+', 'p-'), flick('p+', 's'), ohms(each, 's', 'm'), ...Array.from({ length: many }, () => led('m', 'p-')));
  for (const mah of [1000, 2000]) for (const each of [10, 47, 68, 100, 220, 1000]) for (let many = 2; many <= 9; many++) expect(meets(now(together(mah, each, many))), `${many} on ${each}, ${mah}`).toBe(false);
  expect(now(together(2000, 47, 2)).light).toBeCloseTo(30.7, 0); expect(now(together(2000, 10, 5)).nights).toBeCloseTo(20.2, 0);
  const pairs = mat(pack(1000, 'p+', 'p-'), flick('p+', 's'), ...['m', 'n'].flatMap(x => [ohms(68, 's', x), led(x, 'p-'), led(x, 'p-')]));
  near(pairs, 43.7, 30.5, 10.9); expect(meets(now(pairs))).toBe(true);
});
test('two LEDs in a row stay dark, and come to no harm', () => {
  const m = now(mat(pack(2000), flick(p(1, 0), p(1, 1)), ohms(10, p(1, 1), p(1, 2)), led(p(1, 2), p(1, 3)), led(p(1, 3), p(2, 3)), wire(p(2, 3), p(2, 0))));
  expect(m).toMatchObject({ flows: false, dead: 0 }); expect(m.light).toBeCloseTo(0, 3); // the simulator's own tiny leaks
});
test('the old bulb counts for a tenth, and only when it is properly lit', () => {
  const alone = now(mat(pack(2000), bulb(p(1, 0), p(1, 1)), wire(p(1, 1), p(2, 0)))); expect(alone.light).toBeCloseTo(7.5, 1); expect(alone.nights).toBeCloseTo(35.6, 0); expect(alone.led).toBe(0);
  const chain = (x: string) => Array.from({ length: 6 }, (_, i) => bulb(i ? `${x}${i}` : 's', i === 5 ? 'p-' : `${x}${i + 1}`));
  const cheat = now(mat(pack(2000, 'p+', 'p-'), flick('p+', 's'), ohms(47, 's', 'm'), led('m', 'p-'), ...chain('c'), ...chain('d')));
  expect(cheat.light).toBeCloseTo(28, 0); expect(meets(cheat)).toBe(false); // twelve bulbs, all too dim to see
});
test('nothing to judge is not a pass, or a number', () => {
  for (const b of [mat(), mat(led(p(0, 0), p(0, 1))), rails(1000, [68, 68], false), { ...rails(1000, [68, 68]), fuse: 'popped' as const }]) { const m = now(b); expect(m).toMatchObject({ flows: false, light: 0, nights: 0 }); expect(meets(m)).toBe(false); }
  expect(now(mat(pack(2000), ohms(10, p(1, 0), p(2, 0)))).nights).toBeCloseTo(6, 0); // nearly a short, but too little to pop the fuse
  const died = now(rails(2000, [10])); expect(died.dead).toBe(1); expect(died.would).toBeCloseTo(79.5, 0);
});
test('a number on the wrong side of a line never reads as if it were on the right one', () => {
  expect([39.4, 39.7, 39.97, 40, 40.9].map(x => shown(x, 40))).toEqual(['39', '39.7', '39.9', '40', '41']);
  expect([29.6, 30, 30.14, 30.6].map(x => shown(x, 30, 'most'))).toEqual(['30', '30', '30.2', '31']);
});
```

  In `board.test.ts`: an LED called "LED 2" that dies is called "Dead LED 2" and `isBlown`; the torch's own dead one, called "LED", still isn't.

- [ ] **Step 3: Run** the tests. Expected: the nine new tests FAIL.
- [ ] **Step 4: Implement.** "Flows" and "leaks" both mean at least `TRICKLE`, which is 3e-7 amps.
- [ ] **Step 5: Run** the tests and `node node_modules/typescript/bin/tsc --noEmit`. Expected: 9 more pass, no type errors.
- [ ] **Step 6: Commit** as "Measure how a book light does".

---

### Task 2: A gadget with no fault

**Files:** Modify `src/game/game.ts`. Test: `src/game/game.test.ts`

**Interfaces:**
- Consumes: Task 1
- Produces:

```ts
// Gadget: early becomes optional
early?: Step; // gadgets with a fault have one. Without one it's a design brief, and its card always follows the mat
// Choice gains
guide?: true; // opens the page for building it; the app handles it
export const ONE_PACK = 'One set of batteries at a time. Tap the pack on the mat to swap them.';
export const tooMany: (g: Game, part: Part) => boolean; // a second pack, on a design brief
```

**Rules, for a design brief only.** The other four gadgets don't change.

- The card is the first step that isn't done, or the last step. It can go back from "works", so "It isn't working properly now" never appears.
- Placing a second pack changes nothing, and says `ONE_PACK`. Swapping the pack works as always.
- An LED is called "LED 1", "LED 2" and so on as it goes on: the lowest number not in use. A new one swapped in keeps the old one's number.
- `again` empties the mat, keeps `did`, and keeps the old mat in `before`, so `undo` brings it back.
- `guide` changes nothing in the game, like `leave`.

- [ ] **Step 1: Write the failing tests** with a small brief made in the test: `{ ...lamp, early: undefined, start: [], notice: () => [], steps: [first, last] }`, where `first` is done while an LED carries more than 0.5 mA, and `last` never is. Its spares are two packs and an LED. Use `rails` from Task 1.
  - A second pack leaves `board` the same object, and `say` is `ONE_PACK`. A swap changes the pack.
  - Three LEDs are `['LED 1', 'LED 2', 'LED 3']`. Swapping the second keeps the names. Lifting the second and placing another gives `['LED 1', 'LED 3', 'LED 2']`, in the order they lie. One that dies is "Dead LED 1".
  - The step goes to `last` when it lights, and back to `first` when it's switched off.
  - `again` empties the mat and keeps `did`; `undo` then brings back the same `placed` and the step.
  - For the lamp, `again` still gives `start(lamp)`.
- [ ] **Step 2: Run** the tests. Expected: the five new tests FAIL.
- [ ] **Step 3: Implement.** `resume` and `stepOf` also use `early`.
- [ ] **Step 4: Run** the tests and the type check. Expected: 5 more pass, and every older test still passes untouched.
- [ ] **Step 5: Commit** as "Let a gadget be a design brief".

---

### Task 3: The book light

**Files:** Create `src/gadgets/book.ts`. Test: `src/gadgets/book.test.ts`

**Interfaces:**
- Consumes: Tasks 1 and 2; `once`, `spare`, `lower`, `aboutLeads`, `aboutTest`, `aboutCurrent` from `shared.ts`
- Produces: `export const book: Gadget` with id `book`, name "book light", two leads, `amps: true`, `readouts: []`, `flips: true`, `labels: {}`, `start: []`, no `early`. Also `export function sharing(board: Board): Placed[][]`, the groups of lit LEDs whose ends are joined at both sides by wires and closed switches alone.

**Spares,** in this order, so the first four can be seen on a phone: "Small pack", "Bigger pack", "LED", "Switch", "Wire", "10 ohm resistor", then 47, 68, 100, 220, 1000, "Lamp bulb".

**Note:** "I read for 45 minutes every night. I'd love a light that lasts a month on one set of batteries."

**Definitions.** `lit` is `meets(now(board))`. `fixed` is that, or the same with every switch on. `notice` gives, only while it's `lit`: "passed"; "passed:small" or "passed:big"; "passed:small:3" with the number of LEDs lit; and "passed:long" from 60 nights. `warmth` is 0.4 times the light's share of 40 mA, up to 0.4. A lit LED is one with 0.5 mA or more.

**Steps.** Each one is also done once "passed" is known and the design is still `fixed`, so switching off to test it doesn't lose the card.

| Step | Done when |
|---|---|
| `light` | An LED is lit, no LED is dead, and the fuse is whole |
| `switch` | There's a switch, and nothing leaks |
| `bright` | 40 mA or more |
| `last` | 30 nights or more |
| `works` | never |

**The cards.** In each step, the first row that applies wins. Numbers come from `measure` on the mat as it is, through `shown`. "The wire from row 1, column 2 to row 3, column 2" is how a wire is named, since they all look alike. Rows count down from the top.

| When | Title and body | Nudge, then answer |
|---|---|---|
| `light`: fuse popped, and lifting one part stops that. Newest first | **The fuse has popped.** The push can get straight round the battery through *the wire from…*, with nothing to slow it down. Lift that off, then press the fuse. | "Follow the push from plus to minus. Where does nothing hold it back?" / "Lift off *it*. Then tap Press the fuse." |
| Fuse popped, no one part to blame | There's more than one way straight round the battery, with nothing to slow the push down. Take them away, then press the fuse. | The same / "Lift off the wires that join one side of the battery to the other. Then tap Press the fuse." |
| Fuse popped, the cause gone | Nothing can work until you press it. | "Nothing can light until the fuse is pressed." / "Tap Press the fuse." |
| A dead LED, and a new one there would die too | **An LED has died** ("2 LEDs have died"). A new one there would get **79 mA**, and an LED can take 30 at most. Something has to hold back more of the current. | "Which part holds current back, and what do its numbers mean?" / "Lift off the dead LED 1. Then fit a new LED with a 100 ohm resistor of its own, one after the other." |
| A dead LED, and a new one would be fine | What let too much through has gone, but LED 1 is still dead. Swap it for a new one from the tray. | "The tray never runs out." / "Tap LED, then tap the dead LED 1." |
| Nothing on the mat | **An empty mat.** The note asks for enough light to read by, every night for a month, on one set of batteries. The bars along the top keep count. Start small: get **one LED** to light. | "Think of the torch: battery, switch, resistor, LED, and home again." / "Make one loop. Small pack, switch, 100 ohm resistor and LED, one after the other, with wires to join them up. Plus sides first." |
| No battery, or no LED | **Get one LED to light.** It takes a battery, a switch, a resistor and an LED, one after the other, and back to the battery. (First, if the bulb is lit and there's no LED: "That's the old bulb glowing, and it mostly makes heat. Try an LED.") | As the empty mat |
| A switch is off | **Switch it on and see.** The bars can't tell you anything until current flows. | "It's the red rocker." / "Tap Switch: off." |
| Turning one LED round would light it | **LED 1 is facing the wrong way.** An LED only lets current through one way, from its plus side. LED 1 and the battery face opposite ways, so nothing gets through. No harm done. | "Which way does the current go round?" / "Tap LED 1, then Turn round." |
| LEDs in a row | **Two LEDs in a row.** LED 1 and LED 2 come one after the other. Each one needs about 3 V before it lets current through, and the battery only has 4.5 V to give. | "The fairy lights had two strings. How were they joined?" / "Lift off LED 2 and put a wire in its place. Then give it a loop of its own, with its own resistor." |
| A wire would take the loop one part further | **There's a gap.** The loop isn't closed yet. Start at the battery's plus side and follow the parts round. Somewhere, two ends don't meet. | "Touch each part in turn, from plus round to minus." / "Tap Wire. Then tap the post at row 1, column 3, and the post at row 2, column 4." |
| Anything else | **Nothing lights yet.** It takes one loop: battery, switch, resistor, LED, and back to the battery, with nothing going straight across any of them. | "Follow the push round from the battery's plus side." / "Clear the mat and start small.", then the empty mat's answer |
| `switch`: none on the mat | **It lights. Can you turn it off?** It needs a switch, somewhere that all the current passes through. | "Where does all the current go, before it splits up?" / "Lift off *the wire from…*, and put a switch in its place.", or, for a long wire, "Lift off *it*. Put a switch from *here* to *there*, and a wire from there to *the far end*." |
| Current gets past it | **The switch can't stop it.** With the switch off, **41 mA** ("a trickle" under 1) still leaves the battery, by way of *the wire from…*. Everything has to go through the switch. | "Where can current get from plus to minus without the switch?" / "Lift off *it*.", or as the row above |
| `bright`: turning an LED round would add light | **LED 2 is facing the wrong way.** The LEDs get **20 mA** between them, and a page needs 40. LED 2 is dark, because an LED only lets current through one way. No harm done. | As above |
| Dark LEDs in a row | As above | "How are the ones that light joined to the battery?" / as above |
| Anything else | **Not enough to read by yet.** The LEDs get **35 mA** between them, and a page needs 40. (With the bulb lit: "The bulb takes 75 mA, but only a tenth of that counts, because it mostly makes heat.") | "What happened to the current when the fairy lights got a third string?" / "Put a 100 ohm resistor and another LED one after the other on some empty posts. Then join them to the loop: resistor end to the switch, LED end to the battery's minus side." With no room: "There's no room for another LED like this. Clear the mat, and build it again with the parts closer together." |
| `last`: every row | **It would run out too soon.** This pack holds **1000 mAh**: 1000 mA for one hour, or 1 mA for 1000 hours. This light takes **61 mA**, so it lasts 16 hours. At 45 minutes a night, that's **22** nights. | See below |
| `works` | See "After it passes" | "Try it and compare." / "Change anything you like. It's already counted, and nothing here can undo that." |

**Answers at `last`,** first that applies:

1. A bulb or resistor whose removal saves over 5 mA and costs the LEDs nothing: add to the body "And 75 mA of it goes through *the lamp bulb from…*, which makes little light" ("makes none" for a resistor). "Does all of the current go through an LED?" / "Lift off *it*."
2. The small pack, and it has never passed on the bigger one: "Less current, or more in the battery." / "Tap Bigger pack, then tap the pack on the mat."
3. The small pack otherwise: "The small pack can give between 40 and 44 mA for a month. How do you get close to that?" / "Two LEDs will do it, each with a 68 ohm resistor of its own. Take any others off."
4. The bigger pack: "This is the bigger pack already. What else could you change?" / the first single change that passes: a resistor swapped for the next size up, then an LED lifted off. If none passes, the one that saves most without dropping below 40 mA. If there's none of those, "Clear the mat, and build it again with a 100 ohm resistor for each LED."

**After it passes.** The title is "Good night, and good light". Say one good thing, then the note about sharing if it applies, then one thing to try. Work from the mat as it is if that passes, or with every switch on if not.

| Good thing, first that's true | |
|---|---|
| On the small pack | It lasts 32 nights on the small pack, which is the hard way: only 40 to 44 mA will do it. |
| 45 nights or more | One set of batteries lasts **65** nights, well over a month. |
| 60 mA or more | It's bright: **84 mA** of light, when the page needs 40. |
| No LED over 20 mA | No LED gets more than 14 mA, so nothing is working hard. |
| Otherwise | It gives **56 mA** of light and lasts 44 nights. |

Nights are rounded down. The note: "LED 1 and LED 2 share what holds their current back. That works here, but real LEDs never match exactly, so one would hog the current."

| To try, the first that this design isn't already and that hasn't been done | |
|---|---|
| Some LEDs share | Try giving each LED a resistor of its own. |
| The bulb is lit | Try it without the old bulb. |
| Never passed on the small pack | Could it last the month on the small pack? |
| Never with three LEDs there | Can you do it with three LEDs on the small pack? |
| Never with two | Can you do it with just two LEDs on the small pack? |
| Never 60 nights | Can you make one set last two months? |
| All done | You've met this note several ways now. There was never just one right answer. |

Every one of these has been checked to be possible. Choices: "Build it for real" (`guide`), "Back to the room" (`leave`).

**Remarks:** only `aboutLeads`, `aboutTest` and `aboutCurrent`. The bars and the card say the rest.

**Rules that matter more than the wording:**

- Nothing is suggested until it has been tried on an imagined mat. A suggested wire that would pop the fuse or kill an LED isn't suggested. In the trial, that one slip sent people in circles.
- To find the next wire: go on from the parts already joined to the battery's plus side, to a loose switch, then a loose resistor or bulb if nothing on the way holds current back, then the LED, then home. Prefer posts that have only one part on them. Treat an LED that's in backwards as if it weren't; its own card comes next.
- "In a row" means this: with wires in place of all the other dark LEDs, this one lights, and with one of them left in, it doesn't.
- Every card is remembered with `once`.
- **Speed.** No card may try more than 60 circuits, on any mat. In the trial, on 2,000 changes to 341 mats of up to 34 parts, the most was 41 circuits, and the slowest card took 8.6 ms here. The train's slowest took 45. Changing the mat took 3.7 ms at most. The limit is in circuits because a phone's speed is still unknown.

- [ ] **Step 1: Write the failing tests.** `p`, `run`, `title`, `body` as in `train.test.ts`; `hint(g)` reads the second hint; `press(g)` presses the switch; `swap(g, name, id)` swaps the part with this name for a spare.

```ts
/** Builds this a part at a time, as a learner would. */
const build = (b: Board, from = start(book)): Game => b.placed.reduce((g, { part, a, b }) => play(g, { type: 'place', part, a, b }), from);
const clear: Action = { type: 'again' };

test('from an empty mat, a first light and then a design that passes', () => {
  expect(title(start(book))).toBe('An empty mat'); expect(body(start(book))).toContain('get **one LED** to light');
  const one = build(rails(1000, [100], false)); expect(title(one)).toBe('Switch it on and see');
  expect(title(press(one))).toBe('Not enough to read by yet'); expect(body(press(one))).toContain('**15 mA**');
  const g = press(build(rails(1000, [100, 100, 100], false))); expect(g.event).toBe('lit'); expect(g.stepId).toBe('works');
  expect(body(g)).toContain('30 nights on the small pack'); expect(body(g)).toContain('just two LEDs'); expect(stepOf(g).choices!.map(c => c.label)).toEqual(['Build it for real', 'Back to the room']);
});
test('parts laid out with no wires yet: each hint joins the next two', () => {
  const g = build(mat(pack(1000), flick(p(0, 1), p(0, 2)), ohms(68, p(1, 3), p(1, 4)), led(p(3, 3), p(3, 2)))); expect(title(g)).toBe("There's a gap");
  expect(hint(g)).toContain('row 2, column 1, and the post at row 1, column 2');
  const next = play(g, { type: 'place', part: spare('wire'), a: p(1, 0), b: p(0, 1) }); expect(hint(next)).toContain('row 1, column 3, and the post at row 2, column 4');
});
test('too little light, too few nights, too much for an LED: each says so with the numbers on the mat', () => {
  expect(body(build(rails(1000, [68, 100])))).toContain('**35 mA**');
  const short = build(rails(1000, [68, 68, 68])); expect(title(short)).toBe('It would run out too soon'); expect(body(short)).toContain('**1000 mAh**'); expect(body(short)).toContain('**61 mA**'); expect(body(short)).toContain("that's **22** nights"); expect(hint(short)).toContain('Tap Bigger pack');
  const died = build(rails(2000, [10])); expect(title(died)).toBe('An LED has died'); expect(body(died)).toContain('**79 mA**'); expect(died.say).toContain('It can take 30 mA');
  expect(body(build(rails(1000, [100, 100, 100, 1000])))).toContain("that's **29.6** nights");
});
test('two in a row, and one facing the wrong way, are named', () => {
  const row = build(mat(pack(2000), flick(p(1, 0), p(1, 1)), ohms(47, p(1, 1), p(1, 2)), led(p(1, 2), p(1, 3)), led(p(1, 3), p(2, 3)), wire(p(2, 3), p(2, 0))));
  expect(title(row)).toBe('Two LEDs in a row'); expect(body(row)).toContain('LED 1 and LED 2 come one after the other');
  const g = build(rails(1000, [68, 68])), back = play(g, { type: 'turn', id: of(g, 'LED 2') }); expect(title(back)).toBe('LED 2 is facing the wrong way'); expect(body(back)).toContain('No harm done');
});
test('a switch that is missing, or that current gets round', () => {
  const { placed } = rails(1000, [68, 68]), top = wire(p(0, 0), p(0, 1));
  expect(title(build(mat(...placed.filter(q => q.part.kind !== 'switch'), top)))).toBe('It lights. Can you turn it off?');
  const round = build(mat(...placed, top)); expect(title(round)).toBe("The switch can't stop it"); expect(body(round)).toContain('**41 mA** still leaves the battery'); expect(hint(round)).toBe('Lift off the wire from row 1, column 1 to row 1, column 2.');
});
test('only the bulb is lit: it is not called enough, or broken', () => {
  const g = build(mat(pack(2000), flick(p(1, 0), p(1, 1)), bulb(p(1, 1), p(2, 1)), wire(p(2, 1), p(2, 0)))); expect(body(g)).toContain('mostly makes heat'); expect(g.event).not.toBe('lit');
});
test('sharing passes, with a note, and the note is what to try next', () => {
  const g = build(mat(pack(1000), wire(p(1, 0), p(0, 0)), flick(p(0, 0), p(0, 1)), wire(p(0, 1), p(0, 3)), wire(p(2, 1), p(2, 0)), wire(p(2, 2), p(2, 3)),
    ...[1, 3].flatMap(c => [ohms(68, p(0, c), p(1, c)), led(p(1, c), p(2, c)), wire(p(1, c), p(1, c + 1)), wire(p(2, c), p(2, c + 1)), led(p(1, c + 1), p(2, c + 1))])));
  expect(g.stepId).toBe('works'); expect(body(g)).toContain('one would hog the current'); expect(body(g)).toContain('a resistor of its own');
});
test('the different thing to try is never what is on the mat, or something already done', () => {
  let g = build(rails(2000, [47, 47, 47])); expect(body(g)).toContain('Could it last the month on the small pack?');
  g = build(rails(1000, [68, 68]), run(g, clear)); expect(body(g)).toContain('three LEDs on the small pack');
  g = build(rails(1000, [100, 100, 100]), run(g, clear)); expect(body(g)).not.toMatch(/small pack\?/); expect(body(g)).toContain('two months');
  g = build(rails(2000, [68, 68]), run(g, clear)); expect(body(g)).toContain('never just one right answer');
});
test('once it has passed, switching off keeps the card, and spoiling it brings the brief back', () => {
  const g = build(rails(2000, [68, 68, 68])); expect(press(g).stepId).toBe('works'); expect(body(press(g))).toBe(body(g));
  const small = swap(g, 'Bigger pack', 'small'); expect(title(small)).toBe('It would run out too soon'); expect(hint(small)).toContain('Two LEDs will do it'); // not back to the pack they came from
});
test('a bright setting and a dim one: two switches are judged as they stand', () => {
  const g = build(mat(...rails(2000, [47, 47, 47]).placed, flick(p(0, 3), p(0, 4), false), ohms(47, p(0, 4), p(1, 4)), led(p(1, 4), p(2, 4)), wire(p(2, 4), p(2, 3)))); expect(g.stepId).toBe('works');
  const second = g.board.placed.find(q => q.a === p(0, 3) && q.part.kind === 'switch')!.part.id; expect(title(play(g, { type: 'press', id: second }))).toBe('It would run out too soon');
});
test('a short that pops the fuse is named by where it runs', () => {
  const g = build(mat(...rails(1000, [68, 68]).placed, wire(p(0, 1), p(2, 1)))); expect(title(g)).toBe('The fuse has popped'); expect(body(g)).toContain('the wire from row 1, column 2 to row 3, column 2');
});
```

- [ ] **Step 2: Write the random walk,** shaped like the train's and kept under 10 seconds. Start from an empty mat and from the five simple designs. Place, lift, turn and swap every spare, wires most often, and press switches and the fuse. In every state, against readings worked out afresh:
  - "is facing the wrong way": it gets under 0.5 mA, and over it once turned. "In a row": at least two whole LEDs are dark.
  - "There's a gap" and "Nothing lights yet": no LED is lit, and none is dead.
  - "The LEDs get": that number, to 0.5, and under 40. "Nights": that number, to 0.5, and under 30.
  - "Still leaves the battery": it does. "Would get": that number, to 1, and over 30. "Has gone, but": a new LED there lives.
  - "Tap Switch: off": a switch is off. "Tap Bigger pack": the small one is on the mat.
  - The `works` card: it passes as it is, or with every switch on. "Share": `sharing` finds some. "Well over a month": 45 nights. "On the small pack, which is the hard way": it is on it.
  - No "NaN", "undefined", "null", "Infinity" or "-0". Never "It isn't working properly now". Every step is reached.
- [ ] **Step 3: Write the hint test,** shaped like the train's "doing what the hints say never goes in circles". Start from every single change to the five simple designs, and from 300 random mats. Do what the second hint says until it reaches `works`. Fail if a mat comes round twice, if the hint can't be done, or after 25 steps. Clearing the mat counts as following, but from one change away it may happen in no more than 1 in 100.
- [ ] **Step 4: Write the crowded test.** Count calls to `solve` with `vi.mock('../sim/solve', …)` wrapping the real one. On 100 mats of 30 parts or more, reading a card's title, body and both hints takes no more than 60.
- [ ] **Step 5: Run** the tests. Expected: FAIL, cannot find `./book`.
- [ ] **Step 6: Implement.**
- [ ] **Step 7: Run** the tests and the type check. Expected: 14 more pass.
- [ ] **Step 8: Commit** as "Add the book light".

---

### Task 4: Saving the design safely

**Files:** Modify `src/save/record.ts`. Test: `src/save/record.test.ts`, `src/save/store.test.ts`, `src/ui/app.test.ts`

**Interfaces:**
- Produces: `Save` with `version: 4`. `parse` reads versions 1 to 4, always returns 4, and returns `'newer'` for anything above.

**Why the number goes up:** the stage 4 game reads a pack as volts and nothing else. An old tab would quietly throw away how much each pack holds, then save the rest, and the bars could no longer count nights. With version 4 it sees "newer", says so, and leaves the record alone. The design itself is just the mat, so it needs nothing more, and the newer copy already wins.

- [ ] **Step 1: Write the failing tests.** A book light comes back exactly, `mah` included, and still counts as made. A version 3 record keeps all four gadgets and becomes version 4. A pack with `mah` of 0, -5 or "lots" drops only that gadget, and one with none is kept, as the other gadgets' packs have none. Add `book` to the test that does random things to every mat, where `gadget.start` may be empty.
- [ ] **Step 2: Run** the tests. Expected: the three new tests FAIL.
- [ ] **Step 3: Implement.** Six older tests write version 3 or treat 4 as newer: three in `record.test.ts`, one in `store.test.ts`, two in `app.test.ts`.
- [ ] **Step 4: Run** the tests and the type check. Expected: 3 more pass.
- [ ] **Step 5: Commit** as "Save the book light".

---

### Task 5: The book on the armchair

**Files:** Modify `src/gadgets/house.ts`, `src/scene/furniture.ts`, `src/scene/roomView.ts`, `src/ui/tags.ts`, `src/ui/app.ts`. Test: `src/gadgets/house.test.ts`, `src/ui/app.test.ts`

**Interfaces:**
- Produces: `ThingId` gains `'book'`, last in `THINGS`, with `brief: true`. `RoomState` gains `made?: true` once the book light has passed. The door opens when `next` is null, which already means everything is done; start `roomView`'s own state with `next: 'lamp'`, or the door would begin open.

**What the room says.** It never worked before, so it doesn't work "again".

| Done | Title and body | Button |
|---|---|---|
| The four, not the book light | "Four things work again." "One thing left, and it isn't broken. Someone would like a light to read by." | Open the book light |
| Only the book light | "The book light works." "Next, the reading lamp." | Open the reading lamp |
| The book light and some others | Count only the mended ones: "Two things work again." | As now |
| All five | "The living room is finished." "Everything works, and the hallway door has opened a crack. That's as far as the house goes for now." | none |

Its spoken label says "not made yet" where the others say "broken", then "made and on" or "made and off", and "best to make next".

- [ ] **Step 1: Write the failing tests** for each row of that table; for `suggested`, which gives the book light after the train and then null; for its note, with "This one's easier after the reading lamp."; and in `app.test.ts`, for making it, seeing `room.on` contain `book`, and turning it off and on. Replace the older test that says the book light is still being made, and the one that expects nothing to follow the train.
- [ ] **Step 2: Run** the tests. Expected: the new tests FAIL.
- [ ] **Step 3: The book.** Open, on the seat of the armchair in front of the cushion. In the trial, 0.74 wide at (0.24, 1.12, 0.34) from the chair's own middle, turned by -0.35, with its label 0.62 above it, touched no other label at any of the three sizes.
- [ ] **Step 4: The light.** Once `made`, a small lamp on a bent stalk is clipped to the top of the book, and stays there when it's off. While it's on, its glass glows and the pages light up, clear to see with everything else dark. Use one light that casts no shadow, and measure a frame before and after: it must stay within 30 frames a second's budget on a phone, and it was 2.7 ms here after stage 4.
- [ ] **Step 5: The door.** Its leaf turns about its left edge into the room by about 0.3 radians, over a second, with warm light in the gap. With reduced motion it's simply open.
- [ ] **Step 6: Check in the browser** at 1280 by 800, 360 by 740 and 812 by 375: the book light alone in the dark, everything on, and the door.
- [ ] **Step 7: Run** the tests and `node node_modules/vite/bin/vite.js build`. Expected: about 6 more pass, build succeeds.
- [ ] **Step 8: Commit** as "Put a book on the armchair".

---

### Task 6: The bars, and a mat you lay out yourself

**Files:** Create `src/ui/bars.ts`, `src/ui/arrange.ts`. Modify `index.html`, `src/style.css`, `src/ui/panel.ts`, `tags.ts`, `hands.ts`, `app.ts`, `schematic.ts`, `src/scene/models.ts`, `matView.ts`. Test: `src/ui/bars.test.ts`, `src/ui/arrange.test.ts`, `src/ui/hands.test.ts`, `src/ui/schematic.test.ts`, `src/ui/app.test.ts`

**Interfaces:**
- Produces:

```ts
// bars.ts
export interface Bar { id: 'light' | 'nights' | 'cool' | 'switch'; is: 'pass' | 'fail' | 'waiting'; fill: number; says: string; full: string } // fill: 0 to 1, with the line at 0.5. says: what's on it. full: the whole sentence
export function barsFor(g: Game): Bar[];
// arrange.ts
export interface Box { x: number; y: number; w: number; h: number } // x and y are its middle
/** For each label, which of its spots to use: the first that's clear of those before it, or else the one that covers least. */
export function arrange(labels: Box[][], taken?: Box[]): number[];
```

**How the bars look.** Four tiles where the lamp has its numbers, and the same height, so the mat loses no more room than the lamp's does. "Light on the page", "Nights it lasts" and "Nothing cooking" each have a track with a line in the middle, where the brief's number is. The first two pass to the right of it, and the third to the left. The fourth, "Switch", has no track. A tick or a cross comes before the number, and a failing fill is striped, so colour is never the only sign. On a phone the names are "Light", "Nights", "Hottest" and "Switch", without units. At 1280 the top row has to stay one row; the trial's was 80 pixels too wide.

**What they say.** `measure` on the mat as it is now, through `shown`.

| On the mat | Light | Nights | Nothing cooking | Switch |
|---|---|---|---|---|
| Nothing, or no battery | waiting "–" | waiting "–" | waiting "–" | "none yet", or "–" with one there |
| Fuse popped, or it can't be worked out | waiting "–" | waiting "–" | waiting "–" | as it is |
| Nothing flows, and a switch is off | waiting "off" | waiting "off" | waiting "off" | pass "turns it off", or waiting "–" |
| Nothing flows, and none is off | waiting "–" | waiting "–" | waiting "–" | as it is |
| It lights | "20" fail | "65" pass | "20" pass | "turns it off", or fail "41 mA gets past" |
| Lit only by the bulb | "7" fail | "36" pass | waiting "no LED lit" | as it is |
| Current flows, nothing lights | "0" fail | "6" fail | waiting "no LED lit" | as it is |
| An LED is dead, whatever else | as it is | as it is | fail "1 dead" | as it is |

The switch passes only when something flows with every switch on and nothing with every switch off. When nothing flows either way, the loop isn't finished, so there's nothing yet for it to turn off, and it waits.

**To a screen reader** each tile is a button whose name is its whole sentence: "Light on the page: 20 milliamps. It needs 40." "Nights it lasts: nothing to count while it's switched off. It needs 30." "Nothing cooking: the hottest LED gets 20 milliamps, and 30 is the most." Pressing one, by any means, puts that sentence in the message box, so a phone can show what its short labels leave out. After each change, an unseen `role="status"` line says only the sentences that changed.

**Clear and Undo.** The "Reset" button reads "Clear" on a design brief. While the mat is empty and `before` held more than one part, "Undo" shows on the card where "Press the fuse" goes, and it sends `undo`.

**In hand.** The banner says "Small pack: tap two posts next to each other, plus side first". A wire says "tap any two posts". Only packs, LEDs and gauges say "plus side first". "Or tap a part to swap" is added only when something on the mat is of the same kind. A second pack says `ONE_PACK` at the first tap and stays in hand, ready to swap.

**Labels.** Today's rules expect a layout we chose. In the trial they put labels on top of each other on this mat, even at 1280. For a design brief only:

- Shorter words. "68 ohm", "LED 1", "Bigger pack" on wide screens, and "68", "1", "Bigger" on small ones. "Switch: on" stays whole, because the hints say it.
- Each label has a few places it can go, and `arrange` picks. An upright part: right, left, on it. A pack tries on it first. A part lying flat: below, above, on it. Upright ones choose first, since they have fewer places to go. The box is the whole label, with the switch's "Move" button, and the leads' "+" and "−" are `taken`.
- Choose again when the mat changes or the zoom does, not on every frame.
- With this, no label touched another at any of the three sizes, for four LEDs down the columns and for three lying flat.

- [ ] **Step 1: Write the failing tests.**
  - `bars.test.ts`: every row of the table above, with designs from `mats.ts`, and a switch on a loop that isn't finished; `fill` is 0.5 at exactly the line and never over 1; 39.7 mA reads "39.7" and fails.
  - `arrange.test.ts`: two labels wanting the same place get different ones; with nowhere clear, the one that covers least; `taken` is respected.
  - `hands.test.ts`: a second pack keeps the pack in hand and sends nothing.
  - `schematic.test.ts`: an LED called "LED 2" has a 2 beside its symbol, and the torch's has none. `schematic(board, reading, id = 'schematic')` takes a third argument for its two ids, which Task 8 needs.
  - `app.test.ts`: the bars show on the book light and nowhere else. Pressing one puts its sentence in the message. "Clear" empties the mat and leaves "Undo" on the card, and pressing it brings every part back; for the lamp the button still says "Reset". The banner's words for an empty mat, a wire, and a second LED.
- [ ] **Step 2: Run** the tests. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.** The small pack is a smaller model and tray icon than the bigger one, with the same three cells. `mah` joins the key that rebuilds a model. The pop-up buttons under a label must still be kept inside the window.
- [ ] **Step 4: Check in the browser** at all three sizes: an empty mat, one LED, four LEDs, a mat of 30 parts, each bar's four looks, and zoomed in. Then run the hit test in the shared notes folder, `stage-4-touch-tools/hits.mjs`, with the book light added to its list. Expected: every label and post gets its own taps.
- [ ] **Step 5: Run** the tests and the build. Expected: about 16 more pass.
- [ ] **Step 6: Commit** as "Show how a design measures up".

---

### Task 7: What to build for real

**Files:** Create `src/gadgets/build.ts`. Test: `src/gadgets/build.test.ts`

**Interfaces:**
- Consumes: `measure`, `now`, `meets`, `stripes`
- Produces:

```ts
export type Why = 'shared' | '47' | 'bulb' | 'several' | 'switch';
export interface Build { mah: number; ohms: number[]; same: boolean; why: Why[]; m: Measured; board: Board } // ohms: one for each LED. m: this page's own light. board: what the page draws, switched off
export function toBuild(board: Board): Build;             // for a design that passes
export interface Page { title: string; intro: string; differs: string; buy: [count: number, what: string][]; before: string[]; steps: string[]; dark: string[]; dim: string[] }
export function pageFor(b: Build): Page;
export type Hole = string;                                // "c10", or "+9" and "-9" in the long columns
export const BREADBOARD = { switch: ['e3', 'e4', 'e5'], red: 'c4', black: '-7', on: ['a5', '+5'], resistor: ['+9', 'a10'], led: ['c10', 'c11'], home: ['a11', '-11'] } as const;
export const strip: (h: Hole) => string;                  // holes joined inside the board share one: a to e of a row, f to j of a row, and each long column
```

**What each kind of design gets.** The page always describes one simple thing: loops side by side, each with one LED and one resistor, behind one switch. That's what the picture shows, so it has to be what the list, the drawing and the steps say too. When the mat isn't that, the page builds its nearest relative and says so at the top.

| On the mat | The page builds | Its box says |
|---|---|---|
| Each lit LED has one resistor of its own, 68 ohms or more, behind one switch | Exactly that, with their own drawing. Parts no current goes through are left off | No box |
| The same, with 47 ohms somewhere | The same with 68 in place of 47, if that still passes. If not, see below | Your mat has 47 ohms, and this page has 68. Brand-new batteries push a little harder than 4.5 V, and then 47 ohms can let more than 30 mA through. |
| LEDs that share | See below | On your mat, some LEDs share what holds their current back. Real LEDs never match exactly, so one would take more than its share. Here each LED has a resistor of its own. |
| The bulb is in use | See below | The old bulb is left out. It turns most of its current into heat. |
| More than one resistor to an LED, or any other shape | See below | On your mat, the LEDs and resistors are joined in a way that's hard to build. This page has one resistor for each LED. |
| More than one switch, or one that doesn't carry everything | See below | One switch is enough. |

**Below:** the same pack, with the nearest number of LEDs, then the nearest current, from this list: small pack, two with 68 or three with 100; bigger pack, two with 68, three with 68 or 100, four with 68 or 100. All seven pass. In the trial, 807 passing designs of every kind each got a page that passes too, and none with less than 68 ohms.

**What the page says.** `intro`: "3 white LEDs, each with a 68 ohm resistor, on three AA batteries. By the game's sums it gives **61 mA** of light and lasts **43 nights** of 45 minutes. Real ones will differ a little. Building it is up to you: the game doesn't need it." Light and nights are rounded down, and come from this page's design, not the mat's. `differs` starts "This isn't quite what's on your mat."

- `buy`: a holder for three AAA or AA batteries, with stiff wire ends that push into a breadboard; 3 ordinary alkaline batteries, all new and all the same kind; the LEDs, with how much current they must take; each value of resistor, with its count and stripes in words, "quarter watt"; 1 small slide switch with three pins that fits a breadboard; 1 breadboard; one more jumper wire than there are LEDs. (Built with more detail than this, after someone followed the page with nothing else to go on. The table below is what the page really says.)
- `before`, `steps`, `dark` and `dim`: the sentences in the table below, in that order. Holes in the steps come from `BREADBOARD`, never typed twice.

**For a teacher to check.** Every factual or safety claim on the page. "Design" means it's in the approved design.

| Claim | Where it comes from |
|---|---|
| Use ordinary AA or AAA batteries | Design |
| All new and all the same kind | [Energizer's alkaline handbook](https://data.energizer.com/pdfs/alkaline_appman.pdf): mixing can cause leaks |
| **Check your LEDs' rating.** They vary | Design |
| If yours say 20 mA, or you can't find out, use 100 ohms or more for each one. It will be a little dimmer | [One white LED's data sheet](https://mm.digikey.com/Volume0/opasdata/d220001/medias/docus/6283/LED5WHI.pdf): 20 mA at most. 100 ohms gives 14.5 mA, or 17.3 from new batteries, by the game's sums |
| New batteries push a little harder than 4.5 V, and then 47 ohms can let more than 30 mA through | The handbook's worked example uses 1.6 V for a cell, so 4.8 V, and 33 mA by the game's sums |
| Buy LEDs that can take 30 mA or more when any resistor is under 100 ohms, and 20 mA or more otherwise | New batteries push 24 mA through 68 ohms and 17 through 100, by the game's sums |
| Take the batteries out before you change anything | Not in the design. Ordinary good practice |
| Never let the battery holder's two wires touch each other | The handbook: a short circuit can make a battery very hot |
| If anything gets hot, take the batteries out straight away | Design |
| Don't use a 9 V battery. It pushes far too hard for these resistors | 78 mA through 68 ohms, by the game's sums |
| Keep batteries away from small children | The handbook |
| 47, 68, 100, 220 and 1000 ohm stripes | `stripes.ts`. [Some resistors have five](https://en.wikipedia.org/wiki/Electronic_color_code), so the page adds "Some have five stripes, so go by the packet" |
| Quarter watt is enough | The most any of these takes is 0.04 W |
| A half-size breadboard has at least 30 rows, and a full-size one 63. The switch's pins are 2.54 mm apart | Usual sizes. No source found yet |
| Five holes in a row are joined, and the two sides aren't. Every row works the same way | [Adafruit](https://learn.adafruit.com/breadboards-for-beginners) and others, from search results. Look at it again |
| On some long breadboards the + and − columns stop half way along | [SparkFun](https://learn.sparkfun.com/tutorials/how-to-use-a-breadboard), from search results. Look at it again |
| The longer leg is plus, and the flat side is minus | [Makeability Lab](https://makeabilitylab.github.io/physcomp/electronics/leds.html), and the data sheet's drawing |
| A resistor goes either way round, on either side of its LED | How the simulator treats them |
| Backwards, an LED stays dark, but no harm is done | [Adafruit](https://learn.adafruit.com/all-about-leds), and the data sheet: up to 5 V backwards, and this pack gives 4.8 at most |
| The switch's middle pin and one end are joined one way, and not the other | How a slide switch with three pins works. No source found yet |
| Rechargeable batteries push less, so the light is much dimmer | [Energizer](https://data.energizer.com/wp-content/uploads/2020/11/nimhhandbook_ver2-2.pdf): 1.25 V, not 1.5. That's about 11 mA, not 20, through 68 ohms |
| An LED with more ohms is meant to be dimmer than the others | The simulator |
| It gets dimmer as the batteries empty | [Energizer's AA data sheet](https://data.energizer.com/pdfs/E91NA0426.pdf): the push falls all the way down |
| The nights | The game's sums use all 1000 or 2000 mAh. Energizer's sheets give about [1200 for AAA](https://data.energizer.com/pdfs/EN92EU0126.pdf) and 2900 for AA at 25 mA, but down to 0.8 V a battery. A white LED goes dark at about 0.97. **Ask the teacher whether "a month" is fair to promise** |

**The steps.** 1 "Push the switch into holes e3, e4 and e5. Leave the batteries out." 2 "Put the holder's red wire in c4. Join a5 to the + column with a red wire." 3 "Put the holder's black wire in the − column." 4 "Put one end of a 68 ohm resistor in the + column, and the other in a10. Either way round." 5 "Put the LED's longer leg in c10, and its shorter leg in c11." 6 "Join a11 to the − column with a black wire." 7 "Put the batteries in, and slide the switch. It should light." 8 "Take the batteries out. Do steps 4 to 6 again for each of the other LEDs, three rows further down each time. The second one uses a13, c13, c14 and a14. Then put the batteries back." With different resistors, step 8 says which is whose.

**If it doesn't light.** "Slide the switch the other way, and check that every battery is the right way round." "Turn the LED round. Backwards, it stays dark, but no harm is done." "Check that no two legs of the same part are in the same numbered row, and that every leg is in the row the step says." "Push each leg and wire in firmly. On some long breadboards the + and − columns stop half way along, so keep everything in one half." "Try another LED."

- [ ] **Step 1: Write the failing tests.**

```ts
test('a design with one resistor each is built just as it is, without what no current goes through', () => {
  expect(toBuild(rails(1000, [100, 100, 100]))).toMatchObject({ same: true, mah: 1000, ohms: [100, 100, 100], why: [] });
  expect(toBuild(mat(...rails(1000, [68, 100, 220]).placed, wire(p(3, 3), p(3, 4))))).toMatchObject({ same: true, ohms: [68, 100, 220] });
});
test('47 ohms becomes 68, or the nearest thing that still passes', () => {
  for (const n of [2, 3]) expect(toBuild(rails(2000, Array(n).fill(47)))).toMatchObject({ same: false, ohms: Array(n).fill(68), why: ['47'] });
  expect(toBuild(rails(1000, [47, 220, 220])).ohms).toEqual([100, 100, 100]); // 68 there would give 34 mA
});
test('LEDs that share get a resistor each', () => {
  const b = toBuild(mat(pack(2000, 'p+', 'p-'), flick('p+', 's'), ...['m', 'n'].flatMap(x => [ohms(47, 's', x), led(x, 'p-'), led(x, 'p-')])));
  expect(b.why).toContain('shared'); expect(b.ohms).toHaveLength(4); expect(meets(b.m)).toBe(true);
});
test('the breadboard picture, read back as a circuit, lights one LED properly', () => {
  const { switch: s, red, black, on, resistor, led: l, home } = BREADBOARD, holes = Object.values(BREADBOARD).flat(), at = (h: Hole) => strip(h);
  expect(new Set(holes).size).toBe(holes.length); // no hole is used twice
  const m = now(mat(pack(1000, at(red), at(black)), flick(at(s[1]), at(s[2])), wire(at(on[0]), at(on[1])), ohms(68, at(resistor[0]), at(resistor[1])), led(at(l[0]), at(l[1])), wire(at(home[0]), at(home[1]))));
  expect(m.light).toBeCloseTo(20.5, 0); expect(m.leak).toBeLessThan(0.001); expect(m.dead).toBe(0);
});
```

  And for every passing design a random walk finds in 5 seconds, plus one of each kind in the table: the page's own design passes, has no resistor under 68 ohms, and its list, steps and intro have the same counts, ohms and battery size. `differs` is empty exactly when `same`.
- [ ] **Step 2: Run** the tests. Expected: the five new tests FAIL.
- [ ] **Step 3: Implement.** For a design that isn't `same`, `board` lays the loops down the columns as `rails` does.
- [ ] **Step 4: Run** the tests and the type check. Expected: 5 more pass.
- [ ] **Step 5: Commit** as "Work out how to build it for real".

---

### Task 8: The page, on screen and on paper

**Files:** Create `src/ui/guide.ts`, `src/ui/guide.css`. Modify `index.html`, `src/ui/app.ts`. Test: `src/ui/guide.test.ts`, `src/ui/app.test.ts`

**Interfaces:**
- Consumes: Task 7; `schematic(board, null, 'build')`
- Produces: `export function createGuide(closed: () => void): { open(board: Board): void; close(): void }`, and `<section id="guide" hidden>` beside `<main>`.

**Why a page inside the game,** not a separate file or a pop-up. It needs no new web page to publish, its fonts are already here, and it works offline. A browser prints a pop-up badly once it's longer than a screen.

**Rules.**

- "Build it for real" shows it over everything, scrolled to the top, with focus on its heading. "Print this page" and "Back to the mat" sit at the top, and aren't printed.
- It adds one step to the browser's history. The phone's Back button, "Back to the mat" and Escape all close it, and focus returns to "Build it for real".
- "Print this page" calls `print()`. Beside it: "No printer? Keep this page open while you build, or choose Print and then Save as PDF." If the browser has no `print`, or it fails, say "Use your browser's own menu to print this page." instead.
- On screen it's one column on a phone, with no sideways scrolling at 360.
- It's all real text, with the breadboard picture described in words: which part goes in which holes.

**On paper.**

- `@page { margin: 14mm }` and no paper size, so A4 and US Letter both work. Everything but the page is hidden, and `html` and `body` lose their fixed height, or only the first screenful prints.
- Page 1: heading, box, what to buy beside "Before you start", the circuit. Page 2: the picture beside the steps, then "If it doesn't light" and "If it's dim". The second starts with `break-before: page`, and no section splits. Two pages each in the trial, for three different designs.
- Black and white: only black lines and text on white, nothing said by colour. Browsers leave out background colours, so use none. The red wire is solid and the black one is dashed. A resistor's stripes are given in words.
- The circuit is the back of the mat's own drawing with no reading, so nothing in it is red. `guide.css` repeats the few drawing rules it needs, because `style.css` ties them to `#back-of-mat`. Trim the empty part of the grid, but leave 100 units on the right: the trial cut off the last "68 Ω".

**What the breadboard picture must show to be wired correctly.** Letters a to j, row numbers, and the + and − columns. The holes that are joined, outlined for every row used and both long columns. The gap down the middle. Every leg ending on its own hole from `BREADBOARD`. The LED's longer leg, marked +, and its flat side. The switch's three pins in three rows. Which battery wire is which. A numbered tag for each step, clear of the row numbers, which the trial's covered. Use the full width of the sheet if that's what it takes to read it.

- [ ] **Step 1: Write the failing tests** in happy-dom.
  - A design with 100 ohms each has no box; one with 47 has it. No "undefined" or "NaN" anywhere.
  - Every hole in the steps is drawn, and every end drawn is a hole in `BREADBOARD`.
  - No two elements share an id while the page is open after the mat has been flipped.
  - In `app.test.ts`: opening hides the mat and tray from the keyboard, and focus is on the heading. `popstate` closes it, with focus on "Build it for real" and the mat as it was. Escape does the same. With `print` missing or throwing, the words change and nothing breaks.
- [ ] **Step 2: Run** the tests. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Check it on paper sizes.** With a headless Chrome of its own, print to a PDF at A4 and at US Letter, without backgrounds, for: three with 100, three with 47, four LEDs that share, and the longest box. Expected: two pages each, nothing cut off or split. Look at them in black and white. Look at the page itself at 360 by 740.
- [ ] **Step 5: Follow it.** Someone, or a fresh agent given only the PDF, writes down which hole each leg goes in. Expected: the same as `BREADBOARD`.
- [ ] **Step 6: Run** the tests and the build. Expected: about 8 more pass.
- [ ] **Step 7: Commit** as "Print a page for building it".

---

### Task 9 (optional): Three small faults left from stage 4

**The owner can say no to any of these.** Nothing in Tasks 1 to 8 needs them. Each is its own commit.

- [ ] **9a. Two or more extra batteries.** In `fuseWords`, when no one part is to blame but lifting every extra battery stops it, say "There are 2 extra batteries on the mat, and together they let too much current through. Lift them off, then press the fuse.", with the hint "Tap each extra *6 V pack*, then Lift off. Then tap Press the fuse." Test it on the lamp and the train, and that doing it ends the trouble. Commit as "Name the extra batteries that pop the fuse".
- [ ] **9b. The slowest card on a crowded mat.** It's the train's repair card: up to 1,054 circuits for one card, and 82 ms, in 60 mats of up to 34 parts. Most of that is `fitting` in `train.ts`. It asks `oneNewPart` to try every resistor on the mat, but only uses the answer for the one in the old resistor's place. Let `oneNewPart` be told which resistors to try, and pass only that one. In a trial it took 418 circuits and 38 ms, and all 22 of the train's tests passed. A shorter way of solving the circuit was tried too, and gained nothing. Test that no train card takes more than 500 circuits on such mats. Commit as "Try fewer repairs on a crowded mat".
- [ ] **9c. The "+" that touches "6 V".** At 360 wide on the train's mat, with a lead on the battery's plus side, the two overlap by 2 pixels. Move the pack's label out a little there. Check all four mats at 360 for anything newly touching. Commit as "Part the plus sign from the battery's label".

---

### Task 10: Finish and prove it

- [ ] **Step 1: Play it** at all three sizes, by mouse, by keyboard alone and with reduced motion: from an empty mat to a pass using only the hints, and again without them; all five simple designs; two in a row; sharing; the bulb; a dead LED; a short; "Clear" and "Undo"; a reload half way; the page; and the door.
- [ ] **Step 2: By touch.** Build a three-LED design at 360 by 740 with real touch events, using the tools in the shared notes folder. Expected: no tap goes to the wrong thing. Count the taps, and write the number down for the owner.
- [ ] **Step 3: Old and new together.** Save a book light with this build, then open the same storage with a build of `main`. Expected: it says the progress is from a newer version, and the record is unchanged. Then open stage 4 progress with this build. Expected: everything mended is still mended.
- [ ] **Step 4: A phone's speed, at last.** Make a page, not committed, that builds 20 crowded mats, times every card, and shows the slowest time in large type. Ask the owner to open it on their phone from this computer. Nobody else can do this. Under 100 ms is fine. Over that, come back to the limit in Task 3 before going on.
- [ ] **Step 5: Limits.** Under 1 MB compressed, only our own server contacted, 30 frames a second or better in the room with all five on.
- [ ] **Step 6: Design document.** Its status line says stages 1 to 5 are built. Beside "LEDs sharing one resistor pass", add what was found. Leave `README.md` alone.
- [ ] **Step 7: Run** the tests and the build. Expected: all pass.
- [ ] **Step 8: Commit** as "Finish stage 5".

---

## After this

Stop and let the owner play it on their phone. Things to learn: does an empty mat feel like an invitation or a blank stare; is putting down some twenty parts a pleasure or a chore with a thumb; do the bars help or nag; and does anyone want the page? Before the public sees it, a teacher goes through the claims in Task 7, and someone builds one from the page with real parts. No program can stand in for that.
