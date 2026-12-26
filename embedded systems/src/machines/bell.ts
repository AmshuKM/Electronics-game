// The doorbell: a pressed button reads 0, so its question is the wrong way round.
import type { Machine } from '../game/game';
import { asFound, BUTTON, early, ending, mend, MS, OUTPUT, PICK, ran, stretches, tryOut, whatIf } from './shared';

export const bell: Machine = {
  id: 'bell',
  name: 'doorbell',
  note: "It rings until somebody presses it, and then it stops. I've put a sock round it.",
  program: `#include "pico/stdlib.h"

#define BUTTON 14
#define BELL 15

int main() {
  gpio_init(BELL);
  gpio_set_dir(BELL, GPIO_OUT);
  gpio_init(BUTTON);
  gpio_pull_up(BUTTON);

  while (true) {
    if (gpio_get(BUTTON)) {
      gpio_put(BELL, 1);  // ring
    } else {
      gpio_put(BELL, 0);  // quiet
    }
    sleep_ms(10);
  }
}`,
  parts: [{ kind: 'button', name: 'Button', pins: [BUTTON] }, { kind: 'bell', name: 'Bell', pins: [OUTPUT] }],
  seconds: 5,
  whatIf: ['always'],
  trial(program) {
    const high = stretches(tryOut(program, 400, 700, 1700, 400, 1700)).filter(s => s.level);
    const rings = (from: number, to: number) => high.some(s => s.from < to * MS && s.from + s.lasts > from * MS);
    const idle = rings(100, 400), first = rings(550, 1100), after = rings(2600, 2800), second = rings(2950, 3200), end = rings(4700, 4900);
    if (idle) return first && second ? 'always' : 'backwards';
    if (!first && !second) return after || end ? 'sticks' : 'never';
    if (after || end) return 'sticks';
    return first && second ? 'works' : 'once';
  },
  instead: trial => ({
    backwards: "Now it rings when nobody's there, and stops when somebody presses the button.",
    always: 'Now it rings all the time, whether anybody presses the button or not.',
    never: "Now it stays quiet, even while somebody's pressing the button.",
    sticks: 'Now it carries on ringing long after the button has been let go.',
    once: "Now it doesn't ring for every visitor. Out of two presses, it only answered one.",
  })[trial] ?? '',
  notice: g => {
    if (!asFound(g)) return [];
    const up = !g.held && g.trail.includes(14), down = g.held && g.trail.includes(16);
    return [
      ...(g.running && g.held && !g.chip.level(OUTPUT) && g.chip.now > 50 * MS ? ['heard'] : []),
      ...(up ? ['up'] : []), ...(down ? ['down'] : []),
      ...((up && g.did.has('down')) || (down && g.did.has('up')) ? ['found'] : []),
    ];
  },
  steps: [
    {
      id: 'listen',
      title: 'It rings by itself',
      body: 'Press Run. Then press the button on the mat, hold it for a moment, and let go.',
      hints: ['The button on the mat has a label that says Button.', 'With the program running, press and hold the Button label, then let go.'],
      done: g => g.did.has('heard') || g.did.has('found'),
    },
    {
      id: 'step',
      title: "It's exactly backwards",
      body: "It rings when nobody's there, and stops when somebody is. Press Pause, then go one line at a time and see where line 13 sends the chip. Do it once with the button up, and once with it down.",
      hints: ['While the chip is paused, the button stays down until you press it again.', 'With the button up, press One line until line 14 has run. Then press the button, and carry on until line 16 has run.'],
      done: g => g.did.has('found'),
    },
    {
      id: 'blame',
      title: 'What is line 13 really asking?',
      body: 'The button joins pin 14 to ground, so the pin reads **0** while it\'s pressed. While it\'s up, `gpio_pull_up` holds the pin at **1**. An `if` goes ahead on anything but 0. So what does `if (gpio_get(BUTTON))` ask?',
      hints: ['When does pin 14 read 1?', 'Pin 14 reads 1 while the button is up.'],
      choices: [
        { label: 'Is the button pressed?', reply: "It looks that way. But a pressed button reads 0, and 0 sends the chip to the else." },
        { label: 'Is the button up?', did: 'blamed' },
        { label: 'Is the bell ringing?', reply: 'The bell is on pin 15. This line reads pin 14, the button.' },
      ],
      done: g => g.did.has('blamed'),
    },
    mend(
      'Turn the question round',
      "In C, `!` means **not**. So `!gpio_get(BUTTON)` is true when the pin reads 0, which is when somebody's pressing. Change line 13, then press Load. Swapping the two orders round would work as well.",
      'Line 13 needs to ask the opposite question.',
      'Make line 13 say: if (!gpio_get(BUTTON)) { Then press Load.',
    ),
    {
      id: 'works',
      title: 'It rings for visitors',
      body: 'Try the button. One that reads 0 when it\'s pressed is called **active low**. It sounds backwards, but it\'s very common: many chips can hold a pin up by themselves but not down, so the button gets wired to ground.',
      hints: ['Watch both pins on the strip while you press.', PICK],
      choices: [{ label: 'What if nothing holds the pin up?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf({
      body: 'Say you take out the `gpio_pull_up` line, and nobody touches the button. What will the bell do?',
      hint: 'What will pin 14 read, with nothing holding it up?',
      right: 'Ring all the time', wrong: ['Stay quiet', 'Ring now and then'],
      how: 'Put `//` in front of the `gpio_pull_up` line. Press Load, and leave the button alone.',
      howHints: ["It's the last line before the loop.", 'Type // at the start of line 10, then press Load.'],
      seen: g => g.trial === 'always' && !g.held && !g.chip.level(BUTTON) && ran(g, 1000),
      answer: 'It rings all the time',
      because: 'This chip starts every pin with a weak pull **down**, so pin 14 reads 0, just as if somebody were pressing. Plenty of other chips leave it loose, and a loose pin can read anything. So never leave it to luck: say which way an idle pin should go.',
    }),
    ending('The doorbell works again'),
  ],
  early: early('The bell rings when it should'),
};
