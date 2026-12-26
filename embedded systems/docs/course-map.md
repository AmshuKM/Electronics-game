# The sleeping lighthouse: course map

Status: the overall shape was approved on 25 December 2026. The machines and their order are a proposal. All seven floors are built.

**Who it's for.** A curious adult who has never written a line of code.

**Where they end up.** They can work out why a machine with a chip in it is misbehaving, and take a machine of their own from idea to dependable code on a real board.

**Shape.** 7 floors, 28 machines, and 7 commissions. A commission is a design brief with no single right answer.

**The chip.** Every machine runs on the same one, modelled on the Raspberry Pi Pico. It's a real board that's easy to find, and it has enough inside it to reach the top floor.

## How a machine works

1. **Complaint.** Someone in the lighthouse says what's wrong, in plain words.
2. **Open it.** The chip and its parts sit on the mat, with the program on a sheet beside them.
3. **Watch.** The learner runs the program one line at a time and reads the pins, the memory and the strip.
4. **Fix it.** They change the program and load it. Any change that makes it work counts.
5. **What if?** They predict what a change will do, then try it.

## The floors

"Builds on" lists the machines whose ideas are needed first.

### 1. Boathouse: first orders

| | Machine | What's wrong | New ideas | Builds on |
|---|---|---|---|---|
| 1.1 | Door lantern | Should blink, but never goes dark | Orders run from top to bottom, output pins, waiting, loops | |
| 1.2 | Doorbell | Rings until somebody presses it | Input pins, decisions, holding a pin up, buttons that read 0 | 1.1 |
| 1.3 | Slipway light | Pressing the button is a lottery | Variables, remembering, catching the moment something changes | 1.2 |
| 1.4 | Foghorn | Sounds four blasts when it should sound three | Functions, counting loops, off by one | 1.1 |

**Commission:** a mooring light that flashes in a rhythm of the learner's own until a tap sends it dark.

### 2. Clock room: inside the chip

| | Machine | What's wrong | New ideas | Builds on |
|---|---|---|---|---|
| 2.1 | Tide board | Its row of lamps shows the wrong height | Binary, bits, masks and shifts | 1.4 |
| 2.2 | Harbour signal | Lighting one lamp puts the others out | Registers, the chip's own manual | 2.1 |
| 2.3 | Striking clock | Loses four minutes a day | Hardware timers, clock speed, keeping time without waiting | 1.4, 2.2 |
| 2.4 | Visitor counter | Counts one visitor as five | Switch bounce, interrupts, sharing a number with one, `volatile` | 1.3, 2.3 |

**Commission:** an egg timer that never misses a press, even while it's ringing.

### 3. Weather room: sensing and talking

| | Machine | What's wrong | New ideas | Builds on |
|---|---|---|---|---|
| 3.1 | Reading light | Only has off and full | Dimming with fast pulses (PWM) | 2.3 |
| 3.2 | Thermometer | Jumps about, and drops every fraction | Turning voltages into numbers (ADC), averaging, whole-number maths | 2.1 |
| 3.3 | Weather log | Prints gibberish, and its total is wrong | Serial, baud rates, text, printing to find faults | 2.3 |
| 3.4 | Wind gauge | Can't find its sensor | I2C and SPI, datasheets, the logic analyser | 2.2, 3.3 |

**Commission:** a weather station that says when to bring the boats in.

### 4. Engine room: moving things safely

| | Machine | What's wrong | New ideas | Builds on |
|---|---|---|---|---|
| 4.1 | Boat winch | Pulls on after the boat is home | State machines, limit switches, drawing a program before writing it | 1.3, 2.4 |
| 4.2 | Lamp motor | Slows down when the wind blows | Encoders, feedback control | 2.4, 3.1 |
| 4.3 | Oil pump | Freezes about once a week, switched on | Watchdogs, finding out why a chip restarted, failing safe | 4.1 |
| 4.4 | Supply crane | Crashes after an hour | How memory is laid out, the stack, crash reports | 1.4, 3.3 |

**Commission:** a lifeboat hoist that stays safe when any one part fails.

### 5. Radio room: data that keeps coming

| | Machine | What's wrong | New ideas | Builds on |
|---|---|---|---|---|
| 5.1 | Ship's radio | Drops letters when it's busy | Ring buffers, one side filling while the other empties | 2.4, 3.3 |
| 5.2 | Chart recorder | Stutters whenever it saves | DMA, double buffers | 3.2, 5.1 |
| 5.3 | Buoy link | Believes garbled messages | Message framing, checksums, retries, never trusting input | 5.1 |
| 5.4 | Logbook | Forgets everything after a power cut | Flash memory, wear, saving safely | 4.4, 5.2 |

**Commission:** two buoys that agree on the time over a bad connection.

### 6. Watch room: many jobs at once

| | Machine | What's wrong | New ideas | Builds on |
|---|---|---|---|---|
| 6.1 | Watch desk | The alarm is late whenever the screen redraws | Tasks and schedulers (an RTOS) | 4.1, 5.2 |
| 6.2 | Ship counter | The total is slightly wrong, now and then | Race conditions, locks, queues, a second core | 2.4, 6.1 |
| 6.3 | Harbour alarm | Locks up, but only on busy nights | Priorities, deadlock, deadlines, worst-case timing | 6.2 |
| 6.4 | Storm beacon | Eats a battery a week | Sleep modes, what wakes a chip, energy budgets | 2.4, 5.3 |

**Commission:** a buoy that lasts all winter on one battery.

### 7. Lamp room: making it last

