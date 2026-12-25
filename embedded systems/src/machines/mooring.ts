// The mooring light: a design brief. Nothing is broken, and the learner writes the program.
import { createChip } from '../chip/chip';
import { compile, type Program } from '../chip/compile';
import type { Game, Machine } from '../game/game';
import { BUTTON, MS, OUTPUT, PICK, stretches, tryOut } from './shared';

const GLANCE = 12_000, WATCHED = 45_000, TOO_SHORT = 50 * MS, STOPPED = 20_000 * MS;
const TAPS = 8, TAP = 120 * MS, SECOND = 1000 * MS, LATER = 12 * SECOND; // a tap is as quick as one on the mat

/** What the light does while nobody touches it. A pattern that comes round again has a period, in microseconds. */
interface Rhythm { is: string; flashes: number; period: number; gap: number; from: number }
function rhythmOf(program: Program): Rhythm {
  const glance = watch(program, GLANCE); // most rhythms show themselves soon enough
  return glance.period && glance.period * 3 < GLANCE * MS ? glance : watch(program, WATCHED);
}
function watch(program: Program, ms: number): Rhythm {
  const all = stretches(tryOut(program, ms)), last = all.at(-1), whole = all.slice(0, -1);
  const only = (is: string): Rhythm => ({ is, flashes: 0, period: 0, gap: 0, from: 0 });
  if (!last) return only('dark');
  if (last.lasts > STOPPED) return only(last.level ? 'stays on' : 'once');
  if (whole.some(s => s.lasts < TOO_SHORT)) return only('quick');
  const alike = (a: number, b: number) => Math.abs(a - b) <= 5 * MS + b * 0.05;
  for (let n = 2; n * 2 <= whole.length; n += 2) { // the shortest run of flashes and gaps that comes round again
    if (!whole.every((s, i) => i + n >= whole.length || alike(s.lasts, whole[i + n]!.lasts))) continue;
    const round = whole.slice(0, n), gaps = round.filter(s => !s.level).map(s => s.lasts);
    return { is: n === 2 ? 'plain' : 'own', flashes: n / 2, period: round.reduce((t, s) => t + s.lasts, 0), gap: Math.max(...gaps), from: all[0]!.from };
  }
  return only('restless');
}

/** Taps the button once, at this moment, watches for a while, and says what the light did about it. */
function tapAt(program: Program, at: number, watched: number, { period, gap }: Rhythm): 'dark' | 'lit' | 'late' | 'wakes' | 'missed' {
  const chip = createChip(program), due = at + SECOND;
  chip.run(at);
  chip.hold(BUTTON, true);
  chip.run(TAP);
  chip.hold(BUTTON, false);
  chip.run(due + Math.max(watched, period * 2) - chip.now);
  const all = stretches(chip), last = all.at(-1)!;
  if (!all.some(s => s.level && s.from + s.lasts > due)) return 'dark';
  if (last.lasts >= period) return last.level ? 'lit' : 'late';
  return all.some(s => !s.level && s.lasts > gap * 1.3) ? 'wakes' : 'missed'; // dark for longer than its pattern ever is
}

/** Taps it at eight different moments, and watches after the last for long enough to see it start again by itself. */
function buttonOf(program: Program, r: Rhythm): string {
  const each = Array.from({ length: TAPS }, (_, i) => tapAt(program, r.from + Math.round((r.period * (i + 0.5)) / TAPS), i === TAPS - 1 ? LATER : 2 * SECOND, r));
  const dark = each.filter(e => e === 'dark').length;
  if (dark === TAPS) return 'stops';
  return (['lit', 'late', 'wakes'] as const).find(kind => each.every(e => e === kind || e === 'dark')) ?? `hears ${dark}`;
}

const RHYTHM: Record<string, string> = {
  dark: 'The light never comes on.',
  'stays on': 'The light ends up staying on. It needs to go dark between flashes.',
  once: 'It plays through, then stops by itself. It should go round and round.',
  quick: 'Some of its flashes or gaps are too quick for anyone to see.',
  plain: 'It blinks evenly, just like the door lantern. Make some of the flashes or gaps longer than others.',
  restless: `In ${WATCHED / 1000} seconds, it never settled into a pattern that comes round again. A sailor needs to see the same thing twice.`,
};
/** What to say about the button so far, with a nudge and an exact answer. */
const PRESSED: Record<string, [says: string, nudge: string, exact: string]> = {
  'hears 0': [
    'A quick tap should send the light dark, and keep it dark. So far it carries on flashing.',
    "The doorbell's question tells you whether the button is down. And break; gets the chip out of a loop.",
    'As the last line inside the loop, write if (!gpio_get(BUTTON)) break; Then turn the light off on a line after the loop.',
  ],
  lit: [
    'A tap stops the pattern, but it can leave the light on.',
    'What was the light doing when the chip left the loop?',
    'After the loop, on the line below its }, write gpio_put(LIGHT, 0);',
  ],
  late: [
    'It goes dark for every tap, but not always within a second.',
    'It finishes its pattern before it goes dark. Could the waits end early?',
    'Press Give me a wait that listens. It ends as soon as the button has been pressed, so use it for every wait in your pattern.',
  ],
  wakes: [
    'A tap sends it dark, but then it starts again by itself. It has to remember that it was told to stop.',
    'Which variable could hold the news that somebody pressed?',
    'Above main, write bool stop = false; Set it to true when the button is down, and make the loop while (!stop).',
  ],
};
const some = (heard: string): [string, string, string] => [
  `Out of ${TAPS} quick taps, only ${heard} sent it dark. The chip can't hear the button while it's asleep, so a tap in the middle of a long wait is lost.`,
  'The slipway light missed taps while it slept, too. Short sleeps were the cure.',
  'Press Give me a wait that listens. Then change each sleep_ms in your pattern to pause_ms, and make the loop while (!stop).',
];

