import { expect, test } from 'vitest';
import { circuitOf, settle, tryAll, type Pad } from './circuit';
import { BLUE, draw, GREEN, JOINT, read, RED, rub, topOf, YELLOW, type Spot } from './drawing';

const INVERTER = `
bbbbbbbbbbb
...b.r.....
...2yzyy...
...yyzy2...
.....r.b...
bb3rrr.bbbb
.....r.b...
...ggxg1...
...1gxgg...
...b.r.....
bbbbbbbbbbb`.trim();
const PADS: Pad[] = [{ name: 'power', is: 'power', at: [0, 0] }, { name: 'in', is: 'input', at: [0, 5] }, { name: 'out', is: 'output', at: [10, 5] }, { name: 'ground', is: 'ground', at: [0, 10] }];
const free = () => false;
/** The inverter, with some of its squares changed. */
const but = (...changes: [x: number, y: number, letter: string][]) => {
  const rows = INVERTER.split('\n').map(r => [...r]);
  for (const [x, y, letter] of changes) rows[y]![x] = letter;
  return rows.map(r => r.join('')).join('\n');
};
const out = (text: string, inputs: boolean[], pads = PADS) => { const c = circuitOf(text, pads); return settle(c, inputs).levels[c.pads.find(p => p.pad.is === 'output')!.net]; };
const not = ([a]: boolean[]) => !a;
const wordFor = (text: string, pads = PADS, want = not) => tryAll(circuitOf(text, pads), want).word;

test('an inverter is one switch of each kind, and always pulls one way', () => {
  const c = circuitOf(INVERTER, PADS);
  expect(c.switches.map(s => s.kind).sort()).toEqual(['green', 'yellow']);
  expect(c.switches[0]!.gate).toBe(c.switches[1]!.gate);
  expect([out(INVERTER, [false]), out(INVERTER, [true])]).toEqual(['1', '0']);
  expect(tryAll(c, not)).toMatchObject({ word: 'works', faults: new Set() });
  expect(settle(c, [true]).hot).toBe(false);
});

test('layers that cross are only joined by a joint', () => {
  expect(wordFor(but([2, 5, 'R']))).toBe('adrift'); // the input never reaches the red strip
  expect(wordFor(but([7, 3, 'Y']))).toBe('adrift'); // nothing pulls the output up
});

test('a red strip that stops short leaves a road', () => {
  const text = but([5, 8, 'g'], [5, 9, '.']), c = circuitOf(text, PADS);
  expect(c.switches.map(s => s.kind)).toEqual(['yellow']);
  expect(settle(c, [true])).toMatchObject({ hot: false });
  expect(settle(c, [false])).toMatchObject({ hot: true });
  expect([out(text, [true]), out(text, [false])]).toEqual(['0', '0']); // a whole strip is as good as a wire, so ground wins
  expect(wordFor(text)).toBe('fights');
});

test('each kind of switch is only good at one level, and a good gate mends a weak one', () => {
  const follower = INVERTER.replace(/[yz2g x1]/g, l => ({ y: 'g', z: 'x', 2: '1', g: 'y', x: 'z', 1: '2' })[l] ?? l);
  expect([out(follower, [true]), out(follower, [false])]).toEqual(['weak 1', 'weak 0']);
  expect(wordFor(follower, PADS, ([a]) => a!)).toBe('weak');
  const both = follower.split('\n').map((row, y) => row.slice(0, -1) + (y === 5 ? 'b' : row.at(-1)) + INVERTER.split('\n')[y]).join('\n');
  const pads = PADS.map(p => (p.is === 'output' ? { ...p, at: [21, 5] as Spot } : p));
  expect([out(both, [true], pads), out(both, [false], pads)]).toEqual(['0', '1']);
});

