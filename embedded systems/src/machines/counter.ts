// The visitor counter: a switch bounces as it closes and opens, and an interrupt notices every bounce.
import { createChip } from '../chip/chip';
import type { Machine } from '../game/game';
import { asFound, BUTTON, early, ending, LAMPS, mend, MS, numberOn, PICK, settledOn, whatIf } from './shared';

/** How long each visitor holds the door, in milliseconds, and how soon after them the next one comes. */
const VISITORS = [120, 900, 150, 300, 2000, 120], NEXT = 400;

const program = `#include "pico/stdlib.h"

#define FIRST 10  // lamps on 10 to 13
#define DOOR 14

volatile int visitors = 0;

void opened(uint pin, uint32_t events) {
  visitors++;
}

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
  gpio_init(DOOR);
  gpio_pull_up(DOOR);
  gpio_set_irq_enabled_with_callback(
    DOOR, GPIO_IRQ_EDGE_FALL,
    true, &opened);

  int shown = 0;
  while (true) {
    while (shown == visitors) { }
    shown = visitors;
    show(shown);
  }
}`;
const mended = program.replace('void opened(uint pin, uint32_t events) {\n  visitors++;\n}', `uint32_t last = 0;  // its last change

void opened(uint pin, uint32_t events) {
  uint32_t now = time_us_32();
  bool still = now - last > 50000;
  last = now;
  if (still && (events & GPIO_IRQ_EDGE_FALL)) {
    visitors++;
  }
}`).replace('DOOR, GPIO_IRQ_EDGE_FALL,', 'DOOR, GPIO_IRQ_EDGE_FALL |\n      GPIO_IRQ_EDGE_RISE,');

