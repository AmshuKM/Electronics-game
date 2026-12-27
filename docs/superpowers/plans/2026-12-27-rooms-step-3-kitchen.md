# Rooms 2 and 3, step 3: the kitchen. Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A finished third room: four repairs that start with only a complaint, a cooker fan to design, and the morning coming closer with each of them.

**Architecture:** Each thing is a `Gadget` with `rails: true` and a job, as in the hallway. A repair's first step is *open*: the note, what's been found out so far, and three hints. The step-by-step cards come after it in the same list, and only count for whoever has asked to be walked through. The notebook is worked out from facts that the record already keeps. The finer meter and the blue lead belong to a gadget's description (`fine`), so the hallway's mats don't change.

**Tech Stack:** As now: TypeScript 7, Vite 8, Vitest 5, three.js. No new packages.

**Spec:** [Hallway and kitchen design](../specs/2026-12-26-hallway-and-kitchen-design.md). It is the authority. This is step 3 under "The order of building". The [step 2 plan](2026-12-26-rooms-step-2-hallway.md) is the pattern, and its "As built" says what went wrong last time.

**Where this stops.** Not here: the music room, but for a door that says it isn't built. The printed pages for the cooker fan and the porch light, which wait until someone has built one.

## Global Constraints

Those of [step 2](2026-12-26-rooms-step-2-hallway.md#global-constraints) still hold. For this step:

- A card, hint, remark, note, label, bar or meter never says anything untrue of the circuit on the mat, whatever order things are done in, and however long it stays on show. A reason given is the real reason, or none is given. A fact that a step waits for is taken back when it stops being so.
- The notebook holds what was seen, in the past tense, with its conditions. Never what hasn't been.
- Asking for help is never counted, and never taken away.
- The kitchen: at most 250 shapes, 100,000 triangles and 40 KB compressed. The living room's script is 226.9 KB. The whole game stays under 600 KB.
- A second of the hand mixer takes at most 0.25 s with the computer slowed 4 times.
- Nothing under `embedded systems/` changes. The living room and the hallway play as they do now.

## Decisions made here

- **The record stays at version 6.** Every part the kitchen needs has been in it since version 5, and the notebook is made from `did`, which already keeps short facts. An older tab keeps them and shows the living room.
- **The names in the record:** `desk-fan`, `hand-mixer`, `fridge-alarm`, `kitchen-scale` and `cooker-fan`, and the room `kitchen`.
- **"Walk me through the rest" sits beside "Stuck?"** and comes after the third hint. While it's on, the same place says "I'll take it from here".
- **The cooker fan can be walked through too,** one part at a time, to one design that passes. The design says that nobody who is lost in the kitchen is left there, and doesn't say how for the commission.
- **The blue lead is a tile in the tray,** first in the row. Tap it, then a post. Two taps still move the red and black leads, as everywhere else.
- **The paper closes in when both lines stay within half a volt of each other,** and then its edges say how many volts they are. The fridge's two lines are 0.07 V apart, which is less than a pixel on the whole 6 V.
- **The air in the fridge moves by itself.** The slider sets how warm it is, and the design's wobble goes on top.
- **Sliders go only as far as they need to:** the fridge from 0 to 20 °C, and the hob from 20 to 80.
- **What counts, where the design's table leaves room:** the fan starts and stops three times, and has to have nearly stopped 3 seconds after it's switched off. The scale also has to read about half with half the weight. The cooker fan's "clearly in between" is at least a tenth of full speed from either end.
- **Morning comes with mending,** and not with what's switched on.
- **The kitchen has a door to the music room,** which says it isn't built, as the hallway's did.

## Review Focus

1. **The fan's dead transistors.** One dies each time, for a different reason than anywhere else in the house. Every sentence about a dead one has to have the right cause, or none.
2. **A story turned on and off half way,** with the mat changed in between, and reloaded.
3. **Notes written on a mat that isn't as it was found.** They mustn't claim more than was seen.
4. **Anything that pulses or wobbles,** where one instant says nothing.
5. **A cooker fan that nobody meant:** no motor, two of them, no sensor, one straight on the battery, a chip with no power.

## Files

| File | What it's for |
|---|---|
| `src/game/game.ts` | Three hints, being walked through, the finer meter, the blue lead |
| `src/bench/bench.ts`, `trial.ts` | The second pen, and air that moves |
| `src/ui/strip.ts`, `strip.css`, `tags.ts`, `panel.ts`, `hands.ts`, `app.ts`, `index.html` | The same on screen, and the notebook |
| `src/gadgets/kitchen.ts` | New: what the four repairs share: the open step, the notebook, guided steps |
| `src/gadgets/deskfan.ts`, `mixer.ts`, `fridge.ts`, `scale.ts`, `cooker.ts` | New: the five stories |
| `src/gadgets/kitchenjobs.ts` | New: the trial for each |
| `src/mat/circuits.ts` | The two-comparator cooker fan and the sensor straight onto a transistor, laid out |
| `src/gadgets/house.ts`, `src/rooms/kitchen.ts`, `rooms.ts`, `hallway.ts` | The room as a description, and its doors |
| `src/scene/pieces.ts`, `kitchen.ts`, `kitchenView.ts` | New: shapes that rooms share (moved out of `hallway.ts`), the kitchen, and what moves in it |
| `src/bench/claims.ts`, `kitchen.hunt.test.ts` | What the judge knows of any repair (moved out of the hallway's hunt); the kitchen's hunt |

## Tasks

Each starts with tests that fail, and ends with a commit.

- [x] **1. A second opinion** in Python, outside the repository, on the coil's kick, the mixer's speeds and battery current, the fridge's two temperatures and two levels, the scale's readings, and the cooker fan's speeds and heat for all six designs. No game code and no circuit engine.
- [x] **2. The two missing layouts** in `circuits.ts`. Tests: every part fits, and the design's rows come out of the laid-out mats.
- [x] **3. The finer meter and the second pen.** Tests: 2.99 V and 4.5 mV; the hallway still shows one decimal place; the blue lead goes on, moves and comes off, is a real meter's 10 million ohms in the circuit, and draws its own line; the paper closes in and says so; a voltage that pulses still says "average".
- [x] **4. Open, notebook, walked through.** Tests, with a small gadget of the test's own: three hints one at a time, then the offer; it's gone again on the next step; turned on and off, it leaves the mat and the notes as they were; a note stays after the thing it's about has gone, and isn't written twice; the buttons under a long card can be reached at every size.
- [x] **5. What each has to do.** `kitchenjobs.ts`. Tests: the design's "What counts as mended" line by line, mended and as found, each wrong size in the tray, and mats with a part missing.
- [x] **6. The desk fan and the hand mixer. 7. The fridge alarm and the kitchen scale.** Tests for each: the fault causes the complaint and the repair cures it; every card can be reached, both ways; each hint is right for the mat it's given on, before and after the fault is found; mended by guessing; the what-if ends as the design says; a reload at every step.
- [x] **8. The cooker fan.** Tests: all six designs' bars, for the right reason; the choice of chip; no motor, no sensor, no battery, a chip that flaps; walked through to a design that passes, from an empty mat and from someone's half-built one.
- [x] **9. The room and the way in and out.** Tests as for the hallway, and: each repair brings the morning closer, whatever is switched on; the lamp comes back after anything here is mended, if it was mended before; no sentence anywhere says that the kitchen isn't built.
- [x] **10. The truth hunt** over all five, with air that moves, the blue lead, notes and hints. The judge imports nothing from the stories.
- [x] **11. Play it** in the built game: real touches at 360 by 740 and at 1280 by 800, by keyboard alone, with reduced motion, sideways at 740 by 360 and 667 by 375, and at 320 by 568. Wrong turns, reloads, no connection at the door, records from versions 1 to 6. Speed, sizes and shapes.
- [x] **12. One fresh review** of the whole branch, one pass to mend what matters, the full hunt again, "As built" here, and the design corrected where building proved it wrong.

## As built

Built on 27 December 2026. Everything here was measured in Chrome on one computer, with the built game.

| | Limit in the design | Now |
|---|---|---|
| The kitchen's download, compressed | 40 KB | 26.1 KB |
| Shapes in the kitchen | 250 | 128 |
| Triangles in the kitchen | 100,000 | 51,714 |
| The living room's script | shouldn't grow | 229.4 KB, from 227.0 after step 2 |
| The whole game, compressed | 600 KB | 384 KB |

The living room's script grew by 2.4 KB. The notebook, the row that asks for help, the second line on the paper and the finer meter are in the parts of the page that every mat shares.

| | Here | Slowed 4 times |
|---|---|---|
| One second of the hand mixer. The target is 0.25 s at 4 times | 0.03 s | 0.10 s |
| The cooker fan's trial | under 1 s | about 7 s |
| Pictures a second, kitchen | 165 | 165 |
| Pictures a second, the hand mixer with its leads on | 165 | 51 |
| Pictures a second, the fridge alarm | 165 | 54 |

**The second opinion** agrees with the game on every row of the design's kitchen tables, to within a point or two. It was worked out in Python, outside this repository, from the parts' own equations and no circuit engine: the coil's kick (over 45 V within 32 millionths of a second), the mixer's speeds and current, the fridge's two temperatures, the scale's readings, and the cooker fan's speeds and heat.

**The two-comparator cooker fan** fits the grid, with 14 parts and 13 wires, and passes. Its exact circuit is in the design now.

**What changed in the design:** a 47 ohm resistor in the mixer takes 68 mA at 1180 turns a minute, and not 64 at the same speed as the pulses. The fridge gibbers only between about 8.1 and 8.6 °C, so its card asks for a little over 8. Five of the cooker fan's rows moved by a point. "What counts as mended" says more about the fan, the scale and the cooker fan.

**What playing it found, that no test had:**

- The fridge's wrong resistor was labelled "220,000" on the mat, when it was 2,200,000 ohms and the card said so. The truth hunt reads sentences, and this was a label. A test now compares every part's name with its size, on every railed mat and in every tray.
- The tray's pictures cut the first figures off long numbers, so 2,200,000 ohms read "200,000".
- On a phone, the browser moves a touch to the nearest small button. A finger right on a post could open the menu of the label beside it, and the next touch lifted that part off. A finger on a post's middle now means that post.
- On the smallest phones, a mat with four bars wasn't drawn at all, because the camera had backed away past its own limit. The porch light had the same fault.
- Sideways, the four bars lay over each other. They stand beside the mat now.
- Answers, hints and "Back to the room" could be below the edge of a card. On every kitchen card, the answers and the way to ask now stay in view, and a new hint is scrolled to.
- The scale's posts B and C were hidden under labels, and its story asks for exactly those two.
- The menu of the fridge's transistor opened under the zoom button. So did one on the doorbell's mat.
- The cooker fan's answer took 15 seconds with the computer slowed 4 times.

**What the truth hunt found:** more than a dozen sentences that some mat made untrue, each mended. The commonest kind took one resistor for another. Others called a chip powered when its wires were off, or read a voltage in the instant that a chip changes its mind. It also found a circuit that the simulator gave up on, with the chip and the motor both lifted off.

**Decisions made while building,** besides those above:

- Swapping a transistor or a diode into a running motor's circuit takes the old one off first, for a thousandth of a second. Without that, a new transistor died the moment it was dropped in, for no reason that a learner could see.
- Until the desk fan's fault is found, a dying transistor is described by what happened, and not by why.
- The name at the top of a repair's first card is the gadget's own. The complaint would be untrue as soon as it was mended.
- The cooker fan's trial stops at eight temperatures, with a small step before each of the three that are measured.
- The old part stays in the tray, as it does everywhere else in the house.
- There's no page to print for the cooker fan, as for the porch light, until somebody has built one from real parts.
- Moving a slider that the trial sets for itself is no new question, so a finished cooker fan stays finished while you warm it.
- The last cards of the fan, the mixer and the fridge alarm say never to open up one that plugs into the wall, and so does "About".

**The fresh review** found three critical faults, seven important ones and six smaller, and all sixteen are mended. Thirteen have a test that failed first. The other three are the hunt itself, a card's height and a label's place. The three critical ones:

- A transistor killed by a motor's kick was said, on its card, to have got too hot. What a part died of is remembered now.
- A diode in backwards beside a motor killed the transistor and popped the fuse. After that the card only ever said "Press the fuse", and pressing it popped it again. It names the diode now.
- "It multiplies by about 460 every time" was true only against a reading taken before the good resistor went in. The meter shows about 550, because the bridge gives a little less once something is joined to it. The reason on the card, 350 more ohms from the bridge, was wrong as well.

**Why the hunt had missed them:** the judge knew that a part had died and not what of, and some sentences sat in the list of things that are always true. It now keeps a cause for each part, and nine sentences moved from that list to checks of their own. With the old fault put back, it's found within a few walks on three of the mats.

**Found by the check before it went to the owner,** and mended, each with a test that failed first:

- A part's label could lie over the middle of another part's, so a finger lifted the wrong one. On the scale at 360 by 740, "empty" covered most of the "1,000,000" that the card says to lift. Hiding a label is now the last thing that a label may do, and two that are in each other's way move together. `middles.test.ts` lays out ten railed mats, some of them mended or half built, at two widths and 52 heights, with the real camera and with the leads that the stories ask for. The five sizes that were played had missed it.
- A message that had been put away stayed silent when "Stuck?" was pressed again, in the hallway as well. Words said again on purpose are shown again. One that was put away could also come back by itself, after another had come and gone, and no longer does.
- 10,000 ohms in the fridge alarm and 1,000,000 in the scale got only "Not yet". They're told what the trial saw, and so is every wrong resistor for whoever is being walked through. Where two parts are alike, a hint says which one it means.
- The scale's what-if went on asking after the needle had slammed, because nothing looked at the gauge once the slider had stopped. Any light load that takes it to full counts now. At 0.4 kg it's only nearly full, so the card says that isn't quite enough. The answer no longer says that the gauge doesn't measure any more: under 0.4 kg it still does.
