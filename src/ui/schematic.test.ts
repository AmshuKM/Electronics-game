// @vitest-environment happy-dom
import { expect, test } from 'vitest';
import { lights } from '../gadgets/lights';
import { torch } from '../gadgets/torch';
import { train } from '../gadgets/train';
import { play, start, type Action, type Game } from '../game/game';
import { post, type Part, type Placed } from '../mat/board';
import { schematic } from './schematic';

const run = (...actions: Action[]) => actions.reduce(play, start(lights));
const press: Action = { type: 'press', id: 'switch' };
const spare = (id: string) => lights.spares.find(s => s.id === id)!.make();
const draw = (g: Pick<Game, 'board' | 'reading'>) => { document.body.innerHTML = schematic(g.board, g.reading); return document.body.querySelector('svg')!; };
const alone = (part: Part, a: string, b: string, ...rest: Placed[]) => draw({ board: { placed: [{ part, a, b }, ...rest], fuse: 'ok' }, reading: null });
const the = (id: string) => document.querySelector(`[data-id="${id}"]`)!;
const wire = (id: string, a: string, b: string): Placed => ({ part: { id, name: 'Wire', kind: 'wire' }, a, b });
const path = (id: string) => the(id).querySelector('path')!.getAttribute('d')!;

test('every part appears once, joined to its own posts', () => {
  const g = run();
  draw(g);
  expect(document.querySelectorAll('[data-id]')).toHaveLength(16);
  const at = (p: string) => { const [r, c] = p.match(/\d+/g)!.map(Number) as [number, number]; return `${60 + 100 * c} ${60 + 90 * r}`; };
  for (const { part, a, b } of g.board.placed) {
    expect(document.querySelectorAll(`[data-id="${part.id}"]`)).toHaveLength(1);
    expect(path(part.id).startsWith(`M${at(a)}`)).toBe(true); expect(path(part.id).endsWith(`L${at(b)}`)).toBe(true);
  }
});

test('only parts with current in them are drawn as live', () => {
  draw(run()); expect(document.querySelectorAll('.live')).toHaveLength(0);
  draw(run(press));
  const live = [...document.querySelectorAll('.live')].map(e => (e as SVGElement).dataset.id).sort();
  expect(live).toEqual(['b1', 'b2', 'b3', 'b4', 'pack', 'switch', 'w1', 'w2', 'w3', 'w5']);
});

test('flipping never gives the answer away: bulb 6 as found is drawn just like bulb 7', () => {
  const [six, seven] = ['b6', 'b7'].map(id => lights.start.find(p => p.part.id === id)!.part) as [Part, Part];
  const plain = (part: Part) => { alone(part, post(2, 1), post(2, 2)); return the(part.id).outerHTML.replace(part.id, 'x').replace(/>[67]</, '>n<'); };
  expect(plain(six)).toBe(plain(seven));
  const words = (g: Game) => draw(g).querySelector('desc')!.textContent!;
  expect(words(run(press))).toContain('Bulb 6, from row 3, column 2 to row 3, column 3, no current.'); expect(words(run(press))).not.toMatch(/broken|blown/i);
});

test('a bulb that blew in front of the learner has a gap in it', () => {
  const blown = run(press, { type: 'swap', id: 'b6', part: spare('wire') }, { type: 'swap', id: 'b7', part: spare('wire') });
  expect(draw(blown).querySelector('desc')!.textContent).toContain('Bulb 5, blown');
  expect(the('b5').classList.contains('blown')).toBe(true); expect(the('b1').classList.contains('blown')).toBe(false);
  expect(the('b5').innerHTML).not.toBe(the('b1').innerHTML);
});

test('the switch is drawn open or closed, and the battery has its plus plate on the plus side', () => {
  const lever = (g: Game) => { draw(g); return the('switch').querySelector('.lever')!.getAttribute('d'); };
  expect(lever(run())).not.toBe(lever(run(press)));
  const plus = (a: string, b: string) => { alone({ id: 'p', name: '6 V pack', kind: 'pack', volts: 6 }, a, b); return Number(the('p').querySelector('.plus')!.getAttribute('d')!.match(/^M([\d.]+)/)![1]); };
  expect(plus(post(0, 1), post(0, 2))).toBeLessThan(210); expect(plus(post(0, 2), post(0, 1))).toBeGreaterThan(210);
  expect(document.body.textContent).toContain('+');
});

test('a dot marks where three or more things meet', () => {
  draw(run());
  const dots = [...document.querySelectorAll('.dot')].map(d => `${d.getAttribute('cx')} ${d.getAttribute('cy')}`).sort();
  expect(dots).toEqual(['460 150', '60 150']); // where the first string leaves the loop, and where it comes back
});

