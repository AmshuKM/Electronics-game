// What the lamp room's trials make of a program: the fault, several repairs, and near misses.
import { expect, test } from 'vitest';
import type { Machine } from '../game/game';
import { controller, ON_TRIAL, TWO_PLACES } from './controller';
import { fog, TEST, tested } from './fog';
import { AGREED, ALONE, great } from './great';
import { own } from './own';
import { GUARDED, remote, SEAL } from './remote';
import { change, trial } from './testing';

type Swap = [from: string, to: string];
test('every word a trial can give has something for the card to say', () => {
  const words: [Machine, string[]][] = [[controller, ['dies', 'never starts', 'old', 'forgets', 'gives up', 'swallows']], [remote, ['anyone', 'copies', 'locked out', 'falls behind', 'deaf', 'crashes']], [fog, ['jumpy', 'slow', 'silent', 'always', 'stutters', 'sticks', 'crashes']],
    [great, ['crashes', 'ends', 'dim lit turns safe', 'off out turns safe', 'bright out races safe', 'bright out slow safe', 'blinks out turns safe', 'bright lit turns safe', 'bright out turns bakes']], [own, ['idle', 'ignores', 'ends', 'falls over']]];
  for (const [m, all] of words) for (const word of all) expect(m.instead(word), `${m.id}: ${word}`).toMatch(/^[A-Z].*\.$/);
});

test('lens controller: as found, a storm is the end of it', () => expect(trial(controller, controller.program)).toBe('dies'));
const START = '  start_program(APP);', INTO: Swap = TWO_PLACES[0]!, ASKS = '  // held down: there\'s a new program\n  if (!gpio_get(BUTTON)) {\n    receive(APP);\n  }\n';
test('lens controller: two places work, and so does putting the new one on trial', () => {
  expect(change(controller, ...TWO_PLACES)).toBe('works'); expect(change(controller, ...ON_TRIAL)).toBe('works');
  expect(change(controller, INTO, [START, '  uint32_t place = is_whole(SPARE) ? SPARE : APP;\n  start_program(place);'])).toBe('works');
});
test('lens controller: near misses are told apart', () => {
  expect(change(controller, INTO)).toBe('old'); expect(change(controller, INTO, [START, '  start_program(SPARE);'])).toBe('never starts'); // nothing is there at first
  expect(change(controller, ['    receive(APP);', '    receive(SPARE);\n    if (is_whole(SPARE)) start_program(SPARE);'])).toBe('forgets'); expect(change(controller, ['    receive(APP);', '    receive(SPARE);\n    start_program(SPARE);'])).toBe('forgets');
  expect(change(controller, INTO, [START, '  const uint8_t *there =\n    (const uint8_t *)(XIP_BASE + SPARE);\n  if (there[0] != 0xFF && there[SIZE - 2] != 0xFF) start_program(SPARE);\n  start_program(APP);'])).toBe('swallows'); // all there, but nobody added it up
  expect(change(controller, [ASKS, '']) ).toBe('old'); expect(change(controller, [START, ''])).toBe('never starts');
});

test('remote switch: as found, it does what anyone says', () => expect(trial(remote, remote.program)).toBe('anyone'));
const GIVEN: Swap = GUARDED[0]!, LISTENS = '  while (true) {\n    listen();\n', loop = (body: string): Swap => [LISTENS, `  int last = 0;\n  while (true) {\n    listen();\n    int number =\n      message[1] << 8 | message[2];\n${body}`];
test('remote switch: a seal and a number work, however they are written', () => {
  expect(change(remote, ...GUARDED)).toBe('works'); expect(change(remote, GIVEN, loop('    if (number <= last || !is_sealed()) continue;\n    last = number;\n'))).toBe('works');
  expect(change(remote, GIVEN, loop('    bool ours = is_sealed() && number > last;\n    if (ours) last = number;\n    if (!ours) continue;\n'))).toBe('works');
});
test('remote switch: near misses are told apart', () => {
  expect(change(remote, GIVEN)).toBe('anyone'); expect(change(remote, GIVEN, [LISTENS, `${LISTENS}    if (!is_sealed()) continue;\n`])).toBe('copies'); expect(change(remote, loop('    if (number <= last) continue;\n    last = number;\n'))).toBe('anyone');
  expect(change(remote, GIVEN, loop('    if (number <= last) continue;\n    last = number;\n    if (!is_sealed()) continue;\n'))).toBe('locked out');
  expect(change(remote, GIVEN, loop('    if (!is_sealed()) continue;\n    if (last && number != last + 1) continue;\n    last = number;\n'))).toBe('falls behind');
  expect(change(remote, GIVEN, loop('    if (!is_sealed()) continue;\n    if (message[2] <= last) continue;\n    last = message[2];\n'))).toBe('deaf'); // only half of the number, and it has just gone past 255
  expect(trial(remote, remote.program.replace(...GIVEN).replace('0x4B', '0x4C').replace(LISTENS, `${LISTENS}    if (!is_sealed()) continue;\n`))).toBe('deaf');
  for (const line of SEAL.split('\n')) expect(line.length, line).toBeLessThanOrEqual(40);
});

