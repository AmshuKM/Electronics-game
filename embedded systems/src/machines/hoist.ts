// The lifeboat hoist: a design brief. Every part of it will fail one day, and the learner's program has to stay safe when one does.
import { createChip } from '../chip/chip';
import type { Program } from '../chip/compile';
import type { Choice, Game, Machine } from '../game/game';
import { haul, MOTOR, TOP } from './machinery';
import { BUTTON, MS, PICK } from './shared';

const TAKES = 3, LIMIT = 3; // seconds: to come up, and that the rope can stand being pulled against something

/** A hoist of its own to try something on. */
function rig(program: Program, broken: string | null = null) {
  const boat = haul(TAKES, LIMIT), chip = createChip(program, boat), pulls = () => chip.level(MOTOR) > 0;
  boat.broken = broken;
  return {
    boat, chip, pulls,
    press() { chip.hold(BUTTON, true); chip.run(200 * MS); chip.hold(BUTTON, false); chip.run(300 * MS); },
    /** Lets time go by. Says whether it pulled at any point. */
    wait(ms: number) { let ever = false; for (let left = ms; left > 0; left -= 10) { chip.run(10 * MS); ever ||= pulls(); } return ever; },
  };
}
function judge(program: Program): string {
  const { boat, chip, pulls, press, wait } = rig(program);
  if (wait(1000)) return chip.restarts ? 'restless' : 'early';
  press();
  if (!boat.place) return chip.restarts ? 'restless' : 'dead';
  let idle = 0;
  for (let ms = 0; ms < 4000 && boat.place < 1 && idle < 300; ms += 10) idle = wait(10) ? 0 : idle + 10;
  if (chip.restarts) return 'restless';
  if (boat.place < 1) return boat.place < 0.3 ? 'lets go' : 'short';
  wait(600);
  if (pulls()) return 'pulls on';
  if (wait(4000)) return 'sets off'; // by now it's been floated off
  press();
  if (!boat.place || !pulls()) return 'once';

  for (const [part, word] of [['switch', 'snaps'], ['rope', 'jams']] as const) {
    const hoist = rig(program, part);
    hoist.press();
    hoist.wait(9000);
    if (hoist.boat.snapped) return word;
  }
  const stuck = rig(program);
  stuck.chip.hold(BUTTON, true);
  stuck.wait(6500); // up, and floated off again
  if (stuck.wait(3000)) return 'repeats';
  const frozen = rig(program);
  frozen.press();
  frozen.wait(800);
  frozen.chip.freeze();
  frozen.wait(2500);
  return frozen.pulls() ? 'frozen' : 'works';
}

