// The winter buoy: a design brief. One battery, a hundred and twenty nights, and nobody is coming to change it.
import { createChip } from '../chip/chip';
import type { Program } from '../chip/compile';
import { createPrinter } from '../chip/world';
import type { Game, Machine } from '../game/game';
import { NAP } from './beacon';
import { SPEED } from './log';
import { MS, OUTPUT, PICK, stretches, TOO_MANY } from './shared';
import { DAY, FULL, isDay, isNight, LIGHT, seasons } from './watch';

const RADIO = 12, HOLDS = 6000, WINTER = 120; // milliamp hours, and days
const BLINK = 40, GLOW = 600, WAIT = 2600; // milliseconds: a flash shorter than the first could be missed, and one longer than the second doesn't look like a flash. The most there may be from one to the next
const world = () => Object.assign(seasons(HOLDS, { pin: RADIO, mA: 25 }), { printer: createPrinter(RADIO, SPEED) });

function judge(program: Program): string {
  const out = world(), chip = createChip(program, out), night: number[] = [], day: number[] = [], calls: number[] = [];
  let seen = 0, dusk = 0, isDark = false;
  for (let ms = 0; ms < 3 * DAY * MS; ms += 20) {
    chip.run(20 * MS);
    if (chip.stopped?.crashed) return chip.stopped.says.includes('alarm') ? 'runs out' : 'crashes';
    if (isNight(out) && !isDark) { isDark = true; dusk = chip.now; }
    if (isDay(out)) isDark = false;
    if (chip.edges.length > TOO_MANY) return 'dark'; // a lamp that never stops flickering isn't flashing
    for (; seen < chip.edges.length; seen++) {
      const { pin, at } = chip.edges[seen]!;
      if (pin === RADIO) { if (at - (calls.at(-1) ?? -Infinity) > 400 * MS) calls.push(at); else calls[calls.length - 1] = at; } // letters close together are all one call
    }
    if (isNight(out) && chip.now - dusk > WAIT * MS) night.push(chip.now); else if (isDay(out)) day.push(chip.now);
  }
  const lit = stretches(chip).filter(s => s.level), flashes = lit.filter(s => s.lasts >= BLINK * MS && s.lasts <= GLOW * MS);
  /** Whether there was one of these to see, at every moment of the night when somebody might be out there. */
  const allNight = (these: typeof lit) => night.every(t => these.some(s => s.from <= t && s.from + s.lasts > t - WAIT * MS));
  if (!allNight(flashes)) return !allNight(lit) ? 'dark' : lit.filter(s => s.lasts < BLINK * MS).length > lit.length / 2 ? 'blinks' : 'glows'; // there's light enough, but it isn't flashes
  if (day.some(t => lit.some(s => s.from <= t && s.from + s.lasts > t - 20 * MS))) return 'lit by day';
  if (calls.length < 2) return 'silent';
  if (calls.length > 4) return 'chatters';
  return HOLDS / (out.spent / chip.now) / 24 >= WINTER ? 'works' : 'runs down';
}

const FAR: Record<string, number> = { 'lit by day': 1, silent: 2, chatters: 2, 'runs down': 3, works: 4 };
/** What each design does so far, a nudge, and what to write. */
const HELP: Record<string, [does: string, nudge: string, exact: string]> = {
  dark: [
    "It doesn't flash all night long yet. A ship should never have to wait more than two and a half seconds for a flash.",
    'What should happen each time round the loop? A short flash, and then a long wait.',
    'In the loop, write if (is_dark()) { gpio_put(LAMP, 1); nap(50); gpio_put(LAMP, 0); } nap(2000);',
  ],
  blinks: [
    `It flashes all night, but each flash is over so quickly that a ship could miss it. It should last at least ${BLINK} ms.`,
    'How long is the lamp lit for? The strip says, beside its line.', 'Between gpio_put(LAMP, 1); and gpio_put(LAMP, 0); write nap(50);',
  ],
  glows: [
    `It's lit at night, but for so long at a time that it doesn't look like a flash, and it costs a lot. It should last ${GLOW} ms at most.`,
    'How long is the lamp lit for? The strip says, beside its line.', 'Between gpio_put(LAMP, 1); and gpio_put(LAMP, 0); write nap(50); and leave the long nap for when it is out.',
  ],
  'lit by day': ['It flashes all night. But it flashes all day too, when nobody can see it.', "is_dark() is already written. Where should you ask it?", 'Put the flash inside if (is_dark()) { }, and leave the long nap outside it.'],
  silent: [
    "It flashes by night, and not by day. But nobody on shore knows whether it's still there. It should call home once a day.",
    'What happens just once each day, that the program can notice?',
    'Before the loop, write bool was = false; In the loop, write bool dark = is_dark(); if (dark && !was) call_home(); was = dark; So it calls as each night begins.',
  ],
  chatters: ['It calls home far more than once a day, and each call costs about as much as a flash.', 'Does it call because it is dark, or because it has just become dark?', 'Remember what it was last time: if (dark && !was) call_home(); was = dark;'],
  'runs down': [
    "It does everything it should, but the battery won't last the winter. The label on the battery says how long it will.",
    'Look at the meter. When does it use the most? And what is it using when nothing is happening?',
    'Use nap for every wait, even the short one while the lamp is lit. Flash for only 50 ms, and nap for about 2000 ms in between.',
  ],
  'runs out': ['It runs out of alarms to wake it, and crashes.', 'What does woke do with the alarm?', 'woke has to give it back, with hardware_alarm_unclaim(alarm);'],
  crashes: ['The chip crashes.', 'The message says which line it was.', 'Press One line until you get there, and see what the numbers are.'],
};
const help = (g: Game) => HELP[g.trial] ?? HELP.dark!;
const isBlank = (g: Game) => g.loaded === g.machine.program;

