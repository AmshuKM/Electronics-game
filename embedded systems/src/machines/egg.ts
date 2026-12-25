// The egg timer: a design brief that needs everything on this floor. Nothing is broken, and the learner writes the program.
import { createChip, type Chip } from '../chip/chip';
import type { Program } from '../chip/compile';
import type { Game, Machine } from '../game/game';
import { BUTTON, LAMPS, MS, numberOn, OUTPUT, PICK, stretches } from './shared';

const LOOK = 20 * MS; // how often the trial looks at the lamps
const DOWN = 120 * MS, UP = 180 * MS, PATIENCE = 40_000 * MS, SOON = 1000 * MS;
const DURING = [0.1, 0.35, 0.6, 0.85]; // how far through the ringing to press

function press(chip: Chip, up = UP) {
  chip.hold(BUTTON, true, true);
  chip.run(DOWN);
  chip.hold(BUTTON, false, true);
  chip.run(up);
}
/** Runs until this is so, looking every little while. Says whether it ever was. */
function until(chip: Chip, micros: number, so: () => boolean): boolean {
  for (const end = chip.now + micros; chip.now < end;) { if (so()) return true; chip.run(LOOK); }
  return so();
}

function judge(program: Program): string {
  const chip = createChip(program), rings = () => chip.rises(OUTPUT) > 0;
  chip.run(1000 * MS);
  if (numberOn(chip) || rings()) return 'restless';
  // three quick presses, then all the way down to nothing
  let most = 0;
  const look = () => { const n = numberOn(chip); most = Math.max(most, n); return n; };
  for (let i = 0; i < 3; i++) { press(chip); look(); }
  until(chip, 500 * MS, () => look() === 3);
  if (most !== 3) return most ? 'miscounts' : 'dark';
  const steps: { n: number; at: number }[] = [{ n: 3, at: chip.now }];
  if (!until(chip, PATIENCE, () => { const n = numberOn(chip); if (n !== steps.at(-1)!.n) steps.push({ n, at: chip.now }); return n === 0; })) return steps.length > 1 ? 'uneven' : 'waits';
  const [, two, one, none] = steps, first = two && one ? one.at - two.at : 0, second = one && none ? none.at - one.at : 0;
  if (steps.map(s => s.n).join() !== '3,2,1,0' || first < 300 * MS || Math.abs(first - second) > first * 0.2) return 'uneven';
  if (stretches(chip)[0] && stretches(chip)[0]!.from < one!.at + first * 0.8) return 'early'; // it may well ring a moment before it draws the 0
  if (!until(chip, SOON, rings)) return 'silent';
  const began = stretches(chip)[0]!.from;
  chip.run(3000 * MS);
  const last = stretches(chip).at(-1)!, lasts = (last.level ? chip.now : last.from) - began;
  if (lasts < 500 * MS) return 'brief';

  for (const far of DURING) {
    const again = createChip(program);
    again.run(500 * MS);
    press(again);
    if (!until(again, first + 3000 * MS, () => again.rises(OUTPUT) > 0)) return 'silent';
    again.run(lasts * far);
    press(again, 0);
    if (!until(again, lasts + SOON, () => numberOn(again) === 1)) return 'deaf';
    again.run(Math.min(first / 2, 300 * MS));
    if (until(again, 200 * MS, () => again.level(OUTPUT) === 1)) return 'rings on';
  }
  return 'works';
}

/** How far each word means it has got: counting presses, counting down, then ringing. */
const FAR: Record<string, number> = { restless: 0, dark: 0, miscounts: 0, waits: 1, uneven: 1, early: 2, silent: 2, brief: 3, deaf: 3, 'rings on': 3, works: 4 };
const HELP: Record<string, [says: string, nudge: string, exact: string]> = {
  restless: [
    'It should wait in the dark, and in silence, until somebody presses it.',
    'What do the lamps and the bell do before the first press?',
    'Start with int left = 0; and only turn the bell on when left has just reached 0 from 1.',
  ],
  dark: [
    'Pressing the button should light the lamps. So far they stay dark.',
    "You need a number for the minutes left. Add one for each press, and show it inside the loop. The visitor counter has already caught presses for you once.",
    'Press Give me a button that\'s never missed. Before the loop, write listen(); int left = 0; int taken = 0; Inside it, write if (taken != presses) { taken++; left++; } show(left);',
  ],
  miscounts: [
    "Three quick presses should get it to 3. So far they don't.",
    'The switch bounces, and a chip that is asleep misses things. The visitor counter had the same trouble.',
    "Press Give me a button that's never missed. Before the loop, write listen(); int left = 0; int taken = 0; Inside it, write if (taken != presses) { taken++; left++; } show(left);",
  ],
  waits: [
    'It counts the presses. Now let the time run out: one less each time MINUTE microseconds have gone by.',
    'The striking clock did this. Note when the last minute was due, and when one has passed, take one from left.',
    'Before the loop, write uint32_t last = 0; Where you add a press, first write if (left == 0) last = time_us_32(); Then, further down the loop, write if (left > 0 && time_us_32() - last >= MINUTE) { last += MINUTE; left--; }',
  ],
  uneven: [
    "It doesn't count down steadily. It should lose one at a time, with the same wait before each.",
    'Work from when each minute was due, as the striking clock does.',
    'When a minute has passed, write last += MINUTE; and not last = time_us_32(); And only set last to the time now when left goes from 0 to 1.',
  ],
  early: [
    'It rings before the time is up.',
    'What should left be when the bell starts?',
    'Straight after left--; write if (left == 0) gpio_put(BELL, 1);',
  ],
  silent: [
    'It counts all the way down. Then it should ring, and so far it never does.',
    'There is one moment when left becomes 0. What should happen then?',
    'Straight after left--; write if (left == 0) gpio_put(BELL, 1);',
  ],
  brief: [
    'It does ring, but for less than half a second. Nobody would hear that from the next room.',
    'You could leave the bell on until somebody presses the button.',
    'Turn the bell on when left reaches 0, and only turn it off again where you add a press.',
  ],
  deaf: [
    "It rings. But pressing it while it's ringing doesn't start the next minute.",
    'What is the chip doing while the bell rings? If it is asleep, or in a loop of its own, nothing else can happen.',
    'Turn the bell on with gpio_put(BELL, 1); and let the loop carry on as usual. Turn it off with gpio_put(BELL, 0); where you add a press.',
  ],
  'rings on': [
    "It hears you press it while it's ringing, but then the bell carries on.",
    'Which line runs when somebody presses? What else should it do?',
    'Where you add a press, write gpio_put(BELL, 0); as well.',
  ],
};
const help = (g: Game) => HELP[g.trial] ?? HELP.dark!;
const isBlank = (g: Game) => g.loaded === g.machine.program;

