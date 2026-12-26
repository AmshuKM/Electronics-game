// What the weather room's trials make of a program: the fault, several repairs, and near misses.
import { expect, test } from 'vitest';
import type { Machine } from '../game/game';
import { log } from './log';
import { reading } from './reading';
import { station } from './station';
import { change } from './testing';
import { thermometer } from './thermometer';
import { wind } from './wind';

type Swap = [from: string, to: string];

test('every word a trial can give has something for the card to say', () => {
  const words: [Machine, string[]][] = [
    [reading, ['two', 'dark', 'dim', 'flickers', 'glows', 'uneven', 'sticks']], [thermometer, ['both', 'jumps', 'steps', 'dead', 'wild', 'stuck', 'wrong']],
    [log, ['silent', 'gibberish', 'chatty', 'few', 'forgets', 'wrong']], [wind, ['nobody', 'stopped', 'quiet', 'still', 'swapped', 'wrong']],
    [station, ['silent', 'gibberish', 'floods', 'numbers', 'always', 'dark', 'gusts', 'flickers', 'sticks']],
  ];
  for (const [m, all] of words) for (const word of all) expect(m.instead(word), `${m.id}: ${word}`).toMatch(/^[A-Z].*\.$/);
});

const PULSE: Swap = ['    pwm_set_gpio_level(LIGHT, level);\n    sleep_ms(10);', '    for (int i = 0; i < 20; i++) {\n      gpio_put(LIGHT, i * 5 < level);\n      sleep_us(500);\n    }'], PLAIN: Swap = ['  gpio_set_function(\n    LIGHT, GPIO_FUNC_PWM);', '  gpio_init(LIGHT); gpio_set_dir(LIGHT, GPIO_OUT);'];
test('reading light: any way of making steps in between works', () => {
  expect(change(reading, ['slice, 4)', 'slice, 99)'])).toBe('works');
  expect(change(reading, ['slice, 4)', 'slice, 100)'])).toBe('works');
  expect(change(reading, ['step * 25', 'step'])).toBe('works'); // shrinks the level to fit the count
  expect(change(reading, ['slice, 4)', 'slice, 65535)'], ['step * 25', 'step * 16383'])).toBe('works');
  expect(change(reading, PLAIN, PULSE)).toBe('works'); // no counter at all: pulses made by hand, a hundred times a second
});

test('reading light: near misses are told apart', () => {
  expect(change(reading, ['slice, 4)', 'slice, 999)'])).toBe('dim');
  expect(change(reading, ['  pwm_set_enabled(slice, true);\n', ''])).toBe('dark');
  expect(change(reading, ['slice, 4)', 'slice, 59)'])).toBe('uneven'); // two of the steps are both full
  expect(change(reading, ['slice, 4)', 'slice, 99)'], ['(step + 1) % 5', 'step + 1'])).toBe('sticks');
  expect(change(reading, ['slice, 4)', 'slice, 99)'], ['int step = 0;', 'int step = 2;'])).toBe('glows');
  expect(change(reading, PLAIN, [PULSE[0], PULSE[1].replace('sleep_us(500)', 'sleep_ms(5)')])).toBe('flickers');
});