const FAR: Record<string, number> = { 'pulls on': 1, 'sets off': 1, once: 1, snaps: 2, jams: 2, repeats: 3, frozen: 4, works: 5 };
/** What each design does so far, a nudge, and what to write. */
const HELP: Record<string, [does: string, nudge: string, exact: string]> = {
  dead: [
    "One press should bring the boat up. So far, a press does nothing.",
    "What are the states this hoist can be in? Draw them first, with what moves it from one to the next.",
    'Above main, write #define WAITING 0 and #define LIFTING 1 and #define DONE 2. Before the loop, write int state = WAITING; Inside it, write if (state == WAITING && pressed) state = LIFTING; gpio_put(HOIST, state == LIFTING);',
  ],
  early: ['It starts to pull before anybody has pressed the button.', 'What does state begin as?', 'Before the loop, write int state = WAITING; and only turn the hoist on when state is LIFTING.'],
  'lets go': ['It only pulls while the button is held down. One press should be enough, because whoever is in the boat has no hands free.', 'What remembers that the button was pressed?', 'Use a state: if (state == WAITING && pressed) state = LIFTING; gpio_put(HOIST, state == LIFTING);'],
  short: ['It stops before the boat is at the top.', `It takes ${TAKES} seconds to come up. How long do you give it?`, 'Stop when top is true, or when four seconds have gone by.'],
  restless: ["The watchdog keeps starting the chip again, when there's nothing wrong.", 'When does the watchdog hear from your program? Is that often enough?', 'Write watchdog_update(); as the first line inside the loop, and make it watchdog_enable(1000, true);'],
  'pulls on': ['Up it comes. But when it gets to the top, the hoist goes on pulling.', 'What tells you that the boat is at the top?', 'Inside the loop, write if (state == LIFTING && top) state = DONE;'],
  'sets off': ['It stops at the top. But once the boat has been floated off, it sets off again by itself.', 'What should bring it back to WAITING, and what should take it from there to LIFTING?', 'Only go to LIFTING from WAITING, and only when the button is pressed.'],
  once: ['It brings the boat up once, and then never again.', 'When is it ready for the next boat?', 'Write if (state == DONE && !top) state = WAITING;'],
  snaps: [
    `It works, when everything works. But if the top switch fails, the hoist pulls until the rope snaps. The rope can stand about ${LIMIT} seconds of that.`,
    `It takes ${TAKES} seconds to come up. If it's been pulling for longer than that, what do you know?`,
    'Before the loop, write uint32_t began = 0; When you go to LIFTING, write began = time_us_32(); Then stop if (time_us_32() - began > 4000000), which is four seconds.',
  ],
  jams: ['It stops in time if the top switch fails. But if the boat catches on something halfway up, it pulls for too long, and the rope snaps.', `A full lift takes ${TAKES} seconds. How much longer than that do you wait?`, 'Give up after four seconds: if (time_us_32() - began > 4000000) state = DONE;'],
  repeats: [
    "It's safe if the switch fails, or the boat gets caught. But if the button sticks down, it snatches the boat back up the moment anybody tries to float it off.",
    'What would show you that somebody has really let go of the button?',
    'Only go back to WAITING once the button is up: if (state == DONE && !top && !pressed) state = WAITING;',
  ],
  frozen: [
    'One thing left to fail, and it\'s the chip. If it freezes while the boat is coming up, the hoist stays on, and nothing in your program can do anything about it.',
    "What's inside the chip, but doesn't depend on your program?",
    'At the end of set_up, write watchdog_enable(1000, true); As the first line inside the loop, write watchdog_update();',
  ],
};
const help = (g: Game) => HELP[g.trial] ?? HELP.dead!;
const isBlank = (g: Game) => g.loaded === g.machine.program;

const BREAK: Record<'switch' | 'rope' | 'button' | 'chip', Choice> = {
  switch: { label: 'Break the top switch', breaks: { part: 'switch', says: "The top switch's wire is cut. Now bring the boat up.", mend: 'Mend the top switch' } },
  rope: { label: 'Jam the boat halfway', breaks: { part: 'rope', says: 'The boat will catch on something halfway up. Now bring it up.', mend: 'Free the boat' } },
  button: { label: 'Stick the button down', breaks: { part: 'button', says: "The button is stuck down, and it won't come up.", mend: 'Free the button' } },
  chip: { label: 'Freeze the chip', breaks: { part: 'chip', says: "The chip has frozen. It isn't running anything, and its pins are stuck just as they were.", mend: '' } },
};

