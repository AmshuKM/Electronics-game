import { describe, expect, test } from 'vitest';
import { FLAPS, isFixed, type Gadget } from '../game/game';
import { MINUS, PLUS, post, type Part, type Placed } from '../mat/board';
import * as circuits from '../mat/circuits';
import { but } from '../mat/circuits';
import { cookerFan } from './cooker';
import { open } from './playing';

const { cookerFan: pulsed, plainFan, rampFan } = circuits, without = (placed: Placed[], ...ids: string[]) => placed.filter(p => !ids.includes(p.part.id));
/** The mat with a design already on it. */
const on = (placed: Placed[]) => open({ ...cookerFan, start: placed } as Gadget), bars = (p: ReturnType<typeof open>) => Object.fromEntries(cookerFan.bars!(p.g).map(b => [b.id, `${b.is} ${b.says}`]));

describe('picking a chip', () => {
  test('it begins with a battery and two chips to pick from, and says that a real one stays shut', () => { const p = open(cookerFan); expect(p.step).toBe('start'); expect(p.body).toMatch(/runs on mains, and stays shut/); expect(bars(p)).toEqual({ quiet: 'waiting \u2013', strong: 'waiting \u2013', follows: 'waiting \u2013', cool: 'waiting \u2013' }); });
  for (const [label, type] of [['Timer', 'timer'], ['Comparator', 'comparator']] as const) test(`${label}: it is on the mat with its power, awake, and Reset asks again`, () => {
    const p = open(cookerFan).choose(label); expect(p.step).toBe('design'); expect(p.g.board.placed.find(q => q.part.kind === 'chip')!.part).toMatchObject({ type }); expect(p.body).toMatch(/The chip has its power/); p.wait(0.2); expect(p.bench.now!.volts(post(1, 0), type === 'timer' ? post(2, 0) : post(2, 3))).toBeGreaterThan(5.9); p.reload(); expect(p.step).toBe('design'); p.do({ type: 'again' }); expect(p.step).toBe('start'); p.do({ type: 'undo' }); expect(p.step).toBe('design');
  });
  test('it only says that the chip has its power while it does', () => { const p = open(cookerFan).choose('Comparator'); expect(p.body).toMatch(/has its power/); p.lift('wire-1'); expect(p.body).toMatch(/has no power as it is/); p.do({ type: 'undo' }).lift('chip'); expect(p.body).toMatch(/no chip on the mat/); });
  test('a chip can be swapped for the other from the tray', () => { const p = open(cookerFan).choose('Timer').swap('chip', 'comparator'); expect(p.g.board.placed.find(q => q.part.kind === 'chip')!.part).toMatchObject({ type: 'comparator' }); expect(p.hints[0]).toMatch(/ramp/); });
});
describe("the six known designs, and why they fail when they do", () => {
  test('the three that pass', () => {
    const p = on(pulsed); expect(bars(p)).toEqual({ quiet: 'pass 31%', strong: 'pass 71%', follows: 'pass 48%', cool: 'pass 0.03 W' }); expect(p.step).toBe('works'); expect(p.body).toMatch(/31% of full speed at 20 degrees, 48% at 50 and 71% at 80\. No transistor got hotter than \*\*0\.03\*\* watts/);
    expect(on(but(pulsed, 'charging', { ohms: 4700 })).step).toBe('works'); const r = on(rampFan); expect(bars(r)).toEqual({ quiet: 'pass 0%', strong: 'pass 100%', follows: 'pass 61%', cool: 'pass 0.13 W' }); expect(r.step).toBe('works');
  });
  test('10,000 ohms: too loud when it is cold', () => { const p = on(but(pulsed, 'charging', { ohms: 10_000 })); expect(bars(p)).toMatchObject({ quiet: 'fail 68%', strong: 'pass 92%', cool: 'pass 0.09 W' }); expect(p.title).toBe('Too loud for toast'); expect(p.hints[1]).toMatch(/less there/); });
  test('1000 ohms: too weak when it is hot', () => { const p = on(but(pulsed, 'charging', { ohms: 1000 })); expect(bars(p)).toMatchObject({ quiet: 'pass 11%', strong: 'fail 51%', cool: 'pass 0.01 W' }); expect(p.title).toBe('Too weak for frying'); expect(p.hints[1]).toMatch(/more there/); });
  test('the sensor straight onto a transistor: it cooks part way, and nothing else is wrong', () => { const p = on(plainFan); expect(bars(p)).toEqual({ quiet: 'pass 0%', strong: 'pass 100%', follows: 'pass 55%', cool: 'fail 0.47 W' }); expect(p.title).toBe('The transistor cooks'); expect(p.body).toMatch(/0\.47 watts, with the hob at about 5\d degrees/); expect(p.hints[1]).toMatch(/fully on or fully off/); });
});
describe('designs that nobody meant', () => {
  test('no motor, no battery, a popped fuse', () => { expect(bars(on(without(pulsed, 'motor')))).toMatchObject({ quiet: 'waiting \u2013' }); const p = on(without(pulsed, 'pack')).measure(PLUS, MINUS); expect(p.title).toBe('It needs a battery'); expect(cookerFan.bars!(p.g)[0]!.full).toMatch(/without a battery/); const q = on([...pulsed, { part: { id: 'w', name: 'Wire', kind: 'wire' }, a: PLUS, b: MINUS }]).wait(0.1); expect(q.title).toBe('The fuse has popped'); expect(cookerFan.bars!(q.g)[1]!.full).toMatch(/until the fuse/); });
  test('no sensor: it takes no notice', () => { const p = on(pulsed.map(q => (q.part.id === 'sensor' ? { ...q, part: { id: 'x', name: '4700 ohm resistor', kind: 'resistor', ohms: 4700 } as Part } : q))); expect(p.title).toBe('It takes no notice of the hob'); expect(bars(p).follows).toBe('fail the same'); });
  test('the motor straight on the battery', () => { const p = on([pulsed[0]!, pulsed.find(q => q.part.id === 'motor')!, { part: { id: 'w', name: 'Wire', kind: 'wire' }, a: post(0, 4), b: MINUS }]); expect(bars(p)).toMatchObject({ quiet: 'fail 100%', strong: 'pass 100%', follows: 'fail the same', cool: 'pass 0.00 W' }); });
  test('no diode: the transistor dies, and that is why', () => { const p = on(without(pulsed, 'diode')); expect(p.title).toBe('Something gives out'); expect(p.body).toMatch(/the transistor has died/); expect(p.hints[1]).toMatch(/A diode beside the motor/); });
  test('the wrong way round: it slows down as it gets hotter', () => { const p = on(plainFan.map(q => (q.part.id === 'sensor' ? { ...q, part: { id: 'warm-lower', name: '4700 ohm resistor', kind: 'resistor', ohms: 4700 } as Part } : q.part.id === 'warm-lower' ? { ...q, part: { id: 'sensor', name: 'Warmth sensor', kind: 'sensor', of: 'warmth', level: 20 } as Part } : q))); expect(p.title).toBe('It slows down as it gets hotter'); expect(bars(p).follows).toBe('fail backwards'); });
  test('it never turns', () => { const p = on(without(pulsed, 'wire-8')); expect(p.title).toBe("It doesn't turn yet"); });
  test('a chip that flips too fast', () => { const p = on(but(but(pulsed, 'capacitor', { farads: 1e-10, name: 'tiny' }), 'sensor', {})); expect(p.g.found.mended).toBe(FLAPS); expect(p.title).toBe("The chip won't settle"); expect(bars(p).follows).toBe("fail won't settle"); });
  test('one that only just misses never looks as if it passed', () => { const says = (shares: [number, number, number], watts: number) => { const p = on(pulsed); return bars({ g: { ...p.g, found: { mended: { works: false, shares, watts, at: 50 } } } } as never); }; expect(says([0.5503, 0.6, 0.6996], 0.4004)).toEqual({ quiet: 'fail 55.03%', strong: 'fail 69.96%', follows: 'fail the same', cool: 'fail 0.4004 W' }); });
});
describe('walked through', () => {
  /** Does whatever the card says is next, by reading only its hint. */
  function obey(p: ReturnType<typeof open>): boolean {
    const hint = p.hints[1]!, posts = [...hint.matchAll(/the plus rail|the minus rail|row (\d), column (\d)/g)].map(m => (m[0] === 'the plus rail' ? PLUS : m[0] === 'the minus rail' ? MINUS : post(Number(m[1]) - 1, Number(m[2]) - 1))), tile = /^Tap (.+?) in the tray/.exec(hint)?.[1], spare = cookerFan.spares.find(s => s.label === tile);
    if (/Then tap /.test(hint) && spare) { const part = spare.make(); if (part.kind === 'chip') p.do({ type: 'place', part, a: posts[0]!, b: posts[0]!.replace('r2', 'r1') }); else p.do({ type: 'place', part, a: posts[0]!, b: posts[1]! }); return true; }
    const name = /[Tt]ap the (.+?) (?:from|on) (?:the|row)/.exec(hint)![1]!, does = /then (Lift off|Turn round)\./.exec(hint)?.[1], target = p.g.board.placed.find(q => q.part.name.toLowerCase() === name.toLowerCase() && q.a === posts[0] && (posts.length < 2 || q.b === posts[1]))!;
    if (spare) p.swap(target.part.id, spare.id); else if (does === 'Lift off') p.lift(target.part.id); else p.do({ type: 'turn', id: target.part.id }); return true;
  }
  const follow = (p: ReturnType<typeof open>, most = 45) => { let n = 0; while (p.step !== 'works' && n++ < most) { seen.push(p.card); obey(p); } return n; }, seen: string[] = [];
  for (const label of ['Timer', 'Comparator']) test(`from an empty mat with the ${label.toLowerCase()}, reading nothing but the hints, it ends in a design that passes`, () => { const p = open(cookerFan).choose(label); p.stuck(); p.stuck(); expect(p.offer).toBe('Walk me through the rest'); p.walk(); expect(p.title).toMatch(/^Next, a motor/); expect(p.offer).toBe("I'll take it from here"); const n = follow(p); expect(p.step).toBe('works'); expect(isFixed(p.g)).toBe(true); expect(n).toBeLessThan(25); expect(p.offer).toBe(''); }, 60_000);
  test("from someone's half-built one, with wrong sizes, things turned round and things in the way", () => {
    const start = [...without(but(pulsed, 'charging', { ohms: 10_000, name: '10,000 ohm resistor' }), 'wire-9', 'base', 'sensor').map(q => (q.part.id === 'diode' ? { ...q, a: q.b, b: q.a } : q)), { part: { id: 'odd', name: '470 ohm resistor', kind: 'resistor', ohms: 470 }, a: post(0, 1), b: post(0, 2) } as Placed, { part: { id: 'spare', name: 'Wire', kind: 'wire' }, a: post(3, 0), b: post(3, 3) } as Placed];
    const p = on(start.filter(q => q.part.id !== 'diode')).walk(); follow(p); expect(p.step, seen.slice(-4).join('\n')).toBe('works'); const q = on(pulsed.map(x => (x.part.id === 'diode' ? { ...x, a: x.b, b: x.a } : x))).walk(); expect(q.title).toMatch(/Turn the diode round|gives out/);
  }, 60_000);
  test('it can be turned off again half way, and the card is about their own design', () => { const p = open(cookerFan).choose('Timer').walk(); obey(p); obey(p); const { board } = p.g; p.walk(false); expect(p.g.board).toBe(board); expect(p.title).toBe("It doesn't turn yet"); p.walk(); expect(p.title).toMatch(/^Next, /); });
});
test('a round trip through a reload keeps the design and its card', () => { const p = on(pulsed).reload(); expect(p.step).toBe('works'); expect(p.body).toMatch(/71% at 80/); });
