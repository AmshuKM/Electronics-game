// What the engine room's trials make of a program: the fault, several repairs, and near misses. Then what the things its chips push against do.
import { expect, test } from 'vitest';
import type { Pins } from '../chip/world';
import type { Machine } from '../game/game';
import { crane } from './crane';
import { hoist } from './hoist';
import { haul, hook, tank, turntable } from './machinery';
import { motor } from './motor';
import { pump } from './pump';
import { change, main, trial } from './testing';
import { winch } from './winch';

type Swap = [from: string, to: string];

test('every word a trial can give has something for the card to say', () => {
  const words: [Machine, string[]][] = [
    [winch, ['early', 'dead', 'lets go', 'short', 'pulls on', 'tugs', 'again', 'once']], [motor, ['still', 'races', 'wrong', 'slows', 'gives up', 'droops', 'late', 'hunts']],
    [pump, ['restless', 'chatters', 'floods', 'short', 'dry', 'spills', 'slow dog', 'gives up', 'blind']], [crane, ['crashes', 'at once', 'still', 'stops', 'later', 'slow', 'numbers']],
    [hoist, ['dead', 'early', 'lets go', 'short', 'restless', 'pulls on', 'sets off', 'once', 'snaps', 'jams', 'repeats', 'frozen']],
  ];
  for (const [m, all] of words) for (const word of all) expect(m.instead(word), `${m.id}: ${word}`).toMatch(/^[A-Z].*\.$/);
});

const PULL = "      // pull until it's home", HOME: Swap = [PULL, '      if (home) state = HOME;'];
test('winch: any way of stopping at the switch works', () => {
  expect(change(winch, HOME)).toBe('works');
  expect(change(winch, [PULL, '      while (gpio_get(SWITCH)) { gpio_put(WINCH, 1); }\n      state = HOME;'])).toBe('works'); // waits right there
  expect(trial(winch, main('gpio_init(9); gpio_pull_up(9);\nbool on = false, was = false;\nwhile (true) {\nbool now = !gpio_get(14), home = !gpio_get(9);\nif (now && !was && !home) on = true;\nif (home) on = false;\nwas = now;\ngpio_put(15, on);\nsleep_ms(5);\n}'))).toBe('works'); // no states with names
});

test('winch: near misses are told apart', () => {
  expect(change(winch, [PULL, '      if (home) state = WAITING;'])).toBe('tugs');
  expect(change(winch, [PULL, '      sleep_ms(3500); state = HOME;'])).toBe('short'); // long enough for a light boat, and not for a heavy one
  expect(change(winch, [PULL, '      gpio_put(WINCH, 1); sleep_ms(6000); state = HOME;'])).toBe('pulls on');
  expect(change(winch, HOME, ['      if (!home) state = WAITING;\n', ''])).toBe('once');
  expect(change(winch, [PULL, '      if (!pressed) state = WAITING;'])).toBe('lets go');
  expect(change(winch, ['state = WAITING;', 'state = HAULING;'])).toBe('early'); expect(change(winch, HOME, ['if (pressed) state', 'if (home) state'])).toBe('dead');
  expect(change(winch, HOME, ['if (!home) state = WAITING;', 'if (!home) state = HAULING;'])).toBe('again');
});

const LOOK = 'int speed = ticks;', correct = (c: string): Swap => [LOOK, `${LOOK}\n    ${c}`];
test('lamp motor: any gentle correction works, however it is worked out', () => {
  for (const gain of [1, 4, 8, 20]) expect(change(motor, correct(`power += (WANTED - speed) * ${gain};`)), String(gain)).toBe('works');
  expect(change(motor, correct('if (speed < WANTED) power += 10; else if (speed > WANTED) power -= 10;'))).toBe('works');
  expect(change(motor, ['int power = 500;', 'int power = 0;'], correct('power += (WANTED - speed) * 4;'))).toBe('works'); // no guess at all
  expect(change(motor, ['  int power = 500;', '  int sum = 0, power = 500;'], correct('sum += WANTED - speed; power = 500 + sum * 4 + (WANTED - speed) * 10;'))).toBe('works');
});

