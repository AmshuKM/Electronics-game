// The boat winch: a state machine with a state that nothing ever leaves.
import { createChip } from '../chip/chip';
import type { Program } from '../chip/compile';
import type { Machine } from '../game/game';
import { haul, MOTOR, TOP } from './machinery';
import { asFound, BUTTON, early, ending, mend, MS, PICK, whatIf } from './shared';

const TAKES = 4; // seconds, for the boat on the mat

const program = `#include "pico/stdlib.h"

#define SWITCH 9  // shut when it's home
#define BUTTON 14
#define WINCH 15

// what the winch is doing
#define WAITING 0
#define HAULING 1
#define HOME 2

void set_up() {
  gpio_init(SWITCH);
  gpio_pull_up(SWITCH);
  gpio_init(BUTTON);
  gpio_pull_up(BUTTON);
  gpio_init(WINCH);
  gpio_set_dir(WINCH, GPIO_OUT);
}

int main() {
  set_up();
  int state = WAITING;
  while (true) {
    bool pressed = !gpio_get(BUTTON);
    bool home = !gpio_get(SWITCH);

    if (state == WAITING) {
      if (pressed) state = HAULING;
    } else if (state == HAULING) {
      // pull until it's home
    } else if (state == HOME) {
      if (!home) state = WAITING;
    }

    gpio_put(WINCH, state == HAULING);
    sleep_ms(10);
  }
}`;

/** One boat, brought home and floated off again. A heavy one takes longer. */
function bring(program: Program, takes: number): string {
  const boat = haul(takes), chip = createChip(program, boat), pulls = () => chip.level(MOTOR) > 0;
  const press = (ms: number) => { chip.hold(BUTTON, true); chip.run(ms * MS); chip.hold(BUTTON, false); };
  /** Whether it pulls at any time in the next little while. */
  const everPulls = (ms: number) => { let ever = false; for (let left = ms; left > 0; left -= 2) { chip.run(2 * MS); ever ||= pulls(); } return ever; };
  if (everPulls(800)) return 'early';
  press(200);
  chip.run(300 * MS);
  if (!boat.place) return 'dead';
  chip.run((takes * 1000 - 400) * MS); // half a second into the haul already
  if (boat.place < 1 && !pulls()) return boat.place < 0.3 ? 'lets go' : 'short';
  chip.run(700 * MS);
  if (boat.place < 1) return 'short';
  if (pulls()) return 'pulls on';
  chip.hold(BUTTON, true);
  const tugs = everPulls(300);
  chip.hold(BUTTON, false);
  if (tugs || everPulls(200)) return 'tugs';
  if (everPulls(3500) || boat.place > 0) return 'again'; // by now it's been floated off
  press(200);
  chip.run(300 * MS);
  return boat.place > 0 && pulls() ? 'works' : 'once';
}

