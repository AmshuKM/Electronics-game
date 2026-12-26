// The weather log: it talks to its printer too fast. Once that's put right, what it prints shows up a second mistake.
import { createChip } from '../chip/chip';
import { createPrinter } from '../chip/world';
import type { Game, Machine } from '../game/game';
import { asFound, BUTTON, early, ending, mend, MS, PICK, ran, whatIf } from './shared';

export const PRINTER = 12, SPEED = 9600;
/** When the bucket tips, in milliseconds: two in the first hour, three in the second, none in the third and one in the fourth. */
const TIPS = [800, 1400, 3700, 4300, 4900, 9800], WATCHED = 12_700;

const program = `#include <stdio.h>
#include "pico/stdlib.h"

#define BUCKET 14
#define PRINTER 12
#define SPEED 19200

int main() {
  stdio_uart_init_full(
    uart0, SPEED, PRINTER, -1);
  gpio_init(BUCKET);
  gpio_pull_up(BUCKET);

  int total = 0;
  bool was = false;
  for (int hour = 1; true; hour++) {
    int rain = 0;
    // an hour is 3 seconds, to test
    for (int i = 0; i < 300; i++) {
      bool tipped = !gpio_get(BUCKET);
      if (tipped && !was) rain++;
      was = tipped;
      sleep_ms(10);
    }
    total = rain;
    printf("Hour %d: %d mm, total %d\\n",
      hour, rain, total);
  }
}`;

/** Whether what's on the paper is words and numbers. */
export const isReadable = (text: string) => { const letters = [...text]; return letters.filter(c => c === '\n' || (c >= ' ' && c <= '~')).length > letters.length * 0.95; };
export const paperOf = (g: Pick<Game, 'world' | 'chip'>) => g.world.printer?.text(g.chip.now) ?? '';

