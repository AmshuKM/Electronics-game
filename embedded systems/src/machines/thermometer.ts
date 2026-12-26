// The thermometer: it believes every single reading, and throws away what comes after the point.
import { createChip } from '../chip/chip';
import type { Machine } from '../game/game';
import { asFound, early, ending, levelOn, mend, MS, OUTPUT, PICK, ran, whatIf } from './shared';
import { air } from './weather';

const FULL = 40, TRUTHS = [18.4, 22.7, 14.3]; // degrees
const SETTLES = 10_000; // milliseconds: a slow, smooth average is as good a cure as any

const program = `#include "pico/stdlib.h"
#include "hardware/adc.h"
#include "hardware/pwm.h"

#define SENSOR 26
#define NEEDLE 15

void set_up() {
  adc_init();
  adc_gpio_init(SENSOR);
  adc_select_input(0);  // that's pin 26

  gpio_set_function(
    NEEDLE, GPIO_FUNC_PWM);
  uint slice =
    pwm_gpio_to_slice_num(NEEDLE);
  pwm_set_wrap(slice, 399);
  pwm_set_enabled(slice, true);
}

int main() {
  set_up();
  while (true) {
    int raw = adc_read();
    int mv = raw * 3300 / 4096;
    int degrees = (mv - 500) / 10;

    // the needle works in tenths
    int tenths = degrees * 10;
    pwm_set_gpio_level(NEEDLE, tenths);
    sleep_ms(50);
  }
}`;
const averaged = (many: number) => program
  .replace('    int raw = adc_read();\n    int mv = raw * 3300 / 4096;\n    int degrees = (mv - 500) / 10;\n', `    int sum = 0;\n    for (int i = 0; i < ${many}; i++) {\n      sum += adc_read();\n    }\n    int mv = sum * 3300 / ${many} / 4096;\n`)
  .replace('degrees * 10', 'mv - 500');

