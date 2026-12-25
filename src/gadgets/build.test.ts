import { expect, test } from 'vitest';
import { canPlace, post as p, settle, type Board, type Placed } from '../mat/board';
import { BREADBOARD, holesFor, pageFor, strip, toBuild, type Build, type Hole } from './build';
import { bulb, flick, led, mat, ohms, pack, rails, wire } from './mats';
import { meets, now } from './measure';

test('a design with one resistor each is built just as it is, without what no current goes through', () => {
  expect(toBuild(rails(1000, [100, 100, 100]))).toMatchObject({ same: true, mah: 1000, ohms: [100, 100, 100], why: [] });
  expect(toBuild(mat(...rails(1000, [68, 100, 220]).placed, wire(p(3, 3), p(3, 4))))).toMatchObject({ same: true, ohms: [68, 100, 220] });
});
test('the page numbers its own LEDs from 1, whatever numbers are left on the mat', () => {
  const names = (b: Board) => b.placed.filter(q => q.part.kind === 'led').map(q => q.part.name), b = rails(1000, [68, 68]), [one, three] = b.placed.filter(q => q.part.kind === 'led');
  one!.part.name = 'LED 1'; three!.part.name = 'LED 3'; expect(names(toBuild(b).board)).toEqual(['LED 1', 'LED 2']); expect(names(b)).toEqual(['LED 1', 'LED 3']); // the mat keeps its own
});
test('47 ohms becomes 68, or the nearest thing that still passes', () => {
  for (const n of [2, 3]) expect(toBuild(rails(2000, Array(n).fill(47)))).toMatchObject({ same: false, ohms: Array(n).fill(68), why: ['47'] });
  expect(toBuild(rails(1000, [47, 220, 220])).ohms).toEqual([100, 100, 100]); // 68 there would give 34 mA
});
test('LEDs that share get a resistor each', () => {
  const b = toBuild(mat(pack(2000, 'p+', 'p-'), flick('p+', 's'), ...['m', 'n'].flatMap(x => [ohms(47, 's', x), led(x, 'p-'), led(x, 'p-')])));
  expect(b.why).toContain('shared'); expect(b.ohms).toHaveLength(4); expect(meets(b.m)).toBe(true);
});
test('the breadboard picture, read back as a circuit, lights one LED properly', () => {
  const { switch: s, red, black, on, resistor, led: l, home } = BREADBOARD, holes = Object.values(BREADBOARD).flat(), at = (h: Hole) => strip(h);
  expect(new Set(holes).size).toBe(holes.length); // no hole is used twice
  const m = now(mat(pack(1000, at(red), at(black)), flick(at(s[1]), at(s[2])), wire(at(on[0]), at(on[1])), ohms(68, at(resistor[0]), at(resistor[1])), led(at(l[0]), at(l[1])), wire(at(home[0]), at(home[1]))));
  expect(m.light).toBeCloseTo(20.5, 0); expect(m.leak).toBeLessThan(0.001); expect(m.dead).toBe(0);
});

