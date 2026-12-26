// The striking clock: it counts its own waits, so the time it spends striking is never counted.
import { compile } from '../chip/compile';
import type { Machine } from '../game/game';
import { asFound, early, ending, mend, MS, PICK, stretches, tryOut, whatIf } from './shared';

const BELL = 13, HAND = 15, SECOND = 1000 * MS;
const WATCHED = 29_900, ONCE = 16_000; // two hours, stopping just short of the third so a hand that stops for the bell has had time to catch up. And one
const CLOSE = 0.08 * SECOND; // four minutes a day would be this much by then
const PAUSE = 2.5 * SECOND; // between one hour's strikes and the next

const program = `#include "pico/stdlib.h"

#define BELL 13
#define HAND 15
#define HOUR 10  // seconds, for testing

void pulse(int pin, int ms) {
  gpio_put(pin, 1);
  sleep_ms(ms);
  gpio_put(pin, 0);
}

void strike(int times) {
  for (int i = 0; i < times; i++) {
    pulse(BELL, 100);
    sleep_ms(1400);
  }
}

int main() {
  gpio_init(BELL);
  gpio_set_dir(BELL, GPIO_OUT);
  gpio_init(HAND);
  gpio_set_dir(HAND, GPIO_OUT);

  int seconds = 0, hour = 2;
  while (true) {
    pulse(HAND, 10);  // move hand on
    sleep_ms(990);
    seconds++;
    if (seconds == HOUR) {
      seconds = 0;
      hour = hour % 12 + 1;
      strike(hour);
    }
  }
}`;
const WAITS = '    while (time_us_32() - last < 1000000) { }\n    last += 1000000;';
const mended = program.replace('  while (true) {', '  uint32_t last = time_us_32();\n  while (true) {').replace('    sleep_ms(990);', WAITS);

const ticks = (chip: ReturnType<typeof tryOut>) => stretches(chip, HAND).filter(s => s.level).map(s => s.from);