test('lamp motor: near misses are told apart', () => {
  for (const gain of [25, 100]) expect(change(motor, correct(`power = 500 + (WANTED - speed) * ${gain};`))).toBe('droops'); // it forgets what it learned
  expect(change(motor, correct('if (speed < WANTED) power++; else if (speed > WANTED) power--;'))).toBe('late');
  expect(change(motor, correct('power += (WANTED - speed) * 100; if (power < 0) power = 0; if (power > 999) power = 999;'))).toBe('hunts');
  expect(change(motor, correct('power += (WANTED - speed) * 100;'))).toBe('races'); // below 0 comes out as a huge number
  expect(change(motor, correct('power += (speed - WANTED) * 4;'))).not.toBe('works');
  expect(change(motor, ['= 500;', '= 700;'])).toBe('wrong'); expect(change(motor, ['= 500;', '= 0;'])).toBe('still'); expect(change(motor, ['= 500;', '= 999;'])).toBe('races');
});

const DOG: Swap[] = [['stdlib.h"', 'stdlib.h"\n#include "hardware/watchdog.h"'], ['(PUMP, GPIO_OUT);\n', '(PUMP, GPIO_OUT);\n  watchdog_enable(1000, true);\n']], FEED: Swap = ['int down = measure();', 'watchdog_update();\n    int down = measure();'];
const LOOP = '  while (!gpio_get(ECHO)) { }\n', giveUp = (then: string): Swap => [LOOP, `  uint32_t asked = time_us_32();\n  while (!gpio_get(ECHO)) {\n    if (time_us_32() - asked > 30000) ${then}\n  }\n`], slower = (ms: number): Swap => ['(1000, true)', `(${ms}, true)`];
test('oil pump: a watchdog works, and so does knowing when to give up', () => {
  expect(change(pump, ...DOG, FEED)).toBe('works'); expect(change(pump, ...DOG, FEED, slower(500))).toBe('works'); expect(change(pump, ...DOG, FEED, slower(2000))).toBe('works');
  expect(change(pump, giveUp('return 0;'))).toBe('works'); // as if it were full
  expect(change(pump, giveUp('{ gpio_put(PUMP, 0); return 20; }'))).toBe('works');
});

test('oil pump: near misses are told apart', () => {
  expect(change(pump, ...DOG)).toBe('restless'); expect(change(pump, ...DOG, FEED, slower(50))).toBe('restless');
  expect(change(pump, ...DOG, FEED, [LOOP, '  while (!gpio_get(ECHO)) { watchdog_update(); }\n'])).toBe('spills'); // fed while it's stuck
  expect(change(pump, ...DOG, FEED, slower(4000))).toBe('slow dog');
  expect(change(pump, giveUp('return 20;'))).toBe('blind'); expect(change(pump, giveUp('return 99;'))).toBe('blind');
  expect(change(pump, giveUp('{ gpio_put(PUMP, 0); while (true) { } }'))).toBe('gives up');
  expect(trial(pump, main('while (true) { gpio_put(15, 1); gpio_put(15, 0); }'))).toBe('chatters'); expect(change(pump, ['PUMP, 0)', 'PUMP, 1)'])).toBe('floods'); expect(change(pump, ['PUMP, 1)', 'PUMP, 0)'])).toBe('dry');
});

const NEXT = '  lift(crate + 1);  // on to the next\n', BYE = '  printf("That\'s all of them\\n");\n', FOREVER: Swap = ['  lift(1);', '  for (int n = 1; true; n++) lift(n);'];
test('supply crane: a loop works, wherever it is', () => {
  expect(change(crane, [NEXT, ''], [BYE, ''], FOREVER)).toBe('works'); expect(change(crane, [NEXT, ''], FOREVER)).toBe('works');
  expect(change(crane, ['(int crate) {', '(int crate) { while (true) {'], [NEXT, '  crate++; }\n'])).toBe('works');
});

