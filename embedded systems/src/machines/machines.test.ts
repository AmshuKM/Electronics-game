// What each machine's trial makes of a program: the fault, several repairs, and near misses.
import { expect, test } from 'vitest';
import type { Machine } from '../game/game';
import { bell } from './bell';
import { foghorn } from './foghorn';
import { lantern } from './lantern';
import { FLOORS, MACHINES } from './lighthouse';
import { mooring } from './mooring';
import { slipway } from './slipway';
import { change, main, trial } from './testing';

test('as found, each machine does what its note complains about', () => {
  expect(FLOORS.boathouse.map(m => trial(m, m.program))).toEqual(['stays on', 'backwards', 'lottery', '4', 'dark']);
  expect(FLOORS['clock room'].map(m => trial(m, m.program))).toEqual(['ones', 'one', 'loses', 'each 5', 'dark']);
  expect(FLOORS['weather room'].map(m => trial(m, m.program))).toEqual(['two', 'both', 'gibberish', 'nobody', 'silent']);
  expect(FLOORS['engine room'].map(m => trial(m, m.program))).toEqual(['pulls on', 'slows', 'spills', 'crashes', 'dead']);
  expect(FLOORS['radio room'].map(m => trial(m, m.program))).toEqual(['drops', 'steps', 'believes', 'loses', 'apart']);
  expect(FLOORS['watch room'].map(m => trial(m, m.program))).toEqual(['late', 'slips', 'jams', 'eats', 'dark']);
  expect(FLOORS['lamp room'].map(m => trial(m, m.program))).toEqual(['dies', 'anyone', 'jumpy', 'dim lit turns safe', 'idle']);
});

test('every program fits on a narrow sheet, and is a real one', () => {
  for (const m of MACHINES) for (const line of m.program.split('\n')) expect(line.length, line).toBeLessThanOrEqual(40);
});

test('every word a trial can give has something for the card to say', () => {
  const words: [Machine, string[]][] = [
    [lantern, ['stays on', 'dark', 'stops', 'slow', 'blip', 'flash', 'quick']], [bell, ['backwards', 'always', 'never', 'sticks', 'once']],
    [slipway, ['lottery', 'dead', 'misses', 'follows', 'uneven']], [foghorn, ['1', '2', '4', '7', 'silent', 'stuck', 'endless', 'mixed', 'once', 'quick']],
    [mooring, ['dark', 'stays on', 'once', 'quick', 'restless', 'plain/stops', 'own/hears 0', 'own/hears 5', 'own/lit', 'own/late', 'own/wakes']],
  ];
  for (const [m, all] of words) for (const word of all) expect(m.instead(word), `${m.id}: ${word}`).toMatch(/^[A-Z].*\.$/);
});

test('lantern: any steady blink you can see will do', () => {
  expect(change(lantern, [/1\);  \/\/ off/, '0);'])).toBe('works');
  expect(change(lantern, [/1\);  \/\/ off/, 'false);'], ['sleep_ms(500)', 'sleep_ms(2000)'])).toBe('works');
  expect(trial(lantern, main('bool on = true;\nfor (;;) { gpio_put(15, on); on = !on; sleep_us(300000); }'))).toBe('works');
  expect(trial(lantern, main('while (true) { gpio_put(15, !gpio_get(15)); sleep_ms(400); }'))).toBe('works');
});

test('lantern: near misses are told apart', () => {
  expect(change(lantern, ['1);  // on', '0);'], ['1);  // off', '0);'])).toBe('dark');
  expect(change(lantern, ['1);  // on', '0);'])).toBe('works'); // off, then on: still a blink
  expect(change(lantern, ['1);  // off', '0);'], ['while (true)', 'if (true)'])).toBe('stops');
  expect(change(lantern, ['1);  // off', '0);'], [/sleep_ms\(500\)/, 'sleep_ms(5000)'])).toBe('slow');
  expect(change(lantern, ['1);  // off\n    sleep_ms(500);', '0);'])).toBe('blip');
  expect(change(lantern, ['1);  // off', '0);'], ['    sleep_ms(500);\n', ''])).toBe('flash');
  expect(change(lantern, ['1);  // off', '0);'], ['    sleep_ms(500);\n', ''], ['    sleep_ms(500);\n', ''])).toBe('quick');
  expect(change(lantern, ['  gpio_init(LANTERN);\n', ''])).toBe('dark');
});

test('bell: turning the question round, or the answers, both work', () => {
  expect(change(bell, ['if (gpio', 'if (!gpio'])).toBe('works');
  expect(change(bell, ['BUTTON)) {', 'BUTTON) == 0) {'])).toBe('works');
  expect(change(bell, ['BELL, 1);  // ring', 'BELL, 0);'], ['BELL, 0);  // quiet', 'BELL, 1);'])).toBe('works');
  expect(trial(bell, main('while (true) gpio_put(15, !gpio_get(14));'))).toBe('works'); // never waits
  expect(trial(bell, main('while (true) { if (!gpio_get(14)) { gpio_put(15, 1); sleep_ms(80); } gpio_put(15, 0); sleep_ms(80); }'))).toBe('works'); // rings in pulses
});

