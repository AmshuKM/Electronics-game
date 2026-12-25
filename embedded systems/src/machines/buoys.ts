// Two buoys: a design brief. The same program runs on both, and all they have to go on is each other, over a bad connection.
import { createChip, type Chip } from '../chip/chip';
import type { Program } from '../chip/compile';
import type { Choice, Game, Machine } from '../game/game';
import { HEARS, LAMP, TALKS, twoBuoys } from './airwaves';
import { MS, PICK, stretches } from './shared';

const NEAR = 60, ROUND = 2000; // milliseconds: how far apart two flashes can be and still look like one, and from one flash to the next

/** When a lamp came on, in milliseconds, since a certain moment. */
const flashes = (chip: Chip, since: number) => stretches(chip, LAMP).filter(s => s.level && s.from >= since * MS && s.lasts > 20 * MS).map(s => s.from / MS);

function judge(program: Program, weather = 0): string {
  const world = twoBuoys(program, weather), chip = createChip(program, world), theirs: number[] = [];
  world.clear = true;
  let lit = 0;
  /** Lets both run, and makes a note of when the other one flashes, on this one's clock. */
  const go = (ms: number) => { for (let left = ms; left > 0; left -= 5) { chip.run(5 * MS); const on = world.other?.level(LAMP) ?? 0; if (on && !lit) theirs.push(chip.now / MS); lit = on; } };
  /** Whether every flash since a certain moment had another beside it, on both buoys. */
  const together = (since: number) => {
    const until = chip.now / MS - 100, mine = flashes(chip, since).filter(t => t < until), other = theirs.filter(t => t >= since && t < until), matched = (a: number[], b: number[]) => a.every(t => b.some(u => Math.abs(t - u) <= NEAR + 5) || t < since + NEAR);
    return mine.length > 0 && other.length > 0 && matched(mine, other) && matched(other, mine);
  };
  /** Whether this one kept flashing once a round, with no leaps. */
  const steady = (since: number) => { const t = flashes(chip, since - 100); return t.length > 1 && t.every((at, i) => !i || Math.abs(at - t[i - 1]! - ROUND) < 150); };
  const at = () => chip.now / MS;

  go(9000);
  if (chip.stopped?.crashed) return 'crashes';
  if (flashes(chip, 0).length < 3) return 'dark';
  if (!together(4500)) return 'apart';
  go(12_000);
  if (!together(at() - 5000)) return 'drifts';
  if (!steady(5000)) return 'leaps';
  const noise = at();
  world.clear = false;
  go(16_000);
  if (chip.stopped?.crashed) return 'crashes';
  if (!steady(noise) || !together(noise + 500)) return weather ? 'fooled' : judge(program, 1); // even a good check is fooled once in a long while, so that isn't held against it unless it happens twice
  const cut = at();
  world.broken = 'link';
  go(7000);
  if (!steady(cut)) return 'waits';
  world.broken = null;
  go(6000);
  return together(at() - 3500) ? 'works' : 'lost';
}

const FAR: Record<string, number> = { drifts: 1, leaps: 1, fooled: 2, waits: 3, lost: 3, works: 4 };
/** What each design does so far, a nudge, and what to write. */
const HELP: Record<string, [does: string, nudge: string, exact: string]> = {
  apart: [
    "Both lamps flash every two seconds, but not at the same moment. The other buoy was switched on a little later, so its clock is behind.",
    'What could one buoy tell the other? And if the two disagree, whose clock should change?',
    'Before the loop, write int next = 0; Inside it, write if (now >= next) { tell(now); next = now + 500; } int theirs = hear(); if (theirs > now) ahead += theirs - now; So whoever is behind catches up.',
  ],
  dark: ["The lamp doesn't flash every two seconds any more.", 'Is something in the loop keeping it waiting?', 'Every time round the loop, write gpio_put(LAMP, now % 2000 < 200);'],
  crashes: ['The chip crashes.', 'The message says which line it was.', 'Press Stop here on that line, and see what the numbers are when it gets there.'],
  drifts: [
    'They agree at first. But one clock runs a little faster than the other, and before long they have drifted apart.',
    'How often do they need to talk?',
    'Tell the other one your time every half a second, for ever: if (now >= next) { tell(now); next = now + 500; }',
  ],
  leaps: ['They flash together, but the time jumps about, so the flashes come at odd moments.', 'Do both of them change their clocks at once, each to match the other?', 'Only the one that is behind should move: if (theirs > now) ahead += theirs - now;'],
  fooled: [
    "On a clear day they agree. But when a message is garbled, a buoy believes it and leaps off to some other time. And then it tells the other one.",
    'How did the buoy link know that a message was damaged?',
    'Add a check. At the end of tell, write uart_putc(uart1, ms ^ ms >> 8 ^ ms >> 16 ^ 0x55); In hear, read that byte the same way as the others, and before return ms, write if (check != ((ms ^ ms >> 8 ^ ms >> 16 ^ 0x55) & 0xFF)) return -1;',
  ],
  waits: ["When nothing comes from the other buoy, this one stops flashing. It's waiting for a message, and there isn't one.", 'What does uart_getc do if there is nothing to get?', "Never wait for long. hear() already gives up if there's nothing there, so ask it once each time round the loop."],
  lost: ["When the connection comes back, they don't find each other again.", 'Do they both go on talking, even when nobody answers?', 'Send your time every half a second, whatever happens, and listen every time round the loop.'],
};
const help = (g: Game) => HELP[g.trial] ?? HELP.apart!;
const isBlank = (g: Game) => g.loaded === g.machine.program;
const CUT: Choice = { label: 'Cut the connection', breaks: { part: 'link', says: "Now neither can hear the other. Watch them for a while: one clock is faster.", mend: 'Join it up again' } };

