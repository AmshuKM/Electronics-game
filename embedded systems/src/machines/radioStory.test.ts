// The radio room's stories, from first card to last, and what happens when the power goes.
import { expect, test } from 'vitest';
import { play, start, type Game } from '../game/game';
import { buoys } from './buoys';
import { chart } from './chart';
import { link } from './link';
import { logbook } from './logbook';
import { paperOf } from './log';
import { radio } from './radio';
import { numberOn } from './shared';
import { act, body, button, choose, load, press, RADIO_ROOM, steps, title, wait } from './testing';

const stopAt = (g: Game, line: number) => play(g, { type: 'stop at', line });
test("the ship's radio, from start to finish", () => {
  let g = wait(act(start(radio), 'run'), 1100); expect(g.stepId).toBe('watch'); g = wait(g, 300); expect(g.stepId).toBe('find');
  expect(paperOf(g)).toMatch(/^GANNET: SIX CRATES OF EGGS, GO GENTLY\n/); expect(paperOf(g)).not.toContain('PUFFIN'); expect(paperOf(g)).not.toContain('TERN'); // the beginnings are gone
  g = wait(act(stopAt(act(g, 'load', 'pause'), 46), 'run'), 1500); expect(g.running).toBe(false); expect(g.chip.line).toBe(46); g = steps(g, 1); expect(g.say).toBe('Line 46 waited 60 ms.'); expect(g.stepId).toBe('mend');
  g = load(g, ...RADIO_ROOM.radio!.map(([a, b]): [string, string] => [a, b.replaceAll('64', '20')])); expect(g.trial).toBe('drops'); expect(title(g)).toBe('Not quite'); expect(act(g, 'stuck').say).toContain('room for them all');
  g = load({ ...g, sheet: radio.program }, ...RADIO_ROOM.radio!); expect(g.stepId).toBe('works'); expect(title(g)).toContain("The Tern's"); expect(body(g)).toContain('twice as fast'); g = wait(g, 1400); expect(paperOf(g)).toBe('GANNET: SIX CRATES OF EGGS, GO GENTLY\nPUFFIN: ALL WELL, HOME IN TIME FOR TEA\nTERN: HAS ANYBODY SEEN OUR ANCHOR\n');
  g = choose(choose(choose(g, 'What if'), 'It loses'), 'Write it for me'); g = wait(act(g, 'load'), 1400); expect(g.stepId).toBe('answer'); expect(title(g)).toContain('You called it');
});

test('the radio mended without a ring is told that there is such a thing', () => {
  const g = choose(load(start(radio), ['  uart_set_fifo_enabled(uart1, false);\n', ''], ['  uart_set_irq_enables(\n    uart1, true, false);\n', ''], ['    while (!fresh) { }\n    fresh = false;\n    uint8_t c = letter;', '    uint8_t c = uart_getc(uart1);']), 'Carry on');
  expect(title(g)).toBe('Nobody is kept waiting'); expect(body(g)).toContain('The other way is a **ring buffer**');
});

test('the chart recorder, from start to finish', () => {
  let g = wait(act(start(chart), 'run'), 1000); expect(g.stepId).toBe('find'); expect(g.world.chart!.total).toBeGreaterThan(400);
  g = act(g, 'pause'); for (let i = 0; i < 20 && g.stepId === 'find'; i++) g = steps(g, 1); expect(g.stepId).toBe('mend'); expect(g.say).toMatch(/^Line 56 waited 3\d ms\.$/);
  g = load(g, ...RADIO_ROOM.chart!); expect(g.stepId).toBe('works'); g = wait(g, 1500); expect(g.world.chart!.total).toBeGreaterThan(1000);
  g = choose(choose(choose(g, 'What if'), 'As smooth'), 'Write it for me'); g = wait(act(g, 'load'), 1300); expect(g.stepId).toBe('answer'); expect(title(g)).toBe('The steps come back');
});

test('the buoy link, from start to finish', () => {
  let g = wait(act(start(link), 'run'), 1100); expect(g.stepId).toBe('watch'); expect(g.chip.level(15)).toBeCloseTo(g.world.place!, 1); g = wait(g, 300); expect(g.stepId).toBe('find'); expect(g.chip.level(15)).toBe(1);
  g = wait(g, 4500); expect(g.chip.stopped!.says).toContain('uses data[8], but data only goes from 0 to 7'); expect(g.running).toBe(false); // and by then it has stopped altogether
  g = wait(act(stopAt(act(g, 'load', 'pause'), 28), 'run'), 800); expect(g.chip.line).toBe(28); g = steps(g, 1); expect(g.say).toMatch(/^Line 28 waited [\d.]+ ms, then put \d+ in check\.$/); expect(g.stepId).toBe('mend');
  g = load(g, RADIO_ROOM.link![0]!, RADIO_ROOM.link![3]!); expect(g.trial).toBe('believes');
  g = load({ ...g, sheet: link.program }, ...RADIO_ROOM.link!); expect(g.stepId).toBe('works'); for (let i = 0; i < 12; i++) { g = wait(g, 800); expect(Math.abs(g.chip.level(15) - g.world.place!)).toBeLessThan(0.08); }
  g = choose(choose(g, 'What if two'), 'No, it will'); expect(g.stepId).toBe('try'); g = wait(choose(g, 'Make the noise sly'), 2600); expect(g.stepId).toBe('answer'); g = choose(g, 'Finish'); expect(g.world.broken).toBeNull();
});

