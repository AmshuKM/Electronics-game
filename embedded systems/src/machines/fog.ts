// The fog detector: it's right about everything on the desk. Out on the rocks there's something that nobody on the desk had thought of.
import { createChip } from '../chip/chip';
import { createPrinter } from '../chip/world';
import type { Choice, Machine } from '../game/game';
import { CLEAR, EYE, lookout } from './gallery';
import { paperOf, PRINTER, SPEED } from './log';
import { early, ending, mend, MS, OUTPUT, PICK, TOO_MANY, whatIf } from './shared';

const HORN = OUTPUT;
const program = `#include <stdio.h>
#include "pico/stdlib.h"
#include "hardware/adc.h"

#define PRINTER 12
#define HORN 15
#define EYE 26  // how far it can see

void set_up() {
  stdio_uart_init_full(
    uart0, 9600, PRINTER, -1);
  gpio_init(HORN);
  gpio_set_dir(HORN, GPIO_OUT);
  adc_init();
  adc_gpio_init(EYE);
  adc_select_input(0);
}

int main() {
  set_up();
  int count = 0;
  while (true) {
    int sight = adc_read();
    bool fog = sight < 1000;
    gpio_put(HORN, fog);

    // the log. A * is where it blew
    printf("%d", sight);
    if (fog) printf("*");
    count++;
    if (count % 4 == 0) printf("\\n");
    else printf(" ");
    sleep_ms(200);
  }
}`;
export const TEST = `// decides, and knows nothing of pins
bool is_fog(int sight) {
  return sight < 1000;
}

// a night on the rocks, from its log.
// The fog came at the 13th reading
const uint16_t NIGHT[] = {
  3012, 2987, 41, 3005, 2990, 3011,
  66, 38, 3020, 2998, 35, 2981,
  610, 540, 570, 522, 590, 611,
  560, 530, 575, 601, 588, 549 };

// would it have got that night right?
void test() {
  int wrong = 0;
  for (int i = 0; i < 24; i++) {
    bool says = is_fog(NIGHT[i]);
    if (i < 12 && says) wrong++;
    if (i > 17 && !says) wrong++;
  }
  printf("Test: %d wrong\\n", wrong);
}`;
const patient = (readings: number) => `int in_a_row = 0;

// decides, and knows nothing of pins
bool is_fog(int sight) {
  if (sight < 1000) in_a_row++;
  else in_a_row = 0;
  return in_a_row >= ${readings};
}`;
/** The program with its test, and how many low readings in a row it takes for fog. */
export const tested = (readings: number): [string, string][] => [
  ['int main() {\n  set_up();\n', `${TEST.replace(/^[^]*?\n}/, patient(readings))}\n\nint main() {\n  set_up();\n  test();\n`], ['bool fog = sight < 1000;', 'bool fog = is_fog(sight);'],
];

const LATEST = 2000, LETS_GO = 2500; // milliseconds: how soon the horn must blow for real fog, and stop when it has gone
const ROCKS: Choice = { label: 'Take it to the rocks', breaks: { part: 'rocks', says: "It's out on the rocks. All that comes back is its log, and the sound of the horn.", mend: 'Bring it back to the desk' } };

