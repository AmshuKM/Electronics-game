// The wind gauge: the datasheet writes its sensor's address with an extra bit on the end, and the program copies it straight in.
import { createChip } from '../chip/chip';
import type { Machine } from '../game/game';
import { asFound, early, ending, levelOn, mend, MS, OUTPUT, PICK, ran, whatIf } from './shared';
import { breeze } from './weather';

export const SDA = 4, SCL = 5;
const FULL = 60, TRUTHS = [12.5, 31, 4.2]; // knots

export const SET_UP_BUS = `  i2c_init(i2c0, 100000);
  gpio_set_function(SDA, GPIO_FUNC_I2C);
  gpio_set_function(SCL, GPIO_FUNC_I2C);
  gpio_pull_up(SDA);
  gpio_pull_up(SCL);`;
const program = `#include "pico/stdlib.h"
#include "hardware/i2c.h"
#include "hardware/pwm.h"

#define SDA 4
#define SCL 5
#define NEEDLE 15
#define SENSOR 0x90  // its address

void set_up() {
${SET_UP_BUS}

  gpio_set_function(
    NEEDLE, GPIO_FUNC_PWM);
  uint slice =
    pwm_gpio_to_slice_num(NEEDLE);
  pwm_set_wrap(slice, 599);
  pwm_set_enabled(slice, true);
}

int main() {
  set_up();
  uint8_t speed = 0x01;  // its register
  uint8_t data[2] = {0, 0};
  while (true) {
    int sent = i2c_write_blocking(
      i2c0, SENSOR, &speed, 1, true);
    int got = i2c_read_blocking(
      i2c0, SENSOR, data, 2, false);
    int tenths = data[0] << 8 | data[1];
    pwm_set_gpio_level(NEEDLE, tenths);
    sleep_ms(100);
  }
}`;

export const DATASHEET: [string, string][] = [
  ['Address, to write to it', '1001 0000, or 0x90'],
  ['Address, to read from it', '1001 0001, or 0x91'],
  ['Register 0x01', 'The wind, in tenths of a knot: the big half.'],
  ['Register 0x02', 'The wind, in tenths of a knot: the small half. Reading carries on from one register to the next.'],
];