test('the logbook, from start to finish', () => {
  let g = wait(act(start(logbook), 'run'), 300); for (let i = 0; i < 3; i++) g = press(g); expect(numberOn(g.chip)).toBe(3); expect(g.chip.flash()).toMatchObject([{ at: 0x100000, erased: 3 }]);
  g = wait(choose(g, 'Pull the plug'), 500); expect(numberOn(g.chip)).toBe(0); expect(g.running).toBe(true); expect(g.say).toContain('The plug is out'); expect(steps(g, 1).say).toContain('Plug it back in.'); g = wait(choose({ ...g, running: true }, 'Pull the plug'), 300); expect(g.say).toContain('The power is back'); expect(numberOn(g.chip)).toBe(3); expect(g.stepId).toBe('watch'); // it remembers
  g = press(choose(g, 'Wait for a storm')); expect(g.chip.powered).toBe(false); g = wait(g, 1500); expect(g.chip.powered).toBe(true); expect(numberOn(g.chip)).toBe(0); expect(g.stepId).toBe('find'); expect(g.say).toBe('The power is back, and the program has started again from the top.');
  g = wait(act(stopAt(g, 33), 'run'), 100); g = wait(button(g, true), 200); expect(g.chip.line).toBe(33); g = steps(button(g, false), 1); expect(g.say).toBe('Line 33 waited 45 ms.'); expect(g.stepId).toBe('mend'); expect([...g.chip.flash()[0]!.bytes.slice(0, 3)]).toEqual([255, 255, 255]);
  g = load(g, ...RADIO_ROOM.logbook!); expect(g.stepId).toBe('works'); g = wait(g, 300); for (let i = 0; i < 4; i++) g = press(g); g = wait(press(choose(g, 'Wait for a storm')), 1500); expect(numberOn(g.chip)).toBe(4); // all but the last
  g = choose(choose(choose(g, 'What if'), 'The old number'), 'Write it for me'); g = wait(act(g, 'load'), 300); for (let i = 0; i < 4; i++) g = press(g); expect(g.stepId).toBe('try');
  g = wait(choose(g, 'Pull the plug'), 200); expect(g.stepId).toBe('try'); g = wait(choose(g, 'Pull the plug'), 300); expect(g.stepId).toBe('answer'); expect(numberOn(g.chip)).not.toBe(4);
});

test('a program can only be loaded with the plug in', () => {
  const g = act(choose(act(start(logbook), 'run'), 'Pull the plug'), 'load'); expect(g.broken).toBeNull(); expect(g.chip.powered).toBe(true);
});

test('the two buoys, by following their hints', () => {
  const NOW = '// how will the two agree?';
  let g = start(buoys); expect(title(g)).toBe('Two lights, or one gate'); expect(act(g, 'stuck', 'stuck').say).toContain('if (theirs > now) ahead += theirs - now;');
  g = load(g, ['  while (true) {', '  int next = 0;\n  while (true) {'], [NOW, `if (now >= next) { tell(now); next = now + 500; }\n    int theirs = hear();\n    if (theirs > now) ahead += theirs - now;\n    ${NOW}`]); expect(g.stepId).toBe('check'); expect(title(g)).toBe("Don't believe everything");
  g = load(g, ['  uart_putc(uart1, ms >> 16);\n', '  uart_putc(uart1, ms >> 16);\n  uart_putc(uart1, ms ^ ms >> 8 ^ ms >> 16 ^ 0x55);\n'], ['  return ms;', '  if (!uart_is_readable_within_us(\n    uart1, 5000)) return -1;\n  int check = uart_getc(uart1);\n  if (check != ((ms ^ ms >> 8 ^ ms >> 16 ^ 0x55) & 0xFF)) return -1;\n  return ms;']); expect(g.stepId).toBe('works'); expect(g.event).toBe('lit');
  g = wait(g, 6000); const both = () => [g.chip.level(15), g.world.other!.level(15)]; let same = 0; for (let i = 0; i < 100; i++) { g = wait(g, 40); same += +(both()[0] === both()[1]); } expect(same).toBeGreaterThan(94);
  g = wait(choose(g, 'Cut the connection'), 12_000); same = 0; for (let i = 0; i < 100; i++) { g = wait(g, 40); same += +(both()[0] === both()[1]); } expect(same).toBeLessThan(94); // they drift apart
  g = wait(choose(g, 'Cut the connection'), 3000); same = 0; for (let i = 0; i < 100; i++) { g = wait(g, 40); same += +(both()[0] === both()[1]); } expect(same).toBeGreaterThan(94);
});
