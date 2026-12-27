# The Drawing Office (district 2): design

Status: written 27 December 2026, and built the same day. The owner asked for this district from the [lesson plan](../../lesson-plan.md), so the calls below are the builder's.

It builds on [Lantern Street](2026-12-27-lantern-street-design.md). Whatever isn't mentioned here stays as it is there.

## What this is and why

Four chips and a commission about one idea: **a drawing that works on paper can still be impossible to make, or be the wrong drawing.** The learner meets the factory's rules, the silicon under the strips, the plan a drawing should match, and the price of space.

**It has failed when** the rules feel like red tape. So each rule has to be met first as something that goes wrong, and only then as a rule.

## Ways to build it

| Way | Good | Bad |
|---|---|---|
| A checker that lists broken rules, and nothing else | Least code | Red tape: the rule is the only reason for the rule |
| A finer grid, with real minimum widths and gaps | Closest to a real layout tool | Every strip takes four times the strokes, on squares too small for a finger |
| **The same grid, and the chip is worked out as it would be made (chosen)** | Breaking a rule does real harm, so the checker explains something the learner has seen | The grid itself takes care of the smallest width, so that rule is told and not met |

## The factory

A chip in this district is worked out **as made**, not as drawn:

| Drawn | Made |
|---|---|
| Two pieces on one floor that touch only at a corner, or green against yellow | They run into each other, and join |
| A red strip that ends flush with the strip it crosses | It comes out a little short, so some current always gets round its end |
| Green in the well, or yellow outside it | It isn't a switch any more. It joins the silicon there, which is what a tap is |
| A switch with no tap within 8 squares | It works, until the output changes. That jolt can jam it |

A jammed chip runs hot, ignores its inputs, and starts again only when the power is cut. On a real chip the jolt has to be a big one, so this is simplified, and the About page says so.

**The well** is the top part of the tile, and can't be moved. Strips keep a clear row away from its edge.

**The checker** marks squares on the mat with a frame, and lists its rules on the card. Look says in words what's wrong with a square.

## The four chips and the commission

| Chip | Inputs | It works when | The fault |
|---|---|---|---|
| Notice board | Daylight, Empty | Lit when both are 0 | Two wires corner to corner, and a red strip that ends flush |
| Ticket machine | Slot empty | Prints at 0 | The well has no tap |
| Fare gate | Coin 1, Coin 2, Staff | Open for both coins, or for staff | The wires to two red strips are swapped |
| News-stand | Papers, Sweets, Keeper | Shutter up when the keeper is in with something to sell | Strips 9 squares wide, for a slot of 7 |
| Library cell | A, B, C | Whatever its maker decides, using at least two of them | A blank tile |

For all of them, mended means right in every case **as made**, with every rule kept, and inside the slot if there is one.

**What if?**

- Notice board: draw it with more room. It works just the same, and only costs more silicon.
- Ticket machine: one tap at the far end. It can still jam.
- Fare gate: change the green side and not the yellow. Both pull at once.
- News-stand: keep the unbroken strip, and put the keeper in the middle. It becomes another gate, because that order can't be drawn without a break.

**The plan** is written as roads: which switches lead from the output to ground, and which to power. The same roads are read out of the drawing, and set beside the plan. Any drawing that works still counts, even when its roads differ.

**The commission** has no table to match. The learner's own drawing decides what "right" is, and the card says what they've made and what engineers call it.

## The city

The Drawing Office has a square of its own on the same round base, with the office behind it. Two buttons at the top of the city go from one district to the other. Nothing is locked. Coming back, the learner lands in the district where they last drew something, unless there's nothing left to do there.

## Also needed

- **Three inputs**: a third lever and label, and tables of eight rows.
- **Zoom**: these tiles have up to 17 squares a side. Two fingers, Ctrl and the wheel, or the + button. One finger draws, except that with Look in hand a drag moves a mat that's zoomed in, for anybody who can't use two.

## Not in this release

- Districts 3 to 7
- Moving the edge of the well, more than one floor of wire, or widths other than one square
- Delay. The cards may say that longer is slower, but nothing measures it yet
