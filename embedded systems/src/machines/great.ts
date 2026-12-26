// The great lamp: four people made a part each, and every part keeps its promises. Two of them share a counter, and two share an ADC, and nobody has said so.
import { createChip } from '../chip/chip';
import type { Program } from '../chip/compile';
import type { Choice, Game, Machine } from '../game/game';
import { DAY, LIGHT, lampRoom, SUN, TURNS, WARM } from './gallery';
import { MS, PICK, TOO_MANY } from './shared';

const parts = `#include "pico/stdlib.h"
#include "hardware/adc.h"
#include "hardware/pwm.h"

// ---- the daylight, by Ines ----
#define SUN 26

void sun_set_up() {
  adc_gpio_init(SUN);
  adc_select_input(0);
}

bool is_dark() {
  return adc_read() < 1200;
}

// ---- the heat, by Kofi ----
#define HEAT 27

void heat_set_up() {
  adc_gpio_init(HEAT);
  adc_select_input(1);
}

bool is_hot() {
  return adc_read() > 1600;
}

// ---- the lamp, by Mab ----
#define LAMP 15

void lamp_set_up() {
  gpio_set_function(
    LAMP, GPIO_FUNC_PWM);
  uint slice =
    pwm_gpio_to_slice_num(LAMP);
  pwm_set_wrap(slice, 99);
  pwm_set_enabled(slice, true);
}

// how bright, out of 100
void lamp_shine(int level) {
  pwm_set_gpio_level(LAMP, level);
}

// ---- the motor, by Olu ----
#define MOTOR 14

void motor_set_up() {
  gpio_set_function(
    MOTOR, GPIO_FUNC_PWM);
  uint slice =
    pwm_gpio_to_slice_num(MOTOR);
  pwm_set_wrap(slice, 999);
  pwm_set_enabled(slice, true);
}

// how hard it pulls, out of 1000
void motor_pull(int level) {
  pwm_set_gpio_level(MOTOR, level);
}
`;
const program = `${parts}
int main() {
  adc_init();
  sun_set_up();
  heat_set_up();
  lamp_set_up();
  motor_set_up();
  while (true) {
    bool dark = is_dark();
    bool hot = is_hot();
    lamp_shine(dark && !hot ? 100 : 0);
    motor_pull(dark ? 300 : 0);
    sleep_ms(50);
  }
}`;
/** One part with nobody else there. */
export const ALONE = {
  lamp: `${parts}\n// only the lamp\nint main() {\n  lamp_set_up();\n  lamp_shine(100);\n  while (true) { }\n}`,
  motor: `${parts}\n// only the motor\nint main() {\n  motor_set_up();\n  motor_pull(300);\n  while (true) { }\n}`,
  sun: `${parts}\n// the daylight, and a lamp to show it\nint main() {\n  adc_init();\n  sun_set_up();\n  lamp_set_up();\n  while (true) {\n    lamp_shine(is_dark() ? 100 : 0);\n    sleep_ms(50);\n  }\n}`,
};
const BACK = ' Press Load to put the whole program back.';
const SAYS: Record<string, string> = {
  [ALONE.lamp]: "By itself, the lamp is as bright as Mab said it would be. So there's nothing wrong with that part. What's different when the others are there?" + BACK,
  [ALONE.motor]: "By itself, the motor turns the lens once in eight seconds, just as Olu said. So there's nothing wrong with that part, either." + BACK,
  [ALONE.sun]: "By itself, the daylight sensor knows night from day, just as Ines said. So there's nothing wrong with that part. Which other part uses the same thing?" + BACK,
};

type Four = [lamp: 'bright' | 'dim' | 'blinks' | 'off', day: 'out' | 'lit', lens: 'turns' | 'races' | 'slow', heat: 'safe' | 'bakes'];
function judge(program: Program): string {
  /** Runs it for a while, and says how bright the lamp was and how hard the motor pulled, by night and by day. */
  const run = (seconds: number, broken: string | null) => {
    const world = lampRoom(), chip = createChip(program, world), night: number[] = [], day: number[] = [], pull: number[] = [];
    let settled = 0, hottest = 0;
    world.broken = broken;
    for (let ms = 0; ms < seconds * 1000 && chip.edges.length < TOO_MANY; ms += 25) {
      chip.run(25 * MS);
      const is = world.dark > 0.95 ? 1 : world.dark < 0.05 ? -1 : 0;
      settled = is && Math.sign(settled) === is ? settled + is : is;
      hottest = Math.max(hottest, world.degrees);
      if (Math.abs(settled) < 20) continue; // half a second to notice
      (is > 0 ? night : day).push(chip.level(LIGHT));
      if (is > 0) pull.push(chip.level(TURNS));
    }
    return { chip, night, day, pull, hottest };
  };
  const mean = (all: number[]) => all.reduce((a, b) => a + b, 0) / all.length, { chip, night, day, pull } = run(DAY * 1.8, null), shines = mean(night), pulls = mean(pull);
  if (chip.stopped) return chip.stopped.crashed ? 'crashes' : 'ends';
  const four: Four = [
    shines > 0.9 ? 'bright' : Math.max(...night) > 0.9 ? 'blinks' : shines > 0.02 ? 'dim' : 'off', Math.max(...day) < 0.02 ? 'out' : 'lit',
    pulls > 0.36 ? 'races' : pulls < 0.24 ? 'slow' : 'turns', run(DAY * 0.5, 'vent').hottest < 100 ? 'safe' : 'bakes',
  ];
  return four.join() === 'bright,out,turns,safe' ? 'works' : four.join(' ');
}

