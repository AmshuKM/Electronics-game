# The living house: course map

Status: proposal, 25 December 2026. The living room, the hallway and the kitchen are built ([design of the last two](superpowers/specs/2026-12-26-hallway-and-kitchen-design.md)). The music room comes next.

**Who it's for.** A curious adult who has never touched a circuit.

**Where they end up.** They can work out why a small gadget is broken, and take a gadget of their own from idea to a circuit board they could order.

**Shape.** 7 rooms, 29 broken gadgets, and 7 commissions. A commission is a design brief with no single right answer.

## How a gadget works

1. **Complaint.** Someone in the house says what's wrong, in plain words.
2. **Open it.** The gadget comes apart on the mat.
3. **Measure.** The learner finds the fault with instruments, not by guessing.
4. **Fix it.** The room gains something: light, sound, movement, warmth.
5. **What if?** They predict what a change will do, then try it.

From the fairy lights onward, the mat also flips over to show the same circuit as a schematic. Learners read schematics long before they have to draw one.

## The rooms

"Builds on" lists the gadgets whose ideas are needed first.

### 1. Living room: loops

| | Gadget | What's wrong | New ideas | Builds on |
|---|---|---|---|---|
| 1.1 | Reading lamp | Won't turn on | Complete loops, voltage, current, power | |
| 1.2 | Fairy lights | Half the string is dark | Series and parallel, resistance, testing for breaks | 1.1 |
| 1.3 | Torch | Its new LED died in a flash | Resistors, Ohm's law, LEDs, which way round parts go | 1.1, 1.2 |
| 1.4 | Toy train | Battery gauge always says full | Voltage dividers, variable resistors, how a meter can disturb what it measures | 1.2, 1.3 |

**Commission:** a book light that lasts a month of bedtimes. Adds battery capacity.

### 2. Hallway: sensing and switching

| | Gadget | What's wrong | New ideas | Builds on |
|---|---|---|---|---|
| 2.1 | Night light | Stays on all day | Light sensors, transistors as switches | 1.3, 1.4 |
| 2.2 | Doorbell | The chime cuts off instantly | Capacitors, charging and discharging | 1.4 |
| 2.3 | Stair light | Never turns itself off | Timer chips, thresholds | 2.1, 2.2 |
| 2.4 | Door alarm | Goes quiet when the door shuts again | Magnetic switches, circuits that remember | 2.1 |

**Commission:** a porch light that comes on at dusk and turns off after five minutes.

### 3. Kitchen: moving and measuring

| | Gadget | What's wrong | New ideas | Builds on |
|---|---|---|---|---|
| 3.1 | Desk fan | Destroys a transistor every time it stops | Motors, coils, protection diodes | 1.3, 2.1 |
| 3.2 | Hand mixer | Only runs flat out | Speed control with fast pulses (PWM) | 2.3, 3.1 |
| 3.3 | Fridge alarm | Chatters on and off | Temperature sensors, comparators, hysteresis | 1.4, 2.3 |
| 3.4 | Kitchen scale | The reading barely moves | Bridge circuits, op-amps, gain, feedback | 1.4, 3.3 |

**Commission:** a cooker fan that speeds up as the hob gets hotter.

### 4. Music room: signals

| | Gadget | What's wrong | New ideas | Builds on |
|---|---|---|---|---|
| 4.1 | Record player | Spins, but silent | Changing signals, frequency, the oscilloscope | 2.2, 3.4 |
| 4.2 | Tone controls | All boom, no treble | Filters | 4.1 |
| 4.3 | Amplifier | Distorts when it's loud | Clipping, output power, heat | 3.4, 4.1 |
| 4.4 | Radio | Every station at once | Tuned circuits, pulling sound out of a radio wave | 1.3, 3.1, 4.2 |

**Commission:** a small speaker for a phone.

### 5. Utility cupboard: power

| | Gadget | What's wrong | New ideas | Builds on |
|---|---|---|---|---|
| 5.1 | Wall adaptor (screen only) | Makes everything hum | Transformers, turning AC into DC, smoothing | 1.3, 2.2, 4.1 |
| 5.2 | Bench supply | Too hot to touch | Voltage regulators, getting rid of heat | 3.4, 4.3, 5.1 |
| 5.3 | Car phone charger | Output sags under load | Switching converters, efficiency | 3.1, 3.2, 5.2 |
| 5.4 | Power bank (screen only) | Cuts out when a phone is plugged in | Lithium cells, safe charging, protection | 5.3 |