test('fog detector: as found, it blows at spray', () => expect(trial(fog, fog.program)).toBe('jumpy'));
const DECIDES = 'bool fog = sight < 1000;', above = (vars: string): Swap => ['  int count = 0;\n', `  int count = 0;\n  ${vars}\n`];
test('fog detector: waiting to be sure works, and so does an average, or looking more often', () => {
  for (const n of [3, 4, 6]) expect(change(fog, ...tested(n)), `${n}`).toBe('works');
  expect(change(fog, above('int low = 0;'), [DECIDES, 'low = sight < 1000 ? low + 1 : 0;\n    bool fog = low > 3;'])).toBe('works'); // with no test at all
  expect(change(fog, above('int low = 0;'), [DECIDES, 'if (sight < 1000) low++; else low = low > 3 ? low - 3 : 0;\n    bool fog = low > 30;'], ['sleep_ms(200)', 'sleep_ms(20)'])).toBe('works');
});
test('fog detector: near misses are told apart', () => {
  expect(change(fog, ...tested(2))).toBe('jumpy'); expect(change(fog, ...tested(12))).toBe('slow'); expect(change(fog, [DECIDES, 'bool fog = sight < 30;'])).not.toBe('works'); expect(change(fog, [DECIDES, 'bool fog = false;'])).toBe('silent'); expect(change(fog, [DECIDES, 'bool fog = true;'])).toBe('always');
  expect(change(fog, above('int low = 0;'), [DECIDES, 'low = sight < 1000 ? low + 1 : 0;\n    bool fog = low > 3 && low % 5;'])).toBe('stutters'); expect(change(fog, above('int low = 0;'), [DECIDES, 'if (sight < 1000) low++;\n    else if (low < 4) low = 0;\n    bool fog = low > 3;'])).toBe('sticks');
  for (const line of TEST.split('\n')) expect(line.length, line).toBeLessThanOrEqual(40);
});

const [WRAP, TIMES, DARK, HOT] = AGREED as [Swap, Swap, Swap, Swap], ticks = (m: Machine, t: string) => m.brief!.checks(t).map(c => +c.done).join('');
test('the great lamp: as found, it is dim, and lit by day as well', () => expect(trial(great, great.program)).toBe('dim lit turns safe'));
test('the great lamp: each part works alone', () => {
  expect(trial(great, ALONE.lamp)).toMatch(/^bright lit slow/); expect(trial(great, ALONE.motor)).toMatch(/turns/); expect(trial(great, ALONE.sun)).toMatch(/^bright out/);
});
test('the great lamp: sharing nicely works, whoever gives way', () => {
  expect(change(great, ...AGREED)).toBe('works'); expect(change(great, ['(slice, 999)', '(slice, 99)'], ['(MOTOR, level)', '(MOTOR, level / 10)'], DARK, HOT)).toBe('works');
  expect(change(great, WRAP, TIMES, ['bool dark = is_dark();\n    bool hot = is_hot();', 'adc_select_input(0);\n    bool dark = is_dark();\n    adc_select_input(1);\n    bool hot = is_hot();'])).toBe('works'); // main looks after the ADC
});
test('the great lamp: half a cure is told apart', () => {
  const half = change(great, WRAP, TIMES); expect(half).toMatch(/^blinks/); expect(great.instead(half)).toContain('goes out when it gets warm'); expect(change(great, DARK, HOT)).toBe('dim out turns safe'); expect(change(great, ['  lamp_set_up();\n  motor_set_up();', '  motor_set_up();\n  lamp_set_up();'], DARK, HOT)).toBe('bright out races safe');
  expect(change(great, WRAP, TIMES, DARK)).not.toBe('works'); expect(change(great, ...AGREED, ['dark && !hot', 'dark'])).toBe('bright out turns bakes');
  expect(ticks(great, 'dim lit turns safe')).toBe('0011'); expect(ticks(great, 'crashes')).toBe('0000'); expect(ticks(great, 'works')).toBe('1111');
});