test('a wire never looks joined to something it only passes', () => {
  alone(wire('w', post(0, 0), post(0, 1)).part, post(0, 0), post(0, 1)); expect(path('w')).toBe('M60 60L160 60');
  alone(wire('w', post(0, 0), post(1, 2)).part, post(0, 0), post(1, 2)); expect(path('w')).toBe('M60 60L260 150');
  // straight past another post, or along a bulb: it goes round instead
  alone(wire('w', post(0, 0), post(0, 2)).part, post(0, 0), post(0, 2)); expect(path('w').match(/L/g)).toHaveLength(3);
  alone(spare('bulb'), post(1, 0), post(1, 1), wire('w', post(1, 1), post(1, 0))); expect(path('w').match(/L/g)).toHaveLength(3);
});

test('nothing from a saved record is written into the drawing except checked ids and numbers', () => {
  alone({ id: 'x', name: '<img src=x>6', kind: 'bulb', ohms: 15, volts: 1.5 }, post(0, 0), post(0, 1));
  expect(document.querySelector('img')).toBeNull(); expect(document.body.innerHTML).not.toContain('src');
});

// the torch's parts

const found = (id: string) => torch.start.find(p => p.part.id === id)!.part;
const numbers = (d: string) => (d.match(/[\d.]+/g) ?? []).map(Number);
const xs = (selector: string) => numbers(document.querySelector(selector)!.getAttribute('d')!).filter((_, i) => i % 2 === 0);

test('a resistor is a box with its ohms beside it, and one that is bridged looks no different', () => {
  const plain = (part: Part) => { alone(part, post(0, 2), post(0, 3)); return the(part.id).outerHTML.replace(part.id, 'x'); };
  const good = plain({ id: 'r', name: '68 ohm resistor', kind: 'resistor', ohms: 68 });
  expect(the('r').querySelector('.box')).not.toBeNull(); expect(the('r').textContent).toBe('68 \u03a9');
  expect(plain(found('resistor'))).toBe(good);
  expect(draw(play(start(torch), press)).querySelector('desc')!.textContent).toContain('68 ohm resistor, from row 1, column 3 to row 1, column 4, no current.');
});

test('an LED is an arrow and a bar that say which way current can go, and it turns round when the LED does', () => {
  const led: Part = { id: 'l', name: 'LED', kind: 'led' };
  const bar = (a: string, b: string) => { alone(led, a, b); return xs('.bar')[0]! - Math.min(...xs('.arrow')); };
  expect(bar(post(1, 1), post(1, 2))).toBeGreaterThan(0); expect(bar(post(1, 2), post(1, 1))).toBeLessThanOrEqual(0);
  expect(the('l').querySelectorAll('.light')).toHaveLength(2);
});

test('an LED that died in front of the learner has a gap, and the one that was dead at the start looks like any other', () => {
  const plain = (part: Part) => { alone(part, post(1, 3), post(2, 3)); return the(part.id).outerHTML.replace(part.id, 'x'); };
  const good = plain({ id: 'l', name: 'LED', kind: 'led' }), dead = plain({ id: 'l', name: 'Dead LED', kind: 'led', fault: 'open' });
  expect(plain(found('led'))).toBe(good); expect(dead).not.toBe(good); expect(dead).toContain('blown');
  const words = (g: Game) => draw(g).querySelector('desc')!.textContent!;
  expect(words(start(torch))).not.toMatch(/dead|broken|bridged/i);
  expect(words([press, { type: 'swap', id: 'led', part: torch.spares.find(s => s.id === 'led')!.make() } as Action].reduce(play, start(torch)))).toContain('LED, dead');
});

// the train's parts

const onTrain = (...actions: Action[]) => actions.reduce(play, start(train)), words = (g: Game) => draw(g).querySelector('desc')!.textContent!;
const spareOf = (id: string) => train.spares.find(s => s.id === id)!.make();

test('the cracked resistor is drawn exactly like a good one', () => {
  const plain = (part: Part) => { alone(part, post(1, 2), post(2, 2)); return the(part.id).outerHTML.replace(part.id, 'x'); };
  expect(plain(train.start.find(p => p.part.id === 'lower')!.part)).toBe(plain(spareOf('r6800')));
  expect(words(onTrain(press))).toContain('6800 ohm resistor, from row 2, column 3 to row 3, column 3, no current.'); expect(words(onTrain(press))).not.toMatch(/crack|broken/i);
});