export const thermometer: Machine = {
  id: 'thermometer',
  name: 'thermometer',
  note: "It can't make up its mind. Eighteen, nineteen, eighteen, seventeen. And I never get a half.",
  program,
  parts: [{ kind: 'probe', name: 'Sensor', pins: [26], states: ['in the air', 'in your hand'], verb: 'Warm its sensor' }, { kind: 'needle', name: 'Needle', pins: [OUTPUT], scale: { full: FULL, unit: '\u00b0C' } }],
  world: air,
  canStop: true,
  seconds: 5,
  whatIf: ['wild'],
  trial(got) {
    const world = air(), chip = createChip(got, world), seen: number[][] = [];
    for (const truth of TRUTHS) {
      world.degrees = truth;
      chip.run(SETTLES * MS);
      seen.push(Array.from({ length: 30 }, () => { chip.run(60 * MS); return levelOn(chip) * FULL; }));
    }
    const all = seen.flat(), mean = (n: number[]) => n.reduce((a, b) => a + b, 0) / n.length;
    if (all.every(v => v < 0.05)) return 'dead';
    if (seen.every(s => s.every(v => v > FULL - 0.05 || v < 0.05))) return 'wild';
    if (Math.max(...all) - Math.min(...all) < 0.05) return 'stuck';
    const out = seen.map((s, i) => Math.abs(mean(s) - TRUTHS[i]!)), jumps = seen.some(s => Math.max(...s) - Math.min(...s) > 0.75), whole = all.filter(v => Math.abs(v - Math.round(v)) < 0.02).length > all.length / 2; // a few are caught as the needle moves
    if (Math.max(...out) > 1.3) return 'wrong';
    if (whole) return jumps ? 'both' : 'steps';
    if (jumps) return 'jumps';
    return seen.every((s, i) => s.every(v => Math.abs(v - TRUTHS[i]!) <= 0.5)) ? 'works' : 'wrong';
  },
  instead: trial => ({
    both: 'Now it still jumps about, and it still only ever shows whole degrees.',
    jumps: 'Nearly. Now it can show part of a degree, but it still jumps about.',
    steps: "Nearly. Now it's steady, but it still only ever shows whole degrees.",
    dead: 'Now the needle never leaves nothing.',
    wild: 'Now the needle is hard over, whatever the temperature is.',
    stuck: "Now the needle stays put, even when it gets warmer.",
    wrong: "Now the needle doesn't point at the true temperature.",
  })[trial] ?? '',
  notice: g => (asFound(g) ? [...(ran(g, 4000) ? ['watched'] : []), ...(g.trail.filter(line => line === 24).length >= 2 ? ['found'] : [])] : []),
  manual: {
    about: "Measuring, with the ADC. The sensor is a TMP36. It gives 500 millivolts at 0 degrees, and 10 more for each degree.",
    entries: [
      ['adc_read()', 'Measures the pin. 0 means no volts, and 4095 means 3.3 volts. Each reading is a little out, one way or the other.'],
      ['raw * 3300 / 4096', 'Turns a reading into millivolts, which are thousandths of a volt.'],
      ['a / b', 'With whole numbers, anything after the point is thrown away: 39 / 10 is 3.'],
      ['int', 'Holds up to 2147483647.'],
    ],
  },
  steps: [
    {
      id: 'watch',
      title: "It can't make up its mind",
      body: "Press Run, and watch the needle for a few seconds. The room isn't getting any warmer or cooler. Then hold the sensor in your hand, and see that it does know the difference.",
      hints: ["The label under the needle says what it's pointing at.", 'Press Run, then wait four seconds.'],
      done: g => g.did.has('watched') || g.did.has('found'),
    },
    {
      id: 'find',
      title: 'The same air, a different answer',
      body: 'Pin 26 can do more than on and off. A part of the chip called the **ADC** measures the voltage on it, and gives a number from 0 to 4095. Press Pause, and go round the loop twice, one line at a time. Watch what `raw` is each time. Then watch what gets lost between `mv` and `tenths`.',
      hints: ['How much does raw change from one time to the next? What does that do to the needle?', 'Keep pressing One line until line 24 has run twice.'],
      done: g => g.did.has('found'),
    },
    mend(
      'Two things at once',
      "Every measurement has a little **noise** in it, too high one time and too low the next. This program takes one and believes it. Take lots, find the average, and the noise cancels itself out. The other trouble is line 26: it divides by 10, and whole numbers throw away the rest. But the sensor gives 10 millivolts for a degree, so 1 millivolt is already a tenth. There's no need to divide.",
      'Add up 64 readings in a loop, then divide by 64. And work in tenths all the way: how many millivolts above 500 is it?',
      'In place of line 24, write int sum = 0; for (int i = 0; i < 64; i++) sum += adc_read(); Make line 25 say int mv = sum * 3300 / 64 / 4096; Take out line 26, and make line 29 say int tenths = mv - 500; Then press Load.',
      {
        jumps: ['One reading in a row of 64 can be a long way out, and it hardly matters.', 'In place of the line with adc_read, write int sum = 0; for (int i = 0; i < 64; i++) sum += adc_read(); Then use sum * 3300 / 64 / 4096 for the millivolts.'],
        steps: ['Where is the last place that the number still has its tenths?', 'Take out the line that divides by 10, and make tenths mv - 500.'],
        both: ['There are two things to change. Start with whichever you like.', 'For the jumping, average 64 readings. For the tenths, take out the line that divides by 10, and make tenths mv - 500.'],
      },
    ),
    {
      id: 'works',
      title: 'Eighteen and a half, or near enough',
      body: "The readings are as noisy as ever, but there are plenty of them, and the errors cancel. And no decimals were needed: count in tenths, and a half is just a 5. Small chips do nearly all their sums like this, because whole numbers are quick and exact.",
      hints: ['Hold the sensor again, and watch the needle climb smoothly.', PICK],
      choices: [{ label: 'What if it averages 1000?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf({
      body: 'If 64 readings are good, 1000 should be better. Say you add up 1000, multiply by 3300, then divide by 1000 and 4096. What will the needle do?',
      hint: "The manual says how much an int can hold. How big does the sum get?",
      right: 'Go badly wrong', wrong: ['Be steadier still', 'Be right, but slower'],
      how: 'Change both of the 64s to 1000, and press Load.',
      howHints: ['One is in the loop, and the other is where you divide.', 'Press Write it for me, then Load.'],
      sheet: averaged(1000),
      seen: g => g.trial === 'wild' && ran(g, 1200),
      answer: 'It goes badly wrong',
      because: "Each reading here is about 850, so a thousand of them make 850,000. Times 3300, that's 2.8 billion, and an `int` stops at 2.1 billion. The sum **overflowed**, as the tide board did at 16, and came out as nonsense. The answer would have fitted easily. It was a step on the way that didn't.",
    }),
    ending('The thermometer has made up its mind'),
  ],
  early: early('The needle is steady, and right to a fraction of a degree'),
  back: {
    after: 'radio',
    note: "It's steady now, I'll say that. But it goes from sixteen to nineteen in one go, as if there were nothing in between.",
    program: averaged(64).replace('    int mv = sum * 3300 / 64 / 4096;', '    int raw = sum / 64;\n    // near enough to 3300 / 4096\n    int mv = raw / 41 * 33;'),
    hints: [
      'Say raw is 850, and work out line 30 by hand, a step at a time. What is 850 / 41, to a chip that throws away whatever comes after the point?',
      'Multiply first, and divide last. Make line 30 say: int mv = raw * 33 / 41; Then press Load.',
    ],
    was: "850 / 41 is 20 and a bit, and a whole number drops the bit. Then multiplying by 33 makes what's missing 33 times as big, so the needle could only move in jumps of more than three degrees. The simpler fraction was a good idea. Smaller numbers are further from overflowing, and 33 / 41 really is near enough. But **multiply first, and divide last**. The chart recorder measures with the same part of the chip, hundreds of times a second.",
  },
};
