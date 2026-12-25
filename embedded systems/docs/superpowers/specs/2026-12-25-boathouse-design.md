# The boathouse (floor 1): design

Status: approach and design approved by the owner on 25 December 2026. Built.

Companions: the [course map](../../course-map.md) for where this fits, and the [living house](../../../../docs/superpowers/specs/2026-12-25-living-room-design.md) for the look, tone and rules it borrows.

## What this is and why

The ground floor of the sleeping lighthouse: four machines whose programs are wrong. It teaches someone who has never coded to read a program, watch what a chip really does with it, and mend it.

I take it to be for the same people as the living house: curious adults who are new to this. The owner hasn't said so.

**It has failed, even if it all works, when:**

- it feels like a quiz with nice pictures
- people finish by copying the hint without seeing why
- the pretend chip does something a real one wouldn't
- someone writes sensible code and the game just says no

## Not in this release

- Floors 2 to 7. The tower's windows stay dark.
- Accounts, or saving anywhere but this browser
- Interrupts, timers, sensors, arrays, decimals and printing

## Ways we considered building it

| Way | Good | Bad |
|---|---|---|
| Pick the right line from a list | Quickest to seven floors | Nobody writes code, and only planned answers work |
| **Real C on our own pretend chip (chosen)** | Learners can write anything, and any working fix passes | The most to build. Knows only part of C |
| A true copy of a real chip, with a real compiler | Everything behaves exactly as it would | A very large download or a server, and compiler messages written for experts |

Chosen by the owner, who also chose to build one floor fully before thinning anything out.

## What the learner experiences

**The lighthouse.** A painted model on a dark sea: a striped tower, a boathouse, a slipway and a sleeping gull. Four machines are broken. The suggested next one glows, and nothing is locked. Each carries a handwritten note from whoever lives here.

**The mat.** Opening a machine shows its chip and parts on the same green mat as the house. The wiring is right and can't be moved. The program is what's broken.

**The sheet.** The program is on paper beside the mat, and can be typed on.

- **Run** and **Pause**.
- **One line** carries out the marked line, then stops. A wait is skipped over, and the clock jumps with it.
- **Load** puts the sheet onto the chip and starts it from the top. Until then, the chip keeps the old program, and the sheet says so.
- **Memory boxes** show each variable and what's in it.

**The strip.** A roll of paper records each pin, high or low, as time passes. Under it, in words, is how long the pin was last on and off. It catches things too quick to see.

**Buttons** on the mat are held with a finger, the mouse or a key. While the chip is paused they stay down until pressed again, so a learner can hold one and step.

**Mistakes in the code** are explained in plain words, with the line number and a likely fix. A program that can't be read is never loaded.

**The card** works as in the house: one small step at a time, a "Stuck?" button that never counts, and nothing sensible refused. It watches what the program does, not which characters changed.

**The payoff.** The lighthouse runs the learner's own mended program: their blink, their bell. The latest working version is kept there, even when they break it again on the mat.

## The four machines

Any program passes if it does this on the pretend chip:

| Machine | Fault | It works when |
|---|---|---|
| Door lantern | The second order turns pin 15 on again. The comment beside it says off | It keeps going on and off, each for 0.05 to 3 seconds |
| Doorbell | The question is the wrong way round, because a pressed button reads 0 | Quiet until pressed, rings while held, and quiet within 1.5 seconds of letting go |
| Slipway light | It never updates its note of whether the button was down | Every press, from a quick tap to a long hold, changes the light exactly once |
| Foghorn | `i <= count` lets the loop run once too often | Groups of exactly three blasts, with at least a second between groups |

Each one ends with a prediction:

| Machine | What if? | What happens |
|---|---|---|
| Door lantern | The second wait is deleted | It looks always on. The strip shows it going dark for a few hundredths of a millisecond |
| Doorbell | Nothing holds the pin up | It rings all the time, because this chip's pins start with a weak pull towards 0 |
| Slipway light | The loop sleeps for a whole second | It misses quick taps |
| Foghorn | `i++` is deleted | It never stops |

## The commission: a mooring light

Added after the four machines, at the owner's request. The details are the builder's calls.

The note reads, roughly: "I'd love a light that could only be ours. And a button to put it out when I turn in." Nothing is broken. The sheet has the pins set up and an empty loop.

It passes when:

- **It goes round and round.** The same flashes and gaps come round again, for as long as nobody presses.
- **It has a rhythm of its own.** More than one flash before it repeats, so not an even blink. Every flash and gap lasts at least 0.05 seconds.
- **It goes dark for any tap.** The trial taps the button for 0.12 seconds at eight moments spread through the rhythm. The light must be dark within a second each time, and stay dark.

The card has those three as a checklist, ticked only for what the loaded program really does, and follows whichever comes next. The hard step is the last. A chip asleep in a long wait misses the tap, which the slipway light has already shown. So the card offers a ready-made wait that listens, and puts it on the sheet for the learner to read and use.

There's no score. After passing, the card tells them their light's rhythm in words, and how a real chart would write one.

**Limits:** the trial watches for 45 seconds at most, so a rhythm longer than about 20 seconds doesn't pass. After one of the taps it watches for at least 12 seconds, and after the others at least 2, so a light that comes back on much later would slip through.

## The pretend chip

It takes the text of a program and runs it, keeping its own time in microseconds.

- **C it knows:** `int`, `bool`, `void`, `const`, `#define`, functions, `if`, `while`, `for`, `break`, `continue`, `return`, and the usual operators. Whole numbers are 32 bits and wrap round.
- **C it doesn't:** it says so by name and suggests what to use instead.
- **Pico functions:** `gpio_init`, `gpio_set_dir`, `gpio_put`, `gpio_get`, `gpio_pull_up`, `gpio_pull_down`, `sleep_ms`, `sleep_us`.
- **Pins behave as on the real chip:** an output does nothing until it's set up, and an unheld pin starts with a weak pull towards 0.
- **Each line takes 20 microseconds.** A real Pico is far quicker. This keeps endless loops cheap to run.
- **A local variable that's never set** holds junk, as it would for real.

**What's simplified** is said plainly in the game: the slow clock, the missing parts of C, buttons that never bounce, and the small driver boards that the bell and horn need.

## Look, sound and access

Everything carries over from the house: dusk turning to lamplight, tomato, mustard and teal, hand-cut lettering, paper cards, short physical sounds and shapes drawn in code. So do its rules for access: keyboard, touch, screen reader, reduced motion, never colour alone, and 360 pixels wide upwards. One is new: a lamp told to flicker quickly is shown glowing evenly, so nothing flashes hard.

## How we'll check it

- **Chip:** each piece of C, each pin rule and each mistake message has a test.
- **Machines:** the fault causes the complaint, several different repairs all pass, near misses fail for the right reason, and every step can be reached.
- **Whole floor:** played from start to finish in a browser, at desktop and phone size.

## Calls made while writing this up

1. Wiring can't be changed on this floor.
2. Progress sits in the browser beside the house's, and neither can touch the other's.
3. It shares the house's packages and drawing code, so there's one install for both.
