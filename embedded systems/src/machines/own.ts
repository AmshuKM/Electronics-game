// The last machine: nobody but the learner knows what it's for. All that's asked of it is what's asked of any machine.
import { createChip } from '../chip/chip';
import type { Program } from '../chip/compile';
import type { World } from '../chip/world';
import type { Game, Machine } from '../game/game';
import { lampRoom, SUN } from './gallery';
import { BUTTON, MS, OUTPUT, PICK, TOO_MANY } from './shared';

const BELL = 13, LAMP = OUTPUT;
/** The light outside, which can be held at day or night. */
const sky = (always?: number): World => { const world = lampRoom(0.3); return { get dark() { return always ?? world.dark; }, millivolts: pin => (pin === SUN ? 2600 - 2300 * (always ?? world.dark) : 0), move: (pins, now) => world.move!(pins, now) }; };

function judge(program: Program): string {
  let failed = '';
  /** What the lamp and the bell did, a fiftieth of a second at a time, with the button held between these moments. */
  const run = (seconds: number, always: number | undefined, held: [from: number, to: number][]) => {
    const chip = createChip(program, sky(always)), did: string[] = [];
    for (let ms = 0; ms < seconds * 1000 && chip.edges.length < TOO_MANY && !chip.stopped; ms += 20) {
      chip.hold(BUTTON, held.some(([from, to]) => ms >= from && ms < to));
      chip.run(20 * MS);
      did.push(`${chip.level(BELL).toFixed(1)}${chip.level(LAMP).toFixed(1)}`);
    }
    if (chip.stopped) failed ||= chip.stopped.crashed ? 'falls over' : 'ends';
    return did;
  };
  /** So many taps, one after another, as somebody knocks on a door. */
  const knock = (from: number, times: number) => Array.from({ length: times }, (_, i): [number, number] => [from + i * 260, from + i * 260 + 120]);
  const PRESSES = [...knock(800, 1), [2000, 4500] as [number, number], ...knock(6000, 2), ...knock(8200, 3), ...knock(10_800, 4)], all: string[][] = [];
  /** Whether it ever does something else when it's pressed, or in another light: by day, by night, and as the one turns into the other. */
  const answers = [0, 1, undefined].some(light => [[], PRESSES].some(held => { const did = run(13, light, held); all.push(did); return did.join() !== all[0]!.join(); }));
  if (!answers) return failed || (all.every(did => did.every(is => is === did[0])) ? 'idle' : 'ignores');
  run(25, undefined, [...PRESSES, ...knock(14_000, 3), [18_000, 22_000]]);
  return failed || 'works';
}

/** What it does so far, a nudge, and something to try. */
const HELP: Record<string, [does: string, nudge: string, exact: string]> = {
  idle: [
    "It doesn't do anything yet, whatever happens around it. That's all right. Start with the first small thing it could do.",
    'Think of somebody who lives here. What do they forget? What do they get up for in the night? What would they like to know without looking?',
    'Start small. In the loop, write if (is_pressed()) gpio_put(LAMP, 1); Then ask what should turn it off again.',
  ],
  ignores: [
    "It does something, but always the same thing. It doesn't matter if somebody presses the button, or if it gets dark. A machine is more use when it answers to something.",
    'What should make a difference to it?',
    'is_pressed() says whether the button is down. how_light() is about 3000 by day, and below 1000 at night.',
  ],
  ends: ['It does its job once, and then the program ends. Nobody is there to start it again.', 'What should it do when it has finished?', 'Put everything that should go on happening inside while (true) { }.'],
  'falls over': ["It's a good start, but sooner or later it crashes.", 'Press Run, and use it the way somebody would who has never seen it before. The message says which line it was.', "Look for a list that's too short, a number that's divided by nothing, or a function that calls itself."],
};
const FAR: Record<string, number> = { idle: 0, ignores: 1, ends: 2, 'falls over': 2, works: 3 };
const help = (g: Game) => HELP[g.trial] ?? HELP.idle!;
const isBlank = (g: Game) => g.loaded === g.machine.program;

