# The clock room (floor 2): design

Status: the owner approved this floor's place, machines and ideas in the [course map](../../course-map.md), and asked for it to be started on 25 December 2026. Built. The details are the builder's calls, and the ones most worth checking are listed at the end.

Companion: the [boathouse design](2026-12-25-boathouse-design.md). Everything it says about the sheet, the strip, the card, the look and access holds here too.

## What this floor is for

The boathouse taught a learner to read a program and watch it run. This floor takes them inside the chip: how it holds a number, how it works its own pins, how it knows the time, and how a pin can interrupt it.

**It has failed, even if it all works, when:**

- binary turns into a maths lesson
- the word "register" or "interrupt" arrives before the learner has a reason to want one
- a repair that would work on a real chip is refused here, or one that wouldn't is praised

## The machines

Any program passes if it does this on the pretend chip:

| Machine | Complaint | Fault | It works when |
|---|---|---|---|
| Tide board | "Six foot of water at the slip, and the board says there's none." | `bit == 1` is only ever true for the lowest bit | After every press from 1 to 15, the four lamps show that number |
| Harbour signal | "Ours go one at a time, so everyone just waits." | Writing to `gpio_out` replaces every pin at once | All three are lit together, then all go dark, again and again |
| Striking clock | "It loses four minutes a day." | It counts its own waits, so the time spent striking is never counted | It strikes the right hours, and after two of them its hand is within a tenth of a second of true |
| Visitor counter | "One visitor on Sunday, and it says five." | The door switch chatters, and an interrupt counts every bounce | Every visitor counts once, whether the switch is tapped or held |

The clock's four minutes are real sums: a clock strikes 156 times a day, and a second and a half for each comes to 234 seconds.

Each one ends with a prediction:

| Machine | What if? | What happens |
|---|---|---|
| Tide board | The tide reaches 16 | It goes dark. 16 needs a fifth bit |
| Harbour signal | The last order writes 0 to `gpio_set`, not `gpio_out` | Nothing. A 0 there means leave it alone |
| Striking clock | `last` is set to the time now, instead of moved on by a second | It loses time again, because it forgives itself for being late |
| Visitor counter | `volatile` is taken out | The lamps never change, though the number in memory does |

**The commission: an egg timer.** Each press adds a minute, and four lamps show the minutes left. It rings when there are none, and it hears a press even while it's ringing. A "minute" is two seconds, so nobody has to wait for an egg. The card offers a ready-made button that's never missed.

## Less help than downstairs

There's no "which line is wrong?" question on this floor. The card explains the new idea and says where to look, and the learner decides which line is at fault. "Stuck?" still gives a nudge, then an exact answer.

**The chip's manual** is a new page under the program. It lists the registers and functions a machine needs, in plain words. Finding the right one there is part of the repair.

**The register view** shows `gpio_out` bit by bit, for any program that writes to a register.

## What the pretend chip learned

- **Registers:** `sio_hw->gpio_in`, `gpio_out`, `gpio_set`, `gpio_clr` and `gpio_togl`, by their real names. The manual marks three of them write-only, so reading one is explained as a mistake.
- **The timer:** `time_us_32()`, in microseconds.
- **Interrupts:** `gpio_set_irq_enabled_with_callback` and `gpio_set_irq_enabled`, for a pin rising, falling or both. Events that arrive during an interrupt wait their turn. Sleeping inside one stops the chip, as it does on a real Pico.
- **`uint32_t` and `uint`,** which divide, compare and wrap as unsigned numbers do.
- **`volatile`,** and what goes wrong without it. If nothing in a loop could change a shared variable, the program reads it once and never looks again, which is what a real compiler does.
- **A switch that chatters.** One press and release falls five times: three on the way down and two on the way up.
- **One line** skips over a loop that's only waiting, as it already does for a sleep.

## Where it is

It's the first floor of the tower. Going up turns the view round to the tower's other side and slides its wall away, so the machines can be seen inside. Each floor shows its own labels, and lights up as its own machines are mended. Nothing is locked: the stairs are always there.

## Not in this release

- Breakpoints, which the course map promises for floors 2 and 3. Nothing here needs them yet
- Two things changing one number at the same moment. Floor 6 is about that
- `uint64_t`, repeating timers, and any registers but the five above
- The house and the boathouse, which stay as they are

## How we'll check it

- **Chip:** each new piece of C, each register and each rule about interrupts has a test.
- **Machines:** the fault causes the complaint, several different repairs pass, near misses fail for the right reason, and every card can be reached.
- **Whole floor:** played from start to finish in a browser, at desktop and phone size. The boathouse is checked again too.

## Calls made while writing this up

1. The signal lamps are now called the harbour signal, so that a card can say it works. `volatile` moved from there to the visitor counter, where leaving it out visibly breaks something.
2. The keeper counts the tide in by hand, a press for each foot. Measuring it waits for the weather room.
3. The clock's hour is ten seconds, and the program says so.
4. Boathouse buttons still don't chatter, so the slipway light's story stays true.
5. A clock whose hand stops for the bell and then catches up still passes. Nothing is lost, and the card says which kind the learner has made.
