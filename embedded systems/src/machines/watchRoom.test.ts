// What the watch room's trials make of a program: the fault, several repairs, and near misses.
import { expect, test } from 'vitest';
import { beacon, mended, NAP } from './beacon';
import { desk } from './desk';
import { harbour, ordered } from './harbour';
import { ships } from './ships';
import type { Machine } from '../game/game';
import { change, trial, WATCH_ROOM } from './testing';
import { winter } from './winter';

type Swap = [from: string, to: string];

test('every word a trial can give has something for the card to say', () => {
  const words: [Machine, string[]][] = [
    [desk, ['late', 'deaf', 'rings', 'blank', 'crashes']], [ships, ['slips', 'stops', 'misses', 'few', 'silent', 'crashes']], [harbour, ['jams', 'cut', 'missed', 'no fog', 'late', 'silent', 'crashes']],
    [beacon, ['eats', 'dozes', 'changed', 'runs out', 'sleeps on', 'dark', 'crashes']], [winter, ['dark', 'blinks', 'glows', 'lit by day', 'silent', 'chatters', 'runs down', 'runs out', 'crashes']],
  ];
  for (const [m, all] of words) for (const word of all) expect(m.instead(word), `${m.id}: ${word}`).toMatch(/^[A-Z].*\.$/);
});

test('watch desk: as found, the bell is late', () => expect(trial(desk, desk.program)).toBe('late'));
const [TASK, STARTS] = WATCH_ROOM.desk as [Swap, Swap];
test('watch desk: tasks work, and so do an interrupt and a chopped-up screen', () => {
  expect(change(desk, TASK, STARTS)).toBe('works');
  expect(change(desk, ['// the whole screen', 'void pressed(uint pin, uint32_t events) {\n  watch_button();\n}\n\n// the whole screen'], ['  set_up();\n', '  set_up();\n  gpio_set_irq_enabled_with_callback(\n    BUTTON, GPIO_IRQ_EDGE_FALL |\n    GPIO_IRQ_EDGE_RISE, true, &pressed);\n'])).toBe('works');
  expect(change(desk, ['  for (int row = 1; row <= 8; row++) {\n', '  for (int row = 1; row <= 8; row++) {\n    watch_button();\n']) ).toBe('works');
});
test('watch desk: near misses are told apart', () => {
  expect(change(desk, TASK, [STARTS[0], STARTS[1].replace('NULL, 2', 'NULL, 0')])).toBe('late'); // the wrong way round
  expect(change(desk, TASK, [STARTS[0], STARTS[1].replace('  vTaskStartScheduler();\n', '')])).toBe('deaf');
  expect(change(desk, [TASK[0], TASK[1].replace('    vTaskDelay(pdMS_TO_TICKS(10));\n', '')], STARTS)).toBe('blank');
  expect(change(desk, ['    redraw();\n', ''])).toBe('blank'); expect(change(desk, ['!gpio_get(BUTTON)', 'gpio_get(BUTTON)'])).toBe('rings');
});

test('ship counter: as found, the total slips', () => expect(trial(ships, ships.program)).toBe('slips'));
const LOCK = WATCH_ROOM.ships as Swap[];
test('ship counter: a lock works, and so does having nothing to share', () => {
  expect(change(ships, ...LOCK)).toBe('works');
  expect(change(ships, ['north, south, total', 'north, south, north + south'])).toBe('works');
  // a queue: only one core ever touches the total
  expect(change(ships, ['      south++;\n      total++;', '      south++;\n      multicore_fifo_push_blocking(1);'], ['    // once a second', '    while (multicore_fifo_rvalid()) total += multicore_fifo_pop_blocking();\n    // once a second'])).toBe('works');
});
test('ship counter: near misses are told apart', () => {
  expect(change(ships, ...LOCK.slice(0, 4))).toBe('slips'); // only one of them uses it
  expect(change(ships, ['stdlib.h"', 'stdlib.h"\n#include "hardware/sync.h"'], ...['south', 'north'].map((side): Swap => [`${side}++;\n      total++;`, `${side}++;\n      uint32_t s = save_and_disable_interrupts();\n      total++;\n      restore_interrupts(s);`]))).toBe('slips'); // that only stops its own core
  expect(change(ships, ...LOCK, ['mutex_exit(&lock);', ''])).toBe('stops'); expect(change(ships, ['  multicore_launch_core1(watch_south);\n', ''])).toBe('stops');
  expect(change(ships, ['      printf(', '      if (false) printf('])).toBe('silent');
});