test('supply crane: near misses are told apart', () => {
  expect(change(crane, ['int power[', 'uint8_t power['])).toBe('later'); // a smaller list only puts it off
  expect(change(crane, ['  int power[STEPS];  // a gentle start\n', ''], ['void lift', 'int power[STEPS];\nvoid lift'])).toBe('later');
  expect(change(crane, [NEXT, ''])).toBe('stops'); expect(change(crane, [NEXT, ''], ['  lift(1);', '  while (true) lift(1);'])).toBe('numbers');
  expect(change(crane, [NEXT, ''], FOREVER, ['sleep_ms(400)', 'sleep_ms(9000)'])).toBe('slow'); expect(change(crane, ['  lift(1);', ''])).toBe('still');
});

const NOW = '    // what should happen now?\n', ABOVE: Swap = ['  while (true) {', '  int state = 0;\n  uint32_t began = 0;\n  while (true) {'], WATCH: Swap = ['(HOIST, GPIO_OUT);\n', '(HOIST, GPIO_OUT);\n  watchdog_enable(1000, true);\n'];
const GO = '    if (state == 0 && pressed) { state = 1; began = time_us_32(); }\n', STOP = '    if (state == 1 && top) state = 2;\n', LATE = '    if (state == 1 && time_us_32() - began > 4000000) state = 2;\n', BACK = '    if (state == 2 && !top && !pressed) state = 0;\n', PUT = '    gpio_put(HOIST, state == 1);\n', FED = '    watchdog_update();\n';
const design = (lines: string[], ...more: Swap[]) => change(hoist, ABOVE, ...more, [NOW, lines.join('')]);
test('lifeboat hoist: how far a design has got is told apart', () => {
  expect(design([GO, PUT])).toBe('pulls on'); expect(design([GO, STOP, PUT])).toBe('once');
  expect(design([GO, STOP, '    if (state == 2 && !top) state = 0;\n', PUT])).toBe('snaps');
  expect(design([GO, STOP, LATE.replace('4000000', '5500000'), BACK, PUT])).toBe('jams'); expect(design([GO, STOP, LATE.replace('4000000', '2000000'), BACK, PUT])).toBe('short');
  expect(design([GO, STOP, LATE, '    if (state == 2 && !top) state = 0;\n', PUT])).toBe('repeats');
  expect(design([GO, STOP, LATE, BACK, PUT])).toBe('frozen'); expect(design([GO, STOP, LATE, BACK, PUT], WATCH)).toBe('restless');
  expect(design(['    gpio_put(HOIST, !top);\n'])).toBe('early'); expect(design(['    gpio_put(HOIST, pressed && !top);\n'])).toBe('lets go');
});

test('lifeboat hoist: very different designs all pass', () => {
  expect(design([FED, GO, STOP, LATE, BACK, PUT], WATCH)).toBe('works');
  // no states: one long lift, that counts how long it has been
  expect(design(['    watchdog_update();\n    if (pressed) {\n      gpio_put(HOIST, 1);\n      for (int i = 0; i < 400 && gpio_get(TOP); i++) { watchdog_update(); sleep_ms(10); }\n      gpio_put(HOIST, 0);\n      while (!gpio_get(TOP) || !gpio_get(BUTTON)) { watchdog_update(); }\n    }\n'], WATCH)).toBe('works');
});

test('lifeboat hoist: the list only ticks what is true', () => {
  const ticks = (t: string) => hoist.brief!.checks(t).map(c => +c.done).join('');
  expect(['dead', 'restless', 'pulls on', 'once', 'snaps', 'jams', 'repeats', 'frozen', 'works'].map(ticks)).toEqual(['00000', '00000', '10000', '10000', '11000', '11000', '11100', '11110', '11111']);
});

