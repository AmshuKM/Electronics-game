// The buoy link: every message says how to check it, and the program never does. It believes how long a message says it is, too.
import { createChip } from '../chip/chip';
import type { Program } from '../chip/compile';
import type { Machine } from '../game/game';
import { farBuoy, HEARS, type Hit } from './airwaves';
import { asFound, early, ending, levelOn, mend, MS, OUTPUT, PICK, whatIf } from './shared';

const program = `#include "pico/stdlib.h"
#include "hardware/pwm.h"

#define LINK 9
#define NEEDLE 15

void set_up() {
  uart_init(uart1, 9600);
  gpio_set_function(
    LINK, GPIO_FUNC_UART);

  gpio_set_function(
    NEEDLE, GPIO_FUNC_PWM);
  uint slice =
    pwm_gpio_to_slice_num(NEEDLE);
  pwm_set_wrap(slice, 999);
  pwm_set_enabled(slice, true);
}

// the next message: the waves, in cm
int listen() {
  uint8_t data[8];
  while (uart_getc(uart1) != '~') { }
  int length = uart_getc(uart1);
  for (int i = 0; i < length; i++) {
    data[i] = uart_getc(uart1);
  }
  int check = uart_getc(uart1);
  return data[0] << 8 | data[1];
}

int main() {
  set_up();
  while (true) {
    int waves = listen();
    pwm_set_gpio_level(NEEDLE, waves);
  }
}`;
const CHECKS = 28; // the line that reads the check, and does nothing with it

/** Listens to a buoy for a while. Says how far the needle was ever from the truth, in metres, and where it ended up. `lied` is whether it ever showed more, or less, than any wave has been, and `stuck` is whether it has stopped moving. */
function follow(program: Program, count: number, hits: (nth: number) => [Hit, number] | null) {
  const EVERY = 60, buoy = farBuoy(EVERY, hits), chip = createChip(program, buoy);
  let worst = 0, high = 0, low = 1, lied = false;
  const seen: number[] = [], off = () => Math.abs(levelOn(chip, OUTPUT, 5) - buoy.place) * 10;
  chip.run((EVERY * 2 + 30) * MS); // the first two are always clean
  high = low = buoy.place;
  for (let i = 2; i < count; i++) {
    for (let k = 0; k < 6; k++) {
      chip.run((EVERY / 6) * MS);
      const is = levelOn(chip, OUTPUT, 5);
      high = Math.max(high, buoy.place);
      low = Math.min(low, buoy.place);
      worst = Math.max(worst, off());
      lied ||= is > high + 0.03 || is < low - 0.03;
    }
    seen.push(chip.level(OUTPUT));
  }
  return { chip, worst, end: off(), lied, stuck: new Set(seen.slice(-8)).size === 1 };
}
const NEAR = 0.6; // metres: a message or two late is near enough