/** What's wrong first, a nudge, and what to write. */
const HELP: Record<string, [does: string, nudge: string, exact: string]> = {
  crashes: ['The chip crashes.', 'The message says which line it was.', 'Press One line until you get there, and see what the numbers are.'],
  ends: ['The program comes to its end, and everything stays as it was.', 'main has to go round for ever.', 'Put while (true) { } round everything that has to go on happening.'],
  dim: [
    "The lamp is lit, but it's so faint that no ship would see it. By itself, it's as bright as it should be.",
    "Which other part changes something that the lamp depends on? The manual says what the pins share.",
    'The lamp and the motor share one counter, so they have to agree on how far it counts. In lamp_set_up, write pwm_set_wrap(slice, 999); and in lamp_shine, write pwm_set_gpio_level(LAMP, level * 10);',
  ],
  off: ['The lamp never lights.', 'Is it dark? Is it hot? Look at what those two say.', 'Before each adc_read(), choose the input: adc_select_input(0); in is_dark, and adc_select_input(1); in is_hot.'],
  races: [
    'The lamp is bright now. But the lens races round, far too fast for anybody to count its flashes.',
    'Whoever sets the counter up last gets their way. Can both of them?',
    'Both have to count to the same number. In both, write pwm_set_wrap(slice, 999); and in lamp_shine, write pwm_set_gpio_level(LAMP, level * 10);',
  ],
  slow: ['The lens hardly turns at night.', 'How hard does the motor pull, out of how much?', 'motor_pull(300) is meant to be out of 1000, so the counter has to go up to 999.'],
  blinks: [
    "It's bright now, and the lens turns. But all night long, the lamp goes out when it gets warm, and comes back when it has cooled. It isn't nearly hot enough for that.",
    'What is is_dark really measuring? The manual says how the two sensors are read.',
    'There is one ADC, and it listens to one pin at a time. In is_dark, before it reads, write adc_select_input(0); In is_hot, write adc_select_input(1);',
  ],
  lit: [
    'The lamp burns by day as well as by night.',
    'What is is_dark really measuring? The manual says how the two sensors are read.',
    'There is one ADC, and it listens to one pin at a time. In is_dark, before it reads, write adc_select_input(0); In is_hot, write adc_select_input(1);',
  ],
  bakes: ["When the lamp gets much too hot, it goes on burning.", 'What is is_hot really measuring?', 'In is_hot, before it reads, write adc_select_input(1);'],
};
/** A cure for each of the two things they share. */
export const AGREED: [string, string][] = [
  ['  pwm_set_wrap(slice, 99);', '  pwm_set_wrap(slice, 999);'], ['(LAMP, level);', '(LAMP, level * 10);'],
  ['  return adc_read() < 1200;', '  adc_select_input(0);\n  return adc_read() < 1200;'], ['  return adc_read() > 1600;', '  adc_select_input(1);\n  return adc_read() > 1600;'],
];
/** The first thing that's the matter: the lamp, then the lens, then the sensors. */
function fault(trial: string): string {
  if (HELP[trial]) return trial;
  const [lamp, day, lens, heat] = trial.split(' ');
  return lamp === 'dim' || lamp === 'off' ? lamp : lens === 'races' ? lens : lamp === 'blinks' ? lamp : lens === 'slow' ? lens : day === 'lit' ? day : heat ?? 'dim';
}
const help = (g: Game) => HELP[fault(g.trial)] ?? HELP.dim!;
const isBlank = (g: Game) => g.loaded === g.machine.program;
const TRY: Choice[] = [{ label: 'Only the lamp', tries: ALONE.lamp }, { label: 'Only the motor', tries: ALONE.motor }, { label: 'Only the daylight', tries: ALONE.sun }];
const VENT: Choice = { label: 'Block the air vent', breaks: { part: 'vent', says: "No air is getting to the lamp now. It's getting hot in there.", mend: 'Open the vent again' } };

