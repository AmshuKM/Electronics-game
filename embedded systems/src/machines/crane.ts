// The supply crane: a function that calls itself for the next crate, and so never finishes with the last one.
import { createChip, STACK } from '../chip/chip';
import { createPrinter } from '../chip/world';
import type { Machine } from '../game/game';
import { PRINTER, SPEED } from './log';
import { hook, MOTOR } from './machinery';
import { early, ending, mend, MS, PICK, whatIf } from './shared';

const program = `#include <stdio.h>
#include "pico/stdlib.h"
#include "hardware/pwm.h"

#define PRINTER 12
#define HOOK 15
#define STEPS 32

void set_up() {
  stdio_uart_init_full(
    uart0, 9600, PRINTER, -1);
  gpio_set_function(
    HOOK, GPIO_FUNC_PWM);
  uint slice =
    pwm_gpio_to_slice_num(HOOK);
  pwm_set_wrap(slice, 99);
  pwm_set_enabled(slice, true);
}

void lift(int crate) {
  int power[STEPS];  // a gentle start
  for (int i = 0; i < STEPS; i++) {
    power[i] = 100 * (i + 1) / STEPS;
  }
  for (int i = 0; i < STEPS; i++) {
    pwm_set_gpio_level(HOOK, power[i]);
    sleep_ms(15);
  }
  pwm_set_gpio_level(HOOK, 0);
  printf("Crate %d is up\\n", crate);
  sleep_ms(400);

  lift(crate + 1);  // on to the next
  printf("That's all of them\\n");
}

int main() {
  set_up();
  lift(1);
}`;
const AGAIN = 33; // the line that calls lift from inside lift
const looped = program.replace("\n  lift(crate + 1);  // on to the next\n  printf(\"That's all of them\\n\");\n", '').replace('  lift(1);', '  for (int n = 1; true; n++) {\n    lift(n);\n  }');

const CRATES = 30, LONGEST = 45; // seconds
const isAsFound = (loaded: string) => loaded === program;

