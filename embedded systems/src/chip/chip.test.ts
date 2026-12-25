import { expect, test } from 'vitest';
import { createChip, share, type Chip } from './chip';
import { compile } from './compile';
import { createPrinter, type World } from './world';

const MS = 1000;
function chipFor(body: string, above = '', world?: World): Chip {
  const got = compile(`#include "pico/stdlib.h"\n${above}\nint main() {\n${body}\n}`); // the body starts on line 4
  if ('mistake' in got) throw new Error(`line ${got.mistake.line}: ${got.mistake.says}`);
  return createChip(got.program, world);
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
  c.step(); expect(c.line).toBe(5); expect(c.memory()).toEqual([{ name: 'n', value: 1, type: 'int', shows: '1' }]);
  c.step(); expect(c.line).toBe(6); expect(c.now).toBeGreaterThan(500 * MS);
  c.step(); expect(c.line).toBe(2); expect(c.memory()).toEqual([{ name: 'a', value: 1, type: 'int', shows: '1' }]); // into the function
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

// ---- fast pulses, measuring, printing and talking

const PWM = '#include "hardware/pwm.h"', DIM = (wrap: number, level: number) => `gpio_set_function(15, GPIO_FUNC_PWM);\npwm_set_wrap(7, ${wrap});\npwm_set_enabled(pwm_gpio_to_slice_num(15), true);\npwm_set_gpio_level(15, ${level});\nsleep_ms(500);`;

test('a counter keeps a pin on for part of the time', () => {
  const at = (wrap: number, level: number) => { const c = chipFor(DIM(wrap, level), PWM); c.run(100 * MS); return [c.level(15), share(c, 15, 40 * MS)]; };
  expect(at(99, 25)).toEqual([0.25, 0.25]); expect(at(99, 100)).toEqual([1, 1]); expect(at(4, 25)).toEqual([1, 1]); expect(at(99, 0)).toEqual([0, 0]);
  expect(at(999, 100)[0]).toBeCloseTo(0.1); expect(at(99, -1)[0]).toBe(1); // a level can't be below 0, so it wraps to a huge one
  const c = chipFor(DIM(99, 25), PWM); c.run(100 * MS); expect(c.counter(15)).toEqual({ wrap: 99, level: 25, on: true }); expect(c.counter(14)).toBeNull();
  const seen = chipFor(`${DIM(99, 25).replace('sleep_ms(500);', '')}\nint on = 0;\nfor (int i = 0; i < 1000; i++) { on += gpio_get(15); sleep_us(7); }\nsleep_ms(500);`, PWM);
  seen.run(100 * MS); expect(seen.memory().find(m => m.name === 'on')!.value).toBeGreaterThan(150); expect(seen.memory().find(m => m.name === 'on')!.value).toBeLessThan(350);
});

test('changing the counter is on the strip, even though its pulses are far too quick for it', () => {
  const c = chipFor(`${DIM(99, 25)}\npwm_set_gpio_level(15, 75);\nsleep_ms(500);`, PWM);
  c.run(900 * MS); expect(c.edges.map(e => e.level)).toEqual([0.25, 0.75]);
});

const ADC = '#include "hardware/adc.h"';
test('measuring gives a slightly different number each time, close to the truth', () => {
  const c = chipFor('adc_init(); adc_gpio_init(26); adc_select_input(0);\nint seen[200];\nfor (int i = 0; i < 200; i++) seen[i] = adc_read();\nint sum = 0;\nfor (int i = 0; i < 200; i++) sum += seen[i];\nsleep_ms(99);', ADC, { millivolts: pin => (pin === 26 ? 1650 : 0) });
  c.run(40 * MS); const mean = c.memory().find(m => m.name === 'sum')!.value / 200; expect(Math.abs(mean - 2048)).toBeLessThan(3);
  expect(c.memory().find(m => m.name === 'seen')!.shows).toMatch(/^20[345]\d(, 20[345]\d){7}, \u2026$/); expect(new Set(c.memory().find(m => m.name === 'seen')!.shows.split(' ')).size).toBeGreaterThan(4);
  const off = chipFor('int a = adc_read();', ADC); off.run(MS); expect(off.stopped).toMatchObject({ crashed: true }); expect(off.stopped!.says).toContain('adc_init');
});

const UART = '#include <stdio.h>', printed = (body: string, baud = 9600) => {
  const printer = createPrinter(12, baud), c = chipFor(body, UART, { printer });
  c.run(400 * MS);
  return { text: printer.text(c.now), c };
};
const START = (baud: number, pin = 12) => `stdio_uart_init_full(uart0, ${baud}, ${pin}, -1);`;
test('the printer prints what it hears', () => {
  expect(printed(`${START(9600)}\nprintf("Hour %d: %3d|%-3d|%03d %x %c%%\\n", 7, 5, 6, -4, 255, 65);\nprintf("ok");`).text).toBe('Hour 7:   5|6  |-04 ff A%\nok');
  const wrong = printed(`${START(115200)}\nfor (int i = 0; i < 20; i++) printf("Hour %d\\n", i);`).text; // twelve times too fast
  expect(wrong).not.toContain('Hour'); expect(wrong.length).toBeGreaterThan(3); expect(wrong.length).toBeLessThan(40);
  expect(printed(`${START(9600, 13)}\nprintf("hello");`).text).toBe(''); // that pin can only listen
  expect(printed('printf("hello");').text).toBe('');
});

test('printing takes time, and a full queue makes the program wait', () => {
  const quick = printed(`${START(9600)}\nprintf("0123456789");\nuint32_t t = time_us_32();\nsleep_ms(900);`).c; expect(quick.memory()[0]!.value).toBeLessThan(MS);
  const slow = printed(`${START(9600)}\nfor (int i = 0; i < 8; i++) printf("0123456789");\nuint32_t t = time_us_32();\nsleep_ms(900);`).c;
  expect(slow.memory()[0]!.value).toBeGreaterThan(48 * MS); expect(slow.memory()[0]!.value).toBeLessThan(55 * MS); // all but 32 of 80 letters, at about a thousandth of a second each
});

const I2C = '#include "hardware/i2c.h"\nuint8_t data[2];\nuint8_t reg = 1;', BUS = 'i2c_init(i2c0, 100000); gpio_set_function(4, GPIO_FUNC_I2C); gpio_set_function(5, GPIO_FUNC_I2C); gpio_pull_up(4); gpio_pull_up(5);';
const TALK = (address: string) => `int sent = i2c_write_blocking(i2c0, ${address}, &reg, 1, true);\nint got = i2c_read_blocking(i2c0, ${address}, data, 2, false);\nsleep_ms(9);`;
const sensor = { sda: 4, scl: 5, address: 0x48, register: (n: number) => [0x57, 0x01, 0x2c][n] ?? 0xff };
test('a sensor on the bus answers to its own address, and nobody answers to another', () => {
  const c = chipFor(`${BUS}\n${TALK('0x48')}`, I2C, { sensor }); c.run(3 * MS);
  expect(Object.fromEntries(c.memory().map(m => [m.name, m.shows]))).toMatchObject({ sent: '1', got: '2', data: '1, 44' });
  expect(c.messages.map(m => [m.address, m.reads, m.answered, m.bytes])).toEqual([[0x48, false, true, [1]], [0x48, true, true, [1, 0x2c]]]);
  expect(c.level(4)).toBe(1); expect(c.level(5)).toBe(1); expect(c.edges.filter(e => e.pin === 5).length).toBeGreaterThan(80); // the clock really ticks
  const d = chipFor(`${BUS}\n${TALK('0x90')}`, I2C, { sensor }); d.run(3 * MS);
  expect(d.memory().find(m => m.name === 'sent')!.value).toBe(-1); expect(d.messages[0]).toMatchObject({ address: 0x10, answered: false, bytes: [] }); // its top bit has gone
});

test('a bus that is not ready makes the chip wait for ever, and it says why', () => {
  const says = (setUp: string, talk = TALK('0x48')) => { const c = chipFor(`${setUp}\n${talk}`, I2C, { sensor }); c.run(3 * MS); return c.stopped?.says ?? ''; };
  expect(says(BUS.replace('gpio_pull_up(5);', ''))).toContain('gpio_pull_up'); expect(says(BUS.replace('i2c_init(i2c0, 100000);', ''))).toContain('i2c_init'); expect(says(BUS.replace('gpio_set_function(5, GPIO_FUNC_I2C);', ''))).toContain('both of its pins');
  expect(says(BUS, 'i2c_read_blocking(i2c0, 0x48, data, 3, false);')).toContain('only has room for 2');
});

test('going past the end of a list stops the chip, and says a real one would not', () => {
  const c = chipFor('int a[4];\nfor (int i = 0; i <= 4; i++) a[i] = i;'); c.run(9 * MS);
  expect(c.stopped).toMatchObject({ crashed: true }); expect(c.stopped!.says).toMatch(/^Line 5 uses a\[4\], but a only goes from 0 to 3\. A real chip wouldn't stop you/);
});

test('it can be told to stop at a line, then carry on', () => {
  const c = chipFor('int n = 0;\nwhile (true) {\nn++;\nsleep_ms(10);\n}'), at = new Set([6]);
  expect(c.run(100 * MS, at)).toBe(true); expect(c.line).toBe(6); expect(c.memory()[0]!.value).toBe(0);
  expect(c.run(100 * MS, at)).toBe(true); expect(c.memory()[0]!.value).toBe(1); expect(c.now).toBeLessThan(11 * MS);
  c.step(); c.step(); c.step(); expect(c.line).toBe(6); c.carryOn(); expect(c.run(5 * MS, at)).toBe(false);
  expect(c.run(100 * MS)).toBe(false);
});
