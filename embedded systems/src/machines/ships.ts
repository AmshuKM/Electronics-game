// The ship counter: two cores add to one number, and now and then they do it at the same moment.
import { createChip } from '../chip/chip';
import { createPrinter } from '../chip/world';
import type { Machine } from '../game/game';
import { isReadable, paperOf, PRINTER, SPEED } from './log';
import { asFound, early, ending, mend, MS, PICK, ran, whatIf } from './shared';
import { channels, NORTH, SOUTH } from './watch';

const program = `#include <stdio.h>
#include "pico/stdlib.h"
#include "pico/multicore.h"

#define NORTH 9
#define SOUTH 10
#define PRINTER 12

volatile int north = 0;
volatile int south = 0;
volatile int total = 0;

void set_up() {
  stdio_uart_init_full(
    uart0, 9600, PRINTER, -1);
  gpio_init(NORTH);
  gpio_pull_up(NORTH);
  gpio_init(SOUTH);
  gpio_pull_up(SOUTH);
}

// the second core watches the south
void watch_south() {
  bool was = false;
  while (true) {
    bool ship = !gpio_get(SOUTH);
    if (ship && !was) {
      south++;
      total++;
    }
    was = ship;
  }
}

int main() {
  set_up();
  multicore_launch_core1(watch_south);
  uint32_t last = time_us_32();
  bool was = false;
  while (true) {
    bool ship = !gpio_get(NORTH);
    if (ship && !was) {
      north++;
      total++;
    }
    was = ship;

    // once a second
    if (time_us_32() - last > 1000000) {
      last += 1000000;
      printf("%d + %d = %d\\n",
        north, south, total);
    }
  }
}`;
const ADDS = [29, 44]; // the lines that both add to the total
const locked = program
  .replace('#include "pico/multicore.h"', '$&\n#include "pico/mutex.h"').replace('volatile int total = 0;', '$&\nmutex_t lock;').replace('  multicore_launch_core1', '  mutex_init(&lock);\n$&')
  .replaceAll('      total++;', '      mutex_enter_blocking(&lock);\n      total++;\n      mutex_exit(&lock);');

const SECONDS = 8;
/** The three numbers at the end of a line, if there are three. */
const sumOn = (line: string) => { const n = (line.match(/\d+/g) ?? []).map(Number); return n.length >= 3 ? n.slice(-3) : null; };

