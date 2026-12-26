// The storm beacon: it counts out the time wide awake, and a week later its battery is flat.
import { createChip } from '../chip/chip';
import type { Machine } from '../game/game';
import { asFound, early, ending, mend, MS, OUTPUT, PICK, ran, stretches, whatIf } from './shared';
import { battery, FULL } from './watch';

const HOLDS = 3500; // milliamp hours, about what one good cell holds
const program = `#include "pico/stdlib.h"
#include "pico/sleep.h"
#include "hardware/timer.h"

#define LAMP 15

void set_up() {
  gpio_init(LAMP);
  gpio_set_dir(LAMP, GPIO_OUT);
}

// waits, by watching the clock
void wait_for(uint32_t ms) {
  uint32_t start = time_us_32();
  while (time_us_32() - start
    < ms * 1000) {
  }
}

int main() {
  set_up();
  while (true) {
    gpio_put(LAMP, 1);
    wait_for(200);
    gpio_put(LAMP, 0);
    wait_for(4800);
  }
}`;
const WAITS = 15; // the line that goes round and round
export const NAP = `// gives the alarm back when it goes off
void woke(uint alarm) {
  hardware_alarm_set_callback(
    alarm, NULL);
  hardware_alarm_unclaim(alarm);
}

// sleeps, with nearly all of it off
void nap(uint32_t ms) {
  sleep_run_from_xosc();
  sleep_goto_sleep_for(ms, woke);
  sleep_power_up();
}`;
const napping = program.replace('int main() {', `${NAP}\n\nint main() {`);
export const mended = napping.replace('wait_for(4800)', 'nap(4800)');

const ENOUGH = 3.5; // milliamps, on average
const weeks = (days: number) => (days < 14 ? `${days < 9.5 ? Math.round(days) : Math.floor(days)} days` : `${Math.round(days / 7)} weeks`);