export const buoys: Machine = {
  id: 'buoys',
  name: 'pair of buoys',
  note: "Two buoys, one each side of the rocks. If they flash together, a ship knows to pass between them. If they don't, it's just two lights. They can hear each other, on a good day.",
  program: `#include "pico/stdlib.h"

#define SEND 8
#define HEAR 9
#define LAMP 15

int ahead = 0;  // added to its clock

void set_up() {
  gpio_init(LAMP);
  gpio_set_dir(LAMP, GPIO_OUT);
  uart_init(uart1, 9600);
  gpio_set_function(
    SEND, GPIO_FUNC_UART);
  gpio_set_function(
    HEAR, GPIO_FUNC_UART);
}

// what it thinks the time is, in ms
int clock_now() {
  return time_us_32() / 1000 + ahead;
}

// tells the other buoy a time
void tell(int ms) {
  uart_putc(uart1, '~');
  uart_putc(uart1, ms);
  uart_putc(uart1, ms >> 8);
  uart_putc(uart1, ms >> 16);
}

// what the other buoy told it, or -1
int hear() {
  if (!uart_is_readable(uart1)) {
    return -1;
  }
  if (uart_getc(uart1) != '~') {
    return -1;
  }
  int ms = 0;
  for (int i = 0; i < 3; i++) {
    if (!uart_is_readable_within_us(
      uart1, 5000)) return -1;
    ms |= uart_getc(uart1) << (8 * i);
  }
  return ms;
}

int main() {
  set_up();
  while (true) {
    int now = clock_now();
    gpio_put(LAMP, now % 2000 < 200);
    // how will the two agree?

    sleep_ms(5);
  }
}`,
  parts: [
    { kind: 'buoy', name: 'The other buoy', pins: [TALKS, HEARS], graph: { full: 1, says: "The other buoy's lamp", reads: v => (v ? 'on' : 'off') }, tells: (_, { other }) => { const lit = (other?.level(LAMP) ?? 0) > 0; return [`The other: ${other ? (lit ? 'on' : 'off') : 'not there yet'}`, lit]; } },
    { kind: 'lamp', name: 'This buoy', pins: [LAMP] },
  ],
  world: program => twoBuoys(program),
  canStop: true,
  shows: 'messages',
  seconds: 10,
  whatIf: [],
  trial: program => judge(program),
  instead: trial => (HELP[trial] ?? HELP.apart!)[0],
  brief: {
    step: trial => ['agree', 'keep', 'check', 'alone'][FAR[trial] ?? 0]!,
    checks(trial) {
      const far = FAR[trial] ?? 0;
      return ['The two flash together', "They stay together, though one clock is fast", "Garbled messages don't fool them", 'They carry on alone, and agree again later'].map((says, i) => ({ says, done: far > i }));
    },
  },
  manual: {
    about: 'The same program goes on both buoys, so whatever you write has to make sense for either of them.',
    entries: [
      ['tell(ms)', 'Sends a time to the other buoy. It takes about 4 ms to get there.'],
      ['hear()', "Gives back a time that the other buoy sent, or -1 if there isn't one. It takes a time apart as it comes, and it believes whatever it gets."],
      ['ahead', 'Added to the chip\'s own clock. Make it bigger, and this buoy moves forward in time.'],
      ['ms ^ ms >> 8 ^ ms >> 16', 'Mixes the three bytes of a number into one, for a check. ^ gives 1 where two bits are different.'],
      ['n & 0xFF', 'Keeps the lowest eight bits of a number, which is all that fits in a byte.'],
      ['The clocks', "The other buoy starts later than this one, and its clock gains one second in every hundred."],
    ],
  },
  notice: () => [],
  steps: [
    {
      id: 'agree',
      title: g => (isBlank(g) ? 'Two lights, or one gate' : 'Get them to agree'),
      body: g => (isBlank(g)
        ? "Nothing's broken. This program flashes a lamp every two seconds, and there's another buoy out there running exactly the same one. Its lamp should flash at the same moment. Each can send the other a time, and `tell` and `hear` are already written. You decide when to talk, what to believe, and whose clock should change. The list shows how your program is doing."
        : help(g)[0]),
      hints: [g => help(g)[1], g => help(g)[2]],
      done: () => false,
    },
    { id: 'keep', title: 'Nobody has the right time', body: g => help(g)[0], hints: [g => help(g)[1], g => help(g)[2]], done: () => false },
    { id: 'check', title: "Don't believe everything", body: g => help(g)[0], hints: [g => help(g)[1], g => help(g)[2]], done: () => false },
    { id: 'alone', title: "And if there's nobody there?", body: g => help(g)[0], hints: [g => help(g)[1], g => help(g)[2]], choices: [CUT], done: () => false },
    {
      id: 'works',
      title: 'Pass between them',
      body: "Two chips, neither of them right, with a bad line in between, and they agree. Nobody is in charge. Each says what it thinks, and whoever is behind catches up. Your phone and computer keep their clocks right by asking other clocks over the network, now and then, all day long.",
      hints: ['Cut the connection for ten seconds or so, and watch them drift. Then join it up again.', PICK],
      choices: [CUT, { label: 'Back to the lighthouse', leave: true }, { label: 'Start from scratch', again: true }],
      done: () => false,
    },
  ],
};
