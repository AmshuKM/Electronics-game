// The engine room's stories, from first card to last, and what happens when a part is broken on purpose.
import { expect, test } from 'vitest';
import { play, start } from '../game/game';
import { crane } from './crane';
import { hoist } from './hoist';
import { paperOf } from './log';
import { motor } from './motor';
import { pump } from './pump';
import { act, body, box, button, choose, ENGINE_ROOM, load, press, steps, title, wait } from './testing';
import { winch } from './winch';

test('the boat winch, from start to finish', () => {
  let g = press(act(start(winch), 'run')); expect(g.world.place).toBeGreaterThan(0); g = wait(g, 3000); expect(g.stepId).toBe('watch');
  g = wait(g, 3000); expect(g.stepId).toBe('find'); expect(g.world.place).toBe(1); expect(g.chip.level(15)).toBe(1);
  g = steps(act(g, 'pause'), 5); expect(g.stepId).toBe('find'); g = steps(g, 2); expect(g.stepId).toBe('mend'); expect(title(g)).toBe('A state with no way out');
  g = load(g, ["// pull until it's home", 'if (home) state = WAITING;']); expect(g.trial).toBe('tugs'); expect(body(g)).toContain('another tug'); expect(act(g, 'stuck').say).toContain('Which state');
  g = load(g, ['if (home) state = WAITING;', 'if (home) state = HOME;']); expect(g.stepId).toBe('works'); g = wait(press(g), 4000); expect(g.world.place).toBe(1); expect(g.chip.level(15)).toBe(0); g = wait(g, 3000); expect(g.world.place).toBe(0);
  g = choose(choose(g, 'What if'), 'Never stop'); expect(g.stepId).toBe('try'); g = wait(press(g), 6000); expect(g.stepId).toBe('try'); expect(g.chip.level(15)).toBe(0); // nothing's been cut yet
  g = wait(choose(g, 'Cut the wire'), 1500); expect(g.broken).toBe('switch'); g = wait(press(g), 5500); expect(g.stepId).toBe('answer'); expect(title(g)).toContain('You called it'); expect(g.chip.level(15)).toBe(1);
  g = choose(g, 'Finish'); expect(g.stepId).toBe('end'); expect(g.broken).toBeNull(); expect(g.world.broken).toBeNull(); expect(wait(g, 100).chip.level(15)).toBe(0);
});

test('the lamp motor, from start to finish', () => {
  let g = wait(act(start(motor), 'run'), 2500); expect(g.stepId).toBe('watch'); expect(g.world.speed).toBeCloseTo(200, -1);
  g = wait(button(g, true), 2000); expect(g.stepId).toBe('find'); expect(g.world.speed).toBeLessThan(130);
  g = act(wait(button(g, false), 400), 'pause'); for (let i = 0; i < 6 && g.stepId === 'find'; i++) g = steps(g, 1); expect(g.stepId).toBe('mend'); // it's still slow for a moment after the wind drops
  expect(g.say).not.toContain('tick');
  g = load(g, ['int speed = ticks;', 'int speed = ticks;\n    power = 500 + (WANTED - speed) * 25;']); expect(g.trial).toBe('droops'); expect(act(g, 'stuck').say).toContain('Once it settles');
  g = load(g, ['power = 500 + (WANTED - speed) * 25;', 'power += (WANTED - speed) * 4;']); expect(g.stepId).toBe('works');
  g = wait(button(wait(g, 3000), true), 4000); expect(g.world.speed).toBeGreaterThan(188); expect(Number(box(g, 'power'))).toBeGreaterThan(650); g = button(g, false);
  g = choose(choose(choose(g, 'What if'), 'Get over'), 'Write it for me'); g = wait(act(g, 'load'), 4100); expect(g.stepId).toBe('answer'); expect(title(g)).toBe('It never settles');
});

test('the oil pump, from start to finish', () => {
  let g = wait(act(start(pump), 'run'), 4000); expect(g.stepId).toBe('watch'); expect(g.world.trouble).toBe(0); expect(g.chip.level(15)).toBe(1);
  g = wait(g, 5000); expect(g.stepId).toBe('find'); expect(g.chip.line).toBe(20); expect(g.running).toBe(true);
  g = act(g, 'pause'); expect(g.stepId).toBe('mend'); g = steps(g, 1); expect(g.say).toBe('Line 20 waited 2000 ms.');
  g = load(g, ...ENGINE_ROOM.pump!); expect(g.stepId).toBe('works'); expect(body(g)).toContain('watchdog_caused_reboot'); g = wait(g, 9000); expect(g.chip.restarts).toBe(1); expect(g.world.trouble).toBe(0); expect(g.say).toBe('The watchdog ran out, and started the chip again from the top.');
  g = wait(button(g, true), 3500); expect(g.chip.restarts).toBeGreaterThan(2); expect(g.chip.level(15)).toBe(0); const { restarts } = g.chip; g = wait(button(g, false), 1200); g = wait(g, 3000); expect(g.chip.restarts).toBeLessThanOrEqual(restarts + 1);
  g = choose(choose(choose(g, 'What if'), 'It restarts'), 'Write it for me'); g = wait(act(g, 'load'), 600); expect(g.stepId).toBe('answer');
});

