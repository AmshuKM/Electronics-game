// The door lantern: its second order turns it on again, whatever the note beside it says.
import type { Machine } from '../game/game';
import { asFound, early, ending, mend, MS, OUTPUT, PICK, ran, stretches, tryOut, whatIf } from './shared';

const SHORT = 50 * MS, LONG = 3000 * MS, WATCHED = 12_500;

export const lantern: Machine = {
  id: 'lantern',
  name: 'door lantern',
  note: "It used to blink, to say somebody's home. Now it just stares.",
  program: `#include "pico/stdlib.h"

#define LANTERN 15

int main() {
  gpio_init(LANTERN);
  gpio_set_dir(LANTERN, GPIO_OUT);

  while (true) {
    gpio_put(LANTERN, 1);  // on
    sleep_ms(500);
    gpio_put(LANTERN, 1);  // off
    sleep_ms(500);
  }
}`,
  parts: [{ kind: 'lamp', name: 'Lantern', pins: [OUTPUT] }],
  seconds: 5,
  whatIf: ['blip'],
  trial(program) {
    const all = stretches(tryOut(program, WATCHED)), last = all.at(-1);
    if (!last) return 'dark';
    if (last.lasts > 9000 * MS) return all.length === 1 ? 'stays on' : 'stops';
    if (all.some(s => s.lasts > LONG)) return 'slow';
    const short = [0, 1].map(level => all.slice(0, -1).some(s => s.level === level && s.lasts < SHORT));
    return short[0] && short[1] ? 'quick' : short[0] ? 'blip' : short[1] ? 'flash' : 'works';
  },
  instead: trial => ({
    'stays on': 'Now the lantern comes on and stays on. It has to go dark as well.',
    dark: 'Now the lantern never comes on at all.',
    stops: 'Now it stops after a moment. It should keep going for as long as it has power.',
    slow: "Now it's very slow. It takes more than three seconds to change, so it doesn't look like a blink.",
    blip: 'Now it goes dark, but far too quickly for anyone to see.',
    flash: 'Now it does come on, but far too quickly for anyone to see.',
    quick: "Now it's changing far too quickly for anyone to see.",
  })[trial] ?? '',
  notice: g => [
    ...(asFound(g) && ran(g, 2000) ? ['watched'] : []),
    ...(asFound(g) && g.trail.includes(10) && g.trail.includes(12) ? ['found'] : []),
  ],
  steps: [
    {
      id: 'watch',
      title: 'It should blink',
      body: "Here's the lantern, and the chip that runs it. The sheet is the chip's **program**: a list of orders, carried out from top to bottom. Press Run and watch the lantern.",
      hints: ['Run is at the top of the program.', 'Press Run, then give it a couple of seconds.'],
      done: g => g.did.has('watched') || g.did.has('found'),
    },
    {
      id: 'step',
      title: 'It came on, and stayed on',
      body: 'The strip records **pin 15**, the leg of the chip that the lantern is wired to. It went up and never came down. To find out why, press One line a few times. It carries out the marked line, then stops.',
      hints: ['Each time you press it, a note here says what that line changed.', 'Keep pressing One line until lines 10 and 12 have both run.'],
      done: g => g.did.has('found'),
    },
    {
      id: 'blame',
      title: 'Which line is wrong?',
      body: 'Line 10 turned the lantern on. After that the chip did everything it was told, but pin 15 never moved again. Which line should have turned it off?',
      hints: ['The notes on the right say what each line is for.', "It's line 12."],
      choices: [
        { label: 'Line 10', reply: 'Line 10 turned the lantern on, which is just what its note says.' },
        { label: 'Line 11', reply: 'Line 11 waited for half a second. That gives you time to see the light.' },
        { label: 'Line 12', did: 'blamed' },
        { label: 'Line 13', reply: "Line 13 waited for half a second. That would give you time to see the dark, if there were any." },
      ],
      done: g => g.did.has('blamed'),
    },
    mend(
      'The note says off. The order says 1.',
      'Anything after `//` is a note for people, and the chip skips it. For a pin, **1 is on** and **0 is off**. Change line 12 on the sheet, then press Load to put the program onto the chip.',
      'Which number means off?',
      'On line 12, change the 1 to a 0, so it says gpio_put(LANTERN, 0); Then press Load.',
    ),
    {
      id: 'works',
      title: 'And it blinks',
      body: 'On, wait, off, wait, and round again for as long as it has power. Nearly every machine with a chip inside has a loop like this at its heart.',
      hints: ['Watch the marked line jump back to the top of the loop.', PICK],
      choices: [{ label: 'What if I take out a wait?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf({
      body: 'Say you delete the wait after the lantern goes off, so the loop starts again straight away. What will you see?',
      hint: 'How long would it be dark for?',
      right: 'It looks always on', wrong: ['It blinks faster', 'It looks always off'],
      how: 'Put `//` in front of the last `sleep_ms(500);` so the chip skips it. Press Load, watch the lantern, then look closely at the strip.',
      howHints: ["It's the last line inside the loop, just before its }.", 'Type // at the start of line 13, then press Load.'],
      seen: g => g.trial === 'blip' && ran(g, 1500),
      answer: 'It looks always on',
      because: "It does go dark, for about 0.04 ms here, and for even less on a real chip. No eye could catch that, but the strip did: look for the thin lines. A chip does exactly what you wrote, faster than you can see. So when a machine surprises you, measure it.",
    }),
    ending('The lantern blinks again'),
  ],
  early: early('The lantern blinks'),
};
