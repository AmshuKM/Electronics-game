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
- [ ] **3. The finer meter and the second pen.** Tests: 2.99 V and 4.5 mV; the hallway still shows one decimal place; the blue lead goes on, moves and comes off, is a real meter's 10 million ohms in the circuit, and draws its own line; the paper closes in and says so; a voltage that pulses still says "average".
- [ ] **4. Open, notebook, walked through.** Tests, with a small gadget of the test's own: three hints one at a time, then the offer; it's gone again on the next step; turned on and off, it leaves the mat and the notes as they were; a note stays after the thing it's about has gone, and isn't written twice; the buttons under a long card can be reached at every size.
- [ ] **5. What each has to do.** `kitchenjobs.ts`. Tests: the design's "What counts as mended" line by line, mended and as found, each wrong size in the tray, and mats with a part missing.
- [ ] **6. The desk fan and the hand mixer. 7. The fridge alarm and the kitchen scale.** Tests for each: the fault causes the complaint and the repair cures it; every card can be reached, both ways; each hint is right for the mat it's given on, before and after the fault is found; mended by guessing; the what-if ends as the design says; a reload at every step.
- [ ] **8. The cooker fan.** Tests: all six designs' bars, for the right reason; the choice of chip; no motor, no sensor, no battery, a chip that flaps; walked through to a design that passes, from an empty mat and from someone's half-built one.
- [ ] **9. The room and the way in and out.** Tests as for the hallway, and: each repair brings the morning closer, whatever is switched on; the lamp comes back after anything here is mended, if it was mended before; no sentence anywhere says that the kitchen isn't built.
- [ ] **10. The truth hunt** over all five, with air that moves, the blue lead, notes and hints. The judge imports nothing from the stories.
- [ ] **11. Play it** in the built game: real touches at 360 by 740 and at 1280 by 800, by keyboard alone, with reduced motion, sideways at 740 by 360 and 667 by 375, and at 320 by 568. Wrong turns, reloads, no connection at the door, records from versions 1 to 6. Speed, sizes and shapes.
- [ ] **12. One fresh review** of the whole branch, one pass to mend what matters, the full hunt again, "As built" here, and the design corrected where building proved it wrong.