test('bell: near misses are told apart', () => {
  expect(change(bell, ['if (gpio', 'if (!gpio'], ['  gpio_pull_up(BUTTON);\n', ''])).toBe('always');
  expect(change(bell, ['BELL, 0);  // quiet', 'BELL, 1);'])).toBe('always');
  expect(change(bell, ['BELL, 1);  // ring', 'BELL, 0);'])).toBe('never');
  expect(change(bell, ['if (gpio', 'if (!gpio'], ['BELL, 0);  // quiet', 'BELL, 1);'], ['while (true) {', 'gpio_put(BELL, 0);\n  while (gpio_get(BUTTON)) { }\n  while (true) {'])).toBe('sticks');
  expect(trial(bell, main('while (gpio_get(14)) { }\ngpio_put(15, 1); sleep_ms(500); gpio_put(15, 0);'))).toBe('once');
});

test('slipway light: any way of catching the start or the end of a press works', () => {
  expect(change(slipway, ['    sleep_ms(10);', '    was = pressed;\n    sleep_ms(10);'])).toBe('works');
  expect(change(slipway, ['gpio_put(LIGHT, on);', 'gpio_put(LIGHT, on);\n      while (!gpio_get(BUTTON)) sleep_ms(10);'])).toBe('works'); // waits for it to come up
  expect(trial(slipway, main('bool on = true, up = true;\ngpio_put(15, on);\nwhile (true) { bool now = gpio_get(14); if (now && !up) { on = !on; gpio_put(15, on); } up = now; }'))).toBe('works'); // on the way up, starting lit
});

test('slipway light: near misses are told apart', () => {
  expect(change(slipway, ['    if (pressed', '    was = pressed;\n    if (pressed'])).toBe('dead');
  expect(change(slipway, ['    sleep_ms(10);', '    was = pressed;\n    sleep_ms(1000);'])).toBe('misses');
  expect(trial(slipway, main('while (true) { gpio_put(15, !gpio_get(14)); sleep_ms(10); }'))).toBe('follows');
  expect(change(slipway, ['!was) {', '!was) {\n      was = true;'])).toBe('misses'); // works once, then never again
});

test('foghorn: three blasts, however they are counted', () => {
  expect(change(foghorn, ['i <= count', 'i < count'])).toBe('works');
  expect(change(foghorn, ['i = 0', 'i = 1'])).toBe('works');
  expect(change(foghorn, ['blasts(3)', 'blasts(2)'])).toBe('works');
  expect(change(foghorn, ['int i = 0; i <= count; i++', 'int i = count; i > 0; i--'])).toBe('works');
});

test('foghorn: near misses are told apart', () => {
  expect(change(foghorn, ['i <= count', 'i < 2'])).toBe('2');
  expect(change(foghorn, ['i <= count', 'i > count'])).toBe('silent');
  expect(change(foghorn, ['i <= count; i++', 'i < count;'])).toBe('endless');
  expect(change(foghorn, ['i <= count', 'i < count'], ['    sleep_ms(3000);\n', ''])).toBe('endless');
  expect(change(foghorn, ['i <= count', 'i < count'], ['while (true)', 'if (true)'])).toBe('once');
  expect(change(foghorn, ['HORN, 0)', 'HORN, 1)'])).toBe('stuck');
  expect(change(foghorn, ['i <= count', 'i < count'], [/sleep_ms\(400\)/, 'sleep_ms(4)'])).toBe('quick');
  expect(change(foghorn, ['  while (true) {\n    blasts(3);', '  int n = 1;\n  while (true) {\n    blasts(n++);'])).toBe('mixed');
});

// the mooring light, where any design that does what was asked will do
const flashes = (wait: string, ...ms: number[]) => ms.map((n, i) => `gpio_put(15, ${i % 2 ? 0 : 1}); ${wait}(${n});`).join('\n');
const loop = (pattern: string, last = '') => `while (true) {\n${pattern}\n${last}\n}`;
const LISTEN = mooring.steps.find(s => s.id === 'button')!.choices![0]!.adds!.replace('BUTTON', '14');
const design = (body: string, above = '') => trial(mooring, main(body, above));