export const crane: Machine = {
  id: 'crane',
  name: 'supply crane',
  note: "It's lovely for the first dozen crates. Then it drops dead, always at about the same place, and I'm left with a boatful.",
  program,
  parts: [
    { kind: 'printer', name: 'Printer', pins: [PRINTER] },
    { kind: 'crane', name: 'Crane', pins: [MOTOR], tells: (chip, { done = 0 }) => [`Crane: ${done} ${done === 1 ? 'crate' : 'crates'}`, chip.level(MOTOR) > 0] },
  ],
  world: () => Object.assign(hook(), { printer: createPrinter(PRINTER, SPEED) }),
  canStop: true,
  stack: true,
  seconds: 8,
  whatIf: ['at once'],
  trial(got) {
    const crates = hook(), printer = createPrinter(PRINTER, SPEED), chip = createChip(got, Object.assign(crates, { printer })), deepest: number[] = [];
    for (let ms = 0; ms < LONGEST * 1000 && crates.done < CRATES && !chip.stopped; ms += 20) {
      chip.run(20 * MS);
      deepest[crates.done] = Math.max(deepest[crates.done] ?? 0, chip.calls().reduce((n, f) => n + f.bytes, 0));
    }
    if (chip.stopped?.crashed) return crates.done > 1 ? 'crashes' : 'at once';
    if (crates.done < 1) return 'still';
    if (chip.stopped || crates.done < 3) return 'stops';
    if (Math.max(...deepest.slice(-4)) > Math.max(...deepest.slice(1, 5))) return 'later';
    if (crates.done < CRATES) return 'slow';
    const counted = [...printer.text(chip.now).matchAll(/\d+/g)].map(Number);
    return counted.length > 10 && counted.every((n, i) => !i || n === counted[i - 1]! + 1) ? 'works' : 'numbers';
  },
  instead: trial => ({
    crashes: 'It still runs out of memory after a while.',
    'at once': 'Now it runs out of memory before it has lifted a second crate.',
    still: "Now it doesn't lift anything.",
    stops: 'Now it lifts a crate, then stops for good.',
    later: "It lasts longer now. But every crate still leaves a bit more on the stack, so it's only a matter of time.",
    slow: 'Now it works, but so slowly that the boat would miss the tide.',
    numbers: "Nearly. It lifts crate after crate, but the numbers it prints don't count up one at a time.",
  })[trial] ?? '',
  notice: g => (!isAsFound(g.loaded) ? [] : [...(g.chip.stopped?.crashed ? ['watched'] : []), ...(!g.chip.stopped && g.trail.includes(AGAIN) ? ['found'] : [])]),
  manual: {
    about: 'Where a program keeps things. This chip has 264 kilobytes of memory, and sets two of them aside for the stack.',
    entries: [
      ['The stack', `${STACK} bytes. When a function is called, it takes a piece for its variables and for the way back. When it finishes, it gives the piece back.`],
      ['Above main', "Variables made outside every function aren't on the stack. They have a place of their own, for as long as the program runs."],
      ['int', 'Takes 4 bytes. So int power[32] takes 128.'],
      ['When the stack is full', "This chip stops and says so. A real one usually doesn't notice. It runs on over whatever is next in its memory, and goes wrong a little later, somewhere else."],
    ],
  },
  steps: [
    {
      id: 'watch',
      title: 'A dozen crates, then nothing',
      body: "Nobody has to press anything here. The crane lifts crate after crate, and prints a line for each. Press Run, and let it work until it stops. It takes about twelve seconds.",
      hints: ['You can do something else while it runs. It will still be there.', 'Press Run, then wait for it to crash.'],
      done: g => g.did.has('watched') || g.did.has('found'),
    },
    {
      id: 'find',
      title: 'It left a report',
      body: "It ran out of memory. Under the program is the **stack**, where functions keep their variables until they've finished. After a crash, it's the chip's **crash report**: every function that hadn't finished, and the line that each one had got to. Read it. Then start again, and catch the program in the act.",
      hints: ['How many times is lift in the report? Which line were they all on?', "Press Restart, then Pause. Put the cursor on line 33 and press Stop here, then Run. When it stops, press One line, and watch the stack."],
      done: g => g.did.has('found'),
    },
    mend(
      'It never comes back',
      "Line 33 calls `lift` from inside `lift`. That's allowed, and it's called **recursion**. But the first lift can't finish until the second one does, and the second is waiting for the third. Each holds on to its own `power` list, and the crate number, and its place in the program. After fourteen of them, the stack is full.",
      'Doing something again and again is a job for a loop. Which function should the loop be in?',
      'Delete lines 33 and 34. Then in main, in place of lift(1); write for (int n = 1; true; n++) lift(n); and press Load.',
      {
        later: ['Making each piece smaller only puts off the day. Does the stack ever get any shorter?', 'Take lift(crate + 1); out of lift. Then in main, write for (int n = 1; true; n++) lift(n);'],
        stops: ['What should call lift for the second crate?', 'In main, write for (int n = 1; true; n++) lift(n);'],
        numbers: ['lift is told which crate it is, in its brackets.', 'In main, write for (int n = 1; true; n++) lift(n); so that each crate gets a number of its own.'],
        'at once': ['How many bytes does that list take? How many has the stack got?', 'Put STEPS back to 32.'],
      },
    ),
    {
      id: 'works',
      title: 'Crate after crate',
      body: "Watch the stack now. It fills when `lift` is called, and empties when it finishes, and it's never any deeper than the first time. That's how you can tell it will still be working next year. A fault that takes an hour to show is often something being used up a little at a time.",
      hints: ['Stop it at a line inside lift, and look at the stack. Then stop it at a line in main.', PICK],
      choices: [{ label: 'What if it started more gently?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf({
      body: 'The crates of eggs would like a gentler start. Say you change `STEPS` from 32 to 600. What will the crane do?',
      hint: 'An int takes 4 bytes. How big is the list now, and where does it go?',
      right: 'Crash before the first crate', wrong: ['Lift very gently', 'Crash after a crate or two'],
      how: 'Make `STEPS` 600, then press Load.',
      howHints: ["It's near the top, in a #define.", 'Press Write it for me, then Load.'],
      sheet: looped.replace('STEPS 32', 'STEPS 600'),
      seen: g => g.trial === 'at once' && !!g.chip.stopped?.crashed,
      answer: 'It never lifts one',
      because: `600 ints take 2400 bytes, and the whole stack is only ${STACK}. The program looks fine, and nothing warns you when you load it. Big lists belong above \`main\`. Things up there have a place of their own in the rest of the chip's memory, and there's more than a hundred times as much of it.`,
    }),
    ending('The crane could go on all night', "You found the fault by reading what the crash left behind, then catching it in the act. A crash report says where a program stopped. Why it stopped is for you to work out, and it often began long before."),
  ],
  early: early('The crane keeps going, and its stack stays the same size'),
  back: {
    after: 'link',
    note: "The relief keeper has cut the long function into two short ones, so that it's easier to read. It is. And it drops dead at the twelfth crate again.",
    program: program.replace('void lift(int crate) {', 'void next(int crate);  // see below\n\nvoid lift(int crate) {').replace("\n  lift(crate + 1);  // on to the next\n  printf(\"That's all of them\\n\");\n}", '  next(crate);\n}\n\n// one crate after another\nvoid next(int crate) {\n  lift(crate + 1);\n}'),
    hints: [
      'Let it crash, then read the report. Which functions had never finished, and what was each of them waiting for?',
      'lift calls next, and next calls lift, so neither of them can ever finish. Take next(crate); out of lift. Then in main, in place of lift(1); write for (int n = 1; true; n++) lift(n); and press Load.',
    ],
    was: "Neither function calls itself, so there's nothing odd about either of them. But `lift` can't finish until `next` does, and `next` can't finish until another `lift` does. It's the same **recursion** as before, going the long way round. When reading the program doesn't help, read the crash report: it had both their names in it, over and over. The logbook has to think about what's left behind when a program stops, too.",
  },
};
