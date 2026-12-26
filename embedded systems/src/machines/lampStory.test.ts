// The lamp room's stories, from first card to last.
import { expect, test } from 'vitest';
import { play, resume, start, type Game } from '../game/game';
import { controller, ON_TRIAL } from './controller';
import { fog, tested } from './fog';
import { ALONE, great } from './great';
import { paperOf } from './log';
import { own } from './own';
import { remote } from './remote';
import { act, body, choose, LAMP_ROOM, load, press, steps, title, wait } from './testing';

const stopAt = (g: Game, line: number) => play(g, { type: 'stop at', line });
test('the lens controller, from start to finish', () => {
  let g = wait(act(start(controller), 'run'), 500); expect(g.chip.handed!.version).toBe(1); g = wait(press(g), 1500); expect(g.chip.handed!.version).toBe(2); expect(g.stepId).toBe('watch');
  g = wait(act(g, 'load'), 300); g = wait(press(choose(g, 'Wait for a storm')), 1800); expect(g.chip.stopped!.says).toContain("There's no program at 0x100000"); expect(g.stepId).toBe('find');
  g = wait(act(stopAt(act(g, 'load', 'pause'), 27), 'run'), 300); g = press(g); expect(g.chip.line).toBe(27); g = steps(g, 1); expect(g.stepId).toBe('mend'); expect(title(g)).toBe('It burned its only bridge');
  g = load(g, LAMP_ROOM.controller![0]!); expect(g.trial).toBe('old'); g = load({ ...g, sheet: controller.program }, ...LAMP_ROOM.controller!); expect(g.stepId).toBe('works'); g = wait(press(choose(wait(g, 400), 'Wait for a storm')), 1800); expect(g.chip.handed!.version).toBe(1);
  g = choose(choose(g, "What if it's whole"), 'The old program'); g = wait(press(choose(wait(g, 200), 'Send a bad one')), 2000); expect(g.chip.handed!.version).toBe(3); expect(g.stepId).toBe('try'); g = wait(choose(wait(choose(g, 'Pull the plug'), 200), 'Pull the plug'), 500); expect(g.stepId).toBe('answer'); expect(title(g)).toBe('It stays still');
});

test('a new program on trial gives its place back if it does nothing', () => {
  let g = wait(load(start(controller), ...ON_TRIAL), 400); expect(g.trial).toBe('works'); g = wait(press(g), 1700); expect(g.chip.handed!.version).toBe(2); g = wait(g, 4000); expect(g.chip.restarts).toBe(0); // a good one stays
  g = choose(choose(choose(g, 'Carry on'), "What if it's whole"), 'The lens stays'); g = wait(press(choose(g, 'Send a bad one')), 1700); expect(g.chip.handed!.version).toBe(3); g = wait(g, 2500); expect(g.chip.restarts).toBe(1); expect(g.chip.handed!.version).toBe(1);
});

test('one line at a time, the chip can be followed until it is handed over', () => {
  let g = start(controller); for (let i = 0; i < 20 && !g.chip.handed; i++) g = steps(g, 1); expect(g.say).toBe('Line 55 handed the chip over to version 1. This program is over.'); g = steps(g, 1); expect(g.say).toContain('until something makes it start again');
});

test('the remote switch, from start to finish', () => {
  let g = wait(press(wait(act(start(remote), 'run'), 200)), 3500); expect(g.chip.level(15)).toBe(0); expect(g.world.from).toBe('a stranger'); expect(g.stepId).toBe('find');
  g = wait(act(stopAt(g, 31), 'run'), 4000); expect(g.running).toBe(false); expect(g.world.from).toBe('a stranger'); g = steps(g, 2); expect(g.stepId).toBe('mend');
  g = choose(g, 'Give me a way to check'); g = load(g, ['    listen();\n', '    listen();\n    if (!is_sealed()) continue;\n']); expect(g.trial).toBe('copies'); expect(title(g)).toBe("It's not a forgery. It's old."); expect(act(g, 'stuck', 'stuck').say).toContain('int last = 0;');
  g = load({ ...g, sheet: remote.program }, ...LAMP_ROOM.remote!); expect(g.stepId).toBe('works'); g = wait(press(press(wait(g, 200))), 12_000); expect(g.chip.level(15)).toBe(0); expect(g.world.trouble).toBe(0);
  g = choose(choose(g, 'What if the power'), 'Nothing changes'); g = wait(choose(wait(choose(g, 'Pull the plug'), 200), 'Pull the plug'), 7000); expect(g.stepId).toBe('answer'); expect(title(g)).toBe('The old tape works');
});