export const log: Machine = {
  id: 'log',
  name: 'weather log',
  note: "It used to write down the rain, hour by hour. Now it's all squiggles, and it's nearly out of paper.",
  program,
  parts: [{ kind: 'bucket', name: 'Rain bucket', pins: [BUTTON], states: ['up', 'tipped'], verb: 'Tip its bucket' }, { kind: 'printer', name: 'Printer', pins: [PRINTER] }],
  world: () => ({ printer: createPrinter(PRINTER, SPEED) }),
  canStop: true,
  seconds: 8,
  whatIf: ['chatty'],
  trial(got) {
    const printer = createPrinter(PRINTER, SPEED), chip = createChip(got, { printer });
    let now = 0;
    for (const t of TIPS) {
      chip.run((t - now) * MS);
      chip.hold(BUTTON, true);
      chip.run(120 * MS);
      chip.hold(BUTTON, false);
      now = t + 120;
    }
    chip.run((WATCHED - now) * MS);
    const text = printer.text(chip.now), lines = text.split('\n').slice(0, -1);
    if (!text) return 'silent';
    if (!isReadable(text)) return 'gibberish';
    if (lines.length > 40) return 'chatty';
    const sums = lines.map(l => (l.match(/\d+/g) ?? []).map(Number)).filter(n => n.length >= 2).map(n => n.slice(-2) as [rain: number, total: number]);
    if (sums.length < 3) return 'few';
    let fallen = 0;
    if (sums.every(([rain, total]) => (fallen += rain) === total) && fallen === TIPS.length) return 'works';
    return sums.every(([rain, total]) => rain === total) ? 'forgets' : 'wrong';
  },
  instead: trial => ({
    silent: 'Now nothing comes out of the printer at all.',
    gibberish: "Now the printer still can't make sense of it.",
    chatty: "Now it prints so much that the real news is lost in it.",
    few: "Now the paper can be read, but it doesn't show an hour's rain and the total on every line.",
    forgets: 'Now the paper can be read, but the total is only ever the last hour.',
    wrong: "Now the paper can be read, but its sums don't add up.",
  })[trial] ?? '',
  notice: g => (asFound(g) && ran(g, 6600) ? ['found'] : []),
  manual: {
    about: 'Sending text down one wire. Both ends have to agree on the speed beforehand, because nothing on the wire says what it is.',
    entries: [
      ['On the back of the printer', '9600 baud. That means 9600 bits a second, or about a thousand letters.'],
      ['stdio_uart_init_full(uart0, speed, pin, -1)', 'Sends whatever printf makes out of that pin, at that speed. The -1 is for a pin to listen on, and this program has none.'],
      ['printf("%d mm\\n", rain)', 'Prints the text, with a number in place of each %d. \\n starts a new line.'],
    ],
  },
  steps: [
    {
      id: 'watch',
      title: 'Hour after hour of squiggles',
      body: "Every tip of the rain bucket is a millimetre of rain. An hour lasts three seconds here, and at the end of each one the chip prints a line. Press Run, tip the bucket a few times, and see what comes out of the printer.",
      hints: ['The paper is drawn under the program, too.', 'Press Run, then wait about seven seconds.'],
      done: g => g.did.has('found'),
    },
    mend(
      'Talking too fast',
      "The text leaves the chip down a single wire, one bit after another. You can see the bursts on the strip. Nothing on the wire says how long a bit lasts, so the chip and the printer have to have agreed on it already. That's the **baud rate**. The chip's speed is on line 6. The printer's is in the manual.",
      'Are the two speeds the same?',
      'Make line 6 say: #define SPEED 9600 Then press Load, and wait for a line to print.',
      {
        forgets: [
          'After 2 mm and then 3 mm, what should the total say?',
          'Make line 25 say total += rain; That adds this hour to what was already there. Then press Load.',
          'Now you can read it. Is it right?',
          "The printer was telling the truth all along. Now the paper can show you what's going on inside the program. Tip the bucket in one hour, then again in the next, and check its sums. Printing what a variable holds is one of the oldest ways to find a fault, and on a real chip it's often the only one you have.",
        ],
        wrong: ['Work through what total should be, an hour at a time.', 'The line before printf should say total += rain; and rain should start again at 0 every hour.'],
        silent: ['Is it still sending on the pin that the printer is wired to?', 'Lines 9 and 10 should say stdio_uart_init_full(uart0, SPEED, PRINTER, -1); and line 5 should say 12.'],
      },
    ),
    {
      id: 'works',
      title: 'It all adds up',
      body: "One wire, two ends, and a speed they both know. It's called a **serial port**, and nearly every chip has one. It's usually the first thing people get working on a new board, because it lets the chip say what it's doing.",
      hints: ['Tip the bucket in a few different hours, and check the total.', PICK],
      choices: [{ label: 'What if it prints much more?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf({
      body: 'Say you want to see every little thing. So you also print `i`, `tipped`, `was` and `rain`, every time round the inside loop. What will that do to the hours?',
      hint: 'How many letters is that, 100 times a second? The printer takes about a thousand a second.',
      right: 'Make them much longer', wrong: ['Nothing, printing is instant', 'Turn it back into squiggles'],
      how: 'Add a `printf` inside the inner loop, just before the sleep. Press Load, and watch how long the first hour takes.',
      howHints: ['It can print anything, as long as it prints plenty.', 'Press Write it for me, then Load. Give it about eight seconds.'],
      sheet: program.replace('19200', '9600').replace('total = rain', 'total += rain').replace('      sleep_ms(10);', '      printf("%d: %d, was %d, rain %d\\n",\n        i, tipped, was, rain);\n      sleep_ms(10);'),
      seen: g => g.trial === 'chatty' && ran(g, 6000),
      answer: 'Every hour gets much longer',
      because: "Each letter takes about a thousandth of a second to send. A few can queue up, but once the queue is full, the program has to wait. So the loop that took 10 ms now takes far longer, and three seconds are long gone. Remember this one: **looking at a program can change what it does.** A fault that vanishes when you print things is a clue about time.",
    }),
    ending('The log can be read, and believed', "You found the second fault by reading what the program printed, not by guessing. When you can't step through a program, make it tell you what it's thinking."),
  ],
  early: early('The paper can be read, and it adds up'),
  back: {
    after: 'hoist',
    note: 'It says there was more rain in the last hour than in the whole of the day.',
    program: program.replace('19200', '9600').replace('total = rain', 'total += rain').replace('hour, rain, total', 'hour, total, rain'),
    hints: [
      'Tip the bucket in one hour, and again in the next. Are the sums wrong, or only the paper?',
      'The numbers go into the text in the same order as they come in the brackets. Make line 27 say: hour, rain, total); Then press Load.',
    ],
    was: "`printf` fills in each `%d` in turn, with whatever comes next in the brackets. It can't read the words round them, so it had no idea that two of them had changed places. The sums were right all along, and only the paper was wrong. When a report says something impossible, check the report as well. On the ship's radio, everything hangs on keeping things in order.",
  },
};
