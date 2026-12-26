// The harbour signal: it lights each lamp by writing over every pin at once.
import type { Chip } from '../chip/chip';
import type { Machine } from '../game/game';
import { asFound, early, ending, mend, MS, numberOn, PICK, ran, tryOut, whatIf } from './shared';

const RED = 13, WHITE = 12, GREEN = 11, PINS = [RED, WHITE, GREEN], ALL = 7;
const WATCHED = 20_000, GLITCH = 5 * MS; // lamps lit one line after another still count as lit together

/** What the three lamps showed together, and for how long. The last one is still going. */
function shows({ edges, now }: Chip) {
  const on = new Map(PINS.map(p => [p, 0])), all: { is: number; from: number; lasts: number }[] = [{ is: 0, from: 0, lasts: now }];
  for (const e of edges) {
    if (!on.has(e.pin)) continue;
    on.set(e.pin, e.level);
    const last = all.at(-1)!, is = numberOn({ level: p => on.get(p)! }, PINS);
    last.lasts = e.at - last.from;
    if (last.lasts < GLITCH && all.length > 1) all.pop();
    if (all.at(-1)!.is === is) all.at(-1)!.lasts = now - all.at(-1)!.from;
    else all.push({ is, from: e.at, lasts: now - e.at });
  }
  return all;
}

const program = `#include "pico/stdlib.h"

#define RED 13
#define WHITE 12
#define GREEN 11

void set_up(int pin) {
  gpio_init(pin);
  gpio_set_dir(pin, GPIO_OUT);
}

void light(int pin) {
  sio_hw->gpio_out = 1 << pin;
}

int main() {
  set_up(RED);
  set_up(WHITE);
  set_up(GREEN);

  while (true) {
    light(RED);
    sleep_ms(500);
    light(WHITE);
    sleep_ms(500);
    light(GREEN);
    sleep_ms(2000);
    sio_hw->gpio_out = 0;  // all dark
    sleep_ms(1000);
  }
}`;