| | Machine | What's wrong | New ideas | Builds on |
|---|---|---|---|---|
| 7.1 | Lens controller | Died halfway through an update | Bootloaders, the memory map, updates that can be undone | 4.3, 5.4 |
| 7.2 | Remote switch | A stranger keeps turning it on | Signed updates, keys, thinking about who might misuse it | 5.3, 7.1 |
| 7.3 | Fog detector | Fine on the desk, fails on the rocks | Separating logic from hardware, automatic tests, logs from the field | 3.4, 6.3 |
| 7.4 | The great lamp | Every part works alone, but not together | Architecture, reading a stranger's code, every tool so far | All of it |

**Final commission:** the machine this lighthouse is missing. The learner's own idea, running on a real board.

## What changes as they progress

| Floors | Help given | Tools gained |
|---|---|---|
| 1 | Step by step, with a reason for every wrong guess | Running one line at a time, the memory boxes, the strip |
| 2 and 3 | A complaint, plus hints when asked | Breakpoints, a register view, a serial screen, the logic analyser |
| 4 and 5 | Just the complaint and the bench, with hints still there when asked | Crash reports, the memory map |
| 6 | Just the complaint and the bench | A timeline of every task, a current meter |
| 7 | Just the brief | Tests, and their own board |

**Fixed things break again.** Later on, an earlier machine returns with a different fault. This is how learners revise: no streaks and no nagging.

**The language is C.** Much of this work is still written in it. Each floor teaches only the parts it needs.

**Maths stays light.** Counting in binary is as hard as it gets before floor 4. Anything that changes over time is shown as a graph.

## Next to the living house

The [living house](../../docs/course-map.md) teaches circuits. This course teaches what goes on inside the chip, and neither needs the other. A few of the house's later gadgets, 6.3 to 6.5 and 7.1, brush past ideas that floors 1 to 6 take slowly here. Where a machine leans on a circuit, a line on the card can point to the gadget that explains it.

## Building for real

- From floor 1, a finished program uses the same function names as a real Pico, so it can be copied onto one. It's always optional.
- Real builds run from a USB lead or ordinary batteries.
- Anything at mains voltage, and anything that opens or charges a lithium cell, stays on screen.

## Left out on purpose

- Linux and other full operating systems on larger chips
- Programmable logic (FPGAs)
- Car, aircraft and medical safety standards
- Designing radio circuits
- Languages other than C

## How this was checked

The order was compared with the chapter list of [Making Embedded Systems](https://github.com/eleciawhite/making-embedded-systems), second edition. The subject of each chapter has a home here. Two deliberate differences:

- **Finding faults comes first**, not in its own chapter later on, because every machine starts broken.
- **Security and undoable updates get their own machines**, because a chip that can be reached can be misused.

Facts about pins come from the [Pico's own software kit](https://github.com/raspberrypi/pico-sdk). No teacher or working engineer has reviewed this map yet.

## Where the building has got to

**The boathouse is built**, with its four machines and its commission ([design](superpowers/specs/2026-12-25-boathouse-design.md)).

**So is the clock room** ([design](superpowers/specs/2026-12-25-clock-room-design.md)). The pretend chip has registers, a timer and interrupts, and the program's sheet has a manual page and a view of the register.

**And the weather room** ([design](superpowers/specs/2026-12-25-weather-room-design.md)). The chip can now dim, measure, print and talk to a sensor. The sheet shows the counter, the bus and the paper, and a program can be stopped at a line.

**And the engine room** ([design](superpowers/specs/2026-12-25-engine-room-design.md)). Things outside the chip now move and push back, a watchdog can restart it, and its stack can fill up. The sheet shows the plan of a state machine, and the stack, which becomes a crash report.

**And the radio room** ([design](superpowers/specs/2026-12-26-radio-room-design.md)). The chip can now listen, copy by itself, keep things in flash and lose its power. The sheet draws a list with marks where the variables point, the chart, the messages, and the flash. The commission runs the learner's program on two chips at once.

**And the watch room** ([design](superpowers/specs/2026-12-26-watch-room-design.md)). The chip can now do several jobs at once, as tasks or on its second core, with locks and queues between them, and it can sleep. The sheet draws who had the chip and when, and says who's waiting for whom. The strip draws the current, and the battery says how long it would last.

**And the lamp room** ([design](superpowers/specs/2026-12-26-lamp-room-design.md)), which is the last. The chip can now hand over to another program in its flash, and seal and check messages. Tests run on the sheet. The great lamp shines over the sea, and the last machine is the learner's own, with a page about building it for real.

**It has been checked for access** (26 December 2026): the first machine was played from start to finish by keyboard alone, and all 35 were opened to check that everything has a name and that all the words can be read against what's behind them. It was also tried with reduced motion, a high-contrast theme, wide text spacing, and windows down to 320 pixels wide. Three rules came out of it, for anything that's added later:

- **No lamp is shown flashing more than three times a second,** whatever the learner's program does. `isLamp` in `src/scene/models.ts` says which parts that covers, and `src/scene/flash.ts` in the living house does the work.
- **A line is never only a number.** A screen reader is told the words of the next line, and which line the cursor is on.
- **A picture's words say what's wrong with it,** not just what it is.

It hasn't been tried with a real screen reader, or by anybody who uses one.

**And fixed things break again** ([design](superpowers/specs/2026-12-26-returning-faults-design.md)). Twelve of the machines come back with a different fault, one at a time, each just before a machine that needs the same idea.

That's the whole map. But nobody has yet built a real machine from it, tried it as a beginner, or reviewed it as a teacher.