/** Pins that are pushed by hand. */
const pinsAt = (level: number) => { const driven: Record<number, unknown> = {}; return { driven, pins: { level: () => level, drive: (pin, to) => { driven[pin] = to; }, later() {}, used: () => 0 } as Pins }; };
const push = (w: { move?(p: Pins, now: number): void }, level: number, seconds: number, from = 0) => { const { pins, driven } = pinsAt(level); for (let ms = 1; ms <= seconds * 1000; ms++) w.move!(pins, from + ms * 1000); return driven; };
test('a boat comes up, shuts the switch, and is floated off again', () => {
  const boat = haul(4); expect(push(boat, 1, 3.9)[9]).toBeNull(); expect(boat.place).toBeCloseTo(0.975); expect(push(boat, 1, 0.2)[9]).toBe(0);
  push(boat, 0, 1.9); expect(boat.place).toBe(1); push(boat, 0, 1.3); expect(boat.place).toBe(0);
  push(boat, 1, 1); push(boat, 0, 5); expect(boat.place).toBeCloseTo(0.25); // let go on the way, it stays put
  boat.broken = 'switch'; expect(push(boat, 1, 5)[9]).toBeNull(); boat.broken = null;
});

test('a rope snaps if it is pulled for too long, and the boat goes back in the water', () => {
  const boat = haul(3, 3); push(boat, 1, 5.9); expect(boat.snapped).toBe(false); expect(boat.trouble).toBeCloseTo(1, 1); push(boat, 1, 0.2); expect(boat.snapped).toBe(true); push(boat, 1, 2); expect(boat.place).toBe(0);
  const caught = haul(3, 3); caught.broken = 'rope'; push(caught, 1, 3); expect(caught.place).toBeCloseTo(0.6, 2); caught.broken = null; push(caught, 1, 1.5); expect(caught.place).toBe(1);
});

test('the lens takes its time, ticks as it turns, and is slowed by the wind', () => {
  const lens = turntable(); push(lens, 0.5, 0.4); expect(lens.speed).toBeGreaterThan(110); expect(lens.speed).toBeLessThan(140); push(lens, 0.5, 4); expect(lens.speed).toBeCloseTo(200, 0);
  lens.wind = 1; push(lens, 0.5, 4); expect(lens.speed).toBeCloseTo(120, 0); push(lens, 0.1, 9); expect(lens.speed).toBeCloseTo(0, 0); // never backwards
  expect(lens.past.length).toBeGreaterThan(50); expect(lens.past.length).toBeLessThanOrEqual(401);
});

test('the gauge answers with a pulse as long as the way down, unless it misses its cue', () => {
  const oil = tank(fill => fill === 1, 0.6), heard: number[] = [], ping = () => { heard.length = 0; oil.feel!(12, 0, micros => heard.push(micros), 0); return heard.length ? Math.round((heard[1]! - heard[0]!) / 58) : null; };
  expect(ping()).toBe(25); push(oil, 0, 4); expect(ping()).toBe(35); push(oil, 1, 4); expect(oil.place).toBeCloseTo(0.8, 1); expect(ping()).toBeNull(); expect(oil.lost).toBe(true); expect(ping()).toBe(15); expect(oil.lost).toBe(false);
  oil.tick!(true, 0); expect(ping()).toBeNull(); expect(ping()).toBeNull(); oil.tick!(false, 0); expect(ping()).not.toBeNull();
  push(oil, 1, 1.9); expect(oil.trouble).toBe(0); push(oil, 1, 2); expect(oil.place).toBe(1); expect(oil.trouble).toBeGreaterThan(0.1);
});

test('a crate comes off each time the hook gets to the top, and not before', () => {
  const h = hook(); push(h, 1, 0.2); expect(h.done).toBe(0); push(h, 1, 1); expect(h.done).toBe(1); push(h, 0, 0.1); push(h, 1, 1); expect(h.done).toBe(1); push(h, 0, 1); push(h, 1, 1); expect(h.done).toBe(2);
});

test('every trial here is quick', () => {
  for (const [m, ...swaps] of [[winch, HOME], [motor, correct('power += (WANTED - speed) * 4;')], [pump, ...DOG, FEED], [crane, [NEXT, ''], FOREVER], [hoist, ABOVE, WATCH, [NOW, [FED, GO, STOP, LATE, BACK, PUT].join('')]]] as [Machine, ...Swap[]][]) {
    const began = performance.now();
    change(m, ...swaps);
    expect(performance.now() - began, m.id).toBeLessThan(700);
  }
});