const words = (b: Build) => { const x = pageFor(b); return [x.title, x.intro, x.differs, ...x.buy.map(([n, what]) => `${n} ${what}`), ...x.before, ...x.steps, ...x.dark, ...x.dim].join('\n'); };
test('what each kind of mat gets, and why', () => {
  const why = (b: Board) => { expect(meets(now(b))).toBe(true); return toBuild(b).why; }, top = [pack(2000, 'p+', 'p-'), flick('p+', 's')], own = (n: number, each = 68) => Array.from({ length: n }, (_, i) => [ohms(each, 's', `m${i}`), led(`m${i}`, 'p-')]).flat();
  expect(why(mat(...top, ...own(3)))).toEqual([]);
  expect(why(mat(...top, ...own(2), ohms(100, 's', 'x'), ohms(100, 'x', 'y'), led('y', 'p-')))).toEqual(['several']); // two in a row for one LED
  expect(why(mat(...top, bulb('s', 'x'), led('x', 'p-'), bulb('s', 'y'), led('y', 'p-')))).toEqual(['bulb']);
  expect(why(mat(pack(2000, 'p+', 'p-'), flick('p+', 't'), flick('t', 's'), ...own(3)))).toEqual(['switch']);
  expect(why(mat(pack(2000, 'p+', 'p-'), ...[1, 2, 3].flatMap(i => [flick('p+', `t${i}`), ohms(68, `t${i}`, `m${i}`), led(`m${i}`, 'p-')])))).toEqual(['switch']);
});
test('a page for a design just as it is: every number on it comes from the mat', () => {
  const page = pageFor(toBuild(rails(1000, [100, 100, 100])));
  expect(page.differs).toBe(''); expect(page.intro).toContain('3 white LEDs, each with a 100 ohm resistor, on three AAA batteries'); expect(page.intro).toContain('**43 mA**'); expect(page.intro).toContain('**30 nights**'); expect(page.intro).toContain("the game doesn't need it");
  expect(page.buy.map(([n]) => n)).toEqual([1, 3, 3, 3, 1, 1, 4]); expect(page.before[0]).toContain("Check your LEDs' rating"); expect(page.buy[3]![1]).toContain('100 ohms'); expect(page.buy[3]![1]).toContain('brown, black, brown, gold');
  expect(page.steps).toHaveLength(8); expect(page.steps[3]).toContain('100 ohm resistor'); expect(page.steps[7]).toContain('steps 4 to 6');
  const mixed = pageFor(toBuild(rails(1000, [68, 100, 220]))); expect(mixed.intro).toContain('with resistors of 68, 100 and 220 ohms'); expect(mixed.buy.filter(([, what]) => what.startsWith('Resistor'))).toHaveLength(3); expect(mixed.steps[7]).toContain('100 ohms for the second and 220 for the third'); expect(mixed.dim.join(' ')).toContain('more ohms is meant to be dimmer'); expect(page.dim.join(' ')).not.toContain('more ohms');
});
test('a page that differs from the mat says so first, and gives the reason', () => {
  const page = pageFor(toBuild(rails(2000, [47, 47, 47]))); expect(page.differs).toBe("This isn't quite what's on your mat. Your mat has 47 ohms. Brand-new batteries push a little harder than 4.5 V, and then that can let more than 30 mA through. This page has 3 LEDs, each with a 68 ohm resistor of its own.");
  expect(pageFor(toBuild(rails(1000, [47, 220, 220]))).differs).toMatch(/This page has 3 LEDs, each with a 100 ohm resistor of its own\.$/); // and no 68 anywhere
  expect(pageFor(toBuild(rails(2000, [47, 100]))).differs).toMatch(/This page has 2 LEDs, each with a 68 ohm resistor of its own\.$/); expect(page.intro).toContain('three AA batteries'); expect(page.intro).toContain('**61 mA**');
});
test('the safety lines the design asks for are always there', () => {
  const all = words(toBuild(rails(1000, [68, 68])));
  for (const line of ['rdinary alkaline AAA batteries', "Check your LEDs' rating", 'If anything gets hot, take the batteries out straight away', 'Take the batteries out before you change anything', "Don't use a 9 V battery"]) expect(all).toContain(line);
});
test('every step names holes that are in the picture, and the last says where the next LED goes', () => {
  const page = pageFor(toBuild(rails(1000, [68, 68]))), holes = Object.values(BREADBOARD).flat() as Hole[], steps = page.steps.slice(0, 7).join(' ');
  expect(page.steps[7]).toContain('a13, c13, c14 and a14'); expect(page.steps[7]).toMatch(/Then put the batteries back\.$/);
  for (const hole of steps.match(/\b[a-j]\d+\b/g)!) expect(holes).toContain(hole);
  for (const hole of holes.filter(h => /^[a-j]/.test(h))) expect(steps).toMatch(new RegExp(`\\b${hole}\\b`));
});
test('the whole breadboard, built as the steps say, is the light the page describes, however many LEDs it has', () => {
  for (const each of [[68, 68], [100, 100, 100], [68, 100, 220], [68, 68, 68, 68], [220, 220, 220, 220, 220, 220, 220, 220]]) {
    const b = mat(pack(2000, 'p+', 'p-'), flick('p+', 's'), ...each.flatMap((o, i) => [ohms(o, 's', `m${i}`), led(`m${i}`, 'p-')])), x = toBuild(b), { switch: s, red, black, on } = BREADBOARD; expect(x.ohms).toEqual(each);
    const used = each.flatMap((_, i) => Object.values(holesFor(i)).flat() as Hole[]); expect(new Set(used).size).toBe(used.length);
    const wired = now(mat(pack(2000, strip(red), strip(black)), flick(strip(s[1]), strip(s[2])), wire(strip(on[0]), strip(on[1])), ...each.flatMap((o, i) => { const { resistor: r, led: l, home } = holesFor(i); return [ohms(o, strip(r[0]), strip(r[1])), led(strip(l[0]), strip(l[1])), wire(strip(home[0]), strip(home[1]))]; })));
    expect(wired.light).toBeCloseTo(x.m.light, 0); expect(wired.leak).toBeLessThan(0.001);
    const rows = Math.max(...used.map(h => Number(h.slice(1)))), board = pageFor(x).buy.find(([, what]) => what.startsWith('Breadboard'))![1]; expect(board).toContain(rows > 30 ? 'full size' : 'half size'); // a half-size one has 30 rows, and a full one 63
    expect(rows).toBeLessThanOrEqual(63);
  }
});
test('the shopping list says what the LEDs have to take, before anything is bought', () => {
  const leds = (each: number[]) => { const page = pageFor(toBuild(rails(2000, each))); return [page.buy.find(([, what]) => what.startsWith('White'))![1], page.before[0]!]; };
  expect(leds([68, 68, 68])[0]).toContain('30 mA or more'); expect(leds([68, 68, 68])[1]).toContain('use 100 ohms or more');
  expect(leds([100, 100, 100])[0]).toContain('20 mA or more'); expect(leds([100, 100, 100])[1]).not.toContain('use 100 ohms');
  expect(pageFor(toBuild(rails(2000, [68, 68, 68]))).buy.at(-1)).toEqual([4, 'Short jumper wires: 1 red and 3 black']);
});
test('any design that passes gets a page that passes too, never below 68 ohms, and that agrees with itself', () => {
  let seed = 99, passing = 0; const pick = <T>(from: readonly T[]): T => from[(seed = (seed * 16807) % 2147483647) % from.length]!, kinds = new Set<string>(), VALUES = [10, 47, 68, 100, 220, 1000];
  for (let i = 0; i < 9000; i++) {
    const loops = Array.from({ length: pick([1, 2, 2, 3, 3, 4, 5, 6]) }, (_, n): Placed[] => {
      const at = `m${n}`, holding = pick([0, 0, 0, 0, 1, 2, 3]), each = pick(VALUES), other = pick(VALUES);
      return [...(holding === 1 ? [ohms(each, 's', at), ohms(other, 's', at)] : holding === 2 ? [ohms(each, 's', `x${n}`), ohms(other, `x${n}`, at)] : holding === 3 ? [bulb('s', at)] : [ohms(each, 's', at)]), ...Array.from({ length: pick([1, 1, 1, 1, 2, 3]) }, () => led(at, 'p-'))];
    });
    const switches = pick([1, 1, 1, 2]), b = mat(pack(pick([1000, 2000]), 'p+', 'p-'), ...(switches === 1 ? [flick('p+', 's')] : [flick('p+', 't'), flick('t', 's')]), ...loops.flat(), ...(pick([0, 1]) ? [wire('q', 'r'), led('p-', 's')] : [])), m = now(b);
    if (!meets(m)) continue;
    passing++; const x = toBuild(b), page = pageFor(x), told = `${JSON.stringify(b.placed.map(q => [q.part.name, q.a, q.b]))} -> ${x.ohms} ${x.why}`; kinds.add(x.why.join('+'));
    expect(meets(x.m), told).toBe(true); expect(Math.min(...x.ohms), told).toBeGreaterThanOrEqual(68); expect(x.same, told).toBe(!x.why.length); expect(page.differs === '', told).toBe(x.same); if (page.differs) for (const [, n] of page.differs.replace(/^.*This page has/, '').matchAll(/(\d+)(?=,? (?:and|ohm)|, \d)/g)) expect(x.ohms, told).toContain(Number(n));
    if (x.same) expect(Math.abs(x.m.out - m.out), told).toBeLessThan(0.1);
    expect(settle({ ...x.board, placed: x.board.placed }).reading!.amps(x.board.placed.find(q => q.part.kind === 'pack')!.part.id), told).toBeLessThan(1e-6); // drawn switched off
    expect(x.board.placed.filter(q => q.part.kind === 'led'), told).toHaveLength(x.ohms.length); expect(x.board.placed.filter(q => q.part.kind === 'resistor').map(q => 'ohms' in q.part && q.part.ohms).sort(), told).toEqual([...x.ohms].sort());
    if (!x.same) for (const q of x.board.placed) if (q.a.startsWith('r')) expect(canPlace(mat(), q.part, q.a, q.b), told).toBe('ok');
    const count = (what: RegExp) => page.buy.filter(([, name]) => what.test(name)).reduce((sum, [n]) => sum + n, 0); expect([count(/LEDs/), count(/^Resistor/), count(/jumper/)], told).toEqual([x.ohms.length, x.ohms.length, x.ohms.length + 1]);
    expect(page.intro, told).toContain(`${x.ohms.length} white LEDs`); expect(words(x), told).not.toMatch(/NaN|undefined|null/); expect(words(x).includes('AAA'), told).toBe(x.mah === 1000);
  }
  expect(passing).toBeGreaterThan(700); expect([...kinds].sort()).toEqual(expect.arrayContaining(['', '47', 'bulb', 'several', 'shared', 'switch']));
});
