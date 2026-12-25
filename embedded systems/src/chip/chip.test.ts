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

// ---- registers, the timer and interrupts

const IRQ = (events = 'GPIO_IRQ_EDGE_FALL') => `gpio_init(14); gpio_pull_up(14); gpio_set_irq_enabled_with_callback(14, ${events}, true, &hit);`;
const COUNTS = 'volatile int n = 0;\nvoid hit(uint pin, uint32_t events) { n++; }';
const box = (c: Chip, name: string) => c.memory().find(m => m.name === name)?.value;

test('writing to gpio_out changes every output at once', () => {
  const c = chipFor(`${OUT} gpio_init(12); gpio_set_dir(12, GPIO_OUT);\nsio_hw->gpio_out = 1 << 15;\nsleep_ms(1);\nsio_hw->gpio_out = 1 << 12;\nsleep_ms(1);\nsio_hw->gpio_set = 1 << 15;`);
  c.run(500); expect([c.level(15), c.level(12)]).toEqual([1, 0]); expect(c.outs).toBe(1 << 15);
  c.run(1 * MS); expect([c.level(15), c.level(12)]).toEqual([0, 1]);
  c.run(1 * MS); expect([c.level(15), c.level(12)]).toEqual([1, 1]);
  expect(c.rises(15)).toBe(2); expect(c.rises(12)).toBe(1);
  expect(c.began(15)).toBe(c.edges[0]!.at); expect(c.began(14)).toBeNull();
});

test('the timer counts on, whatever the program is doing', () => {
  const c = chipFor('uint32_t a = time_us_32();\nsleep_ms(20);\nuint32_t b = time_us_32() - a;\nsleep_ms(1);');
  c.run(20.5 * MS); expect(box(c, 'b')).toBeGreaterThanOrEqual(20 * MS); expect(box(c, 'b')).toBeLessThan(20.1 * MS);
});

test('a pin can interrupt a sleep, and the sleep then finishes on time', () => {
  const c = chipFor(`${IRQ()}\nsleep_ms(100);\nint after = 1;\nsleep_ms(1);`, COUNTS);
  c.run(10 * MS); c.hold(14, true); c.run(1 * MS);
  expect(box(c, 'n')).toBe(1); expect(c.line).toBe(6); expect(c.inside).toBe('main');
  c.hold(14, false); c.run(1 * MS); expect(box(c, 'n')).toBe(1); // it only asked about falling
  c.run(88.5 * MS); expect(box(c, 'after')).toBe(1);
});

test('it can ask about either edge, and is told which it was', () => {
  const c = chipFor(`${IRQ('GPIO_IRQ_EDGE_FALL | GPIO_IRQ_EDGE_RISE')}\nsleep_ms(100);`, 'volatile int seen = 0;\nvoid hit(uint pin, uint32_t events) { seen = seen * 100 + pin + events; }');
  c.run(5 * MS); c.hold(14, true); c.run(MS); expect(box(c, 'seen')).toBe(18);
  c.hold(14, false); c.run(MS); expect(box(c, 'seen')).toBe(1822);
  const off = chipFor(`${IRQ()} gpio_set_irq_enabled(14, GPIO_IRQ_EDGE_FALL, false);\nsleep_ms(100);`, COUNTS);
  off.run(5 * MS); off.hold(14, true); off.run(MS); expect(box(off, 'n')).toBe(0);
});

test('an interrupt leaves the sum it broke into alone', () => {
  const c = chipFor(`${IRQ()}\nint t = 0;\nwhile (true) { t = twice(1 + twice(3)); sleep_us(7); }`, `${COUNTS}\nint twice(int a) { return a * 2; }`);
  c.run(MS);
  for (let i = 0; i < 200; i++) { c.hold(14, i % 2 === 0); c.run(137); }
  expect(box(c, 'n')).toBe(100); expect(c.stopped).toBeNull();
  while (c.inside !== 'main') c.step();
  expect(box(c, 't')).toBe(14);
});

