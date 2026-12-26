// The tide board: it asks whether a bit is 1, when a bit that's been picked out can be worth 2, 4 or 8.
import { createChip } from '../chip/chip';
import type { Machine } from '../game/game';
import { asFound, BUTTON, early, ending, LAMPS, mend, MS, numberOn, PICK, settledOn, whatIf } from './shared';

const FIFTEEN = Array.from({ length: 16 }, (_, n) => n);
const turnedRound = (n: number) => ((n & 1) << 3) | ((n & 2) << 1) | ((n & 4) >> 1) | (n >> 3);

const program = `#include "pico/stdlib.h"

#define FIRST 10  // lamps on 10 to 13
#define BUTTON 14

void show(int height) {
  for (int i = 0; i < 4; i++) {
    int bit = height & (1 << i);
    gpio_put(FIRST + i, bit == 1);
  }
}

int main() {
  for (int i = 0; i < 4; i++) {
    gpio_init(FIRST + i);
    gpio_set_dir(FIRST + i, GPIO_OUT);
  }
  gpio_init(BUTTON);
  gpio_pull_up(BUTTON);

  int tide = 0;
  bool was = false;
  while (true) {
    bool pressed = !gpio_get(BUTTON);
    if (pressed && !was) tide++;
    was = pressed;
    show(tide);
    sleep_ms(10);
  }
}`;

