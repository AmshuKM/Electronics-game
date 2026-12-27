import { expect, test } from 'vitest';
import { expect as average, make, MOST, RADIUS } from './pack';
import { bare, describe, describeAll, parse, read, run, STEPS, topOf, write, type Do, type Masks } from './wafer';

const WIDE = 30, MASKS: Masks = { light: [[10, 14]], gates: [[12, 17]], masked: [[4, 11], [18, 25]], yellow: [[18, 25]], well: [[15, 29]], holes: [[6, 7]], wires: [[2, 27]], islands: [[4, 25]] };
const after = (text: string, slip?: { does: Do; by: number }) => run(bare(WIDE), parse(text)!, MASKS, slip).at(-1)!;
const has = (text: string, stuff: string) => after(text).flatMap((c, x) => (c.on.some(l => l.stuff === stuff) ? [x] : []));
const span = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

test('a recipe can be written down and read back, and nonsense is no recipe', () => {
  const text = 'glass resist light:3 develop etch strip'; expect(write(parse(text)!)).toBe(text); expect(parse('')).toEqual([]); expect(write(parse('light:2')!)).toBe('light');
  for (const bad of ['glas', 'glass:2', 'light:0', 'light:4', 'light:2:2', 'light:x', ' glass', 'toString', Array(31).fill('red').join(' ')]) expect(parse(bad)).toBeNull();
});
test('light, developing and etching copy the mask into the glass, and only in that order', () => {
  const kept = [...span(0, 9), ...span(15, WIDE - 1)];
  expect(has('glass resist light develop etch strip', 'glass')).toEqual(kept);
  expect(has('glass resist light etch develop strip', 'glass')).toHaveLength(WIDE);
  expect(has('glass etch', 'glass')).toEqual([]); expect(has('glass resist light develop etch', 'resist')).toEqual(kept);
  expect(has('glass resist light:3 develop etch strip', 'glass')).toHaveLength(WIDE - 7); expect(has('glass resist light:1 develop etch strip', 'glass')).toHaveLength(WIDE - 3);
});
test('red, resist and thick glass keep doping off, and yellow always wins', () => {
  const doped = (text: string) => after(text).map(c => c.dope?.[0] ?? '.').join('');
  expect(doped('thin red gates dope')).toBe('g'.repeat(12) + '......' + 'g'.repeat(12)); expect(doped('glass dope')).toBe('.'.repeat(WIDE)); expect(doped('resist dope')).toBe('.'.repeat(WIDE));
  expect(doped('dope yellow')).toBe(doped('yellow dope')); expect(doped('yellow dope').slice(18, 26)).toBe('yyyyyyyy');
});
test('a switch whose ends are doped after its red lines itself up, and one with two masks does not', () => {
  for (const by of [-2, 0, 2]) {
    const slip = { does: 'gates' as const, by };
    expect(read(after('thin red gates dope', slip)).switches).toEqual([{ kind: 'green', inWell: false, ends: [11 + by, 18 + by] }]);
    const two = read(after('masked thin red gates', slip)); expect(two.switches).toHaveLength(by ? 0 : 1); expect([...two.flaws]).toEqual(by ? ['gap'] : []);
  }
  expect([...read(after('red gates dope')).flaws]).toEqual(['touching']); expect([...read(after('dope thin red gates')).flaws]).toEqual(['solid']); expect(read(bare(WIDE)).switches).toEqual([]);
});
test('blue breaks where it climbs, runs whole once the glass is flat, and touches red when that is ground too far', () => {
  const wire = (text: string) => { const { blue, red, silicon } = read(after(`thin red gates dope ${text}`)); return { whole: blue(3) === blue(26), reaches: blue(6) === silicon(6), touches: blue(14) === red(14) }; };
  expect(wire('insulate holes blue wires')).toEqual({ whole: false, reaches: true, touches: false });
  expect(wire('insulate polish holes blue wires')).toEqual({ whole: true, reaches: true, touches: false });
  expect(wire('insulate polish:3 holes blue wires')).toMatchObject({ touches: true }); expect(wire('insulate polish:1 holes blue wires').whole).toBe(false);
  expect(wire('insulate polish blue wires')).toMatchObject({ whole: true, reaches: false });
});
test('green that reaches the edge of the well is joined to it', () => {
  const { silicon, power, ground } = read(after('well masked')); expect(silicon(20)).toBe(power); expect(silicon(6)).not.toBe(power); expect(silicon(6)).not.toBe(ground); expect(silicon(0)).toBe(ground);
  const beside = read(after('well dope')); expect(beside.silicon(14)).toBe(beside.power);
});
test('polishing never goes below the silicon, and every step can be done to a bare wafer', () => {
  expect(after('thin polish:3').every(c => topOf(c) === 0)).toBe(true);
  for (const does of Object.keys(STEPS) as Do[]) expect(after(does)).toHaveLength(WIDE);
});
test('a slice can be put into words', () => {
  const slice = after('thin red gates dope'); expect(describe(slice[13]!)).toBe('Red, then thin glass, then silicon.'); expect(describe(bare(1)[0]!)).toBe('Bare silicon.');
  expect(describeAll(bare(4))).toBe('All the way across: Bare silicon.'); expect(describeAll(slice)).toContain('in 3 parts. 1: Thin glass, then green silicon.');
});

test('smaller chips are spoilt less often, but the saw takes its share', () => {
  const all = Array.from({ length: MOST }, (_, i) => average(i + 1));
  expect(all[0]!.thrown).toBeGreaterThan(0.85); expect(all[1]!.thrown).toBeLessThan(0.5); all.slice(1).forEach((a, i) => expect(a.thrown).toBeLessThan(all[i]!.thrown));
  expect(all[1]!.sets).toBeGreaterThan(4 * all[0]!.sets); expect(all[2]!.sets).toBeGreaterThan(all[MOST - 1]!.sets);
});
test('a wafer is the same each time it is looked at, and its chips are all on it and apart', () => {
  expect(make(3, 7)).toEqual(make(3, 7)); expect(make(3, 7).specks).not.toEqual(make(3, 8).specks);
  for (let cut = 1; cut <= MOST; cut++) {
    const { dies, good } = make(cut, 5); expect(good).toBe(dies.filter(d => d.good).length);
    for (const d of dies) { expect(Math.hypot(Math.abs(d.x) + d.side / 2, Math.abs(d.y) + d.side / 2)).toBeLessThanOrEqual(RADIUS); }
    for (const a of dies) for (const b of dies) if (a !== b) expect(Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))).toBeGreaterThan(a.side);
  }
});