test('a change during an interrupt waits its turn', () => {
  const c = chipFor(`${IRQ()}\nsleep_ms(100);`, 'volatile int n = 0;\nvoid hit(uint pin, uint32_t events) { n++; for (int i = 0; i < 100; i++) { } }');
  c.run(MS); c.hold(14, true); c.run(MS); c.hold(14, false); c.run(100); c.hold(14, true);
  c.run(500); expect(box(c, 'n')).toBe(1); c.run(10 * MS); expect(box(c, 'n')).toBe(2);
});

test('sleeping inside an interrupt stops the chip, as on the real one', () => {
  const c = chipFor(`${IRQ()}\nsleep_ms(100);`, 'void hit(uint pin, uint32_t events) { sleep_ms(50); }');
  c.run(MS); c.hold(14, true); c.run(MS);
  expect(c.stopped).toMatchObject({ crashed: true }); expect(c.stopped!.says).toContain('sleep inside an interrupt');
});

test('a switch that chatters falls five times for one press and release', () => {
  const press = (chatters: boolean) => {
    const c = chipFor(`${IRQ()}\nwhile (true) { }`, COUNTS);
    c.run(MS); c.hold(14, true, chatters); c.run(100 * MS); const down = box(c, 'n');
    c.hold(14, false, chatters); c.run(100 * MS);
    return [down, box(c, 'n'), c.level(14)];
  };
  expect(press(true)).toEqual([3, 5, 1]); expect(press(false)).toEqual([1, 1, 1]);
});

test('without volatile, a loop that could not change a variable never looks at it again', () => {
  const after = (kind: string, loop: string) => {
    const c = chipFor(`${IRQ()}\nint seen = 0;\n${loop}`, `${kind} int n = 0;\nvoid hit(uint pin, uint32_t events) { n++; }\nvoid look() { sleep_ms(1); }`);
    c.run(MS); c.hold(14, true); c.run(20 * MS);
    return [box(c, 'n'), box(c, 'seen')];
  };
  const spin = 'while (n == 0) { }\nseen = n;\nsleep_ms(99);';
  expect(after('volatile', spin)).toEqual([1, 1]); expect(after('', spin)).toEqual([1, 0]);
  expect(after('', 'for (;;) { seen = n; }')).toEqual([1, 0]);
  expect(after('', 'while (n == 0) { sleep_ms(1); }\nseen = n;\nsleep_ms(99);')).toEqual([1, 1]); // it can't see inside sleep_ms, so it has to look
  expect(after('', 'while (n == 0) { look(); }\nseen = n;\nsleep_ms(99);')).toEqual([1, 1]);
  expect(after('', 'while (true) { while (n == seen) { } seen = n; gpio_put(15, 1); }')).toEqual([1, 0]);
});

test('a loop that changes a plain variable itself is not affected', () => {
  const c = chipFor('while (n < 5) { n++; }\nint after = n;\nsleep_ms(1);', 'int n = 0;');
  c.run(MS); expect(box(c, 'after')).toBe(5);
});

test('one line skips a loop that is only waiting, but not an interrupt', () => {
  const c = chipFor('uint32_t last = time_us_32();\nwhile (time_us_32() - last < 1000000) { }\nint a = 1;');
  c.step(); c.step(); expect(c.line).toBe(6); expect(c.now).toBeGreaterThanOrEqual(1000 * MS); expect(c.now).toBeLessThan(1001 * MS);
  const d = chipFor(`${IRQ()}\nwhile (true) { }\n`, COUNTS);
  for (let i = 0; i < 4; i++) d.step();
  const lines = d.lines; d.hold(14, true, true); d.step();
  expect(d.inside).toBe('hit'); expect(d.lines).toBe(lines); expect(box(d, 'n')).toBe(0); // it has only arrived
  d.step(); expect(d.inside).toBe('main'); expect(d.line).toBe(6); expect(box(d, 'n')).toBe(1);
  d.step(); expect(d.inside).toBe('main'); d.step(); expect(d.inside).toBe('hit'); // the next bounce
  const e = chipFor('while (true) { }'); e.step(); expect(e.now).toBeLessThan(5000 * MS); // it gives up in the end
});