test('the fog detector, from start to finish', () => {
  let g = wait(act(start(fog), 'run'), 1500); expect(g.chip.level(15)).toBe(0); g = press(g, 900); expect(paperOf(g)).toMatch(/\*/); expect(g.stepId).toBe('watch'); g = wait(choose(wait(g, 1500), 'Take it to the rocks'), 5000); expect(g.stepId).toBe('find');
  expect(choose(g, 'Readings that creep').say).toContain('Look again'); g = choose(g, 'One or two'); expect(g.stepId).toBe('mend'); g = choose(g, 'Give me that night');
  g = wait(load(g, ['int main() {\n  set_up();\n', 'int main() {\n  set_up();\n  test();\n'], ['bool fog = sight < 1000;', 'bool fog = is_fog(sight);']), 300); expect(paperOf(g)).toMatch(/^Test: 4 wrong\n/); expect(title(g)).toBe('Still jumpy');
  g = load({ ...g, sheet: fog.program }, ...tested(4)); expect(g.stepId).toBe('works'); g = wait(g, 300); expect(paperOf(g)).toMatch(/^Test: 0 wrong\n/); expect(body(g)).toContain('never saw happen');
  g = choose(choose(choose(g, 'What if somebody'), 'A ship'), 'Write it for me'); g = wait(act(g, 'load'), 400); expect(paperOf(g)).toMatch(/^Test: \d wrong\n/); expect(g.stepId).toBe('answer');
  const lucky = choose(load(start(fog), ['  int count = 0;', '  int count = 0, low = 0;'], ['bool fog = sight < 1000;', 'low = sight < 1000 ? low + 1 : 0;\n    bool fog = low > 3;']), 'Carry on'); expect(body(lucky)).toContain('But how would you know'); // mended, with nothing to say so next time
});

test('trying one part of the great lamp leaves a half-finished repair alone', () => {
  const [WRAP, TIMES, DARK, HOT] = LAMP_ROOM.great as [string, string][]; let g = load(start(great), WRAP!, TIMES!); expect(g.stepId).toBe('senses'); const { sheet } = g;
  g = choose(g, 'Only the motor'); expect(g.loaded).toBe(ALONE.motor); expect(g.sheet).toBe(sheet); expect(body(g)).toContain('Press Load to put the whole program back.');
  const back = resume(great, { sheet: g.sheet, loaded: g.loaded, did: [...g.did], step: g.stepId }); expect(back.sheet).toBe(sheet); // after closing the page, too
  g = act(g, 'load'); expect(g.loaded).toBe(sheet); expect(body(g)).toContain('goes out when it gets warm'); expect(load(g, DARK!, HOT!).stepId).toBe('works');
});

test('spray is met within five seconds of the rocks, however long it was on the desk', () => {
  for (const desk of [500, 1500, 8200, 11_000, 16_800]) { const g = wait(choose(wait(act(start(fog), 'run'), desk), 'Take it to the rocks'), 5000); expect(g.stepId, `${desk} ms`).toBe('find'); }
  let g = wait(choose(wait(act(start(fog), 'run'), 1000), 'Take it to the rocks'), 700); expect(g.stepId).toBe('watch'); g = wait(choose(g, 'Take it to the rocks'), 9000); expect(g.world.broken).toBeNull(); expect(g.stepId).toBe('watch'); g = wait(choose(g, 'Take it to the rocks'), 5000); expect(g.stepId).toBe('find'); // there and back
  g = wait(choose(choose(load(start(fog), ...tested(4)), 'Carry on'), 'Take it to the rocks'), 21_000); expect(g.world.trouble).toBe(0); // a mended one never blows at spray
});

test('the great lamp: its parts alone, then half a cure, then both', () => {
  let g = wait(act(start(great), 'run'), 6000); expect(g.chip.level(15)).toBeCloseTo(0.1, 2); expect(title(g)).toBe('Every part works'); expect(great.brief!.checks(g.trial).map(c => c.done)).toEqual([false, false, true, true]);
  g = choose(g, 'Only the lamp'); expect(g.loaded).toBe(ALONE.lamp); expect(title(g)).toBe('Nothing wrong here'); expect(body(g)).toContain('Mab'); g = choose(g, 'Only the daylight'); expect(body(g)).toContain('Ines'); g = choose(g, 'Only the motor'); expect(body(g)).toContain('Olu');
  const [WRAP, TIMES, DARK, HOT] = LAMP_ROOM.great as [string, string][]; g = load({ ...g, sheet: great.program }, WRAP!, TIMES!); expect(g.stepId).toBe('senses'); expect(body(g)).toContain('goes out when it gets warm'); expect(act(g, 'stuck').say).toContain('is_dark really');
  g = load(g, DARK!, HOT!); expect(g.stepId).toBe('works'); g = wait(g, 6000); expect(g.chip.level(15)).toBe(1); g = wait(choose(g, 'Block the air vent'), 3000); expect(g.world.degrees).toBeGreaterThan(70); expect(g.world.degrees).toBeLessThan(95);
});

test('the new machine has no right answer, and only asks to be a machine', () => {
  let g = start(own); expect(title(g)).toBe('Something it never had'); g = load(g, ['// what should it do?\n', 'gpio_put(LAMP, 1);\n']); expect(title(g)).toBe('One small thing');
  g = load(g, ['gpio_put(LAMP, 1);\n', 'gpio_put(LAMP, 1); sleep_ms(500); gpio_put(LAMP, 0); sleep_ms(500);\n']); expect(title(g)).toBe('It ought to notice'); g = load(g, ['gpio_put(LAMP, 1); sleep_ms(500);', 'gpio_put(LAMP, how_light() < 1000); sleep_ms(500);']); expect(g.stepId).toBe('works');
  expect(choose(g, 'Build it for real')).toBe(g); // the page is the app's business
});