const SUM = (n: number): Swap => ['int raw = adc_read();', `int sum = 0; for (int i = 0; i < ${n}; i++) sum += adc_read();`], MV = (n: number): Swap => ['raw * 3300 / 4096', `sum * 3300 / ${n} / 4096`], TENTHS: Swap[] = [['    int degrees = (mv - 500) / 10;\n', ''], ['degrees * 10', 'mv - 500']];
test('thermometer: averaging and keeping the tenths works, however it is done', () => {
  expect(change(thermometer, SUM(64), MV(64), ...TENTHS)).toBe('works');
  expect(change(thermometer, SUM(500), ['raw * 3300 / 4096', 'sum / 500 * 3300 / 4096'], ...TENTHS)).toBe('works'); // divides sooner, so it always fits
  expect(change(thermometer, SUM(1000), ['raw * 3300 / 4096', 'sum / 1000 * 3300 / 4096'], ...TENTHS)).toBe('works');
  // a running average: each reading nudges it a little
  expect(change(thermometer, ['  while (true) {\n    int raw = adc_read();', '  int slow = adc_read() * 64;\n  while (true) {\n    slow += adc_read() - slow / 64;\n    int raw = slow / 64;'], ...TENTHS)).toBe('works');
  // the last 32 readings, in a list
  expect(change(thermometer, ['  while (true) {\n    int raw = adc_read();', '  int last[32], n = 0;\n  for (int i = 0; i < 32; i++) last[i] = adc_read();\n  while (true) {\n    last[n] = adc_read();\n    n = (n + 1) % 32;\n    int sum = 0;\n    for (int i = 0; i < 32; i++) sum += last[i];\n    int raw = sum / 32;'], ...TENTHS)).toBe('works');
});

test('thermometer: near misses are told apart', () => {
  expect(change(thermometer, ...TENTHS)).toBe('jumps'); expect(change(thermometer, SUM(4), MV(4), ...TENTHS)).toBe('jumps');
  expect(change(thermometer, SUM(64), MV(64))).toBe('steps');
  expect(change(thermometer, SUM(1000), MV(1000), ...TENTHS)).toBe('wild');
  expect(change(thermometer, SUM(64), MV(64), ['    int degrees = (mv - 500) / 10;\n', ''], ['degrees * 10', 'mv - 450'])).toBe('wrong');
  expect(change(thermometer, SUM(64), ['raw * 3300 / 4096', 'sum / 64 / 4096 * 3300'], ...TENTHS)).toBe('wild'); // divided to nothing too soon, then less than nothing
  expect(change(thermometer, ['degrees * 10', '200'])).toBe('stuck'); expect(change(thermometer, ['degrees * 10', '0'])).toBe('dead');
});

const SPEED: Swap = ['19200', '9600'];
test('weather log: it has to be readable, and it has to add up', () => {
  expect(change(log, SPEED, ['total = rain', 'total += rain'])).toBe('works');
  expect(change(log, SPEED, ['total = rain', 'total = total + rain'], ['"Hour %d: %d mm, total %d\\n"', '"%d) rain %d, so far %d\\n"'])).toBe('works'); // in their own words
  expect(change(log, SPEED, ['rain++', '{ rain++; total++; }'], ['    total = rain;\n', ''])).toBe('works');
});

test('weather log: near misses are told apart', () => {
  expect(change(log, SPEED)).toBe('forgets');
  expect(change(log, ['19200', '115200'], ['total = rain', 'total += rain'])).toBe('gibberish');
  expect(change(log, SPEED, ['#define PRINTER 12', '#define PRINTER 13'])).toBe('silent');
  expect(change(log, SPEED, ['total = rain', 'total += rain + 1'])).toBe('wrong');
  expect(change(log, SPEED, ['%d mm, total %d', 'rain'], ['hour, rain, total', 'hour'])).toBe('few');
  expect(change(log, SPEED, ['    int rain = 0;\n', ''], ['  int total = 0;', '  int total = 0, rain = 0;'], ['total = rain', 'total += rain'])).toBe('wrong'); // counts the same rain again
});

test('wind gauge: the address can be written either way', () => {
  for (const address of ['0x48', '72', '(0x90 >> 1)', '0b1001000']) expect(change(wind, ['0x90', address]), address).toBe('works');
  expect(change(wind, ['0x90', '0x48'], ['data[0] << 8 | data[1]', 'data[0] * 256 + data[1]'])).toBe('works');
});