export const fog: Machine = {
  id: 'fog',
  name: 'fog detector',
  note: "On this desk it's never been wrong. I've breathed on it all afternoon. Put it out on the rocks, and it blows at nothing, all night long.",
  program,
  parts: [
    { kind: 'eye', name: 'Eye', pins: [EYE], states: ['open', 'breathed on'], verb: 'Breathe on its eye', graph: { full: 4095, wants: 1000, says: 'What it can see', reads: v => String(Math.round(v)) } },
    { kind: 'printer', name: 'Log', pins: [PRINTER] },
    { kind: 'horn', name: 'Horn', pins: [HORN] },
  ],
  world: () => Object.assign(lookout(), { printer: createPrinter(PRINTER, SPEED) }),
  seconds: 8,
  whatIf: ['slow'],
  trial(got) {
    let worst = '';
    const bad = (word: string) => { const order = ['silent', 'slow', 'stutters', 'sticks', 'jumpy', 'always']; if (order.indexOf(word) > order.indexOf(worst)) worst = word; };
    for (const late of [0, 70, 130]) {
      const world = lookout(late), chip = createChip(got, world);
      let blew = false, quiet = false, since: number | null = null, gone = -Infinity;
      world.broken = 'rocks';
      for (let ms = 0; ms < 20_000; ms += 50) {
        const was = world.foggy;
        chip.run(50 * MS);
        if (chip.stopped?.crashed) return 'crashes';
        if (chip.edges.length > TOO_MANY) return 'stutters';
        const on = chip.level(HORN) > 0, now = chip.now / MS;
        if (was !== null && world.foggy === null) { gone = now; if (since === null) bad('silent'); since = null; }
        if (world.foggy !== null) { if (on) since ??= now; else if (since !== null) bad('stutters'); if (since === null && now - world.foggy > LATEST) bad('slow'); }
        else if (on && now - gone > LETS_GO) bad(gone > 0 ? 'sticks' : 'jumpy');
        blew ||= on;
        quiet ||= !on;
      }
      if (!blew) return 'silent';
      if (!quiet) return 'always';
    }
    return worst || 'works';
  },
  instead: trial => ({
    jumpy: 'It still blows at spray.',
    slow: "It doesn't blow at spray any more. But when real fog comes, it waits too long to be sure.",
    silent: "Now it never blows, not even in fog.",
    always: 'Now it never stops blowing.',
    stutters: "It doesn't blow at spray now. But in real fog, it keeps stopping and starting.",
    sticks: 'Now it goes on blowing long after the fog has gone.',
    crashes: 'Now the chip crashes.',
  })[trial] ?? '',
  notice: g => [...(g.loaded === g.machine.program && g.world.trouble ? ['watched'] : []), ...(/Test: \d+ wrong/.test(paperOf(g)) ? ['tested'] : [])],
  manual: {
    about: 'The eye shines a light into the air, and measures how much of it gets through. The clearer the air, the bigger the number.',
    entries: [
      [`About ${CLEAR}`, 'Clear air.'],
      ['About 500 to 600', 'Fog. It rolls in, and it stays for a while.'],
      ['Every 200 ms', 'How often this program looks.'],
      ['Within two seconds', 'How soon a ship needs to hear the horn, once the fog is there.'],
      ['const uint16_t NIGHT[] = { … };', "A list of numbers that never changes. A test can use these in place of the eye, and it doesn't matter where the chip is."],
      ['test()', 'Asks is_fog about each reading of a night when somebody knows what the right answers were, and prints how many it got wrong.'],
    ],
  },
  steps: [
    {
      id: 'watch',
      title: 'Never been wrong, here',
      body: "Press Run, and breathe on the eye. It blows its horn, just as it should. You could try that all day. Now take it to the rocks, and listen for a few seconds.",
      hints: ['The button on this card takes it out there, and brings it back.', 'Press Run, then Take it to the rocks. Wait about five seconds.'],
      choices: [ROCKS],
      done: g => g.did.has('watched'),
    },
    {
      id: 'find',
      title: "You can't be there",
      body: "It's dark, it's wet, and it only happens out there. But the program keeps a **log**: every reading, with a star wherever it blew the horn. Its paper is drawn under the program. What does the log say, just where the stars are?",
      hints: ['Compare the numbers with the ones in the manual.', "Press Pause, and look for a star on the paper. The strip draws what the eye saw, too. Is it like fog, when it comes?"],
      choices: [
        { label: 'One or two tiny readings', did: 'found' }, { label: 'Readings that creep down', reply: 'Look again. They fall from about 3000 to almost nothing, and then come straight back.' },
        { label: 'Nothing odd at all', reply: "Look at the number before each star, and at the ones on either side of it." }, ROCKS,
      ],
      done: g => g.did.has('found'),
    },
    {
      ...mend(
        'Bring the rocks to the desk',
        "It's spray. A splash covers the eye for a moment, and the air is clear on both sides of it. You could change something and row out there to see if it helped. Or you could give the chip that very night again, here, as often as you like. That only works if the part that **decides** is separate from the part that looks at pins. So take that out, into a function of its own, and hand it numbers from the log. That's a **test**.",
        "Fog stays, and spray doesn't. How many low readings in a row would you want, to be sure?",
        'Press Give me that night, as a test. In main, after set_up(); write test(); Make the line that decides say bool fog = is_fog(sight); Above is_fog, write int in_a_row = 0; and inside it, if (sight < 1000) in_a_row++; else in_a_row = 0; return in_a_row > 3;',
        {
          jumpy: [
            'What does the test say? How many did it get wrong?', 'Above is_fog, write int in_a_row = 0; and inside it, if (sight < 1000) in_a_row++; else in_a_row = 0; return in_a_row > 3; In main, use bool fog = is_fog(sight);',
            'Still jumpy', "It would still blow at spray. If your test is running, it has said so already, on the paper: anything but 0 wrong. Change `is_fog`, and load it again. You don't have to go anywhere.",
          ],
          slow: ['How long can a ship wait? And how long does each reading take?', 'Two seconds is ten readings, at 200 ms each. Four in a row is plenty: return in_a_row > 3;'],
          stutters: ['Does it start counting again in the middle of the fog?', 'Only a clear reading should put it back to 0: if (sight < 1000) in_a_row++; else in_a_row = 0;'],
          sticks: ['What puts the count back to 0?', 'if (sight < 1000) in_a_row++; else in_a_row = 0;'],
        },
      ),
      choices: [{ label: 'Give me that night, as a test', adds: TEST }, ROCKS],
    },
    {
      id: 'works',
      title: 'Right about the rocks, from here',
      body: g => `${g.did.has('tested') ? "You mended a fault that you never saw happen, in a place you never went to. The log brought it back, the test made it happen again, and then it was only a puzzle on a desk. Keep the test. Next time something goes wrong out there, add that night to it as well." : "It counts, and it works on the rocks. But how would you know, if you couldn't go there? The other way is to take the part that decides out into a function, and give it the numbers from the log. That's a **test**, and you can run it as often as you like."} Real projects have thousands of tests like that, and run them all every time anybody changes a line.`,
      hints: ['Take it to the rocks, and listen for twenty seconds. There is real fog now and then.', PICK],
      choices: [ROCKS, { label: 'What if somebody changes it?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf({
      body: "Next year, somebody thinks: better safe than sorry. They make it wait for twelve low readings in a row, and not four. The test is still on the sheet. Who will be the first to know that it's too slow now?",
      hint: 'When does the test run?',
      right: 'Whoever loads it', wrong: ['A ship in the fog', 'Nobody, it still works'],
      how: 'Make it twelve in a row, with the test in place. Press Load, and look at the first line on the paper.',
      howHints: ["It's the number that in_a_row is compared with.", 'Press Write it for me, then Load. The first line on the paper is the test.'],
      sheet: tested(12).reduce((s, [a, b]) => s.replace(a, b), program),
      seen: g => g.trial === 'slow' && /Test: [1-9]\d* wrong/.test(paperOf(g)),
      answer: 'They do, at once',
      because: "The test said so before the horn had made a sound. It didn't know what they were trying to do, or who they were. It only knew what had to be true. That's the best thing about a test: it goes on looking after a machine when the person who understood it has gone. Often the only thing between a small change and a ship on the rocks is that somebody, long ago, wrote down what the right answers were.",
    }),
    ending('It has been to the rocks and back', "You found it in the log, without being there. When something only goes wrong far away, make it tell you what it saw."),
  ],
  early: early('It blows for fog, and not for spray'),
};