test('mooring light: very different designs all pass', () => {
  const listening = (pattern: string) => design(`while (!stop) {\n${pattern}\n}\ngpio_put(15, 0);`, LISTEN);
  expect(listening(flashes('pause_ms', 200, 300, 200, 300, 600, 1200))).toBe('works');
  expect(listening(flashes('pause_ms', 150, 850, 150, 2500))).toBe('works'); // alike flashes, uneven gaps
  expect(listening(`for (int i = 0; i < 3; i++) { ${flashes('pause_ms', 300, 700)} } pause_ms(7000);`)).toBe('works'); // Fl(3) 10s
  // no helper: one short tick at a time, counting how far through the pattern it is
  expect(design('int t = 0;\nbool stop = false;\nwhile (true) {\nif (!gpio_get(14)) stop = true;\ngpio_put(15, !stop && (t < 20 || (t > 40 && t < 100)));\nsleep_ms(10);\nt = (t + 1) % 200;\n}')).toBe('works');
  // a second press starts it again
  expect(design('int t = 0;\nbool on = true, was = false;\nwhile (true) {\nbool now = !gpio_get(14);\nif (now && !was) on = !on;\nwas = now;\ngpio_put(15, on && (t < 20 || (t > 40 && t < 100)));\nsleep_ms(10);\nt = (t + 1) % 200;\n}')).toBe('works');
});

test('mooring light: the rhythm is judged by what it looks like', () => {
  expect(design(loop(flashes('sleep_ms', 500, 500)))).toBe('plain/hears 0');
  expect(design(loop(flashes('sleep_ms', 200, 1800)))).toBe('plain/hears 0'); // still only one kind of flash
  expect(design(loop(flashes('sleep_ms', 300, 300, 300, 300)))).toBe('plain/hears 0'); // written twice, but it looks the same
  expect(design(loop(flashes('sleep_ms', 200, 300, 600, 900)))).toBe('own/hears 0');
  expect(design(flashes('sleep_ms', 200, 300, 600, 900))).toBe('once');
  expect(design(loop('gpio_put(15, 1); sleep_ms(500);'))).toBe('stays on');
  expect(design(loop(flashes('sleep_ms', 200, 300, 10, 900)))).toBe('quick');
  expect(design(`int n = 100;\n${loop('gpio_put(15, 1); sleep_ms(n); gpio_put(15, 0); sleep_ms(n); n += 60;')}`)).toBe('restless');
});

test('mooring light: what a tap does is told apart', () => {
  const p = flashes('sleep_ms', 200, 300, 600, 900);
  expect(design(`${loop(p, 'if (!gpio_get(14)) break;')}\ngpio_put(15, 0);`)).toMatch(/^own\/hears [01]$/); // only heard once each time round
  expect(design(`while (!stop) {\n${flashes('pause_ms', 200, 300, 600, 900)}\ngpio_put(15, 1);\n}`, LISTEN)).toBe('own/lit');
  const slow = LISTEN.replace('ms > 0 && !stop', 'ms > 0'); // it hears, but plays on to the end
  expect(design(`while (!stop) {\n${flashes('pause_ms', 400, 600, 900, 1900)}\n}`, slow)).toBe('own/late');
  expect(design(loop(`${flashes('pause_ms', 200, 300, 600, 900)}\nif (stop) { gpio_put(15, 0); sleep_ms(2500); stop = false; }`), LISTEN)).toBe('own/wakes');
  const back = `${flashes('pause_ms', 200, 300, 600, 900)}\nif (stop) { gpio_put(15, 0); sleep_ms(9000); stop = false; }`;
  expect(design(loop(back), LISTEN)).toBe('own/wakes'); // even if it takes its time
});

test('mooring light: the list only ticks what is true', () => {
  const ticks = (t: string) => mooring.brief!.checks(t).map(c => +c.done).join('');
  expect(['dark', 'once', 'plain/hears 0', 'plain/stops', 'own/hears 3', 'own/late', 'works'].map(ticks)).toEqual(['000', '000', '100', '101', '110', '110', '111']);
});

test('a program that crashes, or does nothing at all, is never mended', () => {
  for (const m of MACHINES) for (const body of ['', 'while (true) { }', 'int a = 1 / 0;', 'gpio_put(15, 1);']) expect(trial(m, main(body)), `${m.id}: ${body}`).not.toBe('works');
});

const LIMIT = 4000; // milliseconds here, with everything else being tested at once. In the built game the slowest of these takes about 500
test('trials are quick, even for a program that never waits', () => {
  for (const m of MACHINES) {
    const began = performance.now();
    trial(m, main('while (true) { gpio_put(15, 1); gpio_put(15, 0); }'));
    expect(performance.now() - began, m.id).toBeLessThan(LIMIT);
  }
  const busy = (ms: number) => `for (int i = 0; i < ${ms * 50}; i++) { }`, began = performance.now(); // counting instead of sleeping
  expect(design(loop(`gpio_put(15, 1); ${busy(200)} gpio_put(15, 0); ${busy(300)} gpio_put(15, 1); ${busy(600)} gpio_put(15, 0); ${busy(900)}`))).toBe('own/hears 0');
  expect(performance.now() - began).toBeLessThan(LIMIT);
}, 30_000);