export const winter: Machine = {
  id: 'winter',
  name: 'winter buoy',
  note: "It goes in the water in November, and nobody will get near it again until March. One battery. I'd like it to be there in March.",
  program: `#include <stdio.h>
#include "pico/stdlib.h"
#include "pico/sleep.h"
#include "hardware/adc.h"
#include "hardware/timer.h"

#define RADIO 12
#define LAMP 15
#define LIGHT 26

void set_up() {
  gpio_init(LAMP);
  gpio_set_dir(LAMP, GPIO_OUT);
  stdio_uart_init_full(
    uart0, 9600, RADIO, -1);
  adc_init();
  adc_gpio_init(LIGHT);
  adc_select_input(0);
}

// more light gives more volts
bool is_dark() {
  return adc_read() < 1000;
}

// tells the shore that all is well
void call_home() {
  printf("BUOY 7 ALL WELL\\n");
  uart_default_tx_wait_blocking();
}

${NAP}

int main() {
  set_up();
  while (true) {
    // flash by night, and sleep

    nap(100);
  }
}`,
  parts: [
    { kind: 'daylight', name: 'Light sensor', pins: [LIGHT], tells: (_, { dark = 0 }) => [dark > 0.95 ? 'Night' : dark < 0.05 ? 'Day' : 'Twilight', dark < 0.5] },
    { kind: 'lamp', name: 'Buoy', pins: [OUTPUT] },
    { kind: 'printer', name: 'Radio', pins: [RADIO] },
    { kind: 'battery', name: 'Battery', pins: [], graph: { full: FULL, says: 'Current', reads: v => `${v < 10 ? v.toFixed(1) : Math.round(v)} mA` }, tells: (_, { days = 0 }) => [days ? `Battery: ${Math.floor(days)} days` : 'Battery', false] },
  ],
  world,
  seconds: 12,
  whatIf: [],
  trial: judge,
  instead: trial => (HELP[trial] ?? HELP.dark!)[0],
  brief: {
    step: trial => ['night', 'day', 'call', 'last'][FAR[trial] ?? 0]!,
    checks(trial) {
      const far = FAR[trial] ?? 0;
      return ['It flashes all night long', "It's dark by day", 'It calls home once a day', `The battery lasts ${WINTER} days`].map((says, i) => ({ says, done: far > i }));
    },
  },
  manual: {
    about: `A whole day takes ${DAY} seconds here, so that you don't have to wait for March. The battery holds 6000 mAh.`,
    entries: [
      ['nap(ms)', 'Sleeps with nearly everything off, for about 1.3 mA.'],
      ['is_dark()', 'Whether the sun is down.'],
      ['call_home()', 'Sends a message to the shore, and waits until it has gone. The radio takes 25 mA while it sends.'],
      ['The lamp', `Takes 15 mA while it's lit. A flash should last from ${BLINK} to ${GLOW} ms.`],
      ['Awake', 'The chip takes about 20 mA while it runs, and 15 mA in sleep_ms.'],
      ['The sum', `6000 mAh, over ${WINTER} days of 24 hours, comes to about 2 mA on average.`],
    ],
  },
  notice: () => [],
  steps: [
    {
      id: 'night',
      title: g => (isBlank(g) ? 'See you in March' : 'All night long'),
      body: g => (isBlank(g)
        ? "Nothing's broken. The parts are ready, and so are the functions that ask whether it's dark, call home, and sleep. You decide what this buoy does all winter. It should flash at least every two and a half seconds at night, and never by day. It should call home once a day. And the battery has to last. The list shows how your program is doing."
        : help(g)[0]),
      hints: [g => help(g)[1], g => help(g)[2]],
      done: () => false,
    },
    { id: 'day', title: 'Nobody can see it', body: g => help(g)[0], hints: [g => help(g)[1], g => help(g)[2]], done: () => false },
    { id: 'call', title: 'Still there', body: g => help(g)[0], hints: [g => help(g)[1], g => help(g)[2]], done: () => false },
    { id: 'last', title: "And will it be there in March?", body: g => help(g)[0], hints: [g => help(g)[1], g => help(g)[2]], done: () => false },
    {
      id: 'works',
      title: 'All well',
      body: "A chip, a lamp, a radio and one battery, all winter. You decided what mattered, and then what each thing was allowed to cost. That's what designing something is. Collars on wild birds, meters under the street and sensors on bridges are all made like this: they wake, do one small thing, and go back to sleep.",
      hints: ['Change the length of the flash, or of the nap, and see what it does to the battery.', PICK],
      choices: [{ label: 'Back to the lighthouse', leave: true }, { label: 'Start from scratch', again: true }],
      done: () => false,
    },
  ],
};