export const clock: Machine = {
  id: 'clock',
  name: 'striking clock',
  note: 'It loses four minutes a day. I set it right every morning, and by supper it tells me I\'m early.',
  program,
  parts: [{ kind: 'clock', name: 'Clock', pins: [HAND] }, { kind: 'bell', name: 'Bell', pins: [BELL] }],
  seconds: 20,
  whatIf: ['loses'],
  trial(got) {
    const chip = tryOut(got, WATCHED), hand = ticks(chip), first = hand[0], last = hand.at(-1);
    if (first === undefined || last === undefined || hand.length < 2 || chip.now - last > 8 * SECOND) return 'stops';
    const late = last - first - (hand.length - 1) * SECOND;
    if (late > CLOSE) return 'loses';
    if (late < -CLOSE) return 'gains';
    const hours: number[] = [];
    let before = -Infinity;
    for (const { level, from } of stretches(chip, BELL)) {
      if (!level) continue;
      if (from - before > PAUSE) hours.push(0);
      hours[hours.length - 1]!++;
      before = from;
    }
    if (!hours.length) return 'silent';
    return hours.length >= 2 && hours.slice(1, 3).every((n, i) => n === (hours[i]! % 12) + 1) ? 'works' : 'miscounts';
  },
  instead: trial => ({
    loses: 'Now the hand still falls behind the true time.',
    gains: 'Now the hand gets ahead of the true time.',
    stops: 'Now the hand stops. It should move on every second, for as long as it has power.',
    silent: "Now it doesn't strike, not once in thirty seconds. It should strike every time HOUR seconds have gone by.",
    miscounts: "Now it keeps time, but it doesn't strike one more each hour.",
  })[trial] ?? '',
  remark(g) {
    const got = compile(g.loaded);
    if ('mistake' in got) return '';
    const hand = ticks(tryOut(got.program, ONCE));
    return hand.some((t, i) => i > 0 && t - hand[i - 1]! > 1.5 * SECOND)
      ? 'The hand still stops while the bell strikes. Then it hurries to catch up, and nothing is lost.'
      : "The hand doesn't even stop for the bell.";
  },
  notice: g => (asFound(g) ? [...(g.running && g.chip.now >= 14.7 * SECOND ? ['watched'] : []), ...(g.trail.includes(16) ? ['found'] : [])] : []),
  manual: {
    about: 'The timer is a part of the chip that counts by itself, once every microsecond. There are 1000000 of those in a second.',
    entries: [
      ['time_us_32()', 'What the timer says now.'],
      ['uint32_t', 'A whole number with no minus, up to 4294967295. The timer gives you one of these. After about 71 minutes it goes back to 0.'],
      ['while (time_us_32() - last < 1000000) { }', 'Waits until a second has gone by since last.'],
      ['last += 1000000;', 'Moves last on by exactly one second.'],
    ],
  },
  steps: [
    {
      id: 'watch',
      title: 'Four minutes a day',
      body: "The dark hand belongs to the clock. The thin red one is the true time. An hour lasts only ten seconds here, so you won't have to sit through a day. Press Run, and keep an eye on both hands until it has finished striking.",
      hints: ['It strikes for the first time after ten seconds.', 'Press Run, then wait fifteen seconds.'],
      done: g => g.did.has('watched') || g.did.has('found'),
    },
    {
      id: 'find',
      title: 'Good time, until it strikes',
      body: "The hand stopped while the bell was striking, and it never made up the time. Three strikes cost it four and a half seconds. A real clock strikes 156 times a day, and that comes to just under four minutes. Wait for it to strike again and press Pause **while it's striking**. Then go one line at a time. What is the chip doing between one strike and the next?",
      hints: ['It strikes for longer each time, so you will get another chance.', 'Press Pause while the bell is striking, then press One line until line 16 has run.'],
      done: g => g.did.has('found'),
    },
    mend(
      'Stop counting waits. Read a clock',
      "It was asleep. This program only counts the seconds it sleeps for on line 29, so any other time it spends is time it never hears about. But the chip has a **timer**, which goes on counting whatever the program is busy with. Make the loop wait until the timer says a second has passed. The chip's manual, under the program, shows how.",
      "Make a note of the time before the loop begins. Then line 29 becomes two lines: one that waits for a second to pass, and one that moves your note on.",
      'On a new line above while (true) {, write uint32_t last = time_us_32(); Then take out line 29, and write these in its place: while (time_us_32() - last < 1000000) { } and last += 1000000; Then press Load.',
      { loses: ['Does your note of the time move on by exactly one second, or is it set to whatever the time is now?', 'Move your note on with last += 1000000; and not last = time_us_32(); It has to go after the wait, inside the loop.'] },
    ),
    {
      id: 'works',
      title: 'Late, but never lost',
      body: "The chip can still be late for a second, but it can't lose one any more. Its timer is driven by a sliver of quartz, just like a wristwatch. So it keeps good time however long the program is, and whatever it's doing.",
      hints: ['Watch the hands the next time it strikes.', PICK],
      choices: [{ label: 'What if last is just the time now?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf({
      body: "`last += 1000000` looks like a fussy way to do it. Say you write `last = time_us_32()` instead, so `last` is simply the time now. Will the clock still be right?",
      hint: 'Straight after a strike, the chip is several seconds late. Which of the two remembers that?',
      right: 'No, it loses time again', wrong: ["Yes, it's just the same", 'No, it runs too fast'],
      how: 'Change the line that moves `last` on, so it says `last = time_us_32();`. Press Load, and wait until it has struck.',
      howHints: ["It's the line straight after the one that waits.", 'Press Write it for me, then Load. Give it about seventeen seconds.'],
      sheet: mended.replace('last += 1000000', 'last = time_us_32()'),
      seen: g => g.trial === 'loses' && !asFound(g) && g.running && g.chip.now >= 16.5 * SECOND,
      answer: 'It loses time again',
      because: "After a strike, the chip is seconds late. Setting `last` to the time now lets it off: it forgets that it was ever late. Adding exactly one second keeps note of when each tick was **due**, so the chip knows how much it has to make up. Anything that has to keep time, from a clock to a drum machine, works from when things were due.",
    }),
    ending('The clock keeps time'),
  ],
  early: early('The clock keeps time'),
};
