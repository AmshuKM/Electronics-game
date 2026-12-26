// The watch desk: one loop looks after an alarm and a slow screen, and while it draws, nobody is watching the button.
import { createChip } from '../chip/chip';
import { createPrinter } from '../chip/world';
import type { Machine } from '../game/game';
import { SPEED } from './log';
import { asFound, BUTTON, early, ending, mend, MS, OUTPUT, PICK, ran, whatIf } from './shared';

const SCREEN = 12;
const program = `#include <stdio.h>
#include "pico/stdlib.h"

#define SCREEN 12
#define BUTTON 14
#define BELL 15

void set_up() {
  stdio_uart_init_full(
    uart0, 9600, SCREEN, -1);
  gpio_init(BUTTON);
  gpio_pull_up(BUTTON);
  gpio_init(BELL);
  gpio_set_dir(BELL, GPIO_OUT);
}

// the bell rings while it's held down
void watch_button() {
  gpio_put(BELL, !gpio_get(BUTTON));
}

// the whole screen, one row at a time
void redraw() {
  printf("--- ships in sight ---\\n");
  for (int row = 1; row <= 8; row++) {
    printf("%d  .   ~   .   ~  ", row);
    printf(" .   ~   .   ~\\n");
  }
}

int main() {
  set_up();
  while (true) {
    for (int i = 0; i < 70; i++) {
      watch_button();
      sleep_ms(10);
    }
    redraw();
  }
}`;
const DRAWS = 24; // the first line of the function that takes so long
const LOOP = program.slice(program.indexOf('  while (true) {\n    for (int i'), program.lastIndexOf('}'));
export const TASKS = `#include "FreeRTOS.h"
#include "task.h"

void button_task(void *unused) {
  while (true) {
    watch_button();
    vTaskDelay(pdMS_TO_TICKS(10));
  }
}

void screen_task(void *unused) {
  while (true) {
    redraw();
    vTaskDelay(pdMS_TO_TICKS(700));
  }
}`;
const STARTS = (button: number, screen: number) => `  xTaskCreate(button_task, "button",
    256, NULL, ${button}, NULL);
  xTaskCreate(screen_task, "screen",
    256, NULL, ${screen}, NULL);
  vTaskStartScheduler();
`;
const shared = (button: number, screen: number) => program.replace('int main() {', `${TASKS}\n\nint main() {`).replace(LOOP, STARTS(button, screen));

const SOON = 60; // milliseconds from the button to the bell