export const beacon: Machine = {
  id: 'beacon',
  name: 'storm beacon',
  note: "It's out on the far rock, and it does its job. But it eats a battery a week, and guess who has to row out there with a new one.",
  program,
  parts: [
    { kind: 'lamp', name: 'Beacon', pins: [OUTPUT] },
    { kind: 'battery', name: 'Battery', pins: [], graph: { full: FULL, says: 'Current', reads: v => `${v < 10 ? v.toFixed(1) : Math.round(v)} mA` }, tells: (_, { days = 0 }) => [days ? `Battery: ${weeks(days)}` : 'Battery', false] },
  ],
  world: () => battery(HOLDS),
  seconds: 12,
  whatIf: ['sleeps on'],
  trial(got) {
    const world = battery(HOLDS), chip = createChip(got, world);
    chip.run(16_500 * MS); // four flashes, and long enough to run out of alarms
    if (chip.stopped?.crashed) return chip.stopped.says.includes('alarm') ? 'runs out' : 'crashes';
    const lit = stretches(chip).filter(s => s.level && s.from + s.lasts < chip.now), first = lit[0];
    if (chip.asleep === 'deeply') return 'sleeps on';
    if (!first) return 'dark';
    if (lit.length < 4 || lit.some((s, i) => Math.abs(s.lasts - 200 * MS) > 40 * MS || (i > 0 && Math.abs(s.from - lit[i - 1]!.from - 5000 * MS) > 250 * MS))) return 'changed';
    const mA = world.spent / chip.now;
    return mA <= ENOUGH ? 'works' : mA < 19 ? 'dozes' : 'eats';
  },
  instead: trial => ({
    eats: 'It still takes 20 mA, all day and all night.',
    dozes: "That's better, but nowhere near enough. The chip has stopped going round and round, but nearly all of it is still switched on.",
    changed: 'It uses less now, but the beacon has changed. Ships know it by a short flash every five seconds.',
    'runs out': 'It works for a while. Then it runs out of alarms to wake it, and crashes.',
    'sleeps on': 'Now it goes to sleep, and never wakes up.',
    dark: 'Now the beacon never flashes.',
    crashes: 'Now the chip crashes.',
  })[trial] ?? '',
  notice: g => (asFound(g) ? [...(ran(g, 5200) ? ['watched'] : []), ...(g.trail.filter(line => line === WAITS).length >= 3 ? ['found'] : [])] : []),
  manual: {
    about: 'A chip takes current whenever it is switched on, whether it has anything to do or not. These are for the whole board, and rounded off.',
    entries: [
      ['Awake', 'About 20 mA. Going round in a loop counts as awake.'],
      ['sleep_ms(ms)', "About 15 mA. The program waits, but the chip's clocks are all still running."],
      ['sleep_goto_sleep_for(ms, woke)', "About 1.3 mA. Nearly everything is off but the clock. When the time is up, it calls the function called woke, and then goes on."],
      ['sleep_run_from_xosc()', 'Gets the chip ready for sleep. Goes before it.'],
      ['sleep_power_up()', 'Switches everything back on. Goes after it.'],
      ['sleep_goto_dormant_until_pin(pin, edge, high)', "About 0.8 mA. Everything is off, even the clock. Only a change on that pin can wake it."],
      ['Alarms', 'There are only a few, and each sleep uses one. hardware_alarm_unclaim gives it back.'],
    ],
  },
  steps: [
    {
      id: 'watch',
      title: 'What is it spending?',
      body: "A short flash every five seconds, and it never misses one. There's a meter on its battery now. The line under the program shows how much current it's taking, moment by moment. Press Run, and see when it uses the most, and when it uses the least.",
      hints: ['The label on the battery says how long it would last at this rate.', 'Press Run, and wait until it has flashed twice.'],
      done: g => g.did.has('watched') || g.did.has('found'),
    },
    {
      id: 'find',
      title: 'What is it so busy with?',
      body: "The lamp takes 15 mA, but it's hardly ever on. The chip takes 20 mA, and it's always on. So what does it do with itself between one flash and the next?",
      hints: ['Pause it while the lamp is off, and see where it is.', 'Press Pause while the lamp is off. Then press One line six times or so.'],
      done: g => g.did.has('found'),
    },
    {
      ...mend(
        'Very busy doing nothing',
        "It's reading the clock, over and over: thousands of times between one flash and the next. A chip that's waiting should be asleep. `sleep_ms` helps a little, because the program stops going round. But to save a battery, nearly everything on the chip has to be switched off, except for one small clock that can wake it again.",
        "Which of the two waits is the long one? That's the one worth sleeping through.",
        'Press Give me a nap. Then in main, change wait_for(4800) to nap(4800), and press Load.',
        {
          dozes: ['The manual has a page of numbers. How much does each kind of waiting take?', 'Press Give me a nap. Then change the long wait to nap(4800);'],
          changed: ['How long is the lamp on, and how long is it off?', 'The lamp should be on for 200 ms and off for 4800. Those two waits still have to be there.'],
          'runs out': ['What does woke do with the alarm, once it has gone off?', 'woke has to give the alarm back: hardware_alarm_set_callback(alarm, NULL); and then hardware_alarm_unclaim(alarm);'],
          'sleeps on': ['What is going to wake it?', "This kind of sleep only ends when a pin changes. Use sleep_goto_sleep_for, which has an alarm."],
        },
      ),
      choices: [{ label: 'Give me a nap', adds: NAP }],
    },
    {
      id: 'works',
      title: 'Weeks, not days',
      body: "It flashes just as it did, and nobody on a ship could tell the difference. But now the chip is off for more than nine tenths of the time. For most things that run on a battery, how fast they work hardly matters. What matters is how much of the time they do nothing, and how little that costs.",
      hints: ['Which costs more now: the flash, or the sleep? The manual has the numbers.', PICK],
      choices: [{ label: 'What if it slept more deeply?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf({
      body: "There's an even deeper sleep, that takes only 0.8 mA. In that one, everything is off, even the clock. Say the beacon used that between its flashes. How long would the battery last?",
      hint: 'How does it know when five seconds are up?',
      right: "It would never flash again", wrong: ['Half as long again', 'About as long as now'],
      how: 'Put it in and see. Its sleep only ends when a pin changes, so give it the one with nothing on it: 14.',
      howHints: ['Inside nap, use sleep_goto_dormant_until_pin(14, true, true); in place of the other sleep.', 'Press Write it for me, then Load. Wait for the second flash.'],
      sheet: mended.replace('sleep_goto_sleep_for(ms, woke);', 'sleep_goto_dormant_until_pin(\n    14, true, true);'),
      seen: g => g.trial === 'sleeps on' && ran(g, 6000),
      answer: 'It never wakes',
      because: "The battery would last beautifully, and there would be no light. With the clock off, five seconds never go by. That sleep is for things that wait for somebody: a remote control sleeps like that for months, until you press a button. Before you put a chip to sleep, ask what's going to wake it.",
    }),
    ending('Nobody has to row out there', "You found it by looking at what it cost, and then at what it was doing at the time."),
  ],
  early: early('It flashes just as it did, on a small part of the current'),
};
