// The slipway light: it never writes down what the button was doing, so one press looks like many.
import type { Machine } from '../game/game';
import { asFound, BUTTON, early, ending, mend, MS, OUTPUT, PICK, tryOut, whatIf } from './shared';

/** Button up, then down, in milliseconds. The shortest is as quick as a tap on the mat. */
const PLAN = [300, 120, 400, 300, 400, 900, 400, 120, 400];

const program = `#include "pico/stdlib.h"

#define BUTTON 14
#define LIGHT 15

int main() {
  gpio_init(LIGHT);
  gpio_set_dir(LIGHT, GPIO_OUT);
  gpio_init(BUTTON);
  gpio_pull_up(BUTTON);

  bool on = false;   // is it lit?
  bool was = false;  // was it pressed?

  while (true) {
    bool pressed = !gpio_get(BUTTON);
    if (pressed && !was) {
      on = !on;
      gpio_put(LIGHT, on);
    }
    sleep_ms(10);
  }
}`;

export const slipway: Machine = {
  id: 'slipway',
  name: 'slipway light',
  note: 'Once for on, again for off, it says on the wall. It\'s more like tossing a coin.',
  program,
  parts: [{ kind: 'button', name: 'Button', pins: [BUTTON] }, { kind: 'lamp', name: 'Light', pins: [OUTPUT] }],
  seconds: 5,
  whatIf: ['misses', 'dead'],
  trial(program) {
    const edges = tryOut(program, ...PLAN).edges.filter(e => e.pin === OUTPUT);
    const times: { down: number; up: number; next: number }[] = [];
    let t = 0;
    for (let i = 0; i < PLAN.length - 1; i += 2) {
      const down = t + PLAN[i]!, up = down + PLAN[i + 1]!;
      times.push({ down, up, next: up + PLAN[i + 2]! });
      t = up;
    }
    const each = times.map(({ down, next }) => edges.filter(e => e.at >= down * MS && e.at < next * MS)), counts = each.map(e => e.length);
    if (edges.some(e => e.at > 50 * MS && e.at < times[0]!.down * MS)) return 'uneven'; // changing with nobody there
    if (counts.every(n => n === 1)) return 'works';
    if (counts.every(n => n === 0)) return 'dead';
    if (counts.every(n => n <= 1)) return 'misses';
    if (each.every((e, i) => e.length === 2 && e[1]!.at >= times[i]!.up * MS)) return 'follows';
    return 'lottery';
  },
  instead: trial => ({
    lottery: 'Now one press can change the light more than once, so nobody can tell which way it will land.',
    dead: "Now the light doesn't change, however the button is pressed.",
    misses: "Now some presses change the light, and others don't.",
    follows: "Now the light changes when the button goes down, then changes back when it's let go. It should stay changed until the next press.",
    uneven: "Now the light changes when nobody's touching the button.",
  })[trial] ?? '',
  notice: g => {
    if (!asFound(g)) return [];
    const round = g.held && g.trail.filter(line => line === 18).length >= 2;
    return [...(g.running && g.presses >= 3 && !g.held ? ['pressed'] : []), ...(round ? ['found'] : [])];
  },
  steps: [
    {
      id: 'press',
      title: 'Once for on, again for off',
      body: "That's the idea, anyway. Press Run, then press the button a few times, some quick and some slow. Can you tell which way the light will land?",
      hints: ['The button on the mat has a label that says Button.', 'With the program running, press the button three times.'],
      done: g => g.did.has('pressed') || g.did.has('found'),
    },
    {
      id: 'step',
      title: 'One press, lots of changes',
      body: "Look at the strip. Pin 14 dips once for each press, but pin 15 jumps about for as long as you hold it. The chip goes round its loop nearly 100 times a second, so it meets the same press again and again. Press Pause, hold the button down, and go round the loop twice, one line at a time. Watch the boxes under the program: they're the chip's **memory**.",
      hints: ['While the chip is paused, the button stays down until you press it again.', 'With the button down, press One line until line 18 has run twice.'],
      done: g => g.did.has('found'),
    },
    {
      id: 'blame',
      title: 'Which box never changed?',
      body: "Line 17 wants two things: the button is down now, **and** it wasn't down last time round. That should catch only the start of a press. But one of the three boxes stayed the same all the way through.",
      hints: ['Go round the loop once more, and watch each box.', "It's the one called was."],
      choices: [
        { label: 'on', reply: 'on changed each time round, and the light changed with it.' },
        { label: 'was', did: 'blamed' },
        { label: 'pressed', reply: "pressed is true because you're holding the button down. That one is right." },
      ],
      done: g => g.did.has('blamed'),
    },
    mend(
      'It never wrote it down',
      '`was` should hold what the button was doing last time round, but no line ever changes it. Add a line that puts `pressed` into `was`, after line 17 has finished with it. Then press Load.',
      "It goes near the end of the loop, so it's ready for the next time round.",
      'Make a new line just above sleep_ms(10); and write was = pressed; Then press Load.',
    ),
    {
      id: 'works',
      title: 'Once for on, once for off',
      body: 'Try the button. Now the light changes when the button **goes** down, not for as long as it **is** down. The moment something changes is called an **edge**, and most machines with a button need to catch one.',
      hints: ['Hold the button for as long as you like, and watch the strip.', PICK],
      choices: [{ label: 'What if the chip sleeps for longer?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf({
      body: 'Each time round, the chip sleeps for 10 ms. Say you make that a whole second, then give the button a quick tap. What will happen?',
      hint: 'What does a chip notice while it sleeps?',
      right: 'It often misses the tap', wrong: ['It works, but a bit late', 'It works just as before'],
      how: 'Change `sleep_ms(10)` to `sleep_ms(1000)` and press Load. Then tap the button quickly, five or six times.',
      howHints: ["It's the last line inside the loop.", 'Change the 10 to 1000, press Load, then tap the Button label at least four times.'],
      seen: g => (g.trial === 'misses' || g.trial === 'dead') && g.presses >= 4 && !g.held,
      answer: 'It often misses the tap',
      because: "A sleeping chip sees nothing. Unless the button happens to be down when it wakes, the tap might as well not have happened. Short sleeps are one cure. The clock room upstairs will have a better one: a way for a pin to tap the chip on the shoulder.",
    }),
    ending('The slipway light works again'),
  ],
  early: early('The light does as it\'s told'),
  back: {
    after: 'clock',
    note: "The relief keeper's been, and wanted to help. Now the light's on for as long as I lean on the button, and not a moment longer.",
    program: program.replace('pressed && !was', 'pressed != was').replace('    sleep_ms(10);', '    was = pressed;\n    sleep_ms(10);'),
    hints: [
      'When should the light change: when the button goes down, when it comes back up, or both?',
      "It only asks whether something changed, and not which way. Make line 17 say: if (pressed && !was) { Then press Load.",
    ],
    was: "`pressed != was` is true whenever the two are different. That's so when the button goes down, and just as much when it comes back up. So the light changed twice for each press, and ended up where it began. Down and up are two different **edges**, and it matters which one you ask for. The visitor counter has to tell them apart as well.",
  },
};
