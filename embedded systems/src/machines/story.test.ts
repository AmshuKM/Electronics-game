// Each story from first card to last, and what happens when things are done out of order.
import { expect, test } from 'vitest';
import { pass, play, read, resume, start, type Game, type Machine } from '../game/game';
import { bell } from './bell';
import { chart } from './chart';
import { clock } from './clock';
import { counter } from './counter';
import { crane } from './crane';
import { egg } from './egg';
import { foghorn } from './foghorn';
import { lantern } from './lantern';
import { log, paperOf } from './log';
import { logbook } from './logbook';
import { MACHINES } from './lighthouse';
import { mooring } from './mooring';
import { motor } from './motor';
import { pump } from './pump';
import { radio } from './radio';
import { reading } from './reading';
import { signal } from './signal';
import { slipway } from './slipway';
import { station } from './station';
import { act, body, box, button, choose, ENGINE_ROOM, LAMP_ROOM, load, press, RADIO_ROOM, steps, title, wait, WATCH_ROOM } from './testing';
import { thermometer } from './thermometer';
import { tide } from './tide';
import { wind } from './wind';

const FIX: Record<string, [string, string][]> = {
  lantern: [['1);  // off', '0);  // off']], bell: [['if (gpio', 'if (!gpio']], slipway: [['    sleep_ms(10);', '    was = pressed;\n    sleep_ms(10);']], foghorn: [['i <= count', 'i < count']],
  tide: [['bit == 1', 'bit != 0']], signal: [['gpio_out = 1', 'gpio_set = 1']],
  clock: [['  while (true) {', '  uint32_t last = time_us_32();\n  while (true) {'], ['    sleep_ms(990);', '    while (time_us_32() - last < 1000000) { }\n    last += 1000000;']],
  reading: [['slice, 4)', 'slice, 99)']], wind: [['0x90', '0x48']], log: [['19200', '9600'], ['total = rain', 'total += rain']],
  thermometer: [['int raw = adc_read();', 'int sum = 0;\n    for (int i = 0; i < 64; i++) sum += adc_read();'], ['raw * 3300 / 4096', 'sum * 3300 / 64 / 4096'], ['    int degrees = (mv - 500) / 10;\n', ''], ['degrees * 10', 'mv - 500']],
  ...ENGINE_ROOM, ...RADIO_ROOM, ...WATCH_ROOM, ...LAMP_ROOM,
  counter: [['EDGE_FALL,', 'EDGE_FALL | GPIO_IRQ_EDGE_RISE,'], ['void opened(uint pin, uint32_t events) {\n  visitors++;', 'uint32_t last = 0;\nvoid opened(uint pin, uint32_t events) {\n  bool still = time_us_32() - last > 50000;\n  last = time_us_32();\n  if (still && (events & GPIO_IRQ_EDGE_FALL)) visitors++;']],
};
const mended = (m: Machine) => load(start(m), ...FIX[m.id]!);

test('the lantern, from start to finish', () => {
  let g = start(lantern);
  expect(g.stepId).toBe('watch');
  g = wait(act(g, 'run'), 2500); expect(g.stepId).toBe('step');
  g = act(g, 'pause'); g = steps(g, 5); expect(g.stepId).toBe('blame');
  expect(choose(g, 'Line 10').say).toContain('turned the lantern on');
  g = choose(g, 'Line 12'); expect(g.stepId).toBe('mend'); expect(title(g)).toContain('The note says off');
  g = load(g, ...FIX.lantern!); expect(g.stepId).toBe('works'); expect(g.event).toBe('lit'); expect(g.running).toBe(true);
  g = choose(choose(g, 'What if'), 'It looks always on'); expect(g.stepId).toBe('try');
  g = load(g, ['0);  // off\n    sleep_ms(500);', '0);']); expect(g.stepId).toBe('try');
  g = wait(g, 1600); expect(g.stepId).toBe('answer'); expect(title(g)).toContain('You called it');
  g = choose(g, 'Finish'); expect(body(g)).toContain('not by guessing');
});

