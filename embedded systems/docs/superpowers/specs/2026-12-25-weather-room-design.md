# The weather room (floor 3): design

Status: the owner approved this floor's place, machines and ideas in the [course map](../../course-map.md), and asked for it to be started on 25 December 2026. Built. The details are the builder's calls, and the ones most worth checking are listed at the end.

Companions: the [boathouse](2026-12-25-boathouse-design.md) and [clock room](2026-12-25-clock-room-design.md) designs. Their rules for the sheet, the card, the manual, the look and access hold here too.

## What this floor is for

So far a pin has only been on or off. Here the chip learns to do things in between: to dim, to measure, to write, and to talk to another chip.

**It has failed, even if it all works, when:**

- a letter salad (PWM, ADC, UART, I2C) arrives before the thing each one is for
- the printer or the bus is faked, so that a repair which wouldn't work on a real one works here
- a learner can't see why a reading is wrong, only that it is

## The machines

Any program passes if it does this on the pretend chip:

| Machine | Complaint | Fault | It works when |
|---|---|---|---|
| Reading light | "It's off, or it's blinding." | The counter only goes up to 4, so every level from 25 up means full | Each press is brighter than the last, up to nearly full, then off, with no flicker |
| Thermometer | "It can't make up its mind, and I never get a half." | It believes every single reading, and divides away the fraction | The needle stays within half a degree of the truth at three temperatures |
| Weather log | "It's all squiggles." | It sends twice as fast as the printer listens. And once you can read it, its total is wrong | The paper can be read, and the sums on it add up |
| Wind gauge | "It hasn't moved since the new sensor came." | The datasheet gives an eight-bit address, and the chip wants seven | The needle follows the wind |

Each one ends with a prediction:

| Machine | What if? | What happens |
|---|---|---|
| Reading light | The counter goes up to 999 | Full is only a tenth as bright |
| Thermometer | It averages 1000 readings | The sum no longer fits in an `int`, and the needle goes wild |
| Weather log | It prints every time round the inside loop | Printing takes time, so an hour lasts far longer |
| Wind gauge | The two halves of the speed are swapped | 12.5 knots turns into 3200 |

**The commission: a weather station** that says when to bring the boats in. It prints the wind about once a second. Its signal lights when the wind stays strong, takes no notice of a single gust, and goes out again without flickering. Reading the sensor is already written, so the learner's work is the deciding.

## What's new on the sheet

- **The counter,** drawn as it climbs and starts again, with the level across it and the pin's on and off underneath. It's left out where a needle already shows the same thing.
- **The paper,** with whatever the printer made of what it was sent.
- **The bus,** which is a small logic analyser: who the chip asked for, whether anyone answered, and what was said. The weather station leaves it out, to make room for the paper.
- **Stopping at a line.** Click a line's number, or put the cursor on it and press Stop here. Run then stops when it gets there.

## What the pretend chip learned

- **Text and lists:** `printf` with whole numbers and letters, `uint8_t` and `uint16_t`, and lists such as `uint8_t data[2]`. Going off the end of a list stops the chip and says so. A real one would carry on and use whatever is next to it, and the message says that too.
- **PWM:** a counter for each pair of pins, with its wrap and levels.
- **The ADC:** twelve bits, with a little noise on every reading.
- **The serial port:** real bits on the pin, at whatever speed the program asks for. The printer listens at 9600 and prints what it hears, so gibberish is worked out, not made up. Sending takes time, and a full queue makes the program wait.
- **I2C:** addresses, answers, registers, and the need for both wires to be held up. An address that's too long loses its top bit, as it does on the real chip.

## Where it is

The tower's second floor, above the clock room, with its own wall that slides away. There are stairs up and down.

## Not in this release

- Decimals. `float` still gets a suggestion to use whole numbers, because doing without them is part of the thermometer's lesson
- SPI, beyond a mention
- Receiving over serial, and text held in variables

## How we'll check it

As for the clock room: tests for each new part of the chip, for the fault, several repairs and near misses of each machine, and for every story from first card to last. Then the whole floor is played in a browser at desktop and phone size, and the two floors below are checked again.

## Calls made while writing this up

1. The weather log measures rain. Tipping its bucket is a press, so it builds on what the learner knows.
2. The thermometer's needle and the wind gauge's are worked by PWM, so the reading light comes first.
3. The temperature sensor behaves like a real part, the TMP36. The wind sensor and its datasheet are made up.
4. Serial and bus timings are real. A line of C still takes 20 microseconds.
5. The printer's odd characters are the ones that old PC printers had, so its squiggles are what a real one might have printed.
6. The bus view doesn't cover SPI, and there's no way yet to look back through old messages.
