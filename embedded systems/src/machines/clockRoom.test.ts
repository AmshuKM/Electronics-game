// What the clock room's trials make of a program: the fault, several repairs, and near misses.
import { expect, test } from 'vitest';
import type { Machine } from '../game/game';
import { clock } from './clock';
import { counter } from './counter';
import { egg } from './egg';
import { signal } from './signal';
import { change, main, trial } from './testing';
import { tide } from './tide';

const LAMPS = 'for (int i = 10; i < 14; i++) { gpio_init(i); gpio_set_dir(i, GPIO_OUT); }';
const SHOW = 'void show(int n) { for (int i = 0; i < 4; i++) { gpio_put(10 + i, (n >> i) & 1); } }';

test('every word a trial can give has something for the card to say', () => {
  const words: [Machine, string[]][] = [
    [tide, ['ones', 'dark', 'stuck', 'backwards', 'inside out', 'ahead', 'wrong']], [signal, ['dark', 'one', 'two', 'stays', 'once', 'quick', 'runs on']],
    [clock, ['loses', 'gains', 'stops', 'silent', 'miscounts']], [counter, ['each 5', 'each 3', 'each 2', 'slow ones', 'deaf', 'misses', 'wrong', 'starts wrong']],
    [egg, ['restless', 'dark', 'miscounts', 'waits', 'uneven', 'early', 'silent', 'brief', 'deaf', 'rings on']],
  ];
  for (const [m, all] of words) for (const word of all) expect(m.instead(word), `${m.id}: ${word}`).toMatch(/^[A-Z].*\.$/);
});

test('tide board: any way of picking out a bit works', () => {
  for (const ask of ['bit != 0', 'bit', 'bit > 0', 'bit == (1 << i)', '(height >> i) & 1', '(height >> i) % 2']) expect(change(tide, ['bit == 1', ask]), ask).toBe('works');
  expect(change(tide, ['height & (1 << i)', '(height >> i) & 1'])).toBe('works');
  expect(change(tide, ['    int bit = height & (1 << i);\n    gpio_put(FIRST + i, bit == 1);', '    gpio_put(FIRST + i, height % 2);\n    height /= 2;'])).toBe('works'); // no masks at all
  expect(change(tide, ['    show(tide);', '    sio_hw->gpio_clr = 15 << FIRST;\n    sio_hw->gpio_set = (tide & 15) << FIRST;'])).toBe('works'); // dark for a moment each time round
});

test('tide board: near misses are told apart', () => {
  expect(change(tide, ['bit == 1', 'bit == 16'])).toBe('dark');
  expect(change(tide, ['bit == 1', 'bit == 0'])).toBe('inside out');
  expect(change(tide, ['FIRST + i, bit == 1', '13 - i, bit != 0'])).toBe('backwards');
  expect(change(tide, ['bit == 1', 'bit != 0'], ['int tide = 0', 'int tide = 15'])).toBe('ahead');
  expect(change(tide, ['bit == 1', 'bit != 0'], ['tide++', 'tide = 6'])).toBe('wrong');
  expect(change(tide, ['bit == 1', 'bit != 0'], ['tide++', ''], ['int tide = 0', 'int tide = 6'])).toBe('stuck');
  expect(change(tide, ['bit == 1', 'height & 1 << 1'])).not.toBe('works');
});

test('harbour signal: anything that leaves the other lamps alone works', () => {
  for (const order of ['sio_hw->gpio_set = 1 << pin', 'sio_hw->gpio_out |= 1 << pin', 'sio_hw->gpio_togl = 1 << pin', 'gpio_put(pin, 1)', 'sio_hw->gpio_out = sio_hw->gpio_out | (1 << pin)']) {
    expect(change(signal, ['sio_hw->gpio_out = 1 << pin', order]), order).toBe('works');
  }
  expect(change(signal, ['gpio_out = 1', 'gpio_set = 1'], ['gpio_out = 0;', 'gpio_clr = 7 << GREEN;'])).toBe('works');
});

test('harbour signal: near misses are told apart', () => {
  const set: [string, string] = ['gpio_out = 1', 'gpio_set = 1'];
  expect(change(signal, set, ['gpio_out = 0;', 'gpio_set = 0;'])).toBe('stays');
  expect(change(signal, ['gpio_out = 1', 'gpio_clr = 1'])).toBe('dark');
  expect(change(signal, set, ['    light(WHITE);\n', ''])).toBe('two');
  expect(change(signal, set, ['while (true)', 'if (true)'])).toBe('once');
  expect(change(signal, set, ['sleep_ms(2000)', 'sleep_ms(200)'])).toBe('quick');
  expect(change(signal, set, ['gpio_out = 0;', 'gpio_out = 1 << RED;'])).toBe('runs on');
});

