import { expect, test } from 'vitest';
import { play, read, start, stepOf, type Action, type Game } from '../game/game';
import { canPlace, post, settle, withSwitches } from '../mat/board';
import { dice } from '../bench/random';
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
test('mended some other way, with the old switch still in, it says nothing of a good one', () => {
  const wire = make('wire'), g = run(start(dimLamp), { type: 'lift', id: 'wire-a' }, { type: 'place', part: make('pack6'), a: post(0, 0), b: post(1, 0) }, { type: 'place', part: wire, a: post(0, 0), b: A }, ON); expect(title(g)).toBe('That fixed it. How did you know?'); expect(body(g)).toBe('It works, and it counts, with the old switch still in. To see what that one does, measure across it while it\'s on.');
  const on = play(g, { type: 'choose', index: 0 }); expect(title(on)).toBe('Bright again'); expect(body(on)).toMatch(/with the old switch still in\./); expect(body(on)).not.toMatch(/so the bulb only got/);
});
test('an old switch tested while it is off tells nothing, and one that has moved is not between A and B', () => {
  const off = run(start(dimLamp), { type: 'lift', id: 'switch' }); expect(run(off, { type: 'test', part: off.aside[0]! }).did.has('found')).toBe(false);
  const part = start(dimLamp).board.placed.find(p => p.part.kind === 'switch')!.part, along = run(start(dimLamp), { type: 'lift', id: 'switch' }, { type: 'lift', id: 'old-wire' }, { type: 'place', part: make('wire'), a: A, b: B }, { type: 'place', part, a: B, b: post(0, 3) }, { type: 'place', part: make('wire'), a: post(0, 3), b: C }); expect(hint(along, 1)).toBe('Turn the switch on, and measure right across it, from one side to the other. What should there be across a closed switch?');
});
test('whatever is done to it, in any order, it says nothing untrue', () => {
  const POSTS = Array.from({ length: 20 }, (_, i) => post(Math.floor(i / 5), i % 5)), wrong: string[] = []; let ended = 0;
  for (let seed = 1; seed <= 250; seed++) {
    const d = dice(seed * 7919 + 3), log: string[] = []; let g = start(dimLamp);
    for (let i = 0; i < 22 && g.board.placed.length; i++) {
      const r = d.next(), id = d.pick(g.board.placed).part.id, part = d.chance(0.5) && g.aside.length ? d.pick(g.aside) : d.pick(dimLamp.spares).make(), alike = g.board.placed.filter(p => p.part.kind === part.kind), [a, b] = d.chance(0.6) ? d.pick([[A, B], [B, C], [C, D], [post(0, 0), A], [post(0, 0), post(1, 0)], [post(1, 0), post(2, 0)]] as [string, string][]) : [d.pick(POSTS), d.pick(POSTS)];
      const next: Action = r < 0.25 ? { type: 'press', id: g.board.placed.find(p => p.part.kind === 'switch')?.part.id ?? '' } : r < 0.45 ? { type: 'measure', post: d.pick([A, B, C, D, ...POSTS]) } : r < 0.55 ? { type: 'lift', id } : r < 0.6 ? { type: 'undo' } : r < 0.65 ? { type: 'reset-fuse' } : r < 0.7 && g.aside.length ? { type: 'test', part: d.pick(g.aside) } : r < 0.75 && stepOf(g).choices ? { type: 'choose', index: 0 } : alike.length && d.chance(0.5) ? { type: 'swap', id: d.pick(alike).part.id, part } : { type: 'place', part, a, b };
      if (next.type === 'place' && (a === b || canPlace(g.board, part, a, b) !== 'ok')) continue;
      g = play(g, next); log.push(JSON.stringify(next));
      const words = [title(g), body(g), hint(g, 0), hint(g, 1), g.say].join(' | '), old = g.board.placed.find(p => p.part.kind === 'switch' && p.part.corroded), most = (on: boolean) => { const board = withSwitches(g.board, on), { reading } = settle(board); return Math.max(0, ...board.placed.map(p => (p.part.kind === 'bulb' && !p.part.fault ? (reading?.amps(p.part.id) ?? 0) ** 2 * 60 : 0))); };
      const not = (re: RegExp, so: boolean) => { if (re.test(words) && !so) wrong.push(`${re} | ${words}\n  ${log.slice(-6).join('\n  ')}`); };
      if (stepOf(g).id === 'works') ended++;
      not(/Bright again|It works, and it counts|You've changed something/, most(true) > 0.5 && most(false) < 0.1); not(/so the bulb only got|put the old switch back/, !old); not(/with the old switch still in/, !!old); not(/The tray has what came off/, g.aside.length > 0); not(/from A to B, right across it/, !!old && [old.a, old.b].sort().join() === [A, B].join());
      not(/The fuse has popped/, g.board.fuse === 'popped'); not(/then tap the old one/, !!old); not(/The bulb isn't getting the whole push/, !!old && most(true) > 0.01 && most(true) < 0.5); not(/V across the switch, and it's on/, !!old && old.part.kind === 'switch' && !!old.part.on); not(/there's no switch to turn it off/, !g.board.placed.some(p => p.part.kind === 'switch') || most(false) > 0.1);
    }
  }
  expect(wrong.slice(0, 4).join('\n'), `${wrong.length} wrong`).toBe(''); expect(ended).toBeGreaterThan(10);
});