export const great: Machine = {
  id: 'great',
  name: 'great lamp',
  note: "It hasn't been lit for forty years. Four of us made a part each, and every part works. We've all checked. We put them together last night, and look at it.",
  program,
  parts: [
    { kind: 'daylight', name: 'Daylight', pins: [SUN], tells: (_, { dark = 0 }) => [dark > 0.95 ? 'Night' : dark < 0.05 ? 'Day' : 'Twilight', dark < 0.5] },
    { kind: 'heat', name: 'Heat', pins: [WARM], tells: (_, { degrees = 0 }) => [`Lamp room: ${Math.round(degrees)} \u00b0C`, degrees > 90] },
    { kind: 'lamp', name: 'Great lamp', pins: [LIGHT] },
    { kind: 'motor', name: 'Lens', pins: [TURNS], tells: (_, { speed = 0 }) => [`Lens: ${speed < 0.05 ? 'still' : speed < 0.24 ? 'slow' : speed > 0.36 ? 'racing' : 'turning'}`, speed > 0.05] },
  ],
  world: () => lampRoom(),
  canStop: true,
  seconds: 12,
  whatIf: [],
  trial: judge,
  instead: trial => HELP[fault(trial)]?.[0] ?? HELP.dim![0],
  brief: {
    broken: true,
    step: trial => (['blinks', 'lit', 'bakes'].includes(fault(trial)) ? 'senses' : 'together'),
    checks(trial) {
      const [lamp, day, lens, heat] = trial === 'works' ? ['bright', 'out', 'turns', 'safe'] : trial.split(' ');
      return [['Bright all night', lamp === 'bright'], ['Out by day', day === 'out'], ['The lens turns at its proper speed', lens === 'turns'], ['Goes out if it gets too hot', heat === 'safe']].map(([says, done]) => ({ says: says as string, done: done as boolean }));
    },
  },
  manual: {
    about: 'What the parts of the chip have in common. None of the four people who wrote this program had read this page.',
    entries: [
      ['Pins 14 and 15', 'Share one counter, as every even pin does with the odd one after it. Each pin has a level of its own. But there is only one count, so pwm_set_wrap changes it for both.'],
      ['Pins 26 to 29', 'Share one ADC. It listens to one of them at a time.'],
      ['adc_select_input(0)', 'Makes it listen to pin 26, until somebody chooses another. Input 1 is pin 27.'],
      ['The daylight', 'Gives fewer than 1200 when it is dark.'],
      ['The heat', 'Gives about 1400 on an ordinary night with the lamp lit. Above 1600, the lamp should be put out.'],
      ['The lens', 'Should go round once in eight seconds. The motor does that when it pulls for 300 parts in every 1000.'],
    ],
  },
  notice: () => [],
  steps: [
    {
      id: 'together',
      title: g => (SAYS[g.loaded] ? 'Nothing wrong here' : isBlank(g) ? 'Every part works' : 'Not yet'),
      body: g => SAYS[g.loaded] ?? (isBlank(g)
        ? "This is the longest program in the lighthouse, and you didn't write a line of it. Four people did. Press Run, and watch a night go by. The list shows what works, and what doesn't. Then try the parts one at a time, with the buttons here. You've met everything that's in it."
        : help(g)[0]),
      hints: [g => help(g)[1], g => help(g)[2]],
      choices: TRY,
      done: () => false,
    },
    { id: 'senses', title: g => (SAYS[g.loaded] ? 'Nothing wrong here' : "It can't tell night from warm"), body: g => SAYS[g.loaded] ?? help(g)[0], hints: [g => help(g)[1], g => help(g)[2]], choices: [...TRY, VENT], done: () => false },
    {
      id: 'works',
      title: 'There she is',
      body: "Nobody had made a mistake. Each part kept its promises. But each took something for granted: that nobody else would touch the counter, or turn the ADC to another pin. When every part works and the whole doesn't, look at what they **share**. Then write it down, give it one owner, or set it again each time you need it. That's most of what people mean by **architecture**. Now go outside, and look up.",
      hints: ['Block the vent, and see what happens when it gets hot.', PICK],
      choices: [{ label: 'Back to the lighthouse', leave: true }, VENT, { label: 'Break it again', again: true }],
      done: () => false,
    },
  ],
};