test('harbour alarm: as found, it jams', () => expect(trial(harbour, harbour.program)).toBe('jams'));
const T = (x: string) => `    xSemaphoreTake(${x}, portMAX_DELAY);\n`, G = (x: string) => `    xSemaphoreGive(${x});\n`, without = (...lines: string[]) => trial(harbour, lines.reduce((s, line) => s.replaceAll(line, ''), harbour.program));
test('harbour alarm: one order works, whichever it is, and so does one lock', () => {
  expect(change(harbour, ...WATCH_ROOM.harbour!)).toBe('works');
  expect(change(harbour, [`${T('horn')}    gpio_put(HORN, 1);\n    wait_ms(300);  // the horn wakes up\n${T('lamp')}`, `${T('lamp')}${T('horn')}    gpio_put(HORN, 1);\n    wait_ms(300);\n`])).toBe('works');
  expect(change(harbour, [T('horn') + '    gpio_put(HORN, 1);\n    wait_ms(300);  // the horn wakes up\n' + T('lamp'), T('horn') + '    gpio_put(HORN, 1);\n    wait_ms(300);\n'], ['    gpio_put(HORN, 0);\n' + G('lamp'), '    gpio_put(HORN, 0);\n'], [T('lamp') + '    gpio_put(LAMP, 1);\n    wait_ms(300);  // the lamp warms up\n', ''], [T('horn') + '    for', T('horn') + '    gpio_put(LAMP, 1);\n    wait_ms(300);\n    for'], [G('horn') + G('lamp') + '  }', G('horn') + '  }'])).toBe('works');
  // trying for a while, and putting the first one back if it can't have the second
  expect(change(harbour, [T('lamp') + '    gpio_put(LAMP, 1);\n    wait_ms(300);  // the lamp warms up\n' + T('horn'), `    while (true) {\n${T('lamp')}      if (xSemaphoreTake(horn, pdMS_TO_TICKS(20))) break;\n${G('lamp')}      wait_ms(15);\n    }\n    gpio_put(LAMP, 1);\n    wait_ms(300);\n`])).toBe('works');
});
test('harbour alarm: near misses are told apart', () => {
  expect(without(T('lamp'), T('horn'), G('lamp'), G('horn'))).toBe('cut'); expect(without(T('lamp'), G('lamp'))).toBe('cut'); // no locks, or only the horn's
  expect(trial(harbour, ordered.replace('wait_ms(400)', 'wait_ms(3000)'))).toBe('late'); expect(trial(harbour, ordered.replace(`${G('horn')}${G('lamp')}  }`, `${G('horn')}  }`))).toBe('jams');
  expect(trial(harbour, ordered.replace('  xTaskCreate(fog_task, "fog",\n    256, NULL, 1, NULL);\n', ''))).toBe('no fog'); expect(trial(harbour, ordered.replace('  vTaskStartScheduler();\n', ''))).toBe('silent');
});