const LISTENING = `volatile int presses = 0;
uint32_t moved = 0;  // its last change

// runs whenever the button moves
void tap(uint pin, uint32_t events) {
  uint32_t now = time_us_32();
  bool still = now - moved > 50000;
  moved = now;
  if (still && (events & GPIO_IRQ_EDGE_FALL)) {
    presses++;
  }
}

void listen() {
  gpio_set_irq_enabled_with_callback(
    BUTTON,
    GPIO_IRQ_EDGE_FALL | GPIO_IRQ_EDGE_RISE,
    true, &tap);
}`;
const button = { label: "Give me a button that's never missed", adds: LISTENING };

export const egg: Machine = {
  id: 'egg',
  name: 'egg timer',
  note: "Four minutes for mine, five for his. But press the old one while it's still ringing and it takes no notice. I'd love one that listens.",
  program: `#include "pico/stdlib.h"

#define FIRST 10  // lamps on 10 to 13
#define BUTTON 14
#define BELL 15
#define MINUTE 2000000  // 2 s, to test

void show(int n) {
  for (int i = 0; i < 4; i++) {
    gpio_put(FIRST + i, (n >> i) & 1);
  }
}

int main() {
  for (int i = 0; i < 4; i++) {
    gpio_init(FIRST + i);
    gpio_set_dir(FIRST + i, GPIO_OUT);
  }
  gpio_init(BELL);
  gpio_set_dir(BELL, GPIO_OUT);
  gpio_init(BUTTON);
  gpio_pull_up(BUTTON);

  while (true) {
    // your timer goes here

  }
}`,
  parts: [{ kind: 'button', name: 'Button', pins: [BUTTON], chatters: true }, { kind: 'board', name: 'Minutes', pins: LAMPS }, { kind: 'bell', name: 'Bell', pins: [OUTPUT] }],
  seconds: 10,
  whatIf: [],
  trial: judge,
  instead: trial => (HELP[trial] ?? HELP.dark!)[0],
  brief: {
    step: trial => ['press', 'down', 'ring', 'ring'][FAR[trial] ?? 0]!,
    checks(trial) {
      const far = FAR[trial] ?? 0;
      return ['Shows every press', 'Counts down to nothing', 'Rings when it gets there', 'A press stops the ringing, and counts'].map((says, i) => ({ says, done: far > i }));
    },
  },
  manual: {
    about: "Everything you've met on this floor.",
    entries: [
      ['time_us_32()', 'What the timer says now, in microseconds.'],
      ['time_us_32() - last >= MINUTE', 'True once MINUTE microseconds have gone by since last.'],
      ['last += MINUTE;', 'Moves last on to when this minute was due.'],
      ['gpio_set_irq_enabled_with_callback(pin, edges, true, &f);', 'Runs f each time one of those edges happens on that pin.'],
      ['volatile', 'For a variable that an interrupt changes.'],
    ],
  },
  notice: () => [],
  steps: [
    {
      id: 'press',
      title: g => (isBlank(g) ? 'An egg timer that listens' : 'First, count the presses'),
      body: g => (isBlank(g)
        ? "Nothing's broken. This one is yours to write. Each press should add a minute, and the lamps should show how many are left. When there are none, it rings, and it goes on listening while it does. Start with the presses: get the lamps to count them. The list shows how your program is doing."
        : g.machine.instead(g.trial)),
      hints: [g => help(g)[1], g => help(g)[2]],
      choices: [button],
      done: () => false,
    },
    { id: 'down', title: 'Now let the time run out', body: g => help(g)[0], hints: [g => help(g)[1], g => help(g)[2]], done: () => false },
    { id: 'ring', title: g => (g.trial === 'silent' ? 'Now make it ring' : 'Nearly time for breakfast'), body: g => help(g)[0], hints: [g => help(g)[1], g => help(g)[2]], choices: [button], done: () => false },
    {
      id: 'works',
      title: 'It never misses a press',
      body: 'It counts, keeps time, rings and listens, and none of those makes the others wait. Going round a loop and asking each job "is there anything to do yet?" is how a great many real machines are written. On a real Pico, `MINUTE` would be 60000000.',
      hints: ["If you'd like more, make a long press put it back to nothing.", PICK],
      choices: [{ label: 'Back to the lighthouse', leave: true }, { label: 'Start from scratch', again: true }],
      done: () => false,
    },
  ],
};
