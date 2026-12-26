// Several jobs at once: tasks that take turns, a second core, the locks and queues between them, and sleep.
import { expect, test } from 'vitest';
import { createChip, type Chip } from './chip';
import { compile } from './compile';
import type { World } from './world';

const MS = 1000, HEADERS = ['FreeRTOS', 'task', 'semphr', 'queue', 'pico/stdlib', 'pico/multicore', 'pico/mutex', 'pico/sleep', 'hardware/timer', 'hardware/sync'].map(h => `#include "${h}.h"`).join('\n');
function chipFor(source: string, world?: World): Chip {
  const got = compile(`${HEADERS}\n${source}`); // it starts on line 11
  if ('mistake' in got) throw new Error(`line ${got.mistake.line}: ${got.mistake.says}`);
  return createChip(got.program, world);
}
const says = (source: string) => { const got = compile(source.includes('#include') ? source : `${HEADERS}\n${source}`); return 'mistake' in got ? got.mistake.says : 'fine'; };
const box = (c: Chip, name: string) => c.memory().find(m => m.name === name)?.value;
const OUT = 'gpio_init(15); gpio_set_dir(15, GPIO_OUT); gpio_init(16); gpio_set_dir(16, GPIO_OUT);';
const task = (name: string, body: string) => `void ${name}(void *unused) { while (true) { ${body} } }`, make = (name: string, priority: number, stack = 256) => `xTaskCreate(${name}, "${name}", ${stack}, NULL, ${priority}, NULL);`;
const START = 'vTaskStartScheduler();', delay = (ms: number) => `vTaskDelay(pdMS_TO_TICKS(${ms}));`;

test('two tasks run side by side, each as if it had the chip to itself', () => {
  const c = chipFor(`volatile int a = 0; volatile int b = 0;\n${task('one', `a++; ${delay(10)}`)}\n${task('two', `b++; ${delay(25)}`)}\nint main() { ${make('one', 1)} ${make('two', 1)} ${START} a = 1000; }`);
  c.run(1000 * MS); expect(box(c, 'a')).toBe(100); expect(box(c, 'b')).toBe(40); // main never gets past the scheduler
  expect(c.jobs().map(j => [j.name, j.is])).toEqual([['one', 'asleep'], ['two', 'asleep']]);
});

test('nothing runs until the scheduler starts, and then the most important task goes first', () => {
  const c = chipFor(`volatile int n = 0;\n${task('low', 'gpio_put(15, 1);')}\n${task('high', `gpio_put(16, 1); while (time_us_32() < 50000) { } ${delay(20)}`)}\nint main() { ${OUT} ${make('low', 1)} ${make('high', 2)}\nsleep_ms(20);\n${START} }`);
  c.run(19 * MS); expect([c.level(15), c.level(16)]).toEqual([0, 0]); c.run(20 * MS); expect([c.level(15), c.level(16)]).toEqual([0, 1]); expect(c.jobs().map(j => j.is)).toEqual(['ready', 'running']);
  c.run(15 * MS); expect(c.level(15)).toBe(1); // it had to wait until the other one slept
});

test('equals take turns, a thousandth of a second each', () => {
  const c = chipFor(`volatile int a = 0; volatile int b = 0;\n${task('one', 'a++;')}\n${task('two', 'b++;')}\nint main() { ${make('one', 1)} ${make('two', 1)} ${START} }`); c.run(100 * MS);
  expect(box(c, 'a')! / box(c, 'b')!).toBeGreaterThan(0.9); expect(box(c, 'a')! / box(c, 'b')!).toBeLessThan(1.1); expect(c.turns.length).toBeGreaterThan(95); expect(c.turns.length).toBeLessThan(105);
});

test('a more important task cuts in as soon as it wakes, even on one that is only waiting for the printer', () => {
  const c = chipFor(`#include <stdio.h>\n${task('chatty', 'printf("a long line, again and again and again\\n");')}\n${task('quick', `gpio_put(15, 1); gpio_put(15, 0); ${delay(10)}`)}\nint main() { ${OUT} stdio_uart_init_full(uart0, 9600, 12, -1); ${make('chatty', 1)} ${make('quick', 2)} ${START} }`); c.run(500 * MS);
  const at = c.edges.filter(e => e.pin === 15 && e.level).map(e => e.at / MS); expect(at.length).toBeGreaterThan(45); at.forEach((t, i) => { if (i) expect(t - at[i - 1]!).toBeCloseTo(10, 0); });
});