const NOTE: [string, string] = ['  while (true) {', '  uint32_t last = time_us_32();\n  while (true) {'];
const until = (then: string): [string, string] => ['    sleep_ms(990);', `    while (time_us_32() - last < 1000000) { }\n    ${then}`];

test('striking clock: working from the timer keeps time, whether or not the hand stops', () => {
  expect(change(clock, NOTE, until('last += 1000000;'))).toBe('works');
  expect(change(clock, NOTE, ['    sleep_ms(990);', '    while (time_us_32() - last < 1000000) sleep_ms(1);\n    last += 1000000;'])).toBe('works');
  // strikes without ever waiting: a list of jobs, each asked whether it's due
  expect(trial(clock, main(`gpio_init(13); gpio_set_dir(13, GPIO_OUT);
uint32_t tick = time_us_32(), bell = 0; int seconds = 0, hour = 2, left = 0;
while (true) {
  uint32_t now = time_us_32();
  gpio_put(15, now - tick < 10000);
  if (now - tick >= 1000000) { tick += 1000000; seconds++; if (seconds == 10) { seconds = 0; hour = hour % 12 + 1; left = hour * 2; bell = now; } }
  if (left > 0 && now - bell >= 700000) { bell += 700000; left--; gpio_put(13, left % 2); }
}`))).toBe('works');
  expect(change(clock, ['      strike(hour);', '      strike(hour);\n      for (int i = 0; i < hour * 3 / 2; i++) { pulse(HAND, 5); sleep_us(4900); }\n      seconds = hour * 3 / 2;'])).toMatch(/works|loses/); // making it up by hand is close, but halves get lost
});

test('striking clock: near misses are told apart', () => {
  expect(change(clock, NOTE, until('last = time_us_32();'))).toBe('loses');
  expect(change(clock, ['sleep_ms(990)', 'sleep_ms(500)'], ['      strike(hour);\n', ''])).toBe('gains');
  expect(change(clock, ['sleep_ms(990)', 'sleep_ms(1000)'], ['      strike(hour);\n', ''])).toBe('loses'); // a hundredth of a second each time is still minutes a day
  expect(change(clock, ['      strike(hour);\n', ''])).toBe('silent');
  expect(change(clock, NOTE, until('last += 1000000;'), ['strike(hour)', 'strike(3)'])).toBe('miscounts');
  expect(change(clock, ['while (true)', 'if (true)'])).toBe('stops');
  expect(change(clock, NOTE, until(''))).not.toBe('works');
});

test('the clock says whether its hand stops for the bell', () => {
  const said = (...swaps: [string, string][]) => clock.remark!({ loaded: swaps.reduce((s, [a, b]) => s.replace(a, b), clock.program) } as never);
  expect(said(NOTE, until('last += 1000000;'))).toContain('hurries to catch up');
  expect(said(['      strike(hour);\n', ''])).toContain("doesn't even stop");
});

const EDGES: [string, string] = ['GPIO_IRQ_EDGE_FALL,', 'GPIO_IRQ_EDGE_FALL | GPIO_IRQ_EDGE_RISE,'];
const opened = (inside: string, above = 'uint32_t last = 0;'): [string, string] => ['void opened(uint pin, uint32_t events) {\n  visitors++;', `${above}\nvoid opened(uint pin, uint32_t events) {\n${inside}`];
const poll = (body: string) => trial(counter, main(`${LAMPS}\nint n = 0; bool was = false;\nwhile (true) {\n${body}\nshow(n);\n}`, SHOW));

test('visitor counter: any way of waiting for the switch to settle works', () => {
  expect(change(counter, EDGES, opened('uint32_t now = time_us_32(); bool still = now - last > 50000; last = now;\nif (still && (events & GPIO_IRQ_EDGE_FALL)) visitors++;'))).toBe('works');
  expect(change(counter, EDGES, opened('if (time_us_32() - last > 20000 && (events & GPIO_IRQ_EDGE_FALL) != 0) visitors++;\nlast = time_us_32();'))).toBe('works');
  expect(poll('bool now = !gpio_get(14); if (now && !was) n++; was = now; sleep_ms(10);')).toBe('works'); // looking now and then never sees the bounces
  expect(poll('if (!gpio_get(14)) { n++; sleep_ms(20); while (!gpio_get(14)) { } sleep_ms(20); }')).toBe('works');
  // the interrupt only leaves a message, and main does the settling
  expect(trial(counter, main(`${LAMPS}\ngpio_set_irq_enabled_with_callback(14, GPIO_IRQ_EDGE_FALL, true, &hit);\nint n = 0;\nwhile (true) { if (rang) { sleep_ms(20); if (!gpio_get(14)) n++; rang = false; } show(n); }`, `volatile bool rang = false;\nvoid hit(uint pin, uint32_t events) { rang = true; }\n${SHOW}`))).toBe('works');
});

