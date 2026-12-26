// The watch room's stories, from first card to last, and what One line says when there are several jobs.
import { expect, test } from 'vitest';
import { play, start, type Game } from '../game/game';
import { beacon } from './beacon';
import { desk } from './desk';
import { harbour } from './harbour';
import { paperOf } from './log';
import { ships } from './ships';
import { act, body, button, choose, load, press, steps, title, wait, WATCH_ROOM } from './testing';
import { winter } from './winter';

const stopAt = (g: Game, line: number) => play(g, { type: 'stop at', line });
test('the watch desk, from start to finish', () => {
  let g = act(start(desk), 'run'); for (let i = 0; i < 6; i++) g = press(g); expect(g.stepId).toBe('find');
  g = wait(act(stopAt(act(g, 'load', 'pause'), 24), 'run'), 1000); expect(g.chip.line).toBe(24); g = steps(g, 6); expect(g.stepId).toBe('mend');
  g = choose(g, 'Give me two tasks'); expect(g.sheet).toContain('void button_task(void *unused)'); g = load(g, WATCH_ROOM.desk![1]!); expect(g.stepId).toBe('works'); expect(body(g)).toContain('Look at the timeline');
  g = act(wait(g, 1005), 'pause'); const said = []; for (let i = 0; i < 8; i++) { g = steps(g, 1); said.push(g.say); } expect(said.join(' ')).toMatch(/Line \d+ ran, and then it was (button|screen)'s turn\./);
  g = choose(choose(choose(act(g, 'run'), 'What if'), "It's late"), 'Write it for me'); g = act(g, 'load'); expect(g.trial).toBe('late'); for (let i = 0; i < 6; i++) g = press(g); expect(g.stepId).toBe('answer'); expect(title(g)).toContain('You called it');
});

// two cores that never rest take a while to follow, so these two have longer than the usual five seconds
test('the ship counter, from start to finish', () => {
  let g = wait(act(start(ships), 'run'), 6500); expect(g.stepId).toBe('find'); const [n, s, t] = paperOf(g).trim().split('\n').at(-1)!.match(/\d+/g)!.map(Number); expect(n! + s!).toBeGreaterThan(t!); expect(n).toBeGreaterThan(40); expect(n).toBeLessThanOrEqual(g.world.passed![0]!);
  g = wait(act(stopAt(act(g, 'load', 'pause'), 44), 'run'), 500); expect(g.chip.line).toBe(44); g = steps(g, 1); expect(g.say).toMatch(/^Line 44 put \d+ in total\.$/); expect(g.stepId).toBe('mend');
  g = load(g, ...WATCH_ROOM.ships!); expect(g.stepId).toBe('works'); expect(body(g)).toContain('Whoever has the lock'); g = wait(g, 5000); for (const line of paperOf(g).trim().split('\n')) { const [a, b, c] = line.match(/\d+/g)!.map(Number); expect(a! + b!, line).toBe(c); }
  expect(body(load(start(ships), ['north, south, total', 'north, south, north + south']))).not.toContain('Whoever has the lock');
  g = choose(choose(choose(g, 'What if'), 'Wait for it'), 'Write it for me'); g = wait(act(g, 'load'), 2100); expect(g.stepId).toBe('answer'); expect(g.chip.jobs().map(j => j.is)).toEqual(['waiting', 'waiting']);
}, 20_000);

test("the ship counter's hint works when it's followed to the letter, in order", () => {
  let g = wait(act(start(ships), 'run'), 6500); g = steps(wait(act(stopAt(act(g, 'load', 'pause'), 44), 'run'), 500), 1); const hint = act(g, 'stuck', 'stuck').say; expect(hint).toContain('With a lock'); expect(hint).not.toMatch(/line \d/);
  const [, include] = /last #include, write (#include "\S+")/.exec(hint)!, [, under, lock] = /Under (.+?;) write (.+?;)/.exec(hint)!, [, before, init] = /just before (.+?;) write (.+?;)/.exec(hint)!;
  g = load(g, ['#include "pico/multicore.h"', `#include "pico/multicore.h"\n${include}`], [under!, `${under}\n${lock}`], [`  ${before}`, `  ${init}\n  ${before}`], ...WATCH_ROOM.ships!.slice(3)); expect(g.mistake).toBeNull(); expect(g.trial).toBe('works');
}, 20_000);

test('the harbour alarm, from start to finish', () => {
  let g = wait(act(start(harbour), 'run'), 1000); g = press(g); g = wait(g, 1200); expect(g.stepId).toBe('watch'); expect(g.chip.jobs()).toHaveLength(2); // one alarm on a quiet night does no harm
  g = act(g, 'load'); g = wait(g, 2050); g = press(g); g = wait(g, 1000); expect(g.stepId).toBe('find'); g = steps(g, 1); expect(g.say).toMatch(/^Nobody can go on\. fog is waiting for lamp, and ship has it\./); expect(g.stepId).toBe('mend'); expect(title(g)).toContain('After you');
  g = load(g, ...WATCH_ROOM.harbour!); expect(g.stepId).toBe('works'); expect(body(g)).toContain('empty hands');
  g = choose(choose(choose(g, 'What if'), "At once"), 'Write it for me'); g = wait(act(g, 'load'), 100); g = press(g); expect(g.stepId).toBe('answer'); expect(title(g)).toBe('It has to wait'); g = wait(button(g, false), 200); expect(g.chip.level(13)).toBeLessThanOrEqual(1);
});

test('the storm beacon, from start to finish', () => {
  let g = wait(act(start(beacon), 'run'), 5300); expect(g.stepId).toBe('find'); expect(g.world.days).toBeCloseTo(7.1, 0); g = steps(act(g, 'pause'), 8); expect(g.stepId).toBe('mend');
  expect(load(g, ['wait_for(4800)', 'sleep_ms(4800)']).trial).toBe('dozes'); expect(body(load(g, ['wait_for(4800)', 'sleep_ms(4800)']))).toContain('nowhere near enough');
  g = load(choose(g, 'Give me a nap'), WATCH_ROOM.beacon![1]!); expect(g.stepId).toBe('works'); g = wait(g, 10_000); expect(title(g)).toBe('Weeks, not days'); expect(g.world.days).toBeGreaterThan(42);
  g = steps(act(g, 'pause'), 6); expect(g.chip.stopped).toBeNull(); expect(g.say).toMatch(/^Line \d+ /);
  g = choose(choose(choose(act(g, 'run'), 'What if'), 'It would never'), 'Write it for me'); g = wait(act(g, 'load'), 6100); expect(g.stepId).toBe('answer'); expect(g.chip.asleep).toBe('deeply'); expect(title(g)).toContain('You called it');
});

test('the winter buoy, by following its hints', () => {
  let g = start(winter); expect(title(g)).toBe('See you in March'); const LOOP = '    // flash by night, and sleep\n\n    nap(100);\n';
  g = load(g, [LOOP, '    gpio_put(LAMP, 1);\n    nap(50);\n    gpio_put(LAMP, 0);\n    nap(2000);\n']); expect(title(g)).toBe('Nobody can see it');
  g = load(g, ['    gpio_put(LAMP, 1);\n    nap(50);\n    gpio_put(LAMP, 0);\n', '    if (is_dark()) {\n      gpio_put(LAMP, 1);\n      nap(50);\n      gpio_put(LAMP, 0);\n    }\n']); expect(title(g)).toBe('Still there'); expect(act(g, 'stuck', 'stuck').say).toContain('if (dark && !was) call_home();');
  g = load(g, ['  while (true) {\n    if (is_dark()) {', '  bool was = false;\n  while (true) {\n    bool dark = is_dark();\n    if (dark && !was) call_home();\n    was = dark;\n    if (dark) {']); expect(g.stepId).toBe('works');
  g = wait(g, 22_000); expect(g.world.days).toBeGreaterThan(120); expect(paperOf(g).match(/ALL WELL/g)).toHaveLength(1);
});