const ADD = 'void add() { for (int i = 0; i < 2000; i++) { total++; } }';
test('two jobs that add to one number at once lose some, unless there is a lock', () => {
  const both = (more: string, add = ADD) => { const c = chipFor(`volatile int total = 0; volatile bool done = false; mutex_t lock;\n${add}\nvoid other() { add(); done = true; }\nint main() { mutex_init(&lock); multicore_launch_core1(other); ${more} add(); while (!done) { }\nint sum = total;\nwhile (true) { sleep_ms(1); } }`); c.run(600 * MS); return box(c, 'sum'); };
  const lossy = both('')!; expect(lossy).toBeLessThan(4000); expect(lossy).toBeGreaterThan(2000);
  expect(both('', ADD.replace('total++;', 'mutex_enter_blocking(&lock); total++; mutex_exit(&lock);'))).toBe(4000);
  expect(both('', ADD.replace('total++;', 'uint32_t s = save_and_disable_interrupts(); total++; restore_interrupts(s);'))).toBeLessThan(4000); // that only stops its own core
});

test('the second core runs at the same time, and can be sent numbers', () => {
  const c = chipFor(`volatile int got = 0;\nvoid other() { while (true) { got = multicore_fifo_pop_blocking(); multicore_fifo_push_blocking(got * 2); } }\nint main() { multicore_launch_core1(other); sleep_ms(5); bool early = multicore_fifo_rvalid(); multicore_fifo_push_blocking(21);\nint back = multicore_fifo_pop_blocking();\nwhile (true) { sleep_ms(1); } }`); c.run(4 * MS);
  expect(c.jobs().map(j => [j.name, j.is])).toEqual([['core 0', 'running'], ['core 1', 'waiting']]); c.run(10 * MS); expect([box(c, 'early'), box(c, 'got'), box(c, 'back')]).toEqual([0, 21, 42]);
});

const LOCKS = 'SemaphoreHandle_t a; SemaphoreHandle_t b;', TAKE = (x: string) => `xSemaphoreTake(${x}, portMAX_DELAY);`, GIVE = (x: string) => `xSemaphoreGive(${x});`;
test('two tasks that take two locks in opposite orders can wait for each other for ever', () => {
  const run = (second: string) => { const c = chipFor(`${LOCKS} volatile int n = 0;\n${task('one', `${TAKE('a')} ${delay(5)} ${TAKE('b')} n++; ${GIVE('b')} ${GIVE('a')} ${delay(5)}`)}\n${task('two', `${second} n++; ${GIVE('a')} ${GIVE('b')} ${delay(5)}`)}\nint main() { a = xSemaphoreCreateMutex(); b = xSemaphoreCreateMutex(); ${make('one', 1)} ${make('two', 1)} ${START} }`); c.run(500 * MS); return c; };
  const stuck = run(`${TAKE('b')} ${delay(5)} ${TAKE('a')}`); expect(box(stuck, 'n')).toBe(0); expect(stuck.jobs().map(j => [j.is, stuck.holder(j.on!)])).toEqual([['waiting', { name: 'b', owner: 'two' }], ['waiting', { name: 'a', owner: 'one' }]]);
  expect(box(run(`${TAKE('a')} ${delay(5)} ${TAKE('b')}`), 'n')).toBeGreaterThan(40);
});

test('waiting for a lock can have a limit, and only its holder can give it back', () => {
  const c = chipFor(`${LOCKS} volatile int gave = 9; volatile int got = 9;\n${task('one', `${TAKE('a')} ${delay(100)}`)}\n${task('two', `${delay(5)} gave = xSemaphoreGive(a); got = xSemaphoreTake(a, pdMS_TO_TICKS(20)); gpio_put(15, 1); ${delay(1000)}`)}\nint main() { ${OUT} a = xSemaphoreCreateMutex(); ${make('one', 1)} ${make('two', 1)} ${START} }`); c.run(20 * MS); expect(c.level(15)).toBe(0); c.run(10 * MS); expect(c.level(15)).toBe(1); expect([box(c, 'gave'), box(c, 'got')]).toEqual([0, 0]);
});

test('whoever holds a lock is lent the importance of whoever is waiting for it', () => {
  // the middle one never stops. Without the loan, the low one could never finish and give the lock back
  const c = chipFor(`${LOCKS}\n${task('low', `${TAKE('a')} for (int i = 0; i < 400; i++) { } ${GIVE('a')} ${delay(500)}`)}\n${task('middle', `${delay(2)} while (true) { }`)}\n${task('high', `${delay(3)} ${TAKE('a')} gpio_put(15, 1); ${GIVE('a')} ${delay(500)}`)}\nint main() { ${OUT} a = xSemaphoreCreateMutex(); ${make('low', 1)} ${make('middle', 2)} ${make('high', 3)} ${START} }`); c.run(60 * MS); expect(c.level(15)).toBe(1);
});