export const signal: Machine = {
  id: 'signal',
  name: 'harbour signal',
  note: 'Red, white and green together means come on in. Ours light one at a time, so everybody just sits out there, waiting.',
  program,
  parts: [{ kind: 'signal', name: 'Lamps', pins: PINS }],
  seconds: 8,
  whatIf: ['stays'],
  trial(got) {
    const all = shows(tryOut(got, WATCHED)), last = all.at(-1)!, lit = all.filter(s => s.is === ALL), most = Math.max(...all.map(s => [0, 1, 1, 2, 1, 2, 2, 3][s.is]!));
    if (!lit.length) return ['dark', 'one', 'two'][most]!;
    if (last.is === ALL && last.lasts > 8000 * MS) return 'stays';
    if (last.lasts > 12_000 * MS) return 'once';
    if (lit.slice(0, -1).some(s => s.lasts < 500 * MS)) return 'quick';
    const first = all.indexOf(lit[0]!), between = all.slice(first, all.indexOf(lit.at(-1)!)).filter(s => s.is === 0 && s.lasts >= 200 * MS);
    return lit.length > 1 && between.length >= lit.length - 1 ? 'works' : 'runs on';
  },
  instead: trial => ({
    dark: 'Now none of the lamps ever lights.',
    one: "Now there's never more than one lamp lit at a time.",
    two: "Now there are never more than two lamps lit at once.",
    stays: 'Now all three light up and stay lit. They have to go dark before the next signal can begin.',
    once: 'Now it plays through once, then stops. It should go round and round.',
    quick: 'Now all three do light together, but not for long enough to read from a boat.',
    'runs on': 'Now all three do light together, but they never all go dark in between.',
  })[trial] ?? '',
  notice: g => (asFound(g) ? [...(ran(g, 3000) ? ['watched'] : []), ...(g.trail.filter(line => line === 13).length >= 2 ? ['found'] : [])] : []),
  manual: {
    about: 'Registers for the pins. Bit 13 is pin 13, bit 12 is pin 12, and so on.',
    entries: [
      ['sio_hw->gpio_in', 'What every pin reads. Read only.'],
      ['sio_hw->gpio_out', 'What every output has been told. Writing to it replaces the lot.'],
      ['sio_hw->gpio_set', 'Write only. Each 1 turns that pin on. Each 0 leaves its pin alone.'],
      ['sio_hw->gpio_clr', 'Write only. Each 1 turns that pin off. Each 0 leaves its pin alone.'],
      ['sio_hw->gpio_togl', 'Write only. Each 1 changes that pin over. Each 0 leaves its pin alone.'],
    ],
  },
  steps: [
    {
      id: 'watch',
      title: 'Three lamps, one at a time',
      body: 'The signal should build up: red, then red and white, then all three. Press Run, and see what happens to the red lamp.',
      hints: ['Watch for the moment the white one lights.', 'Press Run, then wait about three seconds.'],
      done: g => g.did.has('watched') || g.did.has('found'),
    },
    {
      id: 'find',
      title: 'Each lamp puts out the one before',
      body: "There's no `gpio_put` here. This program writes straight to a **register**: a number built into the chip, where each bit works something real. In `gpio_out`, every bit is a pin. It's drawn under the program. Press Pause, then go one line at a time, and watch it when `light` runs.",
      hints: ['Watch what happens to the 1 that was already there.', 'Keep pressing One line until line 13 has run twice.'],
      done: g => g.did.has('found'),
    },
    mend(
      'One number, every pin',
      "`1 << pin` is a number with a single 1 in it. Line 13 writes it over the **whole** register, so every other pin is given a 0. The people who designed this chip saw that coming. Open **the chip's manual**, under the program, and find a register that turns one pin on and leaves the rest alone.",
      'Look for the one that turns pins on, where a 0 changes nothing.',
      'Make line 13 say: sio_hw->gpio_set = 1 << pin; Then press Load.',
    ),
    {
      id: 'works',
      title: 'Come on in',
      body: "You've written to the hardware itself, with nothing in between. It's what `gpio_put` was doing for you all along: it writes to `gpio_set` for a 1, and `gpio_clr` for a 0. Nearly everything a chip can do is worked through registers like these, and its manual is mostly a list of them.",
      hints: ['Watch the register while it runs.', PICK],
      choices: [{ label: 'What if a 0 goes to gpio_set?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf({
      body: 'To put the lamps out, the program writes a 0 to `gpio_out`. Say it wrote that 0 to `gpio_set` instead. What would happen to the lamps?',
      hint: 'The manual says what each 0 does.',
      right: "Nothing, they'd stay lit", wrong: ['They would go dark', 'They would all flicker'],
      how: 'On the line that says `all dark`, change `gpio_out` to `gpio_set`. Press Load, and give it five seconds.',
      howHints: ["It's near the end of the loop, just before the last wait.", 'Make line 28 say: sio_hw->gpio_set = 0; Then press Load, and wait five seconds.'],
      sheet: program.replace('gpio_out = 1', 'gpio_set = 1').replace('gpio_out = 0;', 'gpio_set = 0;'),
      seen: g => g.trial === 'stays' && ran(g, 4800),
      answer: 'They stay lit',
      because: "In `gpio_set`, a 0 doesn't mean off. It means **leave this one alone**. That's the whole point of it: one part of a program can work its own pins, and never upset anybody else's. To turn a pin off you write a 1 as well, to `gpio_clr`.",
    }),
    ending('The boats can come in'),
  ],
  early: early('All three light together'),
  back: {
    after: 'log',
    note: "The relief keeper thought it rude to switch off every pin on the chip, so now it only puts out its own three. Except that it doesn't.",
    program: program.replace('gpio_out = 1', 'gpio_set = 1').replace('    sio_hw->gpio_out = 0;  // all dark', '    sio_hw->gpio_clr =  // all dark\n      RED | WHITE | GREEN;'),
    hints: [
      "Go one line at a time until the lamps should all go dark, and watch the register. RED is 13. Is that a bit, or the number of a pin?",
      "To clear pin 13, the register needs a 1 in place 13. That's 1 << RED. Make line 29 say: 1 << RED | 1 << WHITE | 1 << GREEN; Then press Load.",
    ],
    was: "13, 12 and 11 joined up with `|` make 15, which has a 1 in each of the last four places. So the chip switched off pins 0 to 3, and never touched the lamps. Using `gpio_clr` was a good idea, because it leaves everybody else's pins alone. But it wants **bits**, and it was given the numbers of pins. The chip can't warn you, because to a chip they're all just numbers. The wind gauge has to be told where its sensor is, and that's only a number too.",
  },
};