test('visitor counter: near misses are told apart', () => {
  expect(change(counter, opened('if (time_us_32() - last > 50000) visitors++;\nlast = time_us_32();'))).toBe('each 2'); // forgets that letting go bounces too
  expect(change(counter, opened('if (time_us_32() - last > 200000) visitors++;\nlast = time_us_32();'))).toBe('slow ones');
  expect(change(counter, EDGES, opened('uint32_t now = time_us_32(); bool still = now - last > 500000; last = now;\nif (still && (events & GPIO_IRQ_EDGE_FALL)) visitors++;'))).toBe('misses');
  expect(change(counter, EDGES, opened('uint32_t now = time_us_32(); bool still = now - last > 50000; last = now;\nif (still) visitors++;'))).toBe('each 2');
  expect(poll('bool now = !gpio_get(14); if (now && !was) n++; was = now;')).toBe('each 5'); // looking all the time is as bad as an interrupt
  expect(change(counter, ['volatile ', ''])).toBe('deaf');
  expect(change(counter, ['visitors++', 'sleep_ms(50); visitors++'])).toBe('deaf'); // the chip has stopped
  expect(change(counter, ['visitors = 0', 'visitors = 3'])).toBe('starts wrong');
});

const LISTEN = egg.steps[0]!.choices![0]!.adds!.replaceAll('BUTTON', '14');
const START = `${LAMPS}\nlisten(); int left = 0, taken = 0; uint32_t last = 0;`;
const COUNT = 'if (taken != presses) { taken++; if (left == 0) last = time_us_32(); left++; gpio_put(15, 0); }', TICK = 'if (left > 0 && time_us_32() - last >= 2000000) { last += 2000000; left--; if (left == 0) gpio_put(15, 1); }';
const timer = (loop: string, start = START, listen = LISTEN) => trial(egg, main(`${start}\nwhile (true) {\n${loop}\nshow(left);\n}`, `${listen}\n${SHOW}`));

test('egg timer: very different designs all pass', () => {
  expect(timer(`${COUNT}\n${TICK}`)).toBe('works');
  expect(timer(`${COUNT}\n${TICK}\nsleep_ms(5);`)).toBe('works');
  // rings in pulses for four seconds, then gives up
  expect(timer(`if (taken != presses) { taken++; if (left == 0) last = time_us_32(); left++; rang = 0; }
if (left > 0 && time_us_32() - last >= 2000000) { last += 2000000; left--; if (left == 0) rang = time_us_32(); }
uint32_t since = time_us_32() - rang;
gpio_put(15, rang != 0 && since < 4000000 && since % 500000 < 300000);`, `${START} uint32_t rang = 0;`)).toBe('works');
  // no interrupt at all, just looking every ten milliseconds and never waiting longer
  expect(timer(`bool now = !gpio_get(14); if (now && !was) { if (left == 0) last = time_us_32(); left++; gpio_put(15, 0); } was = now;\n${TICK}\nsleep_ms(10);`, `${START} bool was = false;`)).toBe('works');
});

test('egg timer: how far a design has got is told apart', () => {
  expect(timer('if (taken != presses) { taken++; left++; }')).toBe('waits');
  expect(timer('left = presses;', START, LISTEN.replace('still && ', ''))).toBe('miscounts');
  expect(timer(`${COUNT}\n${TICK.replace('last += 2000000; ', '')}`)).toBe('uneven');
  expect(timer(`${COUNT}\n${TICK.replace('if (left == 0) gpio_put(15, 1);', '')}`)).toBe('silent');
  expect(timer(`${COUNT}\n${TICK.replace('left == 0', 'left == 1')}`)).toBe('early');
  expect(timer(`${COUNT}\n${TICK.replace('gpio_put(15, 1);', '{ gpio_put(15, 1); sleep_ms(100); gpio_put(15, 0); }')}`)).toBe('brief');
  expect(timer(`${COUNT.replace('gpio_put(15, 0); ', '')}\n${TICK}`)).toBe('rings on');
  // rings in a loop of its own, and only looks at the button in between
  expect(timer(`bool now = !gpio_get(14); if (now && !was) { if (left == 0) last = time_us_32(); left++; } was = now;\n${TICK.replace('gpio_put(15, 1);', '{ show(0); gpio_put(15, 1); sleep_ms(2500); gpio_put(15, 0); }')}\nsleep_ms(10);`, `${START} bool was = false;`)).toBe('deaf');
  expect(timer('gpio_put(15, left == 0);')).toBe('restless');
});

test('egg timer: the list only ticks what is true', () => {
  const ticks = (t: string) => egg.brief!.checks(t).map(c => +c.done).join('');
  expect(['dark', 'miscounts', 'waits', 'uneven', 'silent', 'deaf', 'rings on', 'works'].map(ticks)).toEqual(['0000', '0000', '1000', '1000', '1100', '1110', '1110', '1111']);
});