export const counter: Machine = {
  id: 'counter',
  name: 'visitor counter',
  note: "One visitor on Sunday, and it says five. I'd have baked.",
  program,
  parts: [{ kind: 'button', name: 'Door switch', pins: [BUTTON], chatters: true }, { kind: 'board', name: 'Visitors', pins: LAMPS }],
  seconds: 5,
  whatIf: ['deaf'],
  trial(got) {
    const chip = createChip(got), seen = [0];
    chip.run(1000 * MS); // nobody comes in the first second, so waiting for the switch to settle can't cost a visitor
    if (settledOn(chip)) return 'starts wrong';
    for (const held of VISITORS) {
      chip.hold(BUTTON, true, true);
      chip.run(held * MS);
      chip.hold(BUTTON, false, true);
      chip.run((NEXT - 12) * MS);
      seen.push(settledOn(chip));
    }
    const each = VISITORS.map((_, i) => (seen[i + 1]! - seen[i]!) & 15), most = Math.max(...each), least = Math.min(...each);
    if (most === 1 && least === 1) return 'works';
    if (most === 0) return 'deaf';
    if (most === 1) return 'misses';
    if (most === least) return `each ${most}`;
    return most === 2 && least === 1 ? 'slow ones' : 'wrong';
  },
  instead: trial => ({
    'starts wrong': "Now it shows a number before anybody has come. It should start with all four lamps dark.",
    deaf: 'Now the lamps never change, however many people come.',
    misses: 'Now some visitors are counted once, but others are missed.',
    'slow ones': 'Nearly. Quick visitors count once, but anyone who holds the door open counts twice. The switch bounces when the door is let go, too.',
    'each 2': 'Nearly. Now every visitor counts twice: once when the door opens, and once more when it closes. The switch bounces both times.',
    wrong: 'Now different visitors add different numbers.',
  })[trial] ?? `Now every visitor counts as ${trial.replace('each ', '')}.`,
  notice: g => (asFound(g) ? [
    ...(g.presses > 0 && !g.held && numberOn(g.chip) >= 5 ? ['counted'] : []),
    ...(g.trail.filter(line => line === 9).length >= 2 ? ['found'] : []),
  ] : []),
  manual: {
    about: 'An interrupt runs a function of yours the moment something happens. Keep it short, and never sleep in one.',
    entries: [
      ['gpio_set_irq_enabled_with_callback(pin, edges, true, &f);', 'Runs f each time one of those edges happens on that pin.'],
      ['GPIO_IRQ_EDGE_FALL', 'The pin going from 1 to 0.'],
      ['GPIO_IRQ_EDGE_RISE', 'The pin going from 0 to 1. To ask for both, put a | between them.'],
      ['events & GPIO_IRQ_EDGE_FALL', "Inside f, this is 0 unless the pin has just fallen."],
      ['time_us_32()', 'What the timer says now, in microseconds. There are 1000 in a millisecond.'],
    ],
  },
  steps: [
    {
      id: 'count',
      title: 'One visitor',
      body: "Pushing the door presses this switch. The lamps count in binary, just like the tide board. Press Run, then press the door switch **once**.",
      hints: ['The switch on the mat has a label that says Door switch.', 'With the program running, press the Door switch label once. What do the lamps add up to?'],
      done: g => g.did.has('counted') || g.did.has('found'),
    },
    {
      id: 'find',
      title: 'It counts them in fives',
      body: 'Nothing in `main` ever looks at the switch. Instead, line 25 asks for an **interrupt**. Each time pin 14 falls from 1 to 0, the chip drops whatever it\'s doing, runs `opened`, then goes back. Press Pause, press the switch once more, and go one line at a time. How often does the chip end up in `opened`?',
      hints: ['While the chip is paused, the switch stays down until you press it again. So this is only one press.', 'With the switch down, keep pressing One line until line 9 has run twice.'],
      done: g => g.did.has('found'),
    },
    mend(
      'The switch bounces',
      "You pressed it once, and it interrupted again. Inside a switch, two bits of metal bounce off each other before they settle. It's over in a few thousandths of a second, but an interrupt catches every one. It happens when the door is let go, too. So a change that comes straight after another isn't a visitor. The manual has what you need.",
      "Keep a note of when the pin last changed. If that was less than 50000 microseconds ago, it's only bouncing. Listen for it rising as well as falling, so the note is never out of date.",
      'Ask for both edges on line 26: GPIO_IRQ_EDGE_FALL | GPIO_IRQ_EDGE_RISE. Above opened, write uint32_t last = 0; Then inside it, write uint32_t now = time_us_32(); bool still = now - last > 50000; last = now; if (still && (events & GPIO_IRQ_EDGE_FALL)) visitors++;',
      Object.fromEntries(['slow ones', 'each 2'].map(word => [word, [
        "By the time the door is let go, the last fall was a long while back. If you'd noted the rise as well, it would be recent.",
        'Ask for both edges: GPIO_IRQ_EDGE_FALL | GPIO_IRQ_EDGE_RISE. Note the time for every change, but only count when (events & GPIO_IRQ_EDGE_FALL) is true as well.',
      ]])),
    ),
    {
      id: 'works',
      title: 'One visitor, one count',
      body: g => `Waiting for a switch to settle is called **debouncing**. Nearly every button you've ever pressed has it somewhere behind it.${/gpio_set_irq_enabled/.test(g.loaded) ? ' And since the pin interrupts, this chip could be busy with something else and still not miss a visitor. The slipway light only noticed a press if it happened to be looking.' : ''}`,
      hints: ['Hold the door open for as long as you like, then let go.', PICK],
      choices: [{ label: 'What if I take out volatile?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf({
      body: 'Line 6 says `volatile int visitors`. Say you take out the word `volatile`. What will the lamps do when somebody comes?',
      hint: 'Look at the loop in main. Is there anything in it that changes visitors?',
      right: 'Nothing, they stay dark', wrong: ['Count one, as they do now', 'Count in fives again'],
      how: 'Delete `volatile`, press Load, and press the door switch. Then compare the lamps with the memory boxes.',
      howHints: ["It's the word in front of int visitors.", 'Press Write it for me, then Load. Then press the Door switch label.'],
      sheet: mended.replace('volatile ', ''),
      seen: g => g.trial === 'deaf' && g.presses > 0 && !g.held && g.running,
      answer: 'They stay dark',
      because: "Yet `visitors` did go up. The program that turned your C into orders likes to save work. It saw that nothing in that loop changes `visitors`, so it had the chip read it once and never look again. It can't know about the interrupt. **volatile** means: this can change behind your back, so always look. Registers are marked volatile too, for the same reason.",
    }),
    ending('The counter can be trusted'),
  ],
  early: early('Every visitor counts once'),
  back: {
    after: 'winch',
    note: 'One visitor used to be one. Now it says two. Nobody came with them. I looked.',
    program: mended.replace('// its last change', '// the last visitor').replace('  last = now;\n  if (still && (events & GPIO_IRQ_EDGE_FALL)) {\n    visitors++;\n', '  bool fell =\n    events & GPIO_IRQ_EDGE_FALL;\n  if (still && fell) {\n    visitors++;\n    last = now;\n'),
    hints: [
      'The switch bounces when the door opens, and again when it closes. How old is last, each of those times?',
      'Take last = now; out of the if, and put it on a line of its own just above, so that it notes every change and not only the visitors. Then press Load.',
    ],
    was: "The switch bounces when the door closes, too. The program heard all of it, but it only wrote down the time when it counted somebody. So by the time the door closed, that note was old, and the first bounce looked like somebody new. **Note every change, and count only the ones you want.** The lamp motor counts with an interrupt as well, and a good deal faster.",
  },
};