const LOOP = '    // what should it do?\n', make = (body: string, ...more: Swap[]) => change(own, [LOOP, body], ...more);
test('the new machine: anything that answers to something, and lasts, will do', () => {
  expect(make('    gpio_put(LAMP, how_light() < 1000);\n')).toBe('works'); expect(make('    gpio_put(BELL, is_pressed());\n')).toBe('works');
  expect(make('    if (is_pressed()) { on = !on; gpio_put(LAMP, on); while (is_pressed()) sleep_ms(10); }\n', ['  while (true) {', '  bool on = false;\n  while (true) {'])).toBe('works');
  expect(make('    if (how_light() < 1000 && !is_pressed()) { gpio_put(LAMP, 1); sleep_ms(300); gpio_put(LAMP, 0); sleep_ms(300); }\n')).toBe('works');
});
test('the new machine: an idea counts even if it only works at night, or for the right knock, or at dusk', () => {
  expect(make('    gpio_put(BELL, is_pressed() && how_light() < 1000);\n')).toBe('works');
  const knocks = (n: number) => make(`    bool now = is_pressed();\n    if (now && !was) { if (!taps) first = time_us_32(); taps++; }\n    was = now;\n    if (taps && time_us_32() - first > 1500000) {\n      if (taps == ${n}) { gpio_put(BELL, 1); sleep_ms(300); gpio_put(BELL, 0); }\n      taps = 0;\n    }\n`, ['  while (true) {', '  int taps = 0;\n  bool was = false;\n  uint32_t first = 0;\n  while (true) {']);
  for (const n of [2, 3, 4]) expect(knocks(n), `${n} knocks`).toBe('works');
  expect(make('    bool dark = how_light() < 1000;\n    if (dark && !was) { gpio_put(BELL, 1); sleep_ms(300); gpio_put(BELL, 0); }\n    was = dark;\n', ['  while (true) {', '  bool was = true;\n  while (true) {'])).toBe('works'); // only as day turns into night
});
test('the new machine: what is missing is told apart', () => {
  expect(trial(own, own.program)).toBe('idle'); expect(make('    gpio_put(LAMP, 1);\n')).toBe('idle'); expect(make('    gpio_put(LAMP, 1); sleep_ms(400); gpio_put(LAMP, 0); sleep_ms(400);\n')).toBe('ignores');
  expect(make('    if (is_pressed()) { gpio_put(LAMP, 1); return 0; }\n')).toBe('ends'); expect(make('    if (is_pressed()) { gpio_put(LAMP, 1); n++; list[n] = 1; while (is_pressed()) sleep_ms(5); }\n', ['  while (true) {', '  int n = 0;\n  int list[4];\n  while (true) {'])).toBe('falls over');
  expect(['idle', 'ignores', 'ends', 'falls over', 'works'].map(t => ticks(own, t))).toEqual(['000', '100', '110', '110', '111']);
});

test('every trial here is quick', () => {
  for (const [m, swaps] of [[controller, TWO_PLACES], [remote, GUARDED], [fog, tested(4)], [great, AGREED], [own, [[LOOP, '    gpio_put(LAMP, is_pressed());\n']]]] as [Machine, Swap[]][]) { const began = performance.now(); change(m, ...swaps); expect(performance.now() - began, m.id).toBeLessThan(1500); }
});
