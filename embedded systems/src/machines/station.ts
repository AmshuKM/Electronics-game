// The weather station: a design brief. Reading the wind is already written, and the learner decides what it means.
import { createChip, type Chip } from '../chip/chip';
import { createPrinter } from '../chip/world';
import type { Program } from '../chip/compile';
import type { Game, Machine } from '../game/game';
import { isReadable, PRINTER, SPEED } from './log';
import { MS, OUTPUT, PICK, stretches } from './shared';
import { breeze } from './weather';
import { DATASHEET, SCL, SDA, SET_UP_BUS } from './wind';

const LIMIT = 25, CALM = 10, GALE = 34;
const world = () => Object.assign(breeze(CALM, GALE), { printer: createPrinter(PRINTER, SPEED) }); // not spread, or its sensor would never change

function judge(program: Program): string {
  const air = breeze(CALM, GALE), printer = createPrinter(PRINTER, SPEED);
  const chip: Chip = createChip(program, { get sensor() { return air.sensor; }, printer }), lit = () => chip.level(OUTPUT) > 0;
  /** Lets it blow for a while. Says whether the signal was ever lit. */
  const blow = (knots: number, ms: number) => { let ever = false; air.knots = knots; for (let left = ms; left > 0; left -= 100) { chip.run(100 * MS); ever ||= lit(); } return ever; };
  // a quiet spell, to see what it prints
  const early = blow(CALM, 6000), text = printer.text(chip.now), lines = text.split('\n').filter(l => l.trim()), right = lines.filter(l => /\b10\b/.test(l)).length;
  if (!text) return 'silent';
  if (!isReadable(text)) return 'gibberish';
  if (lines.length > 14) return 'floods';
  if (right < 3 || right < lines.length - 2) return 'numbers';
  if (early) return 'always';
  const gust = blow(40, 1000) || blow(CALM, 6000);
  blow(GALE, 6000);
  if (!lit()) return 'dark';
  if (gust) return 'gusts';
  const from = chip.now;
  blow(CALM, 1000); // a lull is no more to be believed than a gust
  blow(GALE, 3000);
  if (stretches(chip).some(s => s.from > from)) return 'flickers';
  for (let i = 0; i < 16; i++) blow(i % 2 ? LIMIT + 2 : LIMIT - 2, 500); // a wind that can't decide
  const changes = stretches(chip).filter(s => s.from > from).length;
  if (changes > 1) return 'flickers';
  blow(CALM, 12_000);
  return lit() ? 'sticks' : 'works';
}

/** How far each word means it has got: printing, lighting up, ignoring a gust, then going out. */
const FAR: Record<string, number> = { silent: 0, gibberish: 0, floods: 0, numbers: 0, always: 1, dark: 1, gusts: 2, flickers: 3, sticks: 3, works: 4 };
const HELP: Record<string, [says: string, nudge: string, exact: string]> = {
  silent: [
    "It ought to print the wind about once a second. So far there's nothing on the paper.",
    'The weather log printed a number inside some text. How did it do that?',
    'Inside the loop, write printf("%d knots\\n", wind); That prints ten times a second, so then make it print only once in every ten.',
  ],
  gibberish: ["The printer can't make sense of what it's sent.", "What speed does the printer want?", 'Put SPEED back to 9600.'],
  floods: [
    'It prints the wind, but far too often. Once a second is plenty.',
    'The loop goes round ten times a second. How could you print on only one of those?',
    'Before the loop, write int count = 0; Inside it, write if (count % 10 == 0) printf("%d knots\\n", wind); count++;',
  ],
  numbers: [
    "It prints something about once a second, but it isn't the wind.",
    'Which variable holds the wind, and is that the one in your printf?',
    'Print the wind itself, in whole knots: printf("%d knots\\n", wind);',
  ],
  always: [
    'The signal is lit in a gentle breeze. It should wait for a wind of 25 knots or more.',
    'What does wind have to be before the light comes on?',
    `Only turn it on when wind >= ${LIMIT}.`,
  ],
  dark: [
    `Now for the signal. It should light when the wind has blown at ${LIMIT} knots or more for a few seconds. So far it never does.`,
    'Start simply. Light it whenever wind is 25 or more, and see what the list says.',
    `Before the loop, write int strong = 0; Inside it, write if (wind >= ${LIMIT}) strong++; else strong = 0; if (strong >= 20) gpio_put(SIGNAL, 1); That's twenty in a row, or two seconds.`,
  ],
  gusts: [
    'It lights up for a single gust, and the boats would come in for nothing. A gust here lasts about a second.',
    'Count how many times in a row the wind has been strong.',
    `Before the loop, write int strong = 0; Inside it, write if (wind >= ${LIMIT}) strong++; else strong = 0; Then only light the signal when strong is 20 or more.`,
  ],
  flickers: [
    `The signal changes its mind too easily. It goes out in a short lull, or comes and goes when the wind hovers around ${LIMIT} knots.`,
    'Going out should be as hard as coming on. How long should it be calm for, before you believe it?',
    `Count the calm as well: if (wind >= ${LIMIT}) { strong++; calm = 0; } else { calm++; strong = 0; } Light it when strong reaches 20, and only put it out when calm reaches 30.`,
  ],
  sticks: [
    'It lights when it should, but once the wind has dropped it never goes out again.',
    'What would tell you that the wind has really dropped?',
    'Count how many times in a row the wind has been below 25, and put the signal out when that reaches 30.',
  ],
};
const help = (g: Game) => HELP[g.trial] ?? HELP.silent!;
const isBlank = (g: Game) => g.loaded === g.machine.program;

