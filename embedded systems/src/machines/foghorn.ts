// The foghorn: its loop goes round once too often.
import type { Machine } from '../game/game';
import { asFound, early, ending, mend, MS, OUTPUT, PICK, ran, stretches, tryOut, whatIf } from './shared';

const WANTED = 3, BREATH = 1000 * MS; // a quiet spell this long ends a group
const counter = (memory: { name: string; value: number }[]) => memory.find(m => m.name === 'i')?.value;

const program = `#include "pico/stdlib.h"

#define HORN 15

void blasts(int count) {
  for (int i = 0; i <= count; i++) {
    gpio_put(HORN, 1);
    sleep_ms(400);
    gpio_put(HORN, 0);
    sleep_ms(400);
  }
}

int main() {
  gpio_init(HORN);
  gpio_set_dir(HORN, GPIO_OUT);

  while (true) {
    blasts(3);
    sleep_ms(3000);
  }
}`;

export const foghorn: Machine = {
  id: 'foghorn',
  name: 'foghorn',
  note: "Three blasts means the harbour's open. We give four. Nobody's come in since Tuesday.",
  program,
  parts: [{ kind: 'horn', name: 'Foghorn', pins: [OUTPUT] }],
  seconds: 8,
  whatIf: ['endless'],
  trial(program) {
    const all = stretches(tryOut(program, 40_000)), groups: number[] = [];
    if (!all.length) return 'silent';
    if (all.some(s => s.level && s.lasts > 5000 * MS)) return 'stuck';
    let n = 0;
    for (const s of all) {
      if (s.level) n++;
      else if (s.lasts >= BREATH) { groups.push(n); n = 0; }
    }
    if (!groups.length || n > 12 || groups.some(g => g > 12)) return 'endless';
    if (all.slice(0, -1).some(s => s.lasts < 50 * MS)) return 'quick';
    if (groups.some(g => g !== groups[0])) return 'mixed';
    if (groups.length < 2 && all.at(-1)!.lasts > 20_000 * MS) return 'once';
    return groups[0] === WANTED ? 'works' : String(groups[0]);
  },
  instead: trial => ({
    silent: 'Now the horn never sounds at all.',
    stuck: 'Now the horn comes on and stays on.',
    endless: 'Now it never takes a breath. It needs a gap between one group of blasts and the next.',
    quick: 'Now the horn is changing too quickly to count.',
    mixed: "Now it doesn't give the same number of blasts each time.",
    once: 'Now it sounds once, then never again. Boats that arrive later need to hear it too.',
  })[trial] ?? `Now it gives ${trial} blast${trial === '1' ? '' : 's'} each time. It should be ${WANTED}.`,
  remark: g => (/\bblasts\(2\);/.test(g.loaded) ? 'It works. Though blasts(2) giving three might puzzle the next person to read it.' : ''),
  notice: g => {
    if (!asFound(g)) return [];
    const last = counter(g.chip.memory()) === 3 && !g.running && (g.trail.at(-1) === 7 || g.chip.level(OUTPUT) === 1);
    return [...(ran(g, 6400) ? ['counted'] : []), ...(last ? ['found'] : [])];
  },
  steps: [
    {
      id: 'count',
      title: 'Count the blasts',
      body: 'Three means the harbour is open. Press Run, count them, then wait for it to start again.',
      hints: ['The strip draws a bump for every blast.', 'Press Run, and wait until the horn has stopped and started again.'],
      done: g => g.did.has('counted') || g.did.has('found'),
    },
    {
      id: 'step',
      title: 'Four, every time',
      body: 'Line 19 asks for `blasts(3)`, and 3 is right. So the extra one comes from inside `blasts`. That\'s a **function**: a set of orders with a name, ready to use again. Press Pause, go one line at a time, and watch `i` in the memory boxes. What is it when the horn sounds for the last time?',
      hints: ["Waits are skipped when you go one line at a time, so it's quicker than it looks.", 'Keep pressing One line until i is 3 and line 7 has run.'],
      done: g => g.did.has('found'),
    },
    {
      id: 'blame',
      title: '0, 1, 2, 3',
      body: "That's four times round, though `i` never went past 3. Line 6 has three parts: where to start, when to carry on, and what to do each time. Which part let the last one in?",
      hints: ['Which part decides whether to go round again?', "It's the middle one, i <= count."],
      choices: [
        { label: 'int i = 0', reply: 'Counting from 0 is normal in C. You could start from 1, and that would work too. But something else let i get as far as 3.' },
        { label: 'i <= count', did: 'blamed' },
        { label: 'i++', reply: 'That adds 1 each time round, which is right.' },
      ],
      done: g => g.did.has('blamed'),
    },
    mend(
      'Less than, or equal to',
      '`<=` means less than **or equal to**, so 3 still gets in. Make the loop carry on only while `i` is less than `count`. Then press Load, and count again.',
      "There's a shorter sign that means just less than.",
      'On line 6, change <= to < so the middle part says i < count. Then press Load.',
    ),
    {
      id: 'works',
      title: 'The harbour is open',
      body: 'Start at 0, stop before the number, and you go round exactly that many times. Going round once too often is such a common slip that it has a name: **off by one**.',
      hints: ['Count the bumps on the strip.', PICK],
      choices: [{ label: 'What if it forgets to count?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf({
      body: 'Say you take out `i++`, so nothing ever adds to `i`. What will the horn do?',
      hint: 'What would i be, each time the loop checks it?',
      right: 'Never stop', wrong: ['Sound just once', 'Never sound'],
      how: "Delete `i++`, but keep the `;` in front of it. Press Load, and give it a few seconds.",
      howHints: ["It's the last part of the for line.", 'Make the for line end like this: i < count; ) { Then press Load, and wait five seconds.'],
      seen: g => g.trial === 'endless' && ran(g, 4800),
      answer: 'It never stops',
      because: "`i` stays where it started, so there's always a reason to go round again. The chip never gets out of `blasts`, and never reaches the wait in `main`. It isn't broken: it's busy doing exactly what you wrote. The engine room upstairs will have a cure, a **watchdog** that restarts a chip stuck like this.",
    }),
    ending('The foghorn can count'),
  ],
  early: early('Three blasts'),
  back: {
    after: 'pump',
    note: "Three blasts, lovely. That was at six o'clock. It hasn't made a sound since.",
    program: program.replace('void blasts(int count) {\n  for (int i = 0; i <= count; i++) {', 'int i = 0;  // blasts so far\n\nvoid blasts(int count) {\n  for (; i < count; i++) {'),
    hints: [
      'It still goes into blasts, every time round. Look at i in the memory boxes when it does.',
      'i is still 3 from last time. Make line 8 say: for (int i = 0; i < count; i++) { and delete line 5. Then press Load.',
    ],
    was: "A variable that's made inside a function is new every time the function runs. One that's made above `main` lasts as long as the program does, and keeps whatever was left in it. `i` had got to 3 and nobody put it back to 0, so every loop after the first was over before it began. Where a variable lives, and for how long, is what the supply crane is all about.",
  },
};