test('the bell, from start to finish', () => {
  let g = wait(act(start(bell), 'run'), 500); expect(g.stepId).toBe('listen');
  g = press(g, 300); expect(g.stepId).toBe('step');
  g = steps(act(g, 'pause'), 5); expect(g.stepId).toBe('step');
  g = steps(button(g, true), 5); expect(g.stepId).toBe('blame');
  g = choose(button(g, false), 'Is the button up?');
  g = load(g, ...FIX.bell!); expect(g.stepId).toBe('works');
  g = choose(choose(g, 'What if'), 'Stay quiet');
  g = wait(load(g, ['  gpio_pull_up', '  // gpio_pull_up']), 1100); expect(g.stepId).toBe('answer'); expect(title(g)).not.toContain('You called it');
  g = choose(g, 'Finish'); expect(g.stepId).toBe('end');
});

test('the slipway light, from start to finish', () => {
  let g = act(start(slipway), 'run');
  for (const ms of [120, 300, 120]) g = press(g, ms);
  expect(g.stepId).toBe('step');
  g = steps(button(act(g, 'pause'), true), 14); expect(g.stepId).toBe('blame');
  g = choose(button(g, false), 'was'); g = load(g, ...FIX.slipway!); expect(g.stepId).toBe('works');
  g = choose(choose(g, 'What if'), 'It often misses');
  g = load(g, ['sleep_ms(10)', 'sleep_ms(1000)']); expect(g.stepId).toBe('try');
  for (let i = 0; i < 4; i++) g = press(g);
  expect(g.stepId).toBe('answer');
});

test('the foghorn, from start to finish', () => {
  let g = wait(act(start(foghorn), 'run'), 6000); expect(g.stepId).toBe('count');
  g = wait(g, 500); expect(g.stepId).toBe('step');
  g = steps(act(g, 'pause'), 25); expect(g.stepId).toBe('blame');
  expect(choose(g, 'int i = 0').say).toContain('that would work too');
  g = load(choose(g, 'i <= count'), ...FIX.foghorn!); expect(g.stepId).toBe('works');
  g = choose(choose(g, 'What if'), 'Never stop');
  g = wait(load(g, ['i++', '']), 5000); expect(g.stepId).toBe('answer');
});