export const own: Machine = {
  id: 'own',
  name: 'new machine',
  note: "Everything the lighthouse ever had is working again. But I keep thinking there was something it never had. I don't know what. You might.",
  program: `#include "pico/stdlib.h"
#include "hardware/adc.h"

#define BELL 13
#define BUTTON 14
#define LAMP 15
#define LIGHT 26

void set_up() {
  gpio_init(BELL);
  gpio_set_dir(BELL, GPIO_OUT);
  gpio_init(LAMP);
  gpio_set_dir(LAMP, GPIO_OUT);
  gpio_init(BUTTON);
  gpio_pull_up(BUTTON);
  adc_init();
  adc_gpio_init(LIGHT);
  adc_select_input(0);
}

// whether the button is down
bool is_pressed() {
  return !gpio_get(BUTTON);
}

// about 3000 by day, and 400 at night
int how_light() {
  return adc_read();
}

int main() {
  set_up();
  while (true) {
    // what should it do?

    sleep_ms(10);
  }
}`,
  parts: [
    { kind: 'daylight', name: 'Light sensor', pins: [SUN], tells: (_, { dark = 0 }) => [dark > 0.95 ? 'Night' : dark < 0.05 ? 'Day' : 'Twilight', dark < 0.5] },
    { kind: 'bell', name: 'Bell', pins: [BELL] },
    { kind: 'button', name: 'Button', pins: [BUTTON] },
    { kind: 'lamp', name: 'Lamp', pins: [LAMP] },
  ],
  world: () => sky(),
  canStop: true,
  seconds: 10,
  whatIf: [],
  trial: judge,
  instead: trial => (HELP[trial] ?? HELP.idle!)[0],
  brief: {
    step: trial => ['idea', 'answer', 'last'][FAR[trial] ?? 0]!,
    checks(trial) {
      const far = FAR[trial] ?? 0;
      return ['It does something', 'It answers the button, or the light', 'It never stops, and never falls over'].map((says, i) => ({ says, done: far > i }));
    },
  },
  manual: {
    about: "What's on this bench. Everything you've learned on the way up works here too: counting, timing, tasks, tests and sleep.",
    entries: [
      ['is_pressed()', 'Whether somebody is holding the button.'],
      ['how_light()', 'How light it is. A day takes 20 seconds here.'],
      ['gpio_put(LAMP, 1)', 'Lights the lamp. The bell works the same way.'],
      ['A light left on', 'A lamp that comes on at dusk, unless somebody has said good night to it.'],
      ['A knock', 'A bell that only rings for the right number of taps, and tells you when they were wrong.'],
      ['A reminder', "A lamp that starts to blink when a job hasn't been done today, and stops when somebody says that it has."],
    ],
  },
  notice: () => [],
  steps: [
    {
      id: 'idea',
      title: g => (isBlank(g) ? 'Something it never had' : 'One small thing'),
      body: g => (isBlank(g)
        ? "There's nothing to mend here, and no right answer. There's a button, a light sensor, a lamp and a bell. What could they be, together, that would make somebody's day better? Think of one person, and one moment. Then write it. The list only asks what you'd ask of any machine. If you're stuck, there are three ideas in the manual, but yours will be better."
        : help(g)[0]),
      hints: [g => help(g)[1], g => help(g)[2]],
      done: () => false,
    },
    { id: 'answer', title: 'It ought to notice', body: g => help(g)[0], hints: [g => help(g)[1], g => help(g)[2]], done: () => false },
    { id: 'last', title: 'And then?', body: g => help(g)[0], hints: [g => help(g)[1], g => help(g)[2]], done: () => false },
    {
      id: 'works',
      title: 'Nobody has ever made this before',
      body: "Whether it's any good isn't for a list to say. Show it to the person you made it for, and watch what they do with it. They'll press it when they shouldn't, and that's how you'll find out what it's really for. And it doesn't have to stay in here. It can run on a real board, and one of those costs about as much as a sandwich. The next page says how, and what else your program needs.",
      hints: ['Try it for a whole day and night. A day takes 20 seconds.', PICK],
      choices: [{ label: 'Build it for real', builds: true }, { label: 'Back to the lighthouse', leave: true }, { label: 'Start from scratch', again: true }],
      done: () => false,
    },
  ],
};