export const tide: Machine = {
  id: 'tide',
  name: 'tide board',
  note: "I press it once for every foot the water comes up. There's six foot at the slip now, and the board says there's none. I'm stood in it.",
  program,
  parts: [{ kind: 'button', name: 'Button', pins: [BUTTON] }, { kind: 'board', name: 'Board', pins: LAMPS }],
  seconds: 5,
  whatIf: ['ahead'],
  trial(got) {
    const chip = createChip(got), seen: number[] = [];
    chip.run(100 * MS);
    for (const n of FIFTEEN) {
      if (n) for (const down of [true, false]) { chip.hold(BUTTON, down); chip.run(80 * MS); }
      seen.push(settledOn(chip));
    }
    const all = (is: (n: number) => number) => FIFTEEN.every(n => seen[n] === is(n));
    if (all(n => n)) return 'works';
    if (all(() => 0)) return 'dark';
    if (all(() => seen[0]!)) return 'stuck';
    if (all(n => n & 1)) return 'ones';
    if (all(turnedRound)) return 'backwards';
    if (all(n => 15 - n)) return 'inside out';
    if (all(n => (n + seen[0]!) & 15)) return 'ahead';
    return 'wrong';
  },
  instead: trial => ({
    ones: 'Now only the lamp worth 1 ever lights, so the board can only say 0 or 1.',
    dark: 'Now none of the lamps ever lights.',
    stuck: 'Now the lamps stay just as they are, however many times the button is pressed.',
    backwards: 'Now the lamps are the wrong way round. The first press lights the one worth 8.',
    'inside out': "Now each lamp is lit when it should be dark, and dark when it should be lit.",
    ahead: 'Now the board counts properly, but it starts from the wrong number.',
    wrong: "Now the board doesn't match the number of presses.",
  })[trial] ?? '',
  notice: g => {
    if (!asFound(g)) return [];
    const has = (name: string) => g.chip.memory().find(m => m.name === name)?.value ?? 0, i = has('i');
    const missed = g.chip.inside === 'show' && g.trail.at(-1) === 9 && i > 0 && ((has('height') >> i) & 1) === 1; // a lamp that should have lit
    return [...(g.running && g.presses >= 6 && !g.held ? ['counted'] : []), ...(missed ? ['found'] : [])];
  },
  steps: [
    {
      id: 'count',
      title: 'Six feet of water',
      body: "One press is one more foot. The four lamps are worth **8, 4, 2 and 1**, so 6 should light the 4 and the 2. That's **binary**: counting with nothing but on and off. Press Run, then press the button six times.",
      hints: ['After one press the lamp worth 1 lights. What about after two?', 'With the program running, press the Button label six times.'],
      done: g => g.did.has('counted') || g.did.has('found'),
    },
    {
      id: 'find',
      title: "The count is right. The lamps aren't",
      body: "Look in the memory boxes: `tide` has gone up with every press. So it's `show` that goes wrong. In there, `1 << i` is a 1 pushed along by `i` places, which picks one lamp. Then `&` keeps only the bits that both numbers have. That's called a **mask**. Press Pause, go through `show` one line at a time, and watch `bit`.",
      hints: ['Which lamps should be lit? Go round until i has reached one of them.', 'With tide at 6, press Pause. Then keep pressing One line until i is 1 and line 9 has run.'],
      done: g => g.did.has('found'),
    },
    mend(
      'A bit keeps its place',
      "Here's a lamp that should have lit. The mask kept the right bit, but it left it where it was. So for the lamp worth 2, `bit` is 2, and for the next two it's 4 and 8. Change `show` so that any of those lights a lamp. Then press Load.",
      'What does line 9 ask about bit? Is the answer ever yes for a 2?',
      'Make line 9 say: gpio_put(FIRST + i, bit != 0); In C, != means "is not the same as". Then press Load.',
      { backwards: ['The lamp worth 1 is on pin 10, and the lamp worth 8 is on pin 13.', 'Keep FIRST + i as the pin, and 1 << i as the mask, so they count up together.'] },
    ),
    {
      id: 'works',
      title: 'The board tells the truth',
      body: 'Press it all the way up to 15 and watch the pattern. The 1 changes every time, the 2 every second time, and the 4 every fourth. Every number in the chip is kept like this. An `int` is just a longer row, with 32 bits.',
      hints: ['Reset puts tide back to 0, but it puts the fault back too. Restart only does the first.', PICK],
      choices: [{ label: 'What if the tide reaches 16?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf({
      body: "With all four lamps lit, the board says 15. That's as much as they can add up to. What will it show for 16?",
      hint: 'What would come after 8, 4, 2 and 1, if there were one more lamp on the left?',
      right: 'Nothing, all four go dark', wrong: ['It stays at 15', 'It shows 1'],
      how: 'You could press it 16 times. Or change `int tide = 0` to `int tide = 15`, press Load, and press the button once.',
      howHints: ["It's the line that makes tide, just above the loop.", 'Make line 21 say int tide = 15; Then press Load, and press the Button label once.'],
      sheet: program.replace('bit == 1', 'bit != 0').replace('int tide = 0', 'int tide = 15'),
      seen: g => !g.held && numberOn(g.chip) === 0 && ((g.trial === 'ahead' && g.presses > 0) || (g.trial === 'works' && g.presses >= 16)),
      answer: 'All four go dark',
      because: "In binary, 16 is 10000. The 1 needs a fifth lamp, and there isn't one. So 16 looks just like 0, and the count starts again. It happens inside chips too: when a number runs out of bits, it goes back to the beginning. That's called **overflow**, and it has crashed real machines.",
    }),
    ending('The tide board can count'),
  ],
  early: early('The board shows the right height'),
  back: {
    after: 'reading',
    note: 'The relief keeper has written the sum a cleverer way. It was one foot at breakfast, nothing at ten, and one again by lunch.',
    program: program.replace('int bit = height & (1 << i);', 'int bit = (height << i) & 1;').replace('bit == 1', 'bit'),
    hints: [
      'Press the button twice, then press Pause and go through show. The second lamp should light for a 2. What does line 8 make of it?',
      "& 1 only looks at the last bit, so the bit you want has to be moved down to it. Make line 8 say: int bit = (height >> i) & 1; Then press Load.",
    ],
    was: "`& 1` keeps only the last bit of a number, so the bit you want has to be moved **down** to the end first. `<<` moves bits up, and leaves 0s behind them. So only the lamp worth 1 ever had anything to show. It looked just as it did the first time, but the trouble was on the other side of the sum. The thermometer's numbers are bigger, and its sums have to be done the right way round too.",
  },
};
