# The Power House (district 4): design

Status: written 27 December 2026, and built the same day. The owner asked for this district from the [lesson plan](../../lesson-plan.md), so the calls below are the builder's.

It builds on the three before it, most of all the [Foundry](2026-12-27-foundry-design.md), whose bench of cards it borrows. Look, tone, access and saving stay as they are there.

## What this is and why

Four jobs and a commission about one idea: **right isn't enough. It has to be right in time, and not flatten the battery.** Until now every wire changed at once. Here each one has to be filled, by a gate that can only push so hard.

**It has failed when** the learner is turning a knob until a number goes green. So each job has a surprise in it, where more of a good thing makes it worse, and the learner says what they expect before they try it.

## Ways to build it

| Way | Good | Bad |
|---|---|---|
| Give the Drawing Office's tiles a stopwatch | Same bench | A big enough load for the lesson wouldn't fit on a tile |
| A free canvas of cells and wires | Closest to a real tool | Most of the work goes into drawing wires, and none of it into time |
| **One line of gates from start to end, with sizes and lengths (chosen)** | Each lesson is about a path, and this is a path. The slow part can be seen | Nothing branches, so side loads are left out |

## The line

Time is in **ticks**. One tick is what the smallest gate takes to fill the wire of another just like it.

A gate of size *s* pushes *s* times as hard, and is itself *s* to fill. After it come some streets of wire, then whatever is next. The time for that stretch is:

> (its own *s* + the wire + what's next) ÷ *s*, plus the wire's own resistance times half the wire and all of what's next

This is the usual first estimate, called Elmore delay. A street holds 2 and resists 1/8.

**Energy** is everything on the line that has to be filled, times the voltage squared. At three quarters of the voltage it takes 1.3 times as long, and at half, 2.5 times.

**Simplified:** a gate here passes on what it gets. Real ones are inverters, so they come in pairs. The game says so.

## The night market

Five stalls and one battery, from six in the evening until six. Each hour, a stall spends 2 on work if it's open, 5 on its clock if that's running, and 1 on leaks if it has power. Each stall can be left on, have its clock stopped while it's shut, or have its power cut while it's shut. A stall without power forgets everything, and the bookstall has a ledger to keep.

## The bench

- **On the mat**, gates are pumps with their size on them, and wires are glass that fills with light. Sending a change shows it travel, slowly enough to see where it waits.
- **Under the mat** there's a card for each gate and each street corner, with how long that stretch takes. The picked one can be made bigger or smaller, taken out, or have a gate added.
- **The bar** over the cards shows the whole journey, each gate's part of it, and the time limit. For the market it shows the battery, hour by hour.
- Everything is a button, so keyboard and screen reader get the same bench. With reduced motion, the change has already arrived.

## The four jobs and the commission

| Job | It works when | The fault | The surprise |
|---|---|---|---|
| Tram bell | It rings within 24 ticks | The smallest gate drives a wire 64 times its size | The largest gate is just as late as the smallest, because something has to fill *it* |
| Town crier | 256 listeners hear within 22 ticks | One leap from 1 to 256 | Eight gates are slower than four |
| Cross-town line | It's across in 34 ticks | Sixteen streets of unbroken wire | A gate on every corner is as slow as none |
| Night market | The battery lasts until dawn, nobody waits, and the ledger is kept | Every clock runs all night | Half the voltage takes a quarter of the energy, and the queue gives up |
| Tram signal | Within 45 ticks, on an energy of 50 | Nothing yet | It can't be done at full voltage: make it faster than it needs to be, then slow it down |

## In the code

`src/power` holds the line, the market, and a job's state. What the Foundry's jobs and these do alike, such as hints, undo and moving the story on, moved out into `src/game/story.ts`.

## Not in this release

- Districts 5 to 7
- Side branches, different kinds of gate, crosstalk and shielding
- Real units. The cards say what a tick is instead
