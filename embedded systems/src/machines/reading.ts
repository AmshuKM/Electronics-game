// The reading light: its counter goes round so soon that every level but nothing means full.
import { createChip } from '../chip/chip';
import type { Machine } from '../game/game';
import { asFound, BUTTON, early, ending, levelOn, mend, MS, OUTPUT, PICK, ran, whatIf } from './shared';

const program = `#include "pico/stdlib.h"
#include "hardware/pwm.h"

#define BUTTON 14
#define LIGHT 15

int main() {
  gpio_init(BUTTON);
  gpio_pull_up(BUTTON);

  gpio_set_function(
    LIGHT, GPIO_FUNC_PWM);
  uint slice =
    pwm_gpio_to_slice_num(LIGHT);
  pwm_set_wrap(slice, 4);  // five steps
  pwm_set_enabled(slice, true);

  int step = 0;  // 0 is off, 4 is full
  bool was = false;
  while (true) {
    bool pressed = !gpio_get(BUTTON);
    if (pressed && !was) {
      step = (step + 1) % 5;
    }
    was = pressed;
    int level = step * 25;
    pwm_set_gpio_level(LIGHT, level);
    sleep_ms(10);
  }
}`;

export const reading: Machine = {
  id: 'reading',
  name: 'reading light',
  note: "It's off, or it's blinding. I only want to read in bed, not signal to France.",
  program,
  parts: [{ kind: 'button', name: 'Button', pins: [BUTTON] }, { kind: 'lamp', name: 'Light', pins: [OUTPUT] }],
  canStop: true,
  seconds: 5,
  whatIf: ['dim'],
  trial(got) {
    const chip = createChip(got), bright: number[] = [];
    let flickers = false;
    chip.run(200 * MS);
    for (let n = 0; n <= 5; n++) {
      if (n) for (const down of [true, false]) { chip.hold(BUTTON, down); chip.run(150 * MS); }
      const from = chip.rises(OUTPUT);
      chip.run(200 * MS);
      const is = levelOn(chip, OUTPUT, 200), pulses = chip.rises(OUTPUT) - from;
      bright.push(is);
      if (is > 0.02 && is < 0.98 && !(chip.level(OUTPUT) > 0 && chip.level(OUTPUT) < 1) && pulses < 12) flickers = true; // slower than sixty times a second
    }
    const [none, ...rest] = bright, up = rest.slice(0, 4), most = Math.max(...bright), climbs = up.every((b, i) => b >= (i ? up[i - 1]! : none!) + 0.05);
    if (most < 0.02) return 'dark';
    if (flickers) return 'flickers';
    if (bright.every(b => b < 0.02 || b > 0.98)) return 'two';
    if (none! > 0.02) return 'glows';
    if (most < 0.7) return climbs || most < 0.3 ? 'dim' : 'uneven';
    if (!climbs) return 'uneven';
    return rest[4]! < 0.02 ? 'works' : 'sticks';
  },
  instead: trial => ({
    two: "Now it's still either off or full, with nothing in between.",
    dark: 'Now the light never comes on at all.',
    dim: 'Now the steps are there, but even the brightest is too dim to read by.',
    flickers: 'Now it does dim, but its pulses are so slow that you can see it flicker.',
    glows: 'Now it glows before anybody has touched it. It should start dark.',
    uneven: "Now some presses don't make it any brighter. Each step should be brighter than the last, all the way up to full.",
    sticks: 'Now it gets brighter four times, as it should. But a fifth press ought to turn it off.',
  })[trial] ?? '',
  notice: g => (asFound(g) ? [
    ...(g.running && g.presses >= 5 && !g.held ? ['pressed'] : []),
    ...(g.trail.includes(27) && g.chip.level(OUTPUT) === 1 ? ['found'] : []),
  ] : []),
  manual: {
    about: 'Fast pulses, or PWM. Pins share their counters in pairs, and each pair is called a slice.',
    entries: [
      ['pwm_gpio_to_slice_num(pin)', "Which slice a pin's counter is in."],
      ['pwm_set_wrap(slice, top)', "The counter counts from 0 up to top, then starts again at 0. It's always counting, 125 million times a second."],
      ['pwm_set_gpio_level(pin, level)', 'The pin is on while the count is below level, and off for the rest.'],
      ['pwm_set_enabled(slice, true)', 'Starts the counter.'],
    ],
  },
  steps: [
    {
      id: 'press',
      title: 'Off, or blinding',
      body: 'Each press should make it a step brighter: a quarter, a half, three quarters, full, then off again. Press Run, then press the button five times.',
      hints: ['Is there any difference between the first press and the fourth?', 'With the program running, press the Button label five times.'],
      done: g => g.did.has('pressed') || g.did.has('found'),
    },
    {
      id: 'find',
      title: 'Nothing in between',
      body: "A pin can only be on or off. So to dim a light, the chip turns it on and off far too fast to see, and changes **how much of the time** it's on. That's called **PWM**. A counter in the chip does it, over and over, and it's drawn under the program. The pin is on while the count is below the level. Press Pause, press the button, and go one line at a time until the level is set. Where does it land?",
      hints: ['Look at the picture of the counter. Is the level ever above the count?', 'With step at 1 or more, keep pressing One line until line 27 has run. Then look at the picture.'],
      done: g => g.did.has('found'),
    },
    mend(
      "The level is off the top",
      "The counter only goes from 0 to 4, so it's always below a level of 25. That keeps the pin on the whole time, and 50, 75 and 100 are no different. Let the counter go further, so that 100 is all the way up and 25 is a quarter of it. Then press Load.",
      'Counting from 0, how high does it have to go to make a hundred steps?',
      'Make line 15 say: pwm_set_wrap(slice, 99); From 0 to 99 is a hundred steps. Then press Load.',
      { sticks: ['What should step be after 4?', 'Put line 23 back to step = (step + 1) % 5; so that it goes round.'] },
    ),
    {
      id: 'works',
      title: 'Bright enough to read by',
      body: "Nothing about the pin has changed. It's still only ever on or off. But your eye can't follow anything that fast, so it sees the average. Motors, buzzers and the screens of many phones are turned down in just this way.",
      hints: ['Press it a few times, and watch the picture of the counter.', PICK],
      choices: [{ label: 'What if the counter goes up to 999?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf({
      body: 'Say the counter goes up to 999, and nothing else changes. So the fourth press still sets the level to 100. How bright will that be?',
      hint: 'How much of the count, from 0 to 999, is below 100?',
      right: 'A tenth as bright', wrong: ['Ten times as bright', 'Just as bright'],
      how: 'Change the number in `pwm_set_wrap` to 999. Press Load, then press the button four times.',
      howHints: ["It's line 15.", 'Make line 15 say pwm_set_wrap(slice, 999); Then press Load, and press the Button label four times.'],
      sheet: program.replace('pwm_set_wrap(slice, 4);  // five steps', 'pwm_set_wrap(slice, 999);'),
      seen: g => g.trial === 'dim' && g.presses >= 4 && !g.held && ran(g, 300),
      answer: "It's a tenth as bright",
      because: "The pin is on for 100 counts out of 1000. A level means nothing by itself: what matters is how much of the count it covers. A longer count has its uses, though. It gives you a thousand steps to choose from, where 99 gave you a hundred.",
    }),
    ending('The light can be turned down'),
  ],
  early: early('The light has steps in between'),
};