test('a trimmer is a resistor with an arrow through it, a motor is an M in a circle, and a gauge is a V with its plus side marked', () => {
  const trimmer = (ohms: number) => { alone({ id: 't', name: 'Trimmer', kind: 'trimmer', ohms }, post(2, 2), post(3, 2)); return document.body.innerHTML; };
  expect(trimmer(1000)).toBe(trimmer(4000)); // how far it's turned isn't given away
  expect(the('t').querySelector('.box')).not.toBeNull(); expect(the('t').querySelector('.through')).not.toBeNull(); expect(the('t').textContent).toBe('5000 \u03a9');
  alone({ id: 'm', name: 'Motor', kind: 'motor', ohms: 30 }, post(2, 1), post(3, 1)); expect(the('m').querySelector('circle')).not.toBeNull(); expect(the('m').textContent).toBe('M');
  const plusAt = (a: string, b: string) => { alone({ id: 'g', name: 'Gauge', kind: 'gauge' }, a, b); return Number([...the('g').querySelectorAll('text')].find(t => t.textContent === '+')!.getAttribute('y')); };
  expect(plusAt(post(2, 4), post(3, 4))).toBeLessThan(plusAt(post(3, 4), post(2, 4))); expect(the('g').textContent).toContain('V');
});

test('the smallest currents are drawn as live, and called a trickle', () => {
  const found = words(onTrain(press));
  expect(found).toContain('Motor, from row 3, column 2 to row 4, column 2, current flowing.'); expect(found).toContain('Gauge, plus side first, from row 3, column 5 to row 4, column 5, a trickle of current.');
  expect(found).toMatch(/Trimmer[^.]*, no current\./); expect(the('gauge').classList.contains('live')).toBe(true); expect(the('trimmer').classList.contains('live')).toBe(false);
  const good = words(onTrain({ type: 'swap', id: 'lower', part: spareOf('r6800') }, press)); expect(good).toMatch(/Trimmer[^.]*, a trickle of current\./);
  expect(words(onTrain())).not.toContain('trickle');
});

test('a long number beside an upright part starts clear of it', () => {
  const starts = (part: Part) => { alone(part, post(1, 2), post(2, 2)); const t = the(part.id).querySelector('text')!; return Number(t.getAttribute('x')) - t.textContent!.length * 12.5 / 2 - 260; };
  expect(starts(spareOf('r10000'))).toBeGreaterThan(10); expect(the(document.querySelector<SVGElement>('[data-id]')!.dataset.id!).textContent).toBe('10,000 \u03a9');
  expect(starts(spareOf('r680'))).toBeGreaterThan(10); expect(starts(spareOf('trimmer'))).toBeGreaterThan(18);
});

test('an LED with a number shows it, clear of its arrows, and one without shows none', () => {
  const numbered = (name: string) => { alone({ id: 'led', name, kind: 'led' }, post(0, 0), post(1, 0)); return [the('led').querySelector('text')?.textContent, document.querySelector('desc')!.textContent]; };
  expect(numbered('LED 2')).toEqual(['2', 'LED 2, plus side first, from row 1, column 1 to row 2, column 1, no current.']); expect(numbered('LED')[0]).toBeUndefined();
});
test('nothing written on the back runs off its edge, even beside a part in the last column', () => {
  const widest = (part: Part, b = post(1, 4)) => { const svg = alone(part, post(0, 4), b), [x, , w] = svg.getAttribute('viewBox')!.split(' ').map(Number) as [number, number, number]; return [...svg.querySelectorAll('text')].every(t => Number(t.getAttribute('x')) + t.textContent!.length * 7 <= x + w); };
  expect(widest({ id: 'r', name: '1000 ohm resistor', kind: 'resistor', ohms: 1000 })).toBe(true); expect(widest({ id: 'led', name: 'LED 4', kind: 'led' })).toBe(true); expect(widest({ id: 'p', name: 'Small pack', kind: 'pack', volts: 4.5 })).toBe(true);
  draw(run()); expect(document.querySelector('svg')!.getAttribute('viewBox')).toBe('0 0 520 390'); // the other gadgets' backs stay as they were
});
test("an LED's number stays clear of a battery's volts in the column beside it", () => {
  alone({ id: 'pack', name: 'Small pack', kind: 'pack', volts: 4.5 }, post(1, 0), post(2, 0), { part: { id: 'led', name: 'LED 1', kind: 'led' }, a: post(1, 1), b: post(2, 1) });
  const x = (id: string, words: string) => Number([...the(id).querySelectorAll('text')].find(t => t.textContent === words)!.getAttribute('x')); expect(Math.abs(x('led', '1') - x('pack', '4.5 V'))).toBeGreaterThan(40);
});
test('two drawings on one page can have names of their own', () => {
  document.body.innerHTML = schematic({ placed: [], fuse: 'ok' }, null) + schematic({ placed: [], fuse: 'ok' }, null, 'build');
  const ids = [...document.querySelectorAll('[id]')].map(e => e.id); expect(new Set(ids).size).toBe(4); expect(document.querySelectorAll('svg')[1]!.getAttribute('aria-labelledby')).toBe('build-title build-words');
});
