import { expect, test } from 'vitest';
import { level, parse, slowed, time, write } from './line';
import { BATTERY, clockAt, HOURS, parseNight, spend, writeNight } from './market';

const takes = (text: string, load: number) => time(parse(text)!, load).ticks;

test('a line can be written down and read back, and nonsense is no line', () => {
  for (const text of ['g1', 'g1 w w g4 w v3', 'g256 v2']) expect(write(parse(text)!)).toBe(text);
  for (const bad of ['', 'w g1', 'g3', 'g0', 'g512', 'g1 x', 'g1 v5', 'g1 v1', 'v3', `g1${' w'.repeat(60)}`, 'g1  w', 'g1.5']) expect(parse(bad)).toBeNull();
});
test('a gate that fills one like itself takes a tick for that, and one for itself', () => { expect(takes('g1', 1)).toBe(2); expect(takes('g8', 8)).toBe(2); expect(takes('g1', 4)).toBe(5); });
test('a gate can be too big as well as too small', () => {
  const bell = [1, 2, 4, 8, 16, 32, 64].map(size => takes(`g1 g${size}`, 64)); expect(bell).toEqual([67, 36, 22, 18, 22, 36, 67]);
});
test('four even steps beat one leap, and eight small ones', () => {
  expect(takes('g1', 256)).toBe(257); expect(takes('g1 g4 g16 g64', 256)).toBe(20); expect(takes('g1 g2 g4 g8 g16 g32 g64 g128', 256)).toBe(24);
});
test('a wire twice as long takes nearly four times as long by itself, and a gate on every corner is as slow as none', () => {
  const wire = (streets: number) => takes(`g4${' w'.repeat(streets)}`, 4), alone = (streets: number) => wire(streets) - (4 + streets * 2 + 4) / 4;
  expect(alone(16) / alone(8)).toBeCloseTo(40 / 12); expect(wire(16)).toBe(50);
  expect(takes(`g4 w${' g4 w'.repeat(15)}`, 4)).toBe(50); expect(takes('g4 w w w w g4 w w w w g4 w w w w g4 w w w w', 4)).toBe(32);
});
test('energy goes with the square of the voltage, and time goes up as it falls', () => {
  const at = (v: string) => time(parse(`g1 w w g4${v}`)!, 8); expect(at('').energy).toBe(22); expect(at(' v2').energy).toBe(5.5);
  expect(slowed(4)).toBe(1); expect(slowed(3)).toBeCloseTo(1.33, 2); expect(slowed(2)).toBeCloseTo(2.55, 2); expect(at(' v2').ticks).toBeCloseTo(at('').ticks * slowed(2));
});
test('a wire is half full just when the next gate notices, and its near end fills first', () => {
  const { stages, ticks } = time(parse('g2 w w w g4 w v3')!, 4); expect(stages[1]!.from).toBeCloseTo(stages[0]!.ticks); expect(ticks).toBeCloseTo(stages[0]!.ticks + stages[1]!.ticks);
  for (const s of stages) { expect(level(s, s.streets, s.from + s.ticks)).toBeCloseTo(0.5); expect(level(s, s.streets, s.from)).toBe(0); }
  expect(level(stages[0]!, 1, 3)).toBeGreaterThan(level(stages[0]!, 3, 3)); expect(level(stages[0]!, 3, 1e6)).toBeCloseTo(1);
});

const night = (text: string) => spend(parseNight(text)!);
test('a night can be written down and read back', () => {
  expect(writeNight(parseNight('on clock off on on v3')!)).toBe('on clock off on on v3'); for (const bad of ['', 'on on on on', 'on on on on on on', 'on on on on no', 'on on on on on v1']) expect(parseNight(bad)).toBeNull();
});
test('clocks take the most, and stopping only those is not quite enough', () => {
  expect(night('on on on on on')).toMatchObject({ work: 50, clocks: 300, leaks: 60, forgets: false }); expect(clockAt(night('on on on on on').lasts)).toBe('12:10 am');
  expect(clockAt(night('clock clock clock clock clock').lasts)).toBe('4:45 am'); expect(night('off off off clock off')).toMatchObject({ lasts: HOURS, forgets: false }); expect(night('off off off off off').forgets).toBe(true);
});
test('the battery starts full, only goes down, and never goes below nothing', () => {
  for (const text of ['on on on on on', 'off off off clock off v2']) { const { left } = night(text); expect(left).toHaveLength(HOURS + 1); expect(left[0]).toBe(BATTERY); left.slice(1).forEach((l, i) => { expect(l).toBeLessThanOrEqual(left[i]!); expect(l).toBeGreaterThanOrEqual(0); }); }
});
test('the clock on the wall goes from evening to morning', () => { expect([0, 5.5, 6, 7.25, 12].map(clockAt)).toEqual(['6:00 pm', '11:30 pm', '12:00 am', '1:15 am', '6:00 am']); });
