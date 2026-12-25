// @vitest-environment happy-dom
import { expect, test } from 'vitest';
import { lights } from '../gadgets/lights';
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