export const ships: Machine = {
  id: 'ships',
  name: 'ship counter',
  note: "It counts them north of us, and south of us, and adds the two together. Thirteen and twelve make twenty-four, it says. I've done it on my fingers.",
  program,
  parts: [
    { kind: 'channel', name: 'Ships', pins: [NORTH, SOUTH], tells: (_, { passed = [0, 0] }) => [`${passed[0]} north, ${passed[1]} south`, false] },
    { kind: 'printer', name: 'Printer', pins: [PRINTER] },
  ],
  world: () => Object.assign(channels(), { printer: createPrinter(PRINTER, SPEED) }),
  canStop: true,
  shows: 'jobs',
  seconds: 2,
  whatIf: ['stops'],
  trial(got) {
    const world = Object.assign(channels(SECONDS), { printer: createPrinter(PRINTER, SPEED) }), chip = createChip(got, world);
    chip.run((SECONDS + 1.3) * 1000 * MS);
    if (chip.stopped?.crashed) return 'crashes';
    const text = world.printer.text(chip.now), sums = text.split('\n').slice(0, -1).map(sumOn).filter(n => n !== null), [north = 0, south = 0, total = 0] = sums.at(-1) ?? [], [n = 0, s = 0] = world.passed;
    if (chip.jobs().some(j => j.is === 'waiting' && chip.holder(j.on!).owner)) return 'stops'; // there are no more ships by now, so nobody should be waiting for a lock
    if (!text) return 'silent';
    if (!isReadable(text) || sums.length < 4) return sums.length && sums.length < 4 ? 'stops' : 'few';
    if (north !== n || south !== s) return north < n / 2 || south < s / 2 ? 'stops' : 'misses';
    return total === n + s ? 'works' : 'slips';
  },
  instead: trial => ({
    slips: "The two sides still don't add up to the total.",
    stops: 'Now the counting stops after a while.',
    misses: 'Now it misses some of the ships altogether.',
    few: "Now the paper doesn't show the ships to the north, to the south, and altogether, once a second.",
    silent: 'Now nothing gets printed.',
    crashes: 'Now the chip crashes.',
  })[trial] ?? '',
  notice: g => (asFound(g) ? [...(ran(g, 3200) && paperOf(g).split('\n').slice(0, -1).map(sumOn).some(n => n && n[0]! + n[1]! !== n[2]) ? ['watched'] : []), ...(ADDS.some(line => g.trail.includes(line)) ? ['found'] : [])] : []),
  manual: {
    about: 'This chip has two cores. Each one runs a program of its own, at the same time as the other, and both can see every variable that is outside the functions.',
    entries: [
      ['multicore_launch_core1(f)', 'Starts f on the second core. The first one carries straight on.'],
      ['total++', 'Three steps: read the number, add one, and write it back.'],
      ['#include "pico/mutex.h"', 'For locks.'],
      ['mutex_t lock;', 'A lock. Before anybody uses it, main has to call mutex_init(&lock);'],
      ['mutex_enter_blocking(&lock);', 'Takes the lock. If the other core has it, this waits until it gives it back.'],
      ['mutex_exit(&lock);', 'Gives it back.'],
    ],
  },
  steps: [
    {
      id: 'watch',
      title: 'Thirteen and twelve',
      body: "There's a sensor on each side of the rocks, and a core to watch each one. Once a second, the first core prints both counts and the total. Press Run, and check its sums for a few lines.",
      hints: ['The printer\'s paper is drawn under the program. Add up the first two numbers on each line.', 'Press Run, and wait about four seconds.'],
      done: g => g.did.has('watched') || g.did.has('found'),
    },
    {
      id: 'find',
      title: "Every line of it is right",
      body: "Both sides are counted properly: compare them with the label on the ships. Only the total slips, and only now and then. You could read this program all day and not find the wrong line, because there isn't one. So what's different about `total`?",
      hints: ['Who changes north? Who changes south? And who changes total?', `Put the cursor on line ${ADDS[1]} and press Stop here, then Run. When it stops, press One line. What might the other core be doing at that very moment?`],
      done: g => g.did.has('found'),
    },
    mend(
      'Both at once',
      "`total++` is really three steps: read the number, add one, write it back. If the second core reads it in between, both have the same number, both add one, and both write the same answer. Two ships, and the total goes up by one. It's called a **race**. Only one of them should be allowed at `total` at a time, and that's what a **lock** is for. Or you could see to it that no number has two owners.",
      "Either put a lock round both of the lines that change total, or don't keep a total at all.",
      'The short way: print north + south in place of total, and take out both total++ lines. With a lock: under the last #include, write #include "pico/mutex.h" Under volatile int total = 0; write mutex_t lock; In main, just before multicore_launch_core1(watch_south); write mutex_init(&lock); And put mutex_enter_blocking(&lock); before each total++; and mutex_exit(&lock); after it.',
      {
        slips: ['Do both cores use the lock? One that is only used by one of them keeps nobody out.', 'Both total++ lines need mutex_enter_blocking(&lock); before them, and mutex_exit(&lock); after. Turning interrupts off is no help: that only stops things on its own core.'],
        stops: ['Who has the lock, and has it been given back?', 'After every mutex_enter_blocking(&lock); there has to be a mutex_exit(&lock); whichever way the program goes.'],
        misses: ['Is a core kept waiting for so long that a ship goes by meanwhile?', 'Hold the lock for as short a time as you can: just for the line that changes total.'],
      },
    ),
    {
      id: 'works',
      title: 'It adds up',
      body: g => `${/mutex_enter/.test(g.loaded) ? "Whoever has the lock can take their three steps in peace, and the other one waits its turn. It's only for a few millionths of a second, so hold a lock for no longer than you need it." : "No number has two owners now, so there's nothing to fight over. That's better than any lock: the best way to share something is not to."} A race can hide for years, and only show itself on the day that two things happen at the very same moment.`,
      hints: ['Watch it for a minute. A race that happens once in a thousand times is still there.', PICK],
      choices: [{ label: 'What if a core keeps the lock?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf({
      body: 'Say there is a lock, and the second core forgets to give it back. What will the first core do?',
      hint: 'What does mutex_enter_blocking do when somebody else has the lock?',
      right: 'Wait for it, for ever', wrong: ['Count on without it', 'Take the lock away from it'],
      how: 'Put the lock in, but leave out the mutex_exit in watch_south. Press Load, and look at the timeline.',
      howHints: ["The timeline says who is waiting, and what for.", 'Press Write it for me, then Load. Give it three seconds.'],
      sheet: locked.replace('      total++;\n      mutex_exit(&lock);', '      total++;'),
      seen: g => g.trial === 'stops' && ran(g, 2000),
      answer: 'It waits for ever',
      because: "A lock is only a promise that everybody keeps. The first core comes to its lock, finds it taken, and waits, and nobody is ever going to give it back. Nothing crashes. It just goes quiet, and stops printing as well. And the second core is no better off: next time round, it waits for a lock that it's holding itself. The next machine does something very like this, and only on busy nights.",
    }),
    ending('The sums come out right', "You found a fault that isn't on any line, by asking who else might be there. When something goes wrong now and then, and every line looks right, look for two things that share something."),
  ],
  early: early('North and south make the total, however many ships go by'),
};