/** A trial's word is the rhythm, then the button, such as "own/hears 3". */
const parts = (trial: string) => { const [rhythm = '', button = ''] = (trial === 'works' ? 'own/stops' : trial).split('/'); return { rhythm, button }; };
const pressed = (trial: string) => { const { button } = parts(trial); return PRESSED[button] ?? some(button.replace('hears ', '')); };
const isBlank = (g: Game) => g.loaded === g.machine.program;

const LISTENING = `bool stop = false;

// a wait that listens for the button
void pause_ms(int ms) {
  while (ms > 0 && !stop) {
    if (!gpio_get(BUTTON)) stop = true;
    sleep_ms(10);
    ms -= 10;
  }
}`;

export const mooring: Machine = {
  id: 'mooring',
  name: 'mooring light',
  note: "Every light round here looks the same from the water. I'd love one that could only be ours. And a button to put it out when I turn in.",
  program: `#include "pico/stdlib.h"

#define BUTTON 14
#define LIGHT 15

int main() {
  gpio_init(LIGHT);
  gpio_set_dir(LIGHT, GPIO_OUT);
  gpio_init(BUTTON);
  gpio_pull_up(BUTTON);

  while (true) {
    // your pattern goes here

  }
}`,
  parts: [{ kind: 'button', name: 'Button', pins: [BUTTON] }, { kind: 'lamp', name: 'Light', pins: [OUTPUT] }],
  seconds: 8,
  whatIf: [],
  endsForGood: true,
  trial(program) {
    const r = rhythmOf(program);
    if (!r.period) return r.is;
    const button = buttonOf(program, r);
    return r.is === 'own' && button === 'stops' ? 'works' : `${r.is}/${button}`;
  },
  instead: trial => RHYTHM[parts(trial).rhythm] ?? pressed(trial)[0],
  brief: {
    step: trial => (parts(trial).rhythm === 'own' ? 'button' : 'pattern'),
    checks(trial) {
      const { rhythm, button } = parts(trial);
      return [
        { says: 'Goes round and round', done: rhythm === 'own' || rhythm === 'plain' },
        { says: 'Has a rhythm of its own', done: rhythm === 'own' },
        { says: 'Goes dark for any tap', done: button === 'stops' },
      ];
    },
  },
  remark(g) {
    const got = compile(g.loaded);
    if ('mistake' in got) return '';
    const { flashes, period } = rhythmOf(got.program);
    return `Your light's character: ${flashes} flashes every ${(period / 1e6).toFixed(1)} seconds.`;
  },
  notice: () => [],
  steps: [
    {
      id: 'pattern',
      title: g => (isBlank(g) ? 'A light of your own' : 'Not quite a character'),
      body: g => (isBlank(g)
        ? "Nothing's broken this time. This program is yours to write. Real lighthouses each flash in a rhythm of their own, called a **character**, so sailors can tell them apart. Give this light one: a few flashes that aren't all alike, going round and round. The list shows how your program is doing."
        : g.machine.instead(g.trial)),
      hints: [
        'Turn the light on, wait, turn it off, wait. Then do it again with different waits.',
        'Inside the loop, write gpio_put(LIGHT, 1); sleep_ms(200); gpio_put(LIGHT, 0); sleep_ms(200); Then write all four again, with bigger numbers in the waits.',
      ],
      done: () => false,
    },
    {
      id: 'button',
      title: g => (parts(g.trial).button === 'hears 0' ? 'Now give it a button' : 'It needs to listen'),
      body: g => (parts(g.trial).button === 'hears 0' ? `That's a character. ${pressed(g.trial)[0]}` : pressed(g.trial)[0]),
      hints: [g => pressed(g.trial)[1], g => pressed(g.trial)[2]],
      choices: [{ label: 'Give me a wait that listens', adds: LISTENING }],
      done: () => false,
    },
    {
      id: 'works',
      title: 'Nobody could mistake it',
      body: "It has a rhythm of its own, and one tap sends it dark, however quick. On a real chart, three flashes every ten seconds is written **Fl(3) 10s**. A sailor with a watch can read that and know which light they're looking at.",
      hints: ["If you'd like more, make a second press start it flashing again.", PICK],
      choices: [{ label: 'Back to the lighthouse', leave: true }, { label: 'Start from scratch', again: true }],
      done: () => false,
    },
  ],
};