export const station: Machine = {
  id: 'station',
  name: 'weather station',
  note: `Something to tell us when to bring the boats in. Over ${LIMIT} knots is too much, but not just for one puff of wind, please. We've only just got them out again.`,
  program: `#include <stdio.h>
#include "pico/stdlib.h"
#include "hardware/i2c.h"

#define SDA 4
#define SCL 5
#define PRINTER 12
#define SPEED 9600
#define SIGNAL 15
#define SENSOR 0x48

void set_up() {
  stdio_uart_init_full(
    uart0, SPEED, PRINTER, -1);
  gpio_init(SIGNAL);
  gpio_set_dir(SIGNAL, GPIO_OUT);
${SET_UP_BUS}
}

// the wind, in whole knots
int read_wind() {
  uint8_t speed = 0x01;
  uint8_t data[2] = {0, 0};
  i2c_write_blocking(
    i2c0, SENSOR, &speed, 1, true);
  i2c_read_blocking(
    i2c0, SENSOR, data, 2, false);
  return (data[0] << 8 | data[1]) / 10;
}

int main() {
  set_up();
  while (true) {
    int wind = read_wind();
    // what should happen now?

    sleep_ms(100);
  }
}`,
  parts: [
    { kind: 'vane', name: 'Wind', pins: [SDA, SCL], states: ['breeze', 'blowing'], verb: 'Blow on its sensor' },
    { kind: 'printer', name: 'Printer', pins: [PRINTER] },
    { kind: 'lamp', name: 'Signal', pins: [OUTPUT] },
  ],
  world,
  canStop: true,
  seconds: 10,
  whatIf: [],
  trial: judge,
  instead: trial => (HELP[trial] ?? HELP.silent!)[0],
  brief: {
    step: trial => ['print', 'light', 'gust', 'steady'][FAR[trial] ?? 0]!,
    checks(trial) {
      const far = FAR[trial] ?? 0;
      return ['Prints the wind once a second', 'Lights up when it blows hard', 'Takes no notice of a gust', 'Goes out again, without flickering'].map((says, i) => ({ says, done: far > i }));
    },
  },
  manual: {
    about: "Everything you've met on this floor.",
    entries: [
      ['printf("%d knots\\n", wind)', 'Prints the wind, and starts a new line.'],
      ['count % 10 == 0', 'True once in every ten, if count goes up by one each time.'],
      ...DATASHEET.slice(2),
    ],
  },
  notice: () => [],
  steps: [
    {
      id: 'print',
      title: g => (isBlank(g) ? 'When to bring the boats in' : 'First, print the wind'),
      body: g => (isBlank(g)
        ? `Nothing's broken. This program can already read the wind, and you decide what it means. The signal should light when it's been ${LIMIT} knots or more for a few seconds, take no notice of a gust, and go out when the wind has really dropped. Start by printing the wind about once a second, so you can see what you're dealing with. The list shows how your program is doing.`
        : g.machine.instead(g.trial)),
      hints: [g => help(g)[1], g => help(g)[2]],
      done: () => false,
    },
    { id: 'light', title: 'Now light the signal', body: g => help(g)[0], hints: [g => help(g)[1], g => help(g)[2]], done: () => false },
    { id: 'gust', title: 'Not for one puff of wind', body: g => help(g)[0], hints: [g => help(g)[1], g => help(g)[2]], done: () => false },
    { id: 'steady', title: 'And when is it over?', body: g => help(g)[0], hints: [g => help(g)[1], g => help(g)[2]], done: () => false },
    {
      id: 'works',
      title: 'Bring them in',
      body: "It measures, it makes up its mind slowly, and it says why on paper. Making it harder to change than to stay as you are is called **hysteresis**, and it's why a fridge doesn't click on and off all day long. Most of what a clever machine does is this: look, wait to be sure, then act.",
      hints: ["If you'd like more, print a line when the signal changes, with how long the wind had been strong.", PICK],
      choices: [{ label: 'Back to the lighthouse', leave: true }, { label: 'Start from scratch', again: true }],
      done: () => false,
    },
  ],
};
