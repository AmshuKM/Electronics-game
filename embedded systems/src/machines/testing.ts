// What the machines' tests share: trying a program, and playing a story by pressing things.
import { compile } from '../chip/compile';
import { NAP } from './beacon';
import { TWO_PLACES } from './controller';
import { TASKS } from './desk';
import { tested } from './fog';
import { AGREED } from './great';
import { GUARDED } from './remote';
import { pass, play, read, stepOf, type Action, type Game, type Machine } from '../game/game';

export const trial = (m: Machine, sheet: string) => {
  const got = compile(sheet);
  if ('mistake' in got) throw new Error(`line ${got.mistake.line}: ${got.mistake.says}\n${sheet}`);
  return m.trial(got.program);
};
/** The machine's own program with some of it changed. */
export const change = (m: Machine, ...swaps: [from: string | RegExp, to: string][]) => trial(m, swaps.reduce((s, [from, to]) => {
  const next = s.replace(from, to);
  if (next === s) throw new Error(`${from} isn't in the program`);
  return next;
}, m.program));
export const main = (body: string, above = '') => `#include "pico/stdlib.h"\n${above}\nint main() {\n  gpio_init(15); gpio_set_dir(15, GPIO_OUT); gpio_init(14); gpio_pull_up(14);\n${body}\n}`;

export const title = (g: Game) => read(stepOf(g).title, g), body = (g: Game) => read(stepOf(g).body, g);
export const act = (g: Game, ...actions: Action['type'][]) => actions.reduce((now, type) => play(now, { type } as Action), g);
export const wait = (g: Game, ms: number) => { for (let left = ms; left > 0; left -= 20) g = pass(g, Math.min(20, left) * 1000); return g; };
export const button = (g: Game, down: boolean) => play(g, { type: 'button', down });
export const press = (g: Game, ms = 120) => wait(button(wait(button(g, true), ms), false), 300);
export const steps = (g: Game, n: number) => { for (let i = 0; i < n; i++) g = play(g, { type: 'step' }); return g; };
export const choose = (g: Game, label: string) => {
  const index = stepOf(g).choices?.findIndex(c => c.label.startsWith(label)) ?? -1;
  if (index < 0) throw new Error(`"${label}" isn't on the card "${title(g)}"`);
  return play(g, { type: 'choose', index });
};
export const load = (g: Game, ...swaps: [string, string][]) => {
  const sheet = swaps.reduce((s, [from, to]) => { if (!s.includes(from)) throw new Error(`${from} isn't on the sheet`); return s.replace(from, to); }, g.sheet);
  return play(play(g, { type: 'write', sheet }), { type: 'load' });
};
export const box = (g: Game, name: string) => g.chip.memory().find(m => m.name === name)?.shows;
/** A repair for each of the engine room's machines. */
export const ENGINE_ROOM: Record<string, [string, string][]> = {
  winch: [["// pull until it's home", 'if (home) state = HOME;']], motor: [['int speed = ticks;', 'int speed = ticks;\n    power += (WANTED - speed) * 4;']],
  pump: [['stdlib.h"', 'stdlib.h"\n#include "hardware/watchdog.h"'], ['(PUMP, GPIO_OUT);', '(PUMP, GPIO_OUT);\n  watchdog_enable(1000, true);'], ['int down =', 'watchdog_update();\n    int down =']],
  crane: [["\n  lift(crate + 1);  // on to the next\n  printf(\"That's all of them\\n\");\n", ''], ['  lift(1);', '  for (int n = 1; true; n++) lift(n);']],
};
/** And for each of the radio room's. */
export const RADIO_ROOM: Record<string, [string, string][]> = {
  radio: [
    ['volatile uint8_t letter;\nvolatile bool fresh = false;', 'volatile uint8_t ring[64];\nvolatile int in = 0;\nint out = 0;'], ['  letter = uart_getc(uart1);\n  fresh = true;', '  ring[in] = uart_getc(uart1);\n  in = (in + 1) % 64;'],
    ['    while (!fresh) { }\n    fresh = false;\n    uint8_t c = letter;', '    while (out == in) { }\n    uint8_t c = ring[out];\n    out = (out + 1) % 64;'],
  ],
  chart: [['  while (true) {\n    fill(0);\n    wait_until_full();\n    draw(0);', '  int half = 0;\n  fill(half);\n  while (true) {\n    wait_until_full();\n    fill(1 - half);\n    draw(half);\n    half = 1 - half;']],
  link: [
    ['int length = uart_getc(uart1);', 'int length = uart_getc(uart1);\n  if (length != 2) return -1;\n  int sum = length;'], ['data[i] = uart_getc(uart1);', 'data[i] = uart_getc(uart1);\n    sum += data[i];'],
    ['int check = uart_getc(uart1);', 'int check = uart_getc(uart1);\n  if ((sum & 0xFF) != check) return -1;'], ['    pwm_set_gpio_level(NEEDLE, waves);', '    if (waves >= 0) pwm_set_gpio_level(NEEDLE, waves);'],
  ],
  logbook: [['int count = load(BOOK);', 'int count = load(BOOK);\n  int other = load(SPARE);\n  if (other > count) count = other;'], ['    save(BOOK, count);', '    if (count % 2) save(SPARE, count);\n    else save(BOOK, count);']],
};
/** And for each of the watch room's. */
export const WATCH_ROOM: Record<string, [string, string][]> = {
  beacon: [['int main() {', `${NAP}\n\nint main() {`], ['wait_for(4800)', 'nap(4800)']],
  desk: [['int main() {', `${TASKS}\n\nint main() {`], ['  while (true) {\n    for (int i = 0; i < 70; i++) {\n      watch_button();\n      sleep_ms(10);\n    }\n    redraw();\n  }\n', '  xTaskCreate(button_task, "button",\n    256, NULL, 2, NULL);\n  xTaskCreate(screen_task, "screen",\n    256, NULL, 1, NULL);\n  vTaskStartScheduler();\n']],
  harbour: [['    xSemaphoreTake(lamp, portMAX_DELAY);\n    gpio_put(LAMP, 1);\n    wait_ms(300);  // the lamp warms up\n    xSemaphoreTake(horn, portMAX_DELAY);\n', '    xSemaphoreTake(horn, portMAX_DELAY);\n    xSemaphoreTake(lamp, portMAX_DELAY);\n    gpio_put(LAMP, 1);\n    wait_ms(300);\n']],
  ships: [
    ['stdlib.h"', 'stdlib.h"\n#include "pico/mutex.h"'], ['int total = 0;', 'int total = 0;\nmutex_t lock;'], ['  multicore_launch', '  mutex_init(&lock);\n  multicore_launch'],
    ['south++;\n      total++;', 'south++;\n      mutex_enter_blocking(&lock);\n      total++;\n      mutex_exit(&lock);'], ['north++;\n      total++;', 'north++;\n      mutex_enter_blocking(&lock);\n      total++;\n      mutex_exit(&lock);'],
  ],
};
/** And for the lamp room's. */
export const LAMP_ROOM: Record<string, [string, string][]> = { controller: TWO_PLACES, remote: GUARDED, fog: tested(4), great: AGREED };
