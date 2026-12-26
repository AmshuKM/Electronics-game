import { expect, test } from 'vitest';
import { play, read, start, stepOf, type Action, type Game } from '../game/game';
import { post } from '../mat/board';
import { emptySave, type Save } from '../save/record';
import { dimLamp } from './dimlamp';
import { cameBack, HOUSE, LIVING, roomCard, suggested, type Place } from './house';

const A = post(0, 1), B = post(0, 2), C = post(1, 4), D = post(2, 4), run = (g: Game, ...actions: Action[]) => actions.reduce(play, g), measure = (red: string, black: string): Action[] => [{ type: 'measure', post: red }, { type: 'measure', post: black }];
const make = (id: string) => dimLamp.spares.find(s => s.id === id)!.make(), title = (g: Game) => read(stepOf(g).title, g), body = (g: Game) => read(stepOf(g).body, g), hint = (g: Game, n: 0 | 1) => read(stepOf(g).hints[n], g), ON: Action = { type: 'press', id: 'switch' };
const volts = (g: Game, red: string, black: string) => run(g, ...measure(red, black)).reading!.volts(red, black), watts = (g: Game) => g.reading!.amps('bulb') ** 2 * 60;
const works = (g: Game) => { const part = make('switch'); return run(g, { type: 'swap', id: 'switch', part }, { type: 'press', id: part.id }); };

test('the numbers in the design, with the old switch on and with a good one', () => {
  const old = run(start(dimLamp), ON); expect(volts(old, A, B)).toBeCloseTo(2.4, 1); expect(volts(old, C, D)).toBeCloseTo(3.6, 1); expect(old.reading!.amps('bulb') * 1000).toBeCloseTo(60, 0); expect(watts(old)).toBeCloseTo(0.22, 2);
  const good = works(start(dimLamp)); expect(volts(good, A, B)).toBeCloseTo(0, 1); expect(volts(good, C, D)).toBeCloseTo(6, 1); expect(good.reading!.amps('bulb') * 1000).toBeCloseTo(100, 0); expect(watts(good)).toBeCloseTo(0.6, 2);
});
test('there is only the complaint, and two hints for whoever asks', () => {
  const g = start(dimLamp); expect(title(g)).toBe('The lamp by the armchair again'); expect(body(g)).toMatch(/I can hardly read by it/); expect(body(g)).not.toMatch(/switch|corroded/); expect(stepOf(g).choices).toBeUndefined(); expect(hint(g, 0)).toMatch(/where does the rest/); expect(hint(g, 1)).toMatch(/A.*B/);
  const found = run(g, ON, ...measure(A, B)); expect(found.did.has('found')).toBe(true); expect(found.say).toMatch(/2\.4 V across the switch, and it's on\. A closed switch should have none\./); expect(title(found)).toBe('The lamp by the armchair again'); expect(hint(found, 1)).toMatch(/New switch/); expect(run(g, ...measure(A, B)).did.has('found')).toBe(false);
});
test('a new switch mends it, tested or not, and a wire past the old one does not', () => {
  const lifted = run(start(dimLamp), ON, { type: 'lift', id: 'switch' }), tested = run(lifted, { type: 'test', part: lifted.aside[0]! }); expect(tested.tested!.text).toBe('40 ohms'); expect(tested.say).toMatch(/corroded inside/); expect(tested.did.has('found')).toBe(true); const part = make('switch'); expect(title(run(tested, { type: 'place', part, a: A, b: B }, { type: 'press', id: part.id }))).toBe('Bright again');
  expect(title(works(start(dimLamp)))).toBe('That fixed it. How did you know?'); const past = run(start(dimLamp), { type: 'place', part: make('wire'), a: A, b: B }); expect(stepOf(past).id).toBe('dim'); expect(past.say).toMatch(/can't turn it off/); expect(body(run(start(dimLamp), { type: 'swap', id: 'switch', part: make('switch') }))).toMatch(/Turn the switch on/);
});
test('the first hint only says that something came off if it did', () => { const extra = run(start(dimLamp), { type: 'place', part: make('wire'), a: A, b: B }); expect(hint(extra, 0)).toBe('Something is different from how you found it.'); expect(hint(run(start(dimLamp), { type: 'lift', id: 'bulb' }), 0)).toMatch(/The tray has what came off\.$/); });
test('out of the usual order, the hints fit the mat', () => { const g = start(dimLamp); expect(title(run(g, { type: 'place', part: make('wire'), a: post(1, 0), b: post(2, 0) }))).toBe('The fuse has popped'); expect(hint(run(g, { type: 'lift', id: 'bulb' }), 1)).toMatch(/Old bulb/); });

const fixed = (...ids: string[]): Save => ({ ...emptySave, gadgets: Object.fromEntries(ids.map(id => [id, { changed: 1, fixed: true, on: true, placed: [], fuse: 'ok' as const, aside: [], did: [], step: 'end' }])) }), HALL = HOUSE[1]!.things.map(t => t.id), ALL = ['lamp', 'lights', 'torch', 'train', 'book'];
test('it comes back once the hallway is finished, if it was ever mended, and never before', () => {
  expect(cameBack(fixed('lamp', ...HALL.slice(1)))).toBe(false); expect(cameBack(fixed(...HALL))).toBe(false); expect(cameBack(fixed('lamp', ...HALL))).toBe(true); expect(cameBack(fixed('lamp', ...HALL, 'lamp-dim'))).toBe(false);
});
test('what the room says of it: nothing else is held up, and both its stories stay open', () => {
  const some = fixed('lamp', 'torch', ...HALL); expect(suggested(some)).toBe('lights'); expect(roomCard(some, 'lamp')).toMatchObject({ title: 'The reading lamp', note: dimLamp.note, buttons: [{ label: 'Open it', does: 'open', thing: 'lamp-dim' }, { label: 'Turn it off', does: 'toggle', thing: 'lamp' }] });
  const all = fixed(...ALL, ...HALL); expect(suggested(all)).toBe('lamp'); expect(roomCard(all, null)).toMatchObject({ title: 'The reading lamp has gone dim', buttons: [{ label: 'Open the reading lamp', thing: 'lamp-dim' }, { label: 'Go through' }] });
  const again = fixed(...ALL, ...HALL, 'lamp-dim'); expect(suggested(again)).toBeNull(); expect(roomCard(again, null).title).toBe('The living room is finished'); expect(roomCard(again, 'lamp').buttons.map(b => [b.label, b.thing])).toEqual([['Turn it off', 'lamp'], ['The snapped wire', 'lamp'], ['The corroded switch', 'lamp-dim']]); expect(roomCard(fixed('lamp'), 'lamp').buttons.map(b => b.label)).toEqual(['Turn it off', 'Open it again']);
  const hall: Place = { ...LIVING, id: 'hallway', name: 'hallway', things: LIVING.things.slice(1, 2), doors: [], done: { title: 'Done', body: 'All of it.' } }; expect(roomCard(all, null, hall)).toMatchObject({ body: 'All of it. And somebody has left a new note in the living room.', buttons: [{ label: 'Go to the living room', does: 'go', thing: 'living' }] }); expect(roomCard(again, null, hall).buttons).toEqual([]);
});