export const wind: Machine = {
  id: 'wind',
  name: 'wind gauge',
  note: "It hasn't moved since the new sensor came. There's a gale out there. I can hear it.",
  program,
  parts: [{ kind: 'vane', name: 'Wind', pins: [SDA, SCL], states: ['breeze', 'blowing'], verb: 'Blow on its sensor' }, { kind: 'needle', name: 'Needle', pins: [OUTPUT], scale: { full: FULL, unit: 'knots' } }],
  world: () => breeze(),
  canStop: true,
  seconds: 3,
  whatIf: ['swapped'],
  trial(got) {
    const world = breeze(), chip = createChip(got, world), needle: number[] = [];
    for (const truth of TRUTHS) {
      world.knots = truth;
      chip.run(1500 * MS);
      needle.push(levelOn(chip) * FULL);
    }
    if (chip.stopped?.crashed) return 'stopped';
    if (!chip.messages.length) return 'quiet';
    if (!chip.messages.some(m => m.answered)) return 'nobody';
    if (needle.every((n, i) => Math.abs(n - TRUTHS[i]!) <= 1)) return 'works';
    if (needle.every(n => n > FULL - 0.1)) return 'swapped';
    return needle.every(n => n < 0.1) ? 'still' : 'wrong';
  },
  instead: trial => ({
    nobody: "Now it still asks for something that isn't there, and nobody answers.",
    stopped: "Now the chip stops before the needle can move. Press Run, and it says why.",
    quiet: 'Now the chip never says anything on the bus.',
    still: 'Now the sensor answers, but the needle still never moves.',
    swapped: 'Now the sensor answers, but the needle is hard over. The number is far too big.',
    wrong: "Now the sensor answers, but the needle doesn't point at the true wind.",
  })[trial] ?? '',
  notice: g => (asFound(g) ? [...(ran(g, 2500) ? ['watched'] : []), ...(g.trail.includes(30) && g.chip.messages.length ? ['found'] : [])] : []),
  manual: {
    about: "From the wind sensor's datasheet, and the chip's manual.",
    entries: [
      ...DATASHEET,
      ['An I2C address', "Has seven bits. An eighth goes after them on the wire: 0 to write, 1 to read."],
      ['i2c_write_blocking(i2c0, address, &x, 1, true)', 'Sends 1 byte. It wants the seven bits alone, and adds the eighth itself. Gives back how many bytes went, or -1 if nobody answered.'],
      ['i2c_read_blocking(i2c0, address, list, 2, false)', 'The same, but reads 2 bytes into a list.'],
    ],
  },
  steps: [
    {
      id: 'watch',
      title: "The needle won't move",
      body: "The wind sensor is a little chip of its own. Press Run, and hold its label to blow on it. The cups go round, but the needle never stirs.",
      hints: ['The needle is worked by the same fast pulses as the reading light.', 'Press Run, then wait three seconds.'],
      done: g => g.did.has('watched') || g.did.has('found'),
    },
    {
      id: 'find',
      title: 'Is anybody there?',
      body: "The two chips share a pair of wires, called an **I2C bus**. Lots of parts can sit on one, so each has an **address**, and only answers to its own. The picture under the program shows every message as it goes by. Press Pause, then go one line at a time until the chip has sent something. Who did it ask for?",
      hints: ["Look for the address in the picture, and whether anybody answered.", 'Keep pressing One line until line 30 has run.'],
      done: g => g.did.has('found'),
    },
    mend(
      'Nobody lives at 0x10',
      "Line 8 says 0x90, and that's just what the datasheet says. But look at the two addresses it gives. They only differ in the very last bit, and that bit isn't part of the address: it says whether you're writing or reading. An address has **seven** bits. The chip was given eight, so it dropped the first one and asked for 0x10. The manual has both pages.",
      'Take the last bit off 1001 0000. What number is left? The tide board can remind you how to slide bits along.',
      'Make line 8 say: #define SENSOR 0x48 Or let the chip work it out, with (0x90 >> 1). Then press Load.',
      {
        stopped: ['Something that the bus needs has gone missing.', 'Lines 11 to 15 switch the bus on, give it two pins, and hold both of them up. It needs all five.'],
        nobody: ['Write 0x90 in binary, take off the last bit, and turn it back into a number.', 'Make line 8 say: #define SENSOR 0x48'],
      },
    ),
    {
      id: 'works',
      title: 'It was talking to the wrong house',
      body: "Datasheets differ. Some give seven bits, some give eight, and it isn't always clear which. So when a part won't answer, it's worth trying the address with its last bit gone. I2C needs just two wires, however many parts are on it. Its quicker cousin, **SPI**, needs four, and another for every extra part.",
      hints: ['Blow on the sensor, and watch what it answers.', PICK],
      choices: [{ label: 'What if the two halves are swapped?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf({
      body: "A byte only goes up to 255, so the sensor sends the wind in two halves, with the big half first. The breeze is 12.5 knots, which arrives as 0 and 125. Say the program had the two the wrong way round. What would it make of that?",
      hint: 'The big half is worth 256 times as much as the small one.',
      right: '3200 knots', wrong: ['1.25 knots', '12.5 knots, just the same'],
      how: 'On line 34, swap the 0 and the 1. Press Load, then look at `tenths` in the memory boxes.',
      howHints: ["It's the line with both halves of data in it.", 'Make line 34 say: int tenths = data[1] << 8 | data[0]; Then press Load.'],
      sheet: program.replace('0x90', '0x48').replace('data[0] << 8 | data[1]', 'data[1] << 8 | data[0]'),
      seen: g => g.trial === 'swapped' && ran(g, 1200),
      answer: '3200 knots',
      because: "125 times 256 is 32,000 tenths, so the needle goes hard over. Which half comes first is called **byte order**, and there's no rule about it: this sensor sends the big half first, and plenty of others don't. When a number is wildly wrong but moves with the real thing, look here first.",
    }),
    ending('The gauge has found its sensor'),
  ],
  early: early('The needle follows the wind'),
};