test('a queue passes things on in order, and makes the sender wait when it is full', () => {
  const c = chipFor(`QueueHandle_t q; volatile int sum = 0; volatile int sent = 0;\n${task('maker', `for (int i = 1; i <= 6; i++) { xQueueSend(q, &i, portMAX_DELAY); sent = i; } while (true) { ${delay(100)} }`)}\n${task('user', `int got = 0; ${delay(20)} while (xQueueReceive(q, &got, pdMS_TO_TICKS(50))) { sum = sum * 10 + got; }  while (true) { ${delay(100)} }`)}\nint main() { q = xQueueCreate(3, sizeof(int)); ${make('maker', 1)} ${make('user', 1)} ${START} }`);
  c.run(10 * MS); expect(box(c, 'sent')).toBe(3); expect(c.jobs()[0]!.is).toBe('waiting'); c.run(100 * MS); expect(box(c, 'sum')).toBe(123456);
});

test('an interrupt runs before any task, and cannot wait', () => {
  const above = (body: string) => `volatile int n = 0; ${LOCKS}\nvoid pressed(uint pin, uint32_t e) { ${body} }\n${task('busy', '')}\nint main() { a = xSemaphoreCreateMutex(); gpio_init(14); gpio_pull_up(14); gpio_set_irq_enabled_with_callback(14, GPIO_IRQ_EDGE_FALL, true, &pressed); ${make('busy', 5)} ${START} }`;
  const c = chipFor(above('n++;')); c.run(10 * MS); c.hold(14, true); c.run(MS); expect(box(c, 'n')).toBe(1); expect(c.jobs().map(j => j.name)).toEqual(['busy']);
  const d = chipFor(above(TAKE('a'))); d.run(10 * MS); d.hold(14, true); d.run(MS); expect(d.stopped!.says).toContain("uses a lock inside an interrupt");
});

test('what goes wrong with tasks is explained', () => {
  const crash = (source: string) => { const c = chipFor(source); c.run(50 * MS); return c.stopped?.says ?? 'fine'; };
  expect(crash(`void once(void *unused) { int a = 1; }\nint main() { ${make('once', 1)} ${START} }`)).toContain('once has come to its end. A task has to go round for ever');
  expect(crash(`${task('big', 'int list[300]; list[0] = 1;')}\nint main() { ${make('big', 1)} ${START} }`)).toContain('big was only given 1024'); expect(crash(`int main() { ${delay(5)} }`)).toContain('nobody is sharing out the turns yet');
  expect(crash(`${LOCKS}\n${task('t', TAKE('a'))}\nint main() { ${make('t', 1)} ${START} }`)).toContain("uses a lock that hasn't been made yet"); expect(crash(`int main() { ${START} }`)).toContain("xTaskCreate hasn't made any");
});

test('one step goes on to the next line of whichever job runs next', () => {
  const c = chipFor(`volatile int n = 0;\nvoid one(void *unused) {\nwhile (true) {\nn++;\n${delay(5)}\n}\n}\nvoid two(void *unused) {\nwhile (true) {\nn += 10;\n${delay(5)}\n}\n}\nint main() {\n${make('one', 1)}\n${make('two', 1)}\n${START}\n}`);
  const seen: [string, number | null][] = []; for (let i = 0; i < 9; i++) { c.step(); seen.push([c.inside, c.line]); } expect(seen).toEqual([['main', 26], ['main', 27], ['one', 13], ['one', 14], ['one', 15], ['two', 19], ['two', 20], ['two', 21], ['one', 13]]);
});

test('a program with several jobs can be told to stop at a line of any of them', () => {
  const c = chipFor(`volatile int n = 0;\nvoid other() {\nwhile (true) {\nn++;\nsleep_ms(2);\n}\n}\nint main() {\nmulticore_launch_core1(other);\nwhile (true) { sleep_ms(1); }\n}`), stops = new Set([14]);
  expect(c.run(100 * MS, stops)).toBe(true); expect(c.line).toBe(14); expect(c.inside).toBe('other'); const { now } = c; expect(c.run(100 * MS, stops)).toBe(true); expect(c.now - now).toBeGreaterThan(1.9 * MS); expect(box(c, 'n')).toBe(1);
});