test('with nothing pulling it, a wire keeps what it had, unless it drains', () => {
  const cut = but([3, 9, '.']), c = circuitOf(cut, PADS), net = c.pads[2]!.net;
  const night = settle(c, [false]), dawn = settle(c, [true], night);
  expect([night.levels[net], dawn.levels[net], dawn.hot]).toEqual(['1', 'kept 1', false]);
  expect(settle(c, [true]).levels[net]).toBe('adrift'); // from cold, nobody knows
  expect(wordFor(cut)).toBe('adrift');
  const lamp = PADS.map(p => (p.is === 'output' ? { ...p, drains: true as const } : p));
  expect(out(cut, [true], lamp)).toBe('0'); expect(wordFor(cut, lamp)).toBe('works');
});

test('power joined to ground says so, and never works', () => {
  const text = INVERTER.split('\n').map((row, y) => (y ? 'b' + row.slice(1) : row)).join('\n').replace('\nbb3', '\n.b3');
  expect(wordFor(text)).not.toBe('works');
  const side = INVERTER.split('\n').map(row => row + 'b').map((row, y) => (y % 10 ? row.slice(0, -2) + '.b' : row)).join('\n');
  expect(wordFor(side, PADS.map(p => (p.is === 'output' ? { ...p, at: [9, 5] as Spot } : p)))).toBe('short');
});

test('a ring that chases its own tail stops, and counts as fighting', () => {
  // the output goes round the bottom, back to the inverter's own red strip
  const ring = but([0, 5, '.'], [1, 5, '.'], [2, 5, '.'], [3, 5, '.'], [4, 5, '.'], [6, 5, 'b'], [5, 5, '3']);
  expect(wordFor(ring, PADS.filter(p => p.is !== 'input'), () => true)).toBe('fights');
});

test('a switch that has nothing to do with the output is left out of it', () => {
  const beside = INVERTER.split('\n').map((row, y) => (y % 10 ? row + '..gxg' : row + 'bbbbb')).join('\n');
  expect(wordFor(beside)).toBe('works');
});

test('drawing', () => {
  const at = (text: string, x: number, y: number) => read(text)![y]![x];
  expect(at(draw(INVERTER, YELLOW, [[4, 7], [5, 7]], free).text, 5, 7)).toBe(YELLOW | RED);
  expect(at(draw(INVERTER, JOINT, [[5, 5]], free).text, 5, 5)).toBe(RED | BLUE | JOINT);
  for (const spot of [[5, 7], [0, 1]] as Spot[]) { const got = draw(INVERTER, JOINT, [spot], free); expect(got.text).toBe(INVERTER); expect(got.refused).not.toBe(''); }
  expect(draw(INVERTER, RED, [[3, 2]], free)).toMatchObject({ text: INVERTER, refused: expect.stringContaining('joint') });
  expect(draw(INVERTER, GREEN, [[2, 5]], free)).toMatchObject({ text: INVERTER, refused: expect.stringContaining('joint') });
  expect(draw(INVERTER, RED, [[0, 0], [99, 99], [-1, 3]], ([, y]) => y === 0)).toEqual({ text: INVERTER, refused: '' });
});

test('rubbing out', () => {
  const at = (text: string, x: number, y: number) => read(text)![y]![x];
  expect(at(rub(INVERTER, BLUE, [[3, 2]], free), 3, 2)).toBe(YELLOW);
  expect(at(rub(INVERTER, YELLOW, [[3, 2]], free), 3, 2)).toBe(BLUE);
  expect(at(rub(INVERTER, JOINT, [[3, 2]], free), 3, 2)).toBe(YELLOW | BLUE);
  expect(rub(INVERTER, RED, [[3, 2]], free)).toBe(INVERTER);
  expect([topOf(YELLOW | BLUE | JOINT), topOf(GREEN | RED), topOf(0)]).toEqual([JOINT, RED, 0]);
});

test("text that isn't a drawing is turned down", () => {
  for (const bad of ['', 'gg\ng', 'gq', 'constructor', 'gg\n']) expect(read(bad)).toBeNull();
  expect(read('g.\n.b')).toEqual([[GREEN, 0], [0, BLUE]]);
});