test('wind gauge: near misses are told apart', () => {
  expect(change(wind, ['0x90', '0x91'])).toBe('nobody'); expect(change(wind, ['0x90', '0x09'])).toBe('nobody');
  expect(change(wind, ['0x90', '0x48'], ['data[0] << 8 | data[1]', 'data[1] << 8 | data[0]'])).toBe('swapped');
  expect(change(wind, ['0x90', '0x48'], ['  gpio_pull_up(SCL);\n', ''])).toBe('stopped');
  expect(change(wind, ['0x90', '0x48'], ['data[0] << 8 | data[1]', '0'])).toBe('still');
  expect(change(wind, ['0x90', '0x48'], ['speed = 0x01', 'speed = 0x02'])).not.toBe('works');
});

const BODY = '    // what should happen now?\n', ABOVE: Swap = ['  while (true) {', '  int count = 0, strong = 0, calm = 0;\n  while (true) {'], PRINT = '    if (count % 10 == 0) printf("%d knots\\n", wind);\n    count++;\n';
const COUNT = '    if (wind >= 25) { strong++; calm = 0; } else { calm++; strong = 0; }\n', ON = '    if (strong >= 20) gpio_put(SIGNAL, 1);\n', OFF = '    if (calm >= 30) gpio_put(SIGNAL, 0);\n';
const design = (...lines: string[]) => change(station, ABOVE, [BODY, lines.join('')]);
test('weather station: very different designs all pass', () => {
  expect(design(PRINT, COUNT, ON, OFF)).toBe('works');
  // a slow average, with two limits instead of a count
  expect(design(PRINT, '    strong += wind * 10 - strong / 16;\n    if (strong / 16 >= 250) gpio_put(SIGNAL, 1);\n    if (strong / 16 < 200) gpio_put(SIGNAL, 0);\n')).toBe('works');
  // by the timer, not by counting rounds
  expect(change(station, ['  while (true) {', '  uint32_t since = time_us_32(), said = 0; bool lit = false;\n  while (true) {'], [BODY, '    uint32_t now = time_us_32();\n    if (now - said >= 1000000) { said = now; printf("Wind: %d\\n", wind); }\n    if ((wind >= 25) == lit) since = now;\n    if (now - since > 2500000) { lit = !lit; since = now; }\n    gpio_put(SIGNAL, lit);\n'])).toBe('works');
});

test('weather station: how far a design has got is told apart', () => {
  expect(design('    printf("%d knots\\n", wind);\n')).toBe('floods');
  expect(design(PRINT.replace('wind)', 'count)'))).toBe('numbers');
  expect(design(PRINT)).toBe('dark');
  expect(design(PRINT, '    gpio_put(SIGNAL, 1);\n')).toBe('always');
  expect(design(PRINT, '    gpio_put(SIGNAL, wind >= 25);\n')).toBe('gusts');
  expect(design(PRINT, COUNT, ON, '    if (calm >= 3) gpio_put(SIGNAL, 0);\n')).toBe('flickers');
  expect(design(PRINT, COUNT, ON)).toBe('sticks');
  expect(change(station, ABOVE, ['9600', '4800'], [BODY, PRINT])).toBe('gibberish');
});

test('weather station: the list only ticks what is true', () => {
  const ticks = (t: string) => station.brief!.checks(t).map(c => +c.done).join('');
  expect(['silent', 'floods', 'always', 'dark', 'gusts', 'flickers', 'sticks', 'works'].map(ticks)).toEqual(['0000', '0000', '1000', '1000', '1100', '1110', '1110', '1111']);
});

test('every trial here is quick', () => {
  for (const [m, ...swaps] of [[thermometer, SUM(64), MV(64), ...TENTHS], [log, SPEED], [wind, ['0x90', '0x48']], [reading, PLAIN, PULSE], [station, ABOVE, [BODY, [PRINT, COUNT, ON, OFF].join('')]]] as [Machine, ...Swap[]][]) {
    const began = performance.now();
    change(m, ...swaps);
    expect(performance.now() - began, m.id).toBeLessThan(700);
  }
});