export const winch: Machine = {
  id: 'winch',
  name: 'boat winch',
  note: "It brings the boat home, I'll give it that. Then it goes on pulling. You can hear the rope from the kitchen.",
  program,
  parts: [
    { kind: 'switch', name: 'Switch', pins: [TOP] },
    { kind: 'button', name: 'Button', pins: [BUTTON] },
    {
      kind: 'winch', name: 'Winch', pins: [MOTOR],
      tells(chip, { place = 0, trouble = 0 }) {
        const on = chip.level(MOTOR) > 0;
        return [place >= 1 ? (on && trouble > 0.1 ? 'Boat: still pulling' : 'Boat: home') : on ? 'Boat: coming up' : place > 0 ? 'Boat: on the slope' : 'Boat: afloat', on];
      },
    },
  ],
  world: () => haul(TAKES),
  canStop: true,
  seconds: 10,
  whatIf: [],
  plan: { variable: 'state', states: ['waiting', 'hauling', 'home'], arrows: [[0, 1, 'the button is pressed'], [1, 2, 'the boat is home'], [2, 0, 'the boat has gone']] },
  trial(got) {
    const light = bring(got, 3);
    return light === 'works' ? bring(got, 5) : light;
  },
  instead: trial => ({
    early: "Now it starts to pull before anybody has pressed the button.",
    dead: "Now pressing the button does nothing.",
    'lets go': 'Now it only pulls while the button is held down. One press should be enough.',
    short: "Now it stops before the boat is home. Boats aren't all the same weight, and a heavy one takes longer.",
    'pulls on': "It still goes on pulling once the boat is home.",
    tugs: "Nearly. It stops when the boat is home. But press the button again while the boat's still there, and it gives the rope another tug.",
    again: 'Now it sets off again by itself, once the boat has been floated off.',
    once: "Now it brings one boat home, and after that it won't do another.",
  })[trial] ?? '',
  notice: g => (asFound(g) && g.world.place === 1 && (g.world.trouble ?? 0) > 0 ? [...(g.world.trouble === 1 ? ['watched'] : []), ...(g.trail.length >= 6 ? ['found'] : [])] : []),
  manual: {
    about: 'A state machine: a program that is always in one of a few states, and only ever leaves one for a reason.',
    entries: [
      ['state', 'What the winch is doing now. #define gives each number a name.'],
      ['if (home) state = HOME;', 'One arrow of the drawing, written in C. It goes inside the state that the arrow leaves.'],
      ['The top switch', "Joins its pin to ground when the boat pushes on it, so it reads 0 when the boat's home. home is worked out from that."],
    ],
  },
  steps: [
    {
      id: 'watch',
      title: 'It pulls, and it goes on pulling',
      body: "One press should bring the boat up the slope, and the winch should stop when the boat reaches the switch at the top. Press Run, press the button, and watch what happens when the boat gets there.",
      hints: ["The boat's label says what it's doing. So does the strip.", 'Press Run, then press the Button label once. Give it about six seconds.'],
      done: g => g.did.has('watched') || g.did.has('found'),
    },
    {
      id: 'find',
      title: 'What is it waiting for?',
      body: "Whoever built this drew it before they wrote it. **The plan** is under the program, with the state it's in lit up. Find where the program and the plan part company.",
      hints: ["With the boat at the top, go one line at a time, once round the loop. Which of the three states is it in, and what does that state do?", 'Run it until the boat is home and still being pulled. Press Pause, then press One line six times or more.'],
      done: g => g.did.has('found'),
    },
    mend(
      'A state with no way out',
      "The program is always in one of three **states**, and the plan has an arrow out of each. In the program, waiting has its way out, and so does home. But nothing in `HAULING` ever changes `state`. It even reads the switch, every time round, and does nothing with what it finds.",
      'Which arrow of the plan leaves hauling, and what makes it happen?',
      "In place of line 31, the one that says pull until it's home, write if (home) state = HOME; Then press Load.",
      {
        tugs: ['Which state does it go to when the boat gets home? What does a press do in that state?', "When it's home, the state should be HOME, not WAITING. HOME takes no notice of the button until the boat has gone."],
        once: ['What brings it back to waiting?', 'When the switch opens again, the boat has gone. In HOME, write if (!home) state = WAITING;'],
        'pulls on': ['What does the state change to, and when?', "Inside HAULING, write if (home) state = HOME;"],
        short: ["Time can't tell you where the boat is. What can?", 'Inside HAULING, write if (home) state = HOME; and take out any sleeps you added.'],
      },
    ),
    {
      id: 'works',
      title: 'Home, and quiet',
      body: "Lifts, washing machines and traffic lights all work like this. Drawing it first shows you every state, every way out, and any that are missing. And notice that the motor is worked out in one place, from the state. It can't be on for any other reason.",
      hints: ["Try pressing the button at every moment you can think of.", PICK],
      choices: [{ label: "What if the switch's wire breaks?", did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf({
      body: "Salt water eats wires. Say the wire to the top switch breaks, so that its pin is joined to nothing. What will the winch do with the next boat?",
      hint: 'What does a pin that is pulled up read, when nothing is joined to it? What does the program think that means?',
      right: 'Never stop pulling', wrong: ['Refuse to start', 'Stop halfway'],
      how: 'Cut the wire, press Run, then bring a boat home.',
      howHints: ['The button on this card cuts it.', 'Press Cut the wire. Then press Run, and the Button label, and wait about five seconds.'],
      choices: [{ label: 'Cut the wire', breaks: { part: 'switch', says: "The top switch's wire is cut. The winch doesn't know.", mend: 'Join it up again' } }],
      seen: g => g.broken === 'switch' && g.world.place === 1 && (g.world.trouble ?? 0) > 0.5,
      answer: 'It never stops pulling',
      because: "The pin is pulled up, so a cut wire reads 1. That's just what it reads when the boat isn't home, and the chip can't tell the two apart. So real winches turn it round: their switch is **shut** all the time, and the boat **opens** it. Then a cut wire looks the same as \"stop\". When something breaks, that's what you want it to look like. It's called **failing safe**.",
    }),
    ending('The winch knows when to stop'),
  ],
  early: early('The boat comes home, and the winch stops'),
  back: {
    after: 'buoys',
    note: "One state fewer, the relief keeper said, and who'd miss it? Lean on the button when the boat's already up, and the rope jumps like a fish.",
    program: program.replace('#define HOME 2\n', '').replace("      // pull until it's home\n    } else if (state == HOME) {\n      if (!home) state = WAITING;\n", '      if (home) state = WAITING;\n'),
    hints: [
      "The plan has one state more than the program. What does a press do when the boat is out? And when it's already home?",
      "Ask the switch as well. Make line 28 say: if (pressed && !home) state = HAULING; Or put HOME back, just as the plan draws it. Then press Load.",
    ],
    was: "With only two states, `WAITING` had to mean two things: the boat is out, and the boat is here. A press should do something in one of them and nothing in the other, so the program has to be able to tell them apart. It can have a state for each, or ask the switch. Before you throw a state away, make sure that it isn't the only thing that remembers something. The watch desk has a lot more going on at once.",
  },
};