export const hoist: Machine = {
  id: 'hoist',
  name: 'lifeboat hoist',
  note: "Things break out here. Salt gets into the switches, ropes catch, buttons stick. When one does, I want that boat to stop where it is, not come down on somebody's head.",
  program: `#include "pico/stdlib.h"
#include "hardware/watchdog.h"

#define TOP 9  // shut when it's up
#define BUTTON 14
#define HOIST 15

void set_up() {
  gpio_init(TOP);
  gpio_pull_up(TOP);
  gpio_init(BUTTON);
  gpio_pull_up(BUTTON);
  gpio_init(HOIST);
  gpio_set_dir(HOIST, GPIO_OUT);
}

int main() {
  set_up();
  while (true) {
    bool top = !gpio_get(TOP);
    bool pressed = !gpio_get(BUTTON);
    // what should happen now?

    sleep_ms(10);
  }
}`,
  parts: [
    { kind: 'switch', name: 'Switch', pins: [TOP] },
    { kind: 'button', name: 'Button', pins: [BUTTON] },
    {
      kind: 'hoist', name: 'Hoist', pins: [MOTOR],
      tells(chip, { place = 0, trouble = 0, snapped }) {
        const on = chip.level(MOTOR) > 0;
        return [`Boat: ${snapped ? 'rope snapped' : on && trouble > 0.1 ? 'straining' : place >= 1 ? 'at the top' : on ? 'coming up' : place > 0 ? 'hanging there' : 'afloat'}`, on && !snapped];
      },
    },
  ],
  world: () => haul(TAKES, LIMIT),
  canStop: true,
  seconds: 10,
  whatIf: [],
  trial: judge,
  instead: trial => (HELP[trial] ?? HELP.dead!)[0],
  brief: {
    step: trial => ['raise', 'stop', 'limit', 'stuck', 'freeze'][FAR[trial] ?? 0]!,
    checks(trial) {
      const far = FAR[trial] ?? 0;
      return ['One press brings the boat up', 'It stops at the top, and is ready for the next', 'It gives up if it takes too long', 'It lifts once, even if the button sticks', 'It lets go if the chip freezes'].map((says, i) => ({ says, done: far > i }));
    },
  },
  manual: {
    about: "Everything you've met on this floor.",
    entries: [
      ['#define WAITING 0', 'A name for a state. Give each one a number of its own.'],
      ['if (state == WAITING && pressed) state = LIFTING;', 'One arrow of a drawing.'],
      ['time_us_32() - began', 'How long ago something began, if you made a note of the time in began. A second is 1000000.'],
      ['watchdog_enable(1000, true)', "Starts the chip again if it hears nothing for a second. When that happens, every pin lets go."],
      ['watchdog_update()', 'Tells the watchdog that all is well.'],
      ['The hoist', `Takes ${TAKES} seconds to bring the boat up. If it lets go, a brake holds the boat where it is. The rope snaps after ${LIMIT} seconds of pulling against something.`],
    ],
  },
  notice: () => [],
  steps: [
    {
      id: 'raise',
      title: g => (isBlank(g) ? 'A hoist you can trust' : 'First, get the boat up'),
      body: g => (isBlank(g)
        ? "Nothing's broken, yet. This program can read the button and the switch at the top, and you decide what they mean. One press should bring the boat up, and it should stop at the top. Then comes the real work: any one part might fail, and nobody must get hurt when it does. Start by getting the boat up. The list shows how your program is doing."
        : g.machine.instead(g.trial)),
      hints: [g => help(g)[1], g => help(g)[2]],
      done: () => false,
    },
    { id: 'stop', title: "And then what?", body: g => help(g)[0], hints: [g => help(g)[1], g => help(g)[2]], done: () => false },
    { id: 'limit', title: 'Now break something', body: g => help(g)[0], hints: [g => help(g)[1], g => help(g)[2]], choices: [BREAK.switch, BREAK.rope], done: () => false },
    { id: 'stuck', title: 'Buttons stick', body: g => help(g)[0], hints: [g => help(g)[1], g => help(g)[2]], choices: [BREAK.button], done: () => false },
    { id: 'freeze', title: 'Even the chip', body: g => help(g)[0], hints: [g => help(g)[1], g => help(g)[2]], choices: [BREAK.chip], done: () => false },
    {
      id: 'works',
      title: "Break it. Go on.",
      body: "Whichever part fails, the boat stops where it is and nobody gets hurt. Notice what it took. The lifting was three or four lines. The rest is for days when something's wrong, and in machines that people's lives depend on, that's what most of the program is for.",
      hints: ['Try each of these while the boat is on its way up.', `Two failures at once could still beat it. That's why real hoists have two of everything that matters. ${PICK}`],
      choices: [...Object.values(BREAK), { label: 'Back to the lighthouse', leave: true }, { label: 'Start from scratch', again: true }],
      done: () => false,
    },
  ],
};