test('the pump mended without a watchdog is told that one is there', () => {
  const g = choose(load(start(pump), ['while (!gpio_get(ECHO)) { }', 'uint32_t asked = time_us_32();\n  while (!gpio_get(ECHO)) {\n    if (time_us_32() - asked > 30000) return 0;\n  }']), 'Carry on'); expect(g.stepId).toBe('works'); expect(body(g)).toContain("That's the best cure for a fault you know about");
});

test('the supply crane, from start to finish', () => {
  let g = wait(act(start(crane), 'run'), 10_000); expect(g.stepId).toBe('watch'); expect(paperOf(g)).toContain('Crate 9 is up'); expect(g.chip.calls().length).toBeGreaterThan(9);
  g = wait(g, 6000); expect(g.stepId).toBe('find'); expect(g.running).toBe(false); expect(g.world.done).toBe(14); expect(g.say).toMatch(/^Line 33 calls lift again, but 14 of them haven't finished yet\./); expect(g.chip.calls()).toHaveLength(15);
  g = play(act(g, 'load', 'pause'), { type: 'stop at', line: 33 }); g = wait(act(g, 'run'), 1500); expect(g.running).toBe(false); expect(g.chip.line).toBe(33); g = steps(g, 1); expect(g.say).toBe('Line 33 went into lift again, before the last one had finished.'); expect(g.stepId).toBe('mend');
  g = load(g, ['int power[', 'uint8_t power[']); expect(g.trial).toBe('later'); expect(body(g)).toContain("only a matter of time");
  g = load({ ...g, sheet: crane.program }, ...ENGINE_ROOM.crane!); expect(g.stepId).toBe('works'); g = wait(g, 20_000); expect(g.world.done).toBeGreaterThan(18); expect(g.chip.calls().length).toBeLessThanOrEqual(2);
  g = choose(choose(choose(g, 'What if'), 'Lift very'), 'Write it for me'); g = wait(act(g, 'load'), 100); expect(g.stepId).toBe('answer'); expect(g.say).toContain('lift needs 2416 bytes');
});

test('the lifeboat hoist, by following its hints, and by breaking it', () => {
  const NOW = '// what should happen now?';
  let g = start(hoist); expect(title(g)).toBe('A hoist you can trust'); expect(act(g, 'stuck', 'stuck').say).toContain('int state = WAITING;');
  g = load(g, ['int main() {', '#define WAITING 0\n#define LIFTING 1\n#define DONE 2\n\nint main() {'], ['  while (true) {', '  int state = WAITING;\n  uint32_t began = 0;\n  while (true) {'], [NOW, `if (state == WAITING && pressed) { state = LIFTING; began = time_us_32(); }\n    ${NOW}\n    gpio_put(HOIST, state == LIFTING);`]); expect(g.stepId).toBe('stop');
  g = load(g, [NOW, `if (state == LIFTING && top) state = DONE;\n    if (state == DONE && !top) state = WAITING;\n    ${NOW}`]); expect(g.stepId).toBe('limit'); expect(g.trial).toBe('snaps');
  g = wait(press(choose(g, 'Break the top switch')), 6500); expect(g.world.snapped).toBe(true); g = choose(g, 'Break the top switch'); expect(g.say).toBe('Good as new.'); expect(g.broken).toBeNull();
  g = load(g, [NOW, `if (state == LIFTING && time_us_32() - began > 4000000) state = DONE;\n    ${NOW}`]); expect(g.stepId).toBe('stuck'); expect(g.world.snapped).toBe(false);
  g = wait(choose(wait(g, 100), 'Stick the button'), 8000); expect(g.held).toBe(true); expect(button(g, false)).toBe(g); expect(g.world.place).toBeGreaterThan(0.9); // it won't let anybody have the boat
  g = load(g, ['DONE && !top)', 'DONE && !top && !pressed)']); expect(g.stepId).toBe('freeze'); expect(g.broken).toBe('button'); g = wait(g, 9000); expect(g.chip.level(15)).toBe(0); expect(g.world.place).toBe(0); // a broken part stays broken when a program is loaded
  g = choose({ ...g, stepId: 'stuck' }, 'Stick the button'); expect(g.held).toBe(false); g = wait(g, 200);
  g = choose(wait(press(g), 500), 'Freeze the chip'); g = wait(g, 1000); expect(g.running).toBe(true); expect(g.chip.stopped).not.toBeNull(); expect(g.chip.level(15)).toBe(1); g = wait(g, 5000); expect(g.world.snapped).toBe(true);
  g = load(g, ['(HOIST, GPIO_OUT);', '(HOIST, GPIO_OUT);\n  watchdog_enable(1000, true);'], [NOW, 'watchdog_update();']); expect(g.stepId).toBe('works'); expect(g.event).toBe('lit');
  g = wait(choose(wait(press(g), 1000), 'Freeze the chip'), 1500); expect(g.chip.stopped).toBeNull(); expect(g.chip.restarts).toBe(1); expect(g.chip.level(15)).toBe(0); expect(g.world.place).toBeGreaterThan(0.3); g = wait(press(g), 1500); expect(g.world.place).toBe(1);
});

test('a chip that is frozen while nothing is moving just stops, and Run starts it again', () => {
  let g = wait(choose({ ...start(hoist), stepId: 'freeze' }, 'Freeze the chip'), 100); expect(g.running).toBe(false); expect(g.say).toContain('frozen'); g = act(g, 'run'); expect(g.running).toBe(true); expect(g.chip.stopped).toBeNull();
});