const WOKE = 'void woke(uint alarm) { hardware_alarm_set_callback(alarm, NULL); hardware_alarm_unclaim(alarm); }', NAP = (ms: number) => `sleep_run_from_xosc(); sleep_goto_sleep_for(${ms}, woke); sleep_power_up();`;
test('a chip that sleeps uses far less, and wakes on time', () => {
  const mA = (body: string) => { const c = chipFor(`${WOKE}\nint main() { while (true) { ${body} } }`); c.run(10_000 * MS); return c.used / c.now; };
  expect(mA('')).toBeCloseTo(20, 1); expect(mA('sleep_ms(100);')).toBeCloseTo(15, 0); expect(mA(NAP(100))).toBeCloseTo(1.3, 0);
  const c = chipFor(`${WOKE}\nint main() { ${NAP(500)}\nuint32_t t = time_us_32();\nwhile (true) { } }`); c.run(400 * MS); expect(c.asleep).toBe('lightly'); c.run(200 * MS); expect(c.asleep).toBe('no'); expect(box(c, 't')).toBeGreaterThan(500 * MS); expect(box(c, 't')).toBeLessThan(501 * MS);
});

test('a watchdog or a power cut clears every job away, and they all start again', () => {
  const tasks = (body: string, first = '') => chipFor(`#include "hardware/watchdog.h"\n${LOCKS} volatile int n = 0;\n${task('one', `${TAKE('a')} n++; ${body}`)}\nint main() { a = xSemaphoreCreateMutex(); ${first} ${make('one', 1)} ${START} }`);
  const c = tasks('while (true) { }', 'watchdog_enable(100, true);'); c.run(250 * MS); expect(c.restarts).toBe(2); expect(box(c, 'n')).toBe(1); expect(c.jobs().map(j => [j.name, j.is])).toEqual([['one', 'running']]); expect(c.stopped).toBeNull();
  const d = tasks(`${GIVE('a')} ${delay(10)}`); d.run(95 * MS); expect(box(d, 'n')).toBe(10); d.cut(); expect(d.jobs()).toEqual([]); d.run(50 * MS); d.power(); d.run(35 * MS); expect(box(d, 'n')).toBe(4); expect(d.jobs()).toHaveLength(1);
});

test('alarms have to be given back, and there are only so many', () => {
  const c = chipFor(`${WOKE.replace('hardware_alarm_unclaim(alarm);', '')}\nint main() { while (true) { ${NAP(10)} } }`); c.run(100 * MS); expect(c.stopped!.says).toContain("needs an alarm to wake it, and they're all in use"); expect(c.now).toBeGreaterThan(30 * MS);
});

test('in the deepest sleep only a pin can wake it, and the clock has stopped', () => {
  const c = chipFor(`int main() { gpio_init(14); gpio_pull_up(14); sleep_run_from_xosc();\nsleep_goto_dormant_until_pin(14, true, false);\nsleep_power_up(); uint32_t t = time_us_32();\nwhile (true) { } }`); c.run(3000 * MS); expect(c.asleep).toBe('deeply'); expect(c.used / c.now).toBeCloseTo(0.8, 1);
  c.hold(14, true); c.run(MS); expect(c.asleep).toBe('no'); expect(box(c, 't')).toBeLessThan(MS); // three seconds went by, and it doesn't know
});

test('the new words are checked like the old ones', () => {
  expect(says('#include "task.h"\nint main() { }')).toBe('"FreeRTOS.h" has to be included before "task.h".'); expect(says('#include "pico/stdlib.h"\nint main() { mutex_t m; mutex_init(&m); }')).toContain('mutex_init comes from pico/mutex.h');
  expect(says('void t() { }\nint main() { xTaskCreate(t, "t", 256, NULL, 1, NULL); }')).toContain('has to start void t(void *unused)'); expect(says(`${task('t', '')}\nint main() { xTaskCreate(t, 5, 256, NULL, 1, NULL); }`)).toContain('needs a name in quotes here');
  expect(says('int main() { int m = 0; mutex_init(&m); }')).toContain("m isn't a lock"); expect(says('int main() { int n = sizeof(uint16_t) + sizeof(int); int list[3]; n = sizeof(list); }')).toBe('fine'); expect(says('void w() { }\nint main() { sleep_goto_sleep_for(5, w); }')).toContain('void w(uint alarm)');
  expect(chipFor('mutex_t m; SemaphoreHandle_t s;\nint main() { sleep_ms(5); }').memory()).toEqual([]);
});