**Commission:** a solar garden light that survives a winter night.

### 6. Workshop: circuits that think

| | Gadget | What's wrong | New ideas | Builds on |
|---|---|---|---|---|
| 6.1 | Combination lock | Opens for the wrong code | Logic gates, binary | 2.1, 2.4 |
| 6.2 | Digital clock | One press adds five minutes | Counters, crystals, switch bounce | 2.3, 6.1 |
| 6.3 | Thermostat | Heating flicks on and off all night | Microcontrollers, first code, turning voltages into numbers | 3.3, 6.2 |
| 6.4 | Weather station | Shows nonsense temperatures | Datasheets, how chips talk, the logic analyser | 6.3 |
| 6.5 | Wireless doorbell | Eats a battery a week | Radio modules, sleep modes, energy budgets | 5.4, 6.4 |

**Commission:** a plant pot that asks for water and runs for a year on its batteries.

### 7. Attic lab: designing for real

| | Gadget | What's wrong | New ideas | Builds on |
|---|---|---|---|---|
| 7.1 | Robot vacuum | Can't drive in a straight line | Driving motors both ways, feedback control in code | 3.2, 6.3 |
| 7.2 | Baby monitor | Crackles when the vacuum runs | Noise, grounding, decoupling, shielding | 4.4, 5.3, 6.5 |
| 7.3 | Thermostat, shrunk | Works on the mat, fails as a board | Drawing schematics, circuit board layout | 6.4, 7.2 |
| 7.4 | Greenhouse controller | Fine in spring, fails in July | Tolerances, safety margins, testing a design | 5.2, 7.3 |

**Final commission:** the gadget this house is missing. The learner's own idea, taken from a brief to board files ready to order.

## What changes as they progress

| Rooms | Help given | Tools gained |
|---|---|---|
| 1 and 2 | Step by step, with a reason for every wrong guess | Voltmeter, then resistance and current, schematic view |
| 3 and 4 | A complaint, plus hints when asked | Oscilloscope, signal generator |
| 5 and 6 | Just the complaint and the bench | Adjustable supply, code editor, logic analyser |
| 7 | Just the brief | Board layout |

**Fixed things break again.** Later on, an earlier gadget returns with a different fault. The reading lamp, for example, comes back dim because its switch has corroded. This is how learners revise: no streaks and no nagging.

**Maths stays light.** Arithmetic and rearranging a simple formula are enough. Anything that curves over time is shown as a graph.

## Building for real

- Each commission can also be built with real parts. It's always optional and never blocks progress.
- Real builds run on ordinary batteries or a ready-made USB supply.
- Anything that connects to the wall, and anything that opens or charges a lithium cell, stays on screen.
- Breadboards start in room 1. Soldering starts in room 3.

## Left out on purpose

- Transistor physics and the design of amplifiers from single transistors
- Precision and very low-noise measurement
- Programmable logic (FPGAs)
- Designing radio circuits from scratch, and very high-speed boards
- House wiring and repairing mains equipment

## How this was checked

The order was compared with the contents lists of [The Art of Electronics](https://artofelectronics.net/the-book/table-of-contents/) and [Learning the Art of Electronics](https://learningtheartofelectronics.com/about-the-book/table-of-contents/). Two deliberate differences:

- **Transistor switches come earlier**, in room 2, because a light that turns itself on is a better reason to learn them than an amplifier is.
- **Circuit board layout is added**, because it isn't among the chapters read there and the final goal depends on it.

No teacher or learner has reviewed this map yet.

## What to build first

**Release 1 is the living room** ([design](superpowers/specs/2026-12-25-living-room-design.md)): four gadgets, one commission, hosting, and progress that follows people between devices. It teaches a complete first skill, and shows whether strangers finish and understand it before anyone writes the other 25 gadgets.

Room 1 circuits hold steady, so they need only a simple simulator. From room 2 on, circuits change over time, which needs a much more capable one. That's the first big technical step after release 1.