test('storm beacon: as found, it eats a battery a week', () => expect(trial(beacon, beacon.program)).toBe('eats'));
const GIVEN: Swap = ['int main() {', `${NAP}\n\nint main() {`];
test('storm beacon: sleeping through the long wait works, and so does sleeping through both', () => {
  expect(trial(beacon, mended)).toBe('works'); expect(change(beacon, GIVEN, ['wait_for(200)', 'nap(200)'], ['wait_for(4800)', 'nap(4800)'])).toBe('works'); expect(change(beacon, GIVEN, ['wait_for(200)', 'sleep_ms(200)'], ['wait_for(4800)', 'for (int i = 0; i < 4; i++) nap(1200)'])).toBe('works');
});
test('storm beacon: near misses are told apart', () => {
  expect(change(beacon, ['wait_for(4800)', 'sleep_ms(4800)'])).toBe('dozes'); expect(change(beacon, GIVEN, ['wait_for(200)', 'nap(200)'])).toBe('eats'); expect(change(beacon, GIVEN, ['wait_for(4800)', 'nap(9800)'])).toBe('changed');
  expect(trial(beacon, mended.replace('  hardware_alarm_unclaim(alarm);\n', ''))).toBe('runs out'); expect(trial(beacon, mended.replace('sleep_goto_sleep_for(ms, woke);', 'sleep_goto_dormant_until_pin(14, true, true);'))).toBe('sleeps on'); expect(trial(beacon, mended.replace('gpio_put(LAMP, 1);', ''))).toBe('dark');
});

const design = (loop: string, ...more: Swap[]) => change(winter, ['  while (true) {\n    // flash by night, and sleep\n\n    nap(100);\n', `  bool was = false;\n  while (true) {\n    bool dark = is_dark();\n${loop}\n    was = dark;\n`], ...more);
const FLASH = '    if (dark) { gpio_put(LAMP, 1); nap(50); gpio_put(LAMP, 0); }\n', CALL = '    if (dark && !was) call_home();\n';
test('winter buoy: how far a design has got is told apart', () => {
  expect(trial(winter, winter.program)).toBe('dark'); expect(design(FLASH + CALL + '    nap(5000);')).toBe('dark'); expect(design(FLASH.replace('if (dark) ', '') + '    nap(2000);')).toBe('lit by day'); expect(design(FLASH + '    nap(2000);')).toBe('silent');
  expect(design(FLASH + '    if (dark) call_home();\n    nap(2000);')).toBe('chatters'); expect(design(FLASH + CALL + '    sleep_ms(2000);')).toBe('runs down'); expect(design((FLASH + CALL).replace('nap(50)', 'nap(500)') + '    nap(2000);')).toBe('runs down');
});
test('winter buoy: a flash that is there, but too short or too long, is not called missing', () => {
  const lasting = (ms: number, more = '') => design(FLASH.replace('nap(50)', `nap(${ms})`) + more + '    nap(1700);'); expect([10, 30].map(ms => lasting(ms))).toEqual(['blinks', 'blinks']); expect([700, 1500].map(ms => lasting(ms))).toEqual(['glows', 'glows']); expect([45, 550].map(ms => lasting(ms))).toEqual(['silent', 'silent']);
  expect(design('    gpio_put(LAMP, dark);\n    nap(500);')).toBe('glows'); expect(winter.instead('blinks')).toContain('at least 40 ms'); expect(winter.instead('glows')).toContain('600 ms at most'); expect(winter.instead('dark')).not.toContain('nothing');
});
test('winter buoy: different designs pass', () => {
  expect(design(FLASH + CALL + '    nap(2000);')).toBe('works'); expect(design(FLASH.replace('nap(50)', 'nap(80)') + '    if (!dark && was) call_home();\n    nap(2200);')).toBe('works');
  expect(design('    if (dark) { gpio_put(LAMP, 1); sleep_ms(50); gpio_put(LAMP, 0); }\n' + CALL + '    nap(2000);')).toBe('works');
});
test('winter buoy: the list only ticks what is true', () => {
  const ticks = (t: string) => winter.brief!.checks(t).map(c => +c.done).join('');
  expect(['dark', 'crashes', 'lit by day', 'silent', 'chatters', 'runs down', 'works'].map(ticks)).toEqual(['0000', '0000', '1000', '1100', '1100', '1110', '1111']);
});
