import { expect, test } from 'vitest';
import { createChip, share, type Chip } from './chip';
import { compile } from './compile';

const MS = 1000;
function chipFor(body: string, above = ''): Chip {
  const got = compile(`#include "pico/stdlib.h"\n${above}\nint main() {\n${body}\n}`); // the body starts on line 4
  if ('mistake' in got) throw new Error(`line ${got.mistake.line}: ${got.mistake.says}`);
  return createChip(got.program);
}
const OUT = 'gpio_init(15); gpio_set_dir(15, GPIO_OUT);';

test('an output has to be set up before it does anything', () => {
  const level = (body: string) => { const c = chipFor(body); c.run(5 * MS); return c.level(15); };
  expect(level(`${OUT} gpio_put(15, 1);`)).toBe(1);
  expect(level('gpio_set_dir(15, GPIO_OUT); gpio_put(15, 1);')).toBe(0); // never given to the program
  expect(level('gpio_init(15); gpio_put(15, 1);')).toBe(0); // still an input
  expect(level(`${OUT} gpio_put(15, 5);`)).toBe(1); // anything but 0 is on
  expect(level(`${OUT} gpio_put(15, 1); gpio_init(15);`)).toBe(0); // starting again makes it an input
});

test('an unheld pin reads 0, a pulled-up one reads 1, and a pressed button wins', () => {
  const c = chipFor('gpio_init(14); sleep_ms(1); gpio_pull_up(14); sleep_ms(100); gpio_pull_down(14);');
  c.run(MS / 2); expect(c.level(14)).toBe(0);
  c.run(5 * MS); expect(c.level(14)).toBe(1);
  c.hold(14, true); expect(c.level(14)).toBe(0);
  c.hold(14, false); expect(c.level(14)).toBe(1);
  c.run(200 * MS); expect(c.level(14)).toBe(0);
  expect(c.edges.map(e => e.level)).toEqual([1, 0, 1, 0]);
});

test('it keeps its own time', () => {
  const c = chipFor(`${OUT}\ngpio_put(15, 1);\nsleep_ms(500);\ngpio_put(15, 0);`);
  c.run(300 * MS);
  expect(c.now).toBe(300 * MS); expect(c.line).toBe(6); expect(c.level(15)).toBe(1); // waiting on line 6
  c.run(300 * MS);
  expect(c.level(15)).toBe(0);
  expect(c.edges[1]!.at - c.edges[0]!.at).toBeGreaterThanOrEqual(500 * MS);
  expect(c.edges[1]!.at - c.edges[0]!.at).toBeLessThan(501 * MS);
  expect(c.stopped).toEqual({ crashed: false, says: 'The program has finished. Nothing is telling the chip what to do next.' });
  expect(c.now).toBe(600 * MS); // time goes on without it
});

test('one line at a time: it stops before the next line, and jumps over waits', () => {
  const c = chipFor(`int n = 1;\nsleep_ms(500);\nn = twice(n);\nn++;`, 'int twice(int a) { return a * 2; }');
  expect(c.line).toBe(4); expect(c.now).toBe(0);
  c.step(); expect(c.line).toBe(5); expect(c.memory()).toEqual([{ name: 'n', value: 1, type: 'int' }]);
  c.step(); expect(c.line).toBe(6); expect(c.now).toBeGreaterThan(500 * MS);
  c.step(); expect(c.line).toBe(2); expect(c.memory()).toEqual([{ name: 'a', value: 1, type: 'int' }]); // into the function
  c.step(); expect(c.line).toBe(7); expect(c.memory()[0]!.value).toBe(2);
  c.step(); expect(c.stopped?.crashed).toBe(false); expect(c.line).toBeNull();
  const lines = c.lines; c.step(); expect(c.lines).toBe(lines);
});

test('pausing in the middle of a wait, then stepping, finishes the wait', () => {
  const c = chipFor('int n = 1;\nsleep_ms(500);\nn = 2;');
  c.run(100 * MS); expect(c.line).toBe(5);
  c.step(); expect(c.line).toBe(6); expect(c.now).toBeGreaterThanOrEqual(500 * MS);
});

test('a for loop comes back to its own line each time round', () => {
  const c = chipFor('for (int i = 0; i < 2; i++) {\nint a = i;\n}\nint b = 1;'), seen = [c.line];
  for (let i = 0; i < 6; i++) { c.step(); seen.push(c.line); }
  expect(seen).toEqual([4, 5, 4, 5, 4, 7, null]);
});

test('only what can be seen from here is in the memory boxes', () => {
  const c = chipFor('int a = 1;\n{\nint b = 2;\na = b;\n}\nconst int c = 3;\na = c;');
  c.step(); c.step();
  expect(c.memory().map(m => m.name)).toEqual(['a', 'b']);
  c.step(); expect(c.memory().map(m => m.name)).toEqual(['a']);
  c.step(); expect(c.memory().map(m => m.name)).toEqual(['a']); // a const never changes, so it isn't shown
});

test('a variable nothing was put in holds whatever was left there', () => {
  const c = chipFor('int a;\nbool b;\na++;');
  c.step(); c.step();
  expect(c.memory().map(m => m.value)).toEqual([537001712, 1]);
});

test('impossible orders stop the chip and say why', () => {
  const says = (body: string, above = '') => { const c = chipFor(body, above); c.run(1000 * MS); return c.stopped; };
  expect(says('int a = 0;\na = 1 / a;')).toEqual({ crashed: true, says: 'Line 5 divides by zero, which has no answer, so the chip has crashed.' });
  expect(says('int a = 0;\na = 1 % a;')?.crashed).toBe(true);
  expect(says('gpio_init(99);')).toEqual({ crashed: true, says: "Line 4 asks for pin 99. This chip's pins go from 0 to 28, so it has crashed." });
  expect(says('again();', 'void again() { again(); }')?.says).toContain('run out of memory');
});

test('a crash leaves the pins as they were, and the line marked', () => {
  const c = chipFor(`${OUT} gpio_put(15, 1);\nint a = 1 / 0;`);
  c.run(MS);
  expect(c.level(15)).toBe(1); expect(c.line).toBe(5);
});

test('a loop that never waits stays quick to run, and time still passes', () => {
  const c = chipFor('int n = 0;\nwhile (true) { }'), began = performance.now();
  c.run(10_000 * MS);
  expect(performance.now() - began).toBeLessThan(1000);
  expect(c.now).toBeGreaterThanOrEqual(10_000 * MS); expect(c.now).toBeLessThan(10_001 * MS); expect(c.lines).toBeGreaterThan(400_000);
});

test('a wait below zero is a very long one, as on the real chip', () => {
  const c = chipFor('sleep_ms(-1);\nint a = 1;');
  c.run(60_000 * MS); expect(c.line).toBe(4);
});

test('how much of the time a pin was on for', () => {
  const c = chipFor(`${OUT}\nwhile (true) { gpio_put(15, 1); sleep_ms(3); gpio_put(15, 0); sleep_ms(1); }`);
  expect(share(c, 15, 40 * MS)).toBe(0);
  c.run(400 * MS); expect(share(c, 15, 40 * MS)).toBeCloseTo(0.75, 1);
  const on = chipFor(`${OUT} gpio_put(15, 1);`);
  on.run(100 * MS); expect(share(on, 15, 40 * MS)).toBe(1); expect(share(on, 14, 40 * MS)).toBe(0);
});
