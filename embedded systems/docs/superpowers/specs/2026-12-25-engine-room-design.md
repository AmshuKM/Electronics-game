# The engine room (floor 4): design

Status: the owner approved this floor's place, machines and ideas in the [course map](../../course-map.md), and asked for it to be started on 25 December 2026. Built. The details are the builder's calls, and the ones most worth checking are listed at the end.

Companions: the [boathouse](2026-12-25-boathouse-design.md), [clock room](2026-12-25-clock-room-design.md) and [weather room](2026-12-25-weather-room-design.md) designs. Their rules for the sheet, the card, the manual, the look and access hold here too.

## What this floor is for

Up to now, the worst a wrong program could do was look silly. These machines move things, and the things push back. So this floor is about what a program does when the world doesn't go to plan: a boat that's already home, a wind that leans on a motor, a sensor that doesn't answer, a stack that fills up.

**It has failed, even if it all works, when:**

- a machine only seems to move, so that a repair which wouldn't work on a real one works here
- the learner is told which line is wrong before they've had the chance to look
- "safe" is something the card says, and not something the learner has seen for themselves by breaking a part

## The machines

Any program passes if it does this on the pretend chip:

| Machine | Complaint | Fault | It works when |
|---|---|---|---|
| Boat winch | "It goes on pulling after the boat's home." | Its "hauling" state has no way out | One press brings any boat home, however heavy. It stops there, ignores the button until the boat has gone, then is ready again |
| Lamp motor | "It slows down when the wind gets up." | It counts how fast the lens turns, then does nothing about it | The lens keeps its speed in a calm and in a gale, without swinging about |
| Oil pump | "About once a week it freezes, switched on, and there's oil everywhere." | It waits for an echo that sometimes never comes | It never spills, whether one echo goes missing or the gauge goes quiet for a while, and it carries on afterwards |
| Supply crane | "It's fine for a dozen crates. Then it drops dead." | It calls itself for the next crate, and never comes back from the last | It lifts thirty crates, counts them, and uses no more memory at the end than at the start |

Each one ends with a prediction:

| Machine | What if? | What happens |
|---|---|---|
| Boat winch | The wire to its switch is cut | It never stops pulling |
| Lamp motor | It corrects 25 times as hard | It swings between too fast and too slow |
| Oil pump | The watchdog only waits 50 ms | The chip restarts over and over |
| Supply crane | The gentle start has 600 steps, not 32 | It crashes before the first crate |

**The commission: a lifeboat hoist** that stays safe when any one part fails. One press brings the boat up, and it stops at the top. The learner can break each part and see what their design does: cut the switch, jam the hoist, stick the button down, or freeze the chip. A hoist that pulls against something for three seconds snaps its rope.

## How much help

As the course map says, this floor gives just the complaint and the bench. The second card no longer says where to look. The hints still do, for anyone who asks.

## What's new on the sheet

- **The plan:** for the winch, a drawing of its three states and what moves it from one to the next. The state it's in is lit. The program is missing one of the arrows.
- **A graph** on the strip, for things that change over time: the lens's speed, and the oil in the tank, each with a line to keep to.
- **The stack:** how much of its memory each unfinished function is holding. After a crash it's the crash report.
- **How often the watchdog has restarted the chip,** in the line under the program.

## What the pretend chip learned

- **Things outside it move.** Every thousandth of a second, the world sees what the pins are doing, and can change the ones it's wired to.
- **The watchdog:** `watchdog_enable`, `watchdog_update` and `watchdog_caused_reboot`, checked against the Pico's own software kit. When it runs out, every pin lets go, every variable is lost, the timer starts again from 0, and so does the program. It can wait 8.3 seconds at most, as the real one can.
- **A stack of 2048 bytes,** as the kit sets aside by default. Each call takes 8 bytes and its variables, about what a real one takes.

## Where it is

The tower's third floor, above the weather room.

## Not in this release

- `enum` and `switch`, which real state machines often use. Names from `#define`, and `if`, do the same work
- Keeping a note through a restart, in the watchdog's scratch registers
- Any motor that can go both ways

## How we'll check it

As for the weather room: tests for each new part of the chip, for the fault, several repairs and near misses of each machine, and for every story from first card to last. Then the whole floor is played in a browser at desktop and phone size, and the three floors below are checked again.

## Calls made while writing this up

1. "About once a week" and "after an hour" would be a long wait. Here the gauge first goes quiet a few seconds in, and the crane fails after about fourteen crates.
2. Any honest cure for the pump counts: a watchdog, or a limit on how long it waits.
3. The hoist's four failures are tried one at a time, as the brief says.
4. Real chips don't notice the moment the stack is full. They run on over whatever's next to it, and go wrong a little later. This one stops at once and says so.
5. The gauge works like the common HC-SR04, but at the Pico's 3.3 volts.
6. The lamp motor shows feedback without any of its usual letters (PID). Its cure is the "I" on its own, which is enough here, and the near misses are what "P" on its own does.
7. The memory map only shows the stack. Where globals live is told on the card, and drawn when the logbook needs it.