export const link: Machine = {
  id: 'link',
  name: 'buoy link',
  note: "There's a buoy out there that tells me how high the waves are. Last night it said they were bigger than the lighthouse. Then it stopped altogether.",
  program,
  parts: [
    { kind: 'buoy', name: 'Buoy', pins: [HEARS], tells: (_, { place = 0 }) => [`Waves out there: ${(place * 10).toFixed(1)} m`, false] },
    { kind: 'needle', name: 'Needle', pins: [OUTPUT], scale: { full: 10, unit: 'm' } },
  ],
  world: () => farBuoy(),
  canStop: true,
  shows: 'messages',
  adds: true,
  seconds: 4,
  whatIf: [],
  trial(got) {
    const clean = follow(got, 12, () => null);
    if (clean.chip.stopped?.crashed) return 'overruns';
    if (levelOn(clean.chip) < 0.01) return 'deaf';
    if (clean.end > NEAR) return 'wrong';
    const garbled = follow(got, 24, n => (n < 2 || n > 20 || n % 2 ? null : ([['high', 0x40], ['low', 0x80], ['high', 0x01], ['check', 0x21], ['low', 0x40], ['high', 0x02]] as [Hit, number][])[(n / 2) % 6]!));
    if (garbled.chip.stopped?.crashed) return 'overruns';
    if (garbled.lied) return 'believes';
    if (garbled.stuck) return 'gives up';
    if (garbled.worst > NEAR) return 'believes';
    const long = follow(got, 36, n => (n === 4 ? ['length', 0x80] : n === 10 ? ['length', 0x0a] : n === 14 ? ['length', 0x02] : n === 18 ? ['lost', 0] : n === 22 ? ['length', 0x01] : null));
    if (long.chip.stopped?.crashed) return 'overruns';
    if (long.lied) return 'believes';
    return long.worst > NEAR || long.stuck ? 'swallows' : 'works';
  },
  instead: trial => ({
    believes: 'It still believes some of the garbled messages, and the needle leaps about.',
    overruns: 'Now it takes no notice of most garbled messages. But when the length is hit, it runs off the end of its list and crashes.',
    swallows: "Nearly. It never shows nonsense, and it doesn't crash. But when a length is garbled it sits and waits for bytes that aren't coming, and misses the good messages that are.",
    'gives up': 'Now it takes no notice of garbled messages, but after one of those it never listens again.',
    deaf: 'Now the needle never moves.',
    wrong: "Now the needle doesn't show the height of the waves, even when the message is a good one.",
  })[trial] ?? '',
  notice: g => (g.loaded !== program ? [] : [...(g.chip.stopped?.crashed || g.chip.level(OUTPUT) > 0.35 ? ['watched'] : []), ...(asFound(g) && g.trail.includes(CHECKS) ? ['found'] : [])]),
  manual: {
    about: "What the buoy sends. Its radio is a long way off, and other things get in the way, so any byte can come out wrong or not at all. If one does, there'll be another message along soon.",
    entries: [
      ['~', 'The first byte of every message. In numbers, 0x7E.'],
      ['length', 'How many bytes of data come next. This buoy always sends 2.'],
      ['data', 'The height of the waves in centimetres, the big half first.'],
      ['check', 'The length and the data, all added together, as one byte. If your own sum comes to something else, part of the message is wrong.'],
      ['sum & 0xFF', 'Keeps the lowest eight bits of a number, which is all that fits in a byte.'],
      ['return -1', "A way for a function to say that it hasn't got an answer. No wave is -1 cm high."],
    ],
  },
  steps: [
    {
      id: 'watch',
      title: 'Bigger than the lighthouse',
      body: 'A buoy out at sea sends the height of its waves, over and over. The needle should show it. Press Run and watch for five seconds. The label on the buoy says how high the waves really are.',
      hints: ['The last few messages are drawn under the program, just as they were heard.', 'Press Run, then wait five seconds.'],
      done: g => g.did.has('watched') || g.did.has('found'),
    },
    {
      id: 'find',
      title: 'Why does it believe that?',
      body: "The connection is a bad one, and there's nothing to be done about that. But the program had everything it needed to know that a message was wrong. Go through one, a line at a time. What's in it that nobody looks at?",
      hints: ['The manual says what each byte of a message is for. Which of them does the program read, and then not use?', `Press Restart, then Pause. Put the cursor on line ${CHECKS} and press Stop here, then Run. When it stops, press One line.`],
      done: g => g.did.has('found'),
    },
    mend(
      'It never checks',
      `Line ${CHECKS} reads the check, and then nothing uses it. If you add the bytes up yourself and get something else, the message is damaged, so throw it away. There'll be another in a moment. And look at line 24: it believes \`length\` before it has checked anything. If the noise turns a 2 into 130, line 26 writes far past the end of \`data\`. Never trust what comes in from outside, and least of all a length.`,
      'Three things to add: turn away any length but 2, add up the bytes as they come, and compare the sum with the check. Give back -1 if anything is wrong.',
      'After line 24, write if (length != 2) return -1; int sum = length; Inside the for loop, after line 26, write sum += data[i]; After line 28, write if ((sum & 0xFF) != check) return -1; And in place of line 36, write if (waves >= 0) pwm_set_gpio_level(NEEDLE, waves); Then press Load.',
      {
        overruns: ['What is the biggest number that length could turn into? How long is the list?', 'Before the for loop, write if (length != 2) return -1;'],
        believes: ["Does your sum begin with the length? What does main do with a -1? And if the length turns into 0, what is there to add up?", 'After the length, write if (length != 2) return -1; int sum = length; In the loop, sum += data[i]; After the check, if ((sum & 0xFF) != check) return -1; And in main, if (waves >= 0) before you move the needle.'],
        swallows: ['If length says 12, how long will it wait for 12 bytes?', "This buoy only ever sends 2. So don't wait for any other number: if (length != 2) return -1;"],
        'gives up': ['What happens after listen gives back -1?', 'main should go round and listen again. It just leaves the needle where it is.'],
        wrong: ['The big half comes first, and the check comes last.', 'The height is data[0] << 8 | data[1].'],
      },
    ),
    {
      id: 'works',
      title: "It knows what it doesn't know",
      body: "One message in three is still garbled, and the needle doesn't so much as twitch. Your program waits for the next good one. A start, a length, the data and a check: nearly everything that's ever sent from one machine to another is wrapped up like this, from bank cards to web pages.",
      hints: ['Look at the messages under the program. Can you spot the bad one before you add it up?', PICK],
      choices: [{ label: 'What if two bytes are wrong?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf({
      body: 'Say the noise is unlucky enough to add 1 to one byte and take 1 away from another. Will your program notice?',
      hint: 'What does it add up to now?',
      right: 'No, it will believe it', wrong: ['Yes, two bytes are wrong', 'Yes, but it will crash'],
      how: 'Make the noise do just that, and watch the needle for a few seconds.',
      howHints: ['The button on this card changes the noise.', 'Press Make the noise sly. Then press Run, and wait three seconds.'],
      choices: [{ label: 'Make the noise sly', breaks: { part: 'sly', says: 'From now on, whenever the noise hits, it adds 1 to one byte and takes 1 from another.', mend: 'Ordinary noise, please' } }],
      seen: g => g.broken === 'sly' && Math.abs(g.chip.level(OUTPUT) - (g.world.place ?? 0)) > 0.1,
      answer: 'It believes it',
      because: "The two mistakes cancel out, and the sum is just the same. Any check can be fooled. The question is how often. Adding up is quick, and it catches most things. A **CRC** mixes the bytes far more thoroughly, so that almost nothing gets past it, and it's what files and networks use. And none of these will stop somebody who's lying on purpose. That's for the lamp room.",
    }),
    ending('The waves are the right size again'),
  ],
  early: early("The needle keeps to the truth, whatever the noise does"),
  back: {
    after: 'harbour',
    note: "It stops at the first bad message now, to be on the safe side. That was at ten past nine, and I've had no waves since.",
    program: program
      .replace('  int length = uart_getc(uart1);\n', '$&  if (length != 2) return -1;\n  int sum = length;\n').replace('    data[i] = uart_getc(uart1);\n', '$&    sum += data[i];\n')
      .replace('  int check = uart_getc(uart1);\n', '$&  if ((sum & 0xFF) != check) return -1;\n')
      .replace('  while (true) {\n    int waves = listen();\n    pwm_set_gpio_level(NEEDLE, waves);\n  }', '  int waves = listen();\n  while (waves >= 0) {\n    pwm_set_gpio_level(NEEDLE, waves);\n    waves = listen();\n  }'),
    hints: [
      'What does listen give back for a bad message? And what does the loop in main make of that?',
      'Go round for ever, and only move the needle for a good one. In place of lines 38 to 42, write while (true) { int waves = listen(); if (waves >= 0) pwm_set_gpio_level(NEEDLE, waves); } Then press Load.',
    ],
    was: "`listen` gives back -1 for a bad message, and that means **no answer this time**. The loop took it to mean **no more answers, ever**. Stopping can feel like the safe thing to do, and the needle never showed any nonsense. It showed ten past nine, all day long. That's worse than nonsense, because it looks right. The storm beacon has to keep going as well, with nobody near enough to start it again.",
  },
};