export const desk: Machine = {
  id: 'desk',
  name: 'watch desk',
  note: "When there's somebody in the water, I need that bell now. Mostly I get it now. Sometimes I get it a bit later, and once I didn't get it at all.",
  program,
  parts: [
    { kind: 'screen', name: 'Screen', pins: [SCREEN] },
    { kind: 'button', name: 'Alarm', pins: [BUTTON] },
    { kind: 'bell', name: 'Bell', pins: [OUTPUT] },
  ],
  world: () => ({ printer: createPrinter(SCREEN, SPEED) }),
  canStop: true,
  shows: 'jobs',
  seconds: 4,
  whatIf: ['late'],
  trial(got) {
    const printer = createPrinter(SCREEN, SPEED), chip = createChip(got, { printer }), rings = () => chip.level(OUTPUT) > 0, waits: number[] = [];
    let early = false, long = false;
    /** How long until the bell is as it should be, or Infinity if it's not in time. */
    const until = (on: boolean, ms: number) => { for (let t = 0; t < ms; t += 2) { chip.run(2 * MS); if (rings() === on) return t + 2; } return Infinity; };
    for (let ms = 0; ms < 500; ms += 10) { chip.run(10 * MS); early ||= rings(); }
    for (let i = 0; i < 9; i++) {
      chip.run(240 * MS); // so that each one comes at another moment of the screen's round
      early ||= rings();
      chip.hold(BUTTON, true);
      const took = until(true, 180);
      waits.push(took);
      if (took < Infinity) chip.run((180 - took) * MS);
      chip.hold(BUTTON, false);
      long ||= until(false, 110) === Infinity;
    }
    if (chip.stopped?.crashed) return 'crashes';
    if (early) return 'rings';
    if (waits.every(w => w === Infinity)) return 'deaf';
    if (waits.some(w => w > SOON) || long) return 'late';
    return printer.text(chip.now).length < 600 ? 'blank' : 'works';
  },
  instead: trial => ({
    late: 'The bell is still late now and then, or never rings at all.',
    deaf: 'Now the bell never rings.',
    rings: 'Now the bell rings when nobody has pressed anything.',
    blank: 'Nearly. The bell is never late now, but the screen hardly ever gets drawn, and somebody has to watch that too.',
    crashes: 'Now the chip crashes.',
  })[trial] ?? '',
  notice: g => (asFound(g) ? [...(g.presses >= 3 && ran(g, 2500) ? ['watched'] : []), ...(g.trail.filter(line => line >= DRAWS && line <= 28).length >= 6 ? ['found'] : [])] : []),
  manual: {
    about: "FreeRTOS lets a chip do several jobs as if it had a chip for each. Each job is a task: a function that goes round for ever. A scheduler decides which of them runs.",
    entries: [
      ['#include "FreeRTOS.h"', 'Goes first, and then "task.h".'],
      ['void job(void *unused) { while (true) { } }', "A task. It must never come to its end. None of these uses what's in the brackets."],
      ['xTaskCreate(job, "job", 256, NULL, 2, NULL);', 'Makes a task. "job" is its name, 256 is how much stack it gets, in lots of four bytes, and 2 is its priority: a bigger number is more important.'],
      ['vTaskStartScheduler();', 'Starts sharing out the turns. main never gets past this line.'],
      ['vTaskDelay(pdMS_TO_TICKS(10));', 'Lets the others have the chip for 10 ms.'],
      ['Who runs?', 'The most important task that is ready. It takes the chip from a less important one at once, wherever that one has got to.'],
    ],
  },
  steps: [
    {
      id: 'watch',
      title: 'Now, or a bit later, or not at all',
      body: "The bell should ring for as long as the alarm button is down. The same chip also draws a screen, one letter at a time, about once a second. Press Run, then press the alarm quite a few times. Is the bell always there?",
      hints: ['Quick taps show it best. The strip shows the button and the bell, one above the other.', 'Press Run, then tap the Alarm label over and over for about four seconds.'],
      done: g => g.did.has('watched') || g.did.has('found'),
    },
    {
      id: 'find',
      title: 'What is it doing instead?',
      body: "Now and then the bell doesn't come. Find out what the chip is busy with when that happens, and how long it takes over it.",
      hints: ['The strip draws the wire to the screen as well. What is happening on it when the bell is late?', `Put the cursor on line ${DRAWS} and press Stop here, then Run. When it stops, press One line six times or more.`],
      done: g => g.did.has('found'),
    },
    {
      ...mend(
        'Two jobs, and one pair of hands',
        "Drawing the screen takes 300 ms, and `watch_button` isn't called once in all that time. You could chop the drawing into pieces and look at the button in between. But every new job makes that harder. So let each one be a **task** of its own, as if it had the chip to itself. A **scheduler** shares out the turns, and a more important task can take over in the middle of a less important one. The timeline under the program shows who runs when.",
        'Two tasks: one looks at the button every 10 ms, and the other draws. Which of them can least afford to wait?',
        'Press Give me two tasks. Then in main, in place of the whole while loop, write xTaskCreate(button_task, "button", 256, NULL, 2, NULL); xTaskCreate(screen_task, "screen", 256, NULL, 1, NULL); vTaskStartScheduler(); and press Load.',
        {
          late: ['Is one task more important than the other? Is it the right one?', "Give button_task the bigger priority: 2, and 1 for screen_task. It's the fifth thing in the brackets of xTaskCreate."],
          deaf: ['Has the scheduler been started? And does the button have a task?', 'main should make both tasks, then call vTaskStartScheduler();'],
          blank: ['Does the button task ever let the other one have a turn?', 'Inside button_task, after watch_button(); write vTaskDelay(pdMS_TO_TICKS(10));'],
        },
      ),
      choices: [{ label: 'Give me two tasks', adds: TASKS }],
    },
    {
      id: 'works',
      title: 'Now means now',
      body: g => `${/xTaskCreate/.test(g.loaded) ? "Look at the timeline. The screen has the chip for nearly all of the time that it's drawing, and every 10 ms the button takes it back, for a moment too short to notice. Neither task knows about the other." : "The bell never waits for the screen any more. The other way is to give each job a **task** of its own, and let a scheduler share out the turns. It's in the manual, and it's what people reach for when there are more than two or three jobs."} That's how a phone can play music, look for messages and draw the time, all at once.`,
      hints: ['Hold the alarm down through a whole redraw, and watch the timeline.', PICK],
      choices: [{ label: 'What if the screen matters more?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf({
      body: 'Say you swap the two priorities, so that the screen has 2 and the button has 1. What will happen to the bell?',
      hint: 'While the screen is being drawn, is the screen task ever waiting for anything but the wire?',
      right: "It's late again", wrong: ['Nothing, they still take turns', 'It never rings'],
      how: 'Swap the 1 and the 2, press Load, and tap the alarm a few times.',
      howHints: ["They're the fifth things in the brackets of xTaskCreate.", 'Press Write it for me, then Load. Tap the Alarm label for about four seconds.'],
      sheet: shared(1, 2),
      seen: g => g.trial === 'late' && g.presses >= 3 && ran(g, 2000),
      answer: "It's late again",
      because: "The scheduler does just what it's told: the most important task that has something to do gets the chip. While it draws, the screen always has something to do. So a task that takes a long time should have a low priority, and one that needs to be quick, and is soon done, a high one. It's not about which job matters more. It's about which one can't wait.",
    }),
    ending('The bell never waits'),
  ],
  early: early('The bell rings the moment the button goes down'),
};