test('the mooring light, from a blank sheet to a design', () => {
  const PATTERN = 'gpio_put(LIGHT, 1); sleep_ms(200); gpio_put(LIGHT, 0); sleep_ms(200);';
  let g = act(start(mooring), 'run'); expect(g.stepId).toBe('pattern'); expect(title(g)).toBe('A light of your own'); expect(body(g)).toContain('**character**');
  g = load(g, ['// your pattern goes here', PATTERN]); expect(title(g)).toBe('Not quite a character'); expect(body(g)).toContain('blinks evenly'); expect(g.say).toBe('');
  g = load(g, [PATTERN, `${PATTERN}\n${PATTERN.replaceAll('200', '700')}`]); expect(g.stepId).toBe('button'); expect(body(g)).toContain("That's a character.");
  g = load(g, ['sleep_ms(700);\n\n  }', 'sleep_ms(700);\n    if (!gpio_get(BUTTON)) break;\n  }\n  gpio_put(LIGHT, 0);']); expect(title(g)).toBe('It needs to listen'); expect(body(g)).toMatch(/Out of 8 quick taps, only \d sent it dark/);
  g = choose(g, 'Give me a wait'); expect(g.sheet).toContain('void pause_ms(int ms)'); expect(g.sheet.indexOf('pause_ms')).toBeLessThan(g.sheet.indexOf('int main')); expect(g.stepId).toBe('button');
  expect(choose(g, 'Give me a wait').say).toContain('already on your sheet');
  g = load(g, ['while (true)', 'while (!stop)'], ['1); sleep_ms(200); gpio_put(LIGHT, 0); sleep_ms(200)', '1); pause_ms(200); gpio_put(LIGHT, 0); pause_ms(200)'], ['1); sleep_ms(700); gpio_put(LIGHT, 0); sleep_ms(700)', '1); pause_ms(700); gpio_put(LIGHT, 0); pause_ms(700)']);
  expect(g.stepId).toBe('works'); expect(g.event).toBe('lit'); expect(g.say).toMatch(/^Your light's character: 2 flashes every 1\.8 seconds\.$/);
});

test('the tide board, from start to finish', () => {
  let g = act(start(tide), 'run');
  for (let i = 0; i < 6; i++) { expect(g.stepId).toBe('count'); g = press(g); }
  expect(g.stepId).toBe('find');
  g = act(g, 'pause'); for (let i = 0; i < 20 && g.stepId === 'find'; i++) g = steps(g, 1);
  expect(g.stepId).toBe('mend'); expect(title(g)).toBe('A bit keeps its place'); expect(body(g)).toContain("a lamp that should have lit");
  g = load(g, ...FIX.tide!); expect(g.stepId).toBe('works'); expect(g.event).toBe('lit');
  g = choose(choose(g, 'What if'), 'Nothing'); expect(g.stepId).toBe('try');
  g = load(g, ['int tide = 0', 'int tide = 15']); expect(g.stepId).toBe('try'); expect(g.say).toBe('');
  g = press(g); expect(g.stepId).toBe('answer'); expect(title(g)).toContain('You called it');
  g = choose(g, 'Finish'); expect(body(g)).toContain('not by guessing');
});

test('the tide board can also be pressed all the way to 16', () => {
  let g = choose(choose(choose(mended(tide), 'Carry on'), 'What if'), 'It stays');
  for (let i = 0; i < 15; i++) g = press(g);
  expect(g.stepId).toBe('try'); g = press(g); expect(g.stepId).toBe('answer');
});

test('the harbour signal, from start to finish', () => {
  let g = wait(act(start(signal), 'run'), 3100); expect(g.stepId).toBe('find');
  g = act(g, 'pause'); for (let i = 0; i < 30 && g.stepId === 'find'; i++) g = steps(g, 1);
  expect(g.stepId).toBe('mend'); expect(body(g)).toContain("the chip's manual");
  g = load(g, ['gpio_out = 1', 'gpio_clr = 1']); expect(title(g)).toBe('Not quite'); expect(body(g)).toContain('none of the lamps');
  g = load(g, ['gpio_clr = 1', 'gpio_set = 1']); expect(g.stepId).toBe('works');
  g = choose(choose(g, 'What if'), 'They would go dark');
  g = wait(load(g, ['gpio_out = 0', 'gpio_set = 0']), 5000); expect(g.stepId).toBe('answer'); expect(title(g)).toBe('They stay lit');
});

test('the striking clock, from start to finish', () => {
  let g = wait(act(start(clock), 'run'), 14_000); expect(g.stepId).toBe('watch');
  g = wait(g, 800); expect(g.stepId).toBe('find');
  g = act(wait(g, 10_500), 'pause'); expect(g.chip.inside).not.toBe('main'); // striking again
  g = steps(g, 8); expect(g.stepId).toBe('mend');
  g = load(g, ...FIX.clock!); expect(g.stepId).toBe('works'); expect(g.say).toContain('hurries to catch up');
  g = choose(choose(g, 'What if'), 'No, it loses');
  g = load(g, ['last += 1000000', 'last = time_us_32()']); g = wait(g, 16_000); expect(g.stepId).toBe('try');
  g = wait(g, 600); expect(g.stepId).toBe('answer');
});

test('the visitor counter, from start to finish', () => {
  let g = press(wait(act(start(counter), 'run'), 1000)); expect(g.stepId).toBe('find');
  g = button(act(g, 'pause'), true); g = steps(g, 1); expect(g.say).toMatch(/^Pin 14 changed, so the chip left line 3\d and went into opened\.$/);
  g = steps(g, 1); expect(g.say).toBe('Line 9 put 6 in visitors, and the chip went back to main.');
  for (let i = 0; i < 30 && g.stepId === 'find'; i++) g = steps(g, 1);
  expect(g.stepId).toBe('mend');
  g = load(button(g, false), ['  visitors++;', '  if (time_us_32() - last > 50000) visitors++;\n  last = time_us_32();'], ['void opened', 'uint32_t last = 0;\nvoid opened']);
  expect(title(g)).toBe('Not quite'); expect(body(g)).toContain('once when the door opens, and once more when it closes'); expect(act(g, 'stuck').say).toContain('noted the rise');
  g = load({ ...g, sheet: counter.program }, ...FIX.counter!); expect(g.stepId).toBe('works'); expect(body(g)).toContain('the pin interrupts');
  g = choose(choose(g, 'What if'), 'Nothing');
  g = choose(g, 'Write it for me'); expect(g.sheet).not.toContain('volatile'); expect(g.stepId).toBe('try');
  g = press(wait(act(g, 'load'), 500)); expect(g.stepId).toBe('answer'); expect(g.chip.memory().find(m => m.name === 'visitors')!.value).toBe(1);
});

test('the reading light, from start to finish', () => {
  let g = act(start(reading), 'run');
  for (let i = 0; i < 5; i++) { expect(g.stepId).toBe('press'); g = press(g); }
  expect(g.stepId).toBe('find');
  g = button(act(g, 'pause'), true); for (let i = 0; i < 20 && g.stepId === 'find'; i++) g = steps(g, 1);
  expect(g.stepId).toBe('mend'); expect(g.say).toBe('Line 27 turned pin 15 on.'); expect(box(g, 'level')).toBe('25'); expect(g.chip.counter(15)).toEqual({ wrap: 4, level: 25, on: true });
  g = load(button(g, false), ...FIX.reading!); expect(g.stepId).toBe('works');
  g = press(g); expect(g.chip.level(15)).toBe(0.25);
  g = choose(choose(choose(g, 'What if'), 'A tenth'), 'Write it for me'); g = act(g, 'load');
  for (let i = 0; i < 4; i++) { expect(g.stepId).toBe('try'); g = press(g); }
  expect(g.stepId).toBe('answer'); expect(title(g)).toContain('You called it');
});

test('one line can turn a pin on for part of the time, and says so', () => {
  let g = button(mended(reading), true); g = act(wait(g, 100), 'pause');
  g = play(button(g, false), { type: 'step' }); g = button(steps(g, 8), true);
  for (let i = 0; i < 12 && !g.say.includes('%'); i++) g = steps(g, 1);
  expect(g.say).toBe('Line 27 turned pin 15 on for 50% of the time.');
});

test('the thermometer, from start to finish', () => {
  let g = wait(act(start(thermometer), 'run'), 4100); expect(g.stepId).toBe('find');
  g = act(g, 'pause'); for (let i = 0; i < 20 && g.stepId === 'find'; i++) g = steps(g, 1);
  expect(g.stepId).toBe('mend');
  g = load(g, FIX.thermometer![2]!, FIX.thermometer![3]!); expect(g.trial).toBe('jumps'); expect(body(g)).toContain('still jumps about'); expect(act(g, 'stuck').say).toContain('hardly matters');
  g = load(g, FIX.thermometer![0]!, FIX.thermometer![1]!); expect(g.stepId).toBe('works');
  const cool = g.chip.level(15); g = wait(button(g, true), 4000); expect(g.chip.level(15)).toBeGreaterThan(cool + 0.15); g = button(g, false); // held in a hand, it warms up
  g = choose(choose(choose(g, 'What if'), 'Be steadier'), 'Write it for me'); g = wait(act(g, 'load'), 1400); expect(g.stepId).toBe('answer');
});

test('the weather log, from start to finish', () => {
  const tip = (g: Game) => press(g, 120);
  let g = tip(act(start(log), 'run')); g = wait(tip(g), 6000); expect(g.stepId).toBe('mend'); expect(title(g)).toBe('Talking too fast');
  expect(paperOf(g).length).toBeGreaterThan(0); expect(paperOf(g)).not.toContain('Hour');
  g = load(g, FIX.log![0]!); expect(g.trial).toBe('forgets'); expect(title(g)).toBe('Now you can read it. Is it right?'); expect(act(g, 'stuck', 'stuck').say).toContain('total += rain;');
  g = wait(tip(tip(g)), 3000); g = wait(tip(g), 3000); expect(paperOf(g)).toMatch(/^Hour 1: 2 mm, total 2\nHour 2: 1 mm, total 1\n/);
  g = load(g, FIX.log![1]!); expect(g.stepId).toBe('works');
  g = choose(choose(choose(g, 'What if'), 'Make them'), 'Write it for me'); g = wait(act(g, 'load'), 6100); expect(g.stepId).toBe('answer'); expect(paperOf(g)).not.toContain('Hour 1'); // three seconds were up long ago
  g = choose(g, 'Finish'); expect(body(g)).toContain('by reading what the program printed'); expect(body(g)).not.toContain('one line at a time');
});

test('the wind gauge, from start to finish', () => {
  let g = wait(act(start(wind), 'run'), 2600); expect(g.stepId).toBe('find'); expect(box(g, 'sent')).toBe('-1');
  g = act(g, 'pause'); for (let i = 0; i < 10 && g.stepId === 'find'; i++) g = steps(g, 1);
  expect(g.stepId).toBe('mend'); expect(g.say).toBe('Line 30 asked for 0x10 on the bus, and nobody answered.');
  g = load(g, ...FIX.wind!); expect(g.stepId).toBe('works'); g = wait(g, 500); expect(box(g, 'tenths')).toBe('125');
  g = wait(button(g, true), 2000); expect(Number(box(g, 'tenths'))).toBeGreaterThan(370); g = button(g, false); // blown on
  g = act(wait(g, 100), 'pause'); do g = steps(g, 1); while (!g.say.includes('read')); expect(g.say).toMatch(/^Line 32 read \d+ and \d+ from 0x48\.$/);
  g = choose(choose(choose(g, 'What if'), '3200'), 'Write it for me'); g = wait(act(g, 'load'), 1400); expect(g.stepId).toBe('answer'); expect(Number(box(g, 'tenths'))).toBe(32000);
});

test('the weather station, by following its hints', () => {
  let g = start(station); expect(title(g)).toBe('When to bring the boats in');
  g = load(g, ['  while (true) {', '  int count = 0, strong = 0, calm = 0;\n  while (true) {'], ['// what should happen now?', 'if (count % 10 == 0) printf("%d knots\\n", wind);\n    count++;\n    // more']); expect(g.stepId).toBe('light');
  g = load(g, ['// more', 'gpio_put(SIGNAL, wind >= 25);']); expect(g.stepId).toBe('gust');
  g = load(g, ['gpio_put(SIGNAL, wind >= 25);', 'if (wind >= 25) { strong++; calm = 0; } else { calm++; strong = 0; }\n    if (strong >= 20) gpio_put(SIGNAL, 1);\n    // out']); expect(g.stepId).toBe('steady'); expect(g.trial).toBe('sticks');
  g = load(g, ['// out', 'if (calm >= 30) gpio_put(SIGNAL, 0);']); expect(g.stepId).toBe('works'); expect(g.event).toBe('lit');
  g = wait(button(wait(g, 500), true), 3000); expect(g.chip.level(15)).toBe(1); g = wait(button(g, false), 4500); expect(g.chip.level(15)).toBe(0); expect(paperOf(g)).toContain('knots');
});

test('a program stops at the lines it is told to, and carries on from there', () => {
  let g = play(start(wind), { type: 'stop at', line: 34 }); expect(g.say).toBe('It will stop when it gets to line 34.');
  g = wait(act(g, 'run'), 300); expect(g.running).toBe(false); expect(g.chip.line).toBe(34); expect(g.say).toBe('It has stopped at line 34, as you asked.');
  const { now } = g.chip; g = wait(act(g, 'run'), 300); expect(g.running).toBe(false); expect(g.chip.now).toBeGreaterThan(now + 90_000); // once round
  g = play(g, { type: 'stop at', line: 34 }); g = wait(act(g, 'run'), 300); expect(g.running).toBe(true); expect(g.stops.size).toBe(0);
});

test('restarting keeps the lines to stop at, and loading another program clears them', () => {
  const g = play(start(wind), { type: 'stop at', line: 34 }); expect(act(g, 'load').stops.size).toBe(1); expect(load(g, ...FIX.wind!).stops.size).toBe(0);
});

test('every program a card offers to write does what the card says it will', () => {
  for (const [m, word] of [[tide, 'ahead'], [signal, 'stays'], [clock, 'loses'], [counter, 'deaf'], [reading, 'dim'], [thermometer, 'wild'], [log, 'chatty'], [wind, 'swapped'], [motor, 'hunts'], [pump, 'restless'], [crane, 'at once'], [radio, 'drops'], [chart, 'steps'], [logbook, 'muddled']] as const) {
    const g = { ...start(m), did: new Set(['found']), stepId: 'try' };
    expect(act(choose(g, 'Write it for me'), 'load').trial, m.id).toBe(word); expect(m.whatIf).toContain(word);
  }
});

test('a counter that only looks now and then is not told it uses an interrupt', () => {
  const g = { ...start(counter), stepId: 'works', loaded: 'polling' };
  expect(body(g)).toContain('debouncing'); expect(body(g)).not.toContain('interrupts');
});

test('the egg timer, by following its hints', () => {
  let g = start(egg); expect(title(g)).toBe('An egg timer that listens');
  expect(act(g, 'stuck', 'stuck').say).toContain('listen();');
  g = load(choose(g, 'Give me a button'), ['  while (true) {\n    // your timer goes here\n', '  listen();\n  int left = 0;\n  int taken = 0;\n  while (true) {\n    if (taken != presses) { taken++; left++; }\n    // more\n    show(left);\n']);
  expect(g.stepId).toBe('down'); expect(g.trial).toBe('waits');
  g = load(g, ['  int taken = 0;', '  int taken = 0;\n  uint32_t last = 0;'], ['{ taken++; left++; }', '{ if (left == 0) last = time_us_32(); taken++; left++; }'], ['// more', 'if (left > 0 && time_us_32() - last >= MINUTE) { last += MINUTE; left--; /* ring */ }']);
  expect(g.stepId).toBe('ring'); expect(title(g)).toBe('Now make it ring');
  g = load(g, ['/* ring */', 'if (left == 0) gpio_put(BELL, 1);']); expect(g.trial).toBe('rings on'); expect(title(g)).toBe('Nearly time for breakfast');
  g = load(g, ['taken++;', 'taken++; gpio_put(BELL, 0);']); expect(g.stepId).toBe('works'); expect(g.event).toBe('lit');
});

test('ready-made code needs a main to sit above', () => {
  const g = { ...start(mooring), stepId: 'button', sheet: 'nothing here' };
  expect(choose(g, 'Give me a wait')).toMatchObject({ sheet: 'nothing here', event: 'wrong' });
});

test('restarting the program it came with does not give the fault away', () => {
  for (const m of MACHINES) expect(act(start(m), 'load').say, m.id).toBe('');
});

test('what one line did is said, and is true', () => {
  let g = start(lantern);
  const said = (n = 1) => { g = steps(g, n); return g.say; };
  expect(said(4)).toBe('Line 10 turned pin 15 on.');
  expect(said()).toBe('Line 11 waited 500 ms.');
  expect(said()).toBe('Line 12 ran, and nothing changed.');
  g = start(slipway);
  expect(said(6)).toBe('Line 13 put false in was.');
  g = button(steps(g, 1), true);
  expect(said()).toBe('Line 16 put true in pressed.');
  expect(said(2)).toBe('Line 18 put true in on.');
  g = steps(start(bell), 5);
  expect(said()).toBe('Line 13 sent the chip to line 14.');
  g = button(steps(g, 3), true);
  expect(said()).toBe('Line 13 sent the chip to line 16.');
  g = steps(start(foghorn), 3);
  expect(said()).toBe('Line 19 went into blasts.');
});

test('what a line did to a register or an interrupt is said too', () => {
  let g = start(signal);
  while (!g.say.startsWith('Line 13')) g = steps(g, 1);
  expect(g.say).toBe('Line 13 turned pin 13 on.');
  do g = steps(g, 1); while (!g.say.startsWith('Line 13'));
  expect(g.say).toBe('Line 13 turned pin 13 off and pin 12 on.');
});

const REPAIRS = MACHINES.filter(m => !m.brief);
for (const m of REPAIRS) {
  test(`${m.name}: mended before the fault was found`, () => {
    let g = mended(m);
    expect(g.stepId).toBe('early'); expect(title(g)).toContain('How did you know?');
    expect(choose(g, 'Carry on').stepId).toBe('works');
    g = choose(g, 'Let me see'); expect(g.sheet).toBe(m.program); expect(g.stepId).toBe(m.steps[0]!.id);
    g = choose(choose(mended(m), 'Carry on'), 'What if'); expect(g.stepId).toBe('guess');
  });

  test(`${m.name}: a change that doesn't mend it says what it does now`, () => {
    const g = load(start(m), ['int main() {', 'int main() {\n  while (true) { }']);
    expect(g.stepId).toBe('mend'); expect(body(g)).toBe(m.instead(g.trial)); expect(title(g)).toBe('Not quite');
    expect(load(g, ['\n  while (true) { }', '']).stepId).toBe(m.steps[0]!.id); // the old program again
  });

  test(`${m.name}: every card has two hints and says something`, () => {
    for (const s of [...m.steps, m.early!]) {
      const g = { ...start(m), stepId: s.id };
      for (const words of [s.title, s.body, ...s.hints]) expect(read(words, g).length).toBeGreaterThan(5);
    }
  });

  test(`${m.name}: the ending only praises finding the fault if they did`, () => {
    const end = m.steps.at(-1)!;
    expect(read(end.body, { ...start(m), did: new Set() })).not.toContain('You found');
    expect(read(end.body, { ...start(m), did: new Set(['found']) })).toContain('You found');
  });
}

test('a program that cannot be read is not loaded, and the chip keeps the old one', () => {
  const g = wait(act(start(lantern), 'run'), 300), next = load(g, ['sleep_ms(500);', 'sleep_ms(500)']);
  expect(next.mistake).not.toBeNull(); expect(next.say).toMatch(/^Line \d+\. /); expect(next.event).toBe('wrong');
  expect(next.chip).toBe(g.chip); expect(next.running).toBe(true); expect(next.loaded).toBe(lantern.program);
  expect(play(next, { type: 'write', sheet: lantern.program }).mistake).toBeNull(); // typing clears it
});

test('typing changes the sheet and nothing else', () => {
  const g = act(start(lantern), 'run'), typed = play(g, { type: 'write', sheet: 'hello' });
  expect(typed.sheet).toBe('hello'); expect(typed.chip).toBe(g.chip); expect(typed.stepId).toBe(g.stepId);
});

test('a crash stops the chip and says why, and Run starts it again', () => {
  let g = load(start(lantern), ['sleep_ms(500);', 'int a = 1 / 0;']);
  g = wait(g, 100); expect(g.running).toBe(false); expect(g.say).toContain('divides by zero');
  g = act(g, 'run'); expect(g.running).toBe(true); expect(g.chip.stopped).toBeNull();
});

test('running and coming back gives the same story back when nothing has happened', () => {
  const g = act(start(lantern), 'run');
  expect(pass(g, 1000)).toBe(g);
  expect(pass(start(lantern), 1000).chip.now).toBe(0); // paused, so no time passes
});

test('a saved machine opens where it was left', () => {
  const g = choose(mended(bell), 'Carry on'), back = resume(bell, { sheet: g.sheet + '\n// more', loaded: g.loaded, did: [...g.did], step: g.stepId });
  expect(back.stepId).toBe('works'); expect(back.sheet).toContain('// more'); expect(back.trial).toBe('works'); expect(back.running).toBe(false);
  expect(resume(bell, { sheet: 'x', loaded: 'not a program', did: [], step: 'works' }).loaded).toBe(bell.program); // damaged
  expect(resume(bell, { sheet: 'x', loaded: bell.program, did: [], step: 'gone' }).sheet).toBe(bell.program); // the story has changed since
});

test('a dense stream of changes does not pile up for ever', () => {
  let g = load(start(lantern), ['while (true) {', 'while (true) { gpio_put(LANTERN, 0); gpio_put(LANTERN, 1); }\n  while (true) {']);
  g = wait(g, 12_000);
  expect(g.chip.edges.length).toBeLessThan(260_000);
});

test('foghorn: a fix that works by luck gets a kind word of warning', () => {
  expect(load(start(foghorn), ['blasts(3)', 'blasts(2)']).say).toContain('might puzzle');
});
