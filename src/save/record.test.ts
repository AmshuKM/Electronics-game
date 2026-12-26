import { expect, test } from 'vitest';
import { book } from '../gadgets/book';
import { lamp } from '../gadgets/lamp';
import { lights } from '../gadgets/lights';
import { rails } from '../gadgets/mats';
import { torch } from '../gadgets/torch';
import { train } from '../gadgets/train';
import { play, read, readouts, resume, start, stepOf, type Action, type Gadget, type Game } from '../game/game';
import { canPlace, COLS, hold, legsOf, post, ROWS, type Placed } from '../mat/board';
import * as circuits from '../mat/circuits';
import { emptySave, merge, pack, parse, type Save, type SavedGadget } from './record';

const run = (g: Game, ...actions: Action[]) => actions.reduce(play, g);
const spare = (gadget: Gadget, id: string) => gadget.spares.find(s => s.id === id)!.make();
const press: Action = { type: 'press', id: 'switch' };
const bridge = (id: string): Action => ({ type: 'swap', id, part: spare(lights, 'wire') });
const there = (saved: SavedGadget) => (parse(JSON.stringify({ ...emptySave, gadgets: { x: saved } })) as Save).gadgets.x;

function comesBack(g: Game) {
  const saved = there(pack(g, 5));
  expect(saved).toBeDefined();
  const back = resume(g.gadget, saved!);
  expect(back).toMatchObject({ board: g.board, aside: g.aside, stepId: g.stepId }); expect([...back.did]).toEqual([...g.did]);
  expect(readouts(back)).toEqual(readouts(g));
}

test('a half-finished mat comes back exactly, popped fuse and blown bulbs included', () => {
  const shorted = run(start(lamp), { type: 'place', part: spare(lamp, 'wire'), a: post(1, 0), b: post(2, 0) });
  const blown = run(start(lights), press, bridge('b6'), bridge('b7'), { type: 'lift', id: 'b1' });
  expect(shorted.board.fuse).toBe('popped'); expect(blown.aside.map(p => p.id)).toContain('b1');
  comesBack(shorted); comesBack(blown);
});

test('a half-finished torch comes back exactly: a bridged resistor, a dead LED, one the wrong way round, and what was set aside', () => {
  const g = run(start(torch), press, { type: 'swap', id: 'led', part: spare(torch, 'led') }, { type: 'lift', id: 'w3' }, { type: 'place', part: spare(torch, 'led'), a: post(2, 2), b: post(2, 3) });
  expect(g.event).not.toBe('blown'); expect(g.aside.map(p => p.id)).toEqual(['led', 'w3']);
  expect(g.board.placed.filter(p => ['led', 'resistor'].includes(p.part.kind)).map(p => [p.part.name, p.part.fault, p.a])).toEqual([['68 ohm resistor', 'bridged', 'r0c2'], ['Dead LED', 'open', 'r1c3'], ['LED', undefined, 'r2c2']]);
  comesBack(g); comesBack(run(g, { type: 'lift', id: 'resistor' }));
});

test('a half-finished train comes back exactly: the cracked resistor aside, the tired pack in, the gauge turned round and the trimmer at 0', () => {
  const g = run(start(train), press, { type: 'swap', id: 'pack', part: spare(train, 'tired') }, { type: 'turn', id: 'gauge' }, { type: 'set', id: 'trimmer', ohms: 0 }, { type: 'lift', id: 'lower' });
  expect(g.aside).toEqual([expect.objectContaining({ id: 'pack' }), expect.objectContaining({ id: 'lower', fault: 'open' })]);
  expect(g.board.placed.filter(p => ['pack', 'gauge', 'trimmer'].includes(p.part.kind)).map(p => [p.part.name, 'ohms' in p.part && p.part.ohms, p.a])).toEqual([['Tired pack', false, 'r1c0'], ['Trimmer', 0, 'r2c2'], ['Gauge', false, 'r3c4']]);
  comesBack(g); comesBack(play(g, { type: 'place', part: spare(train, 'trimmer'), a: post(1, 1), b: post(1, 2) }));
});

test('a book light comes back exactly, with how much its pack holds, and still counts as made', () => {
  const g = rails(2000, [68, 100, 68]).placed.reduce((g, { part, a, b }) => play(g, { type: 'place', part, a, b }), start(book));
  expect(there(pack(g, 5))!.placed[0]!.part).toMatchObject({ name: 'Bigger pack', volts: 4.5, mah: 2000 }); expect(there(pack(g, 5))).toMatchObject({ fixed: true, on: true, step: 'works' });
  comesBack(g); comesBack(play(g, { type: 'again' })); // an empty mat too
});

test('a record from before the book light keeps everything that was mended, and is written in the new form', () => {
  const gadgets = Object.fromEntries([lamp, lights, torch, train].map((gadget, i) => [gadget.id, { ...pack(run(start(gadget), press), i + 3), fixed: true, on: i % 2 === 0 }]));
  expect(parse(JSON.stringify({ version: 3, run: 2, sound: false, gadgets }))).toEqual({ version: 6, run: 2, sound: false, room: 'living', gadgets });
});

test('a pack that holds nothing sensible drops only that gadget, and one that does not say is kept', () => {
  const good = pack(rails(1000, [100]).placed.reduce((g, { part, a, b }) => play(g, { type: 'place', part, a, b }), start(book)), 1), lampSave = pack(start(lamp), 1);
  const left = (mah: unknown) => Object.keys((parse(JSON.stringify({ ...emptySave, gadgets: { lamp: lampSave, book: { ...good, placed: good.placed.map(p => (p.part.kind === 'pack' ? { ...p, part: { ...p.part, mah } } : p)) } } })) as Save).gadgets);
  expect([1000, 0, -5, 'lots', null].map(left)).toEqual([['lamp', 'book'], ['lamp'], ['lamp'], ['lamp'], ['lamp']]); expect(left(undefined)).toEqual(['lamp', 'book']); // the other gadgets' packs don't say
});

test('a record from before the train keeps its lamp, lights and torch, and is written in the new form', () => {
  const gadgets = { lamp: { ...pack(start(lamp), 3), fixed: true, on: true }, lights: pack(run(start(lights), press), 4), torch: { ...pack(run(start(torch), press), 5), fixed: true } };
  expect(parse(JSON.stringify({ version: 2, run: 2, sound: false, gadgets }))).toEqual({ version: 6, run: 2, sound: false, room: 'living', gadgets });
});

test('a trimmer turned past its ends, or a motor with no ohms, drops only that gadget', () => {
  const good = pack(start(train), 1), lampSave = pack(start(lamp), 1);
  const left = (kind: string, ohms: unknown) => Object.keys((parse(JSON.stringify({ ...emptySave, gadgets: { lamp: lampSave, train: { ...good, placed: good.placed.map(p => (p.part.kind === kind ? { ...p, part: { ...p.part, ohms } } : p)) } } })) as Save).gadgets);
  for (const ohms of [0, 1000, 5000]) expect(left('trimmer', ohms)).toEqual(['lamp', 'train']);
  for (const ohms of [-100, 5001, 'half', null]) expect(left('trimmer', ohms), String(ohms)).toEqual(['lamp']);
  expect(left('motor', 0)).toEqual(['lamp']);
});

test('a record from before the torch keeps its lamp and lights, and is written in the new form', () => {
  const works = run(start(lamp), { type: 'swap', id: 'old-wire', part: spare(lamp, 'wire') }, press), gadgets = { lamp: pack(works, 3), lights: pack(run(start(lights), press), 4) };
  expect(parse(JSON.stringify({ version: 1, run: 2, sound: false, gadgets }))).toEqual({ version: 6, run: 2, sound: false, room: 'living', gadgets });
});

test('a resistor or a fault that makes no sense drops only that gadget', () => {
  const good = pack(start(torch), 1), at = good.placed.findIndex(p => p.part.kind === 'resistor'), lampSave = pack(start(lamp), 1);
  const left = (i: number, change: object) => Object.keys((parse(JSON.stringify({ ...emptySave, gadgets: { lamp: lampSave, torch: { ...good, placed: good.placed.map((p, j) => (j === i ? { ...p, part: { ...p.part, ...change } } : p)) } } })) as Save).gadgets);
  expect(left(at, {})).toEqual(['lamp', 'torch']);
  for (const change of [{ ohms: -5 }, { ohms: 'many' }, { fault: 'melted' }]) expect(left(at, change), JSON.stringify(change)).toEqual(['lamp']);
  expect(left(0, { fault: 'bridged' })).toEqual(['lamp']); // only a resistor can be bridged
});

test('whatever someone does to a mat, it can be saved and brought back', () => {
  let seed = 5;
  const pick = <T>(from: readonly T[]) => from[(seed = (seed * 16807) % 2147483647) % from.length]!;
  const posts = Array.from({ length: ROWS * COLS }, (_, i) => post(Math.floor(i / COLS), i % COLS));
  for (const gadget of [lamp, lights, torch, train, book]) {
    let g = start(gadget);
    for (let i = 0; i < 400; i++) {
      const part = (g.board.placed.length ? pick(g.board.placed) : gadget.start[0])?.part ?? { id: 'none' }, held = pick([...gadget.spares.map(s => s.make()), ...g.aside]);
      const same = g.board.placed.filter(p => p.part.kind === held.kind), a = pick(posts), b = pick(posts);
      g = play(g, pick<Action>([
        { type: 'lift', id: part.id }, { type: 'turn', id: part.id }, { type: 'press', id: 'switch' }, { type: 'reset-fuse' }, { type: 'measure', post: a }, { type: 'measure', post: b },
        { type: 'choose', index: pick([0, 1, 2]) }, { type: 'stuck' }, { type: 'test', part: held }, { type: 'set', id: part.id, ohms: pick([0, 1000, 5000]) }, { type: 'meter' },
        ...(canPlace(g.board, held, a, b) === 'ok' ? [{ type: 'place', part: held, a, b } as const] : []),
        ...(same.length ? [{ type: 'swap', id: pick(same).part.id, part: held } as const] : []),
      ]));
      const step = stepOf(g); // and every word on the card can be read, whatever state the mat is in
      expect([g.say, ...[step.title, step.body, ...step.hints].map(t => read(t, g))].join(' ')).not.toMatch(/NaN|undefined|null|-0\.0/);
      if (i % 5 === 0) comesBack(g);
    }
  }
});

test('damaged records never stop the game, and only lose what is damaged', () => {
  for (const text of [null, '', '{', '[]', '7', 'null', '{"version":1}', '{"version":1,"gadgets":3}', '{"version":"1","gadgets":{}}']) expect(parse(text)).toEqual(emptySave);
  const good = pack(start(lamp), 1), bad = { ...good, placed: [{ ...good.placed[0]!, a: 'r9c9' }] };
  expect(Object.keys((parse(JSON.stringify({ ...emptySave, gadgets: { lamp: good, lights: bad } })) as Save).gadgets)).toEqual(['lamp']);
  expect(parse('{"version":7}')).toBe('newer');
});

test('anything that could not have come from the game is left out', () => {
  const good = pack(start(lamp), 1), first = good.placed[0]!, part = first.part;
  expect(there(good)).toEqual(good);
  const wrong: Record<string, unknown>[] = [
    { fuse: 'gone' }, { changed: -1 }, { changed: 'now' }, { fixed: 1 }, { on: null }, { step: 4 }, { did: [4] }, { did: 'all' }, { aside: {} }, { placed: null },
    { placed: [first, first] }, { aside: [part] }, // the same part twice
    { placed: [{ ...first, b: 'r3c4' }] }, // too far
    { placed: [{ ...first, part: { ...part, kind: 'motor' } }] }, { placed: [{ ...first, part: { ...part, volts: 0 } }] }, { placed: [{ ...first, part: { ...part, volts: 'six' } }] },
    { placed: [{ ...first, part: { ...part, id: '"><img>' } }] }, { placed: [{ ...first, part: { ...part, name: '' } }] }, { placed: [{ ...first, part: { ...part, name: 'x'.repeat(200) } }] },
    { placed: [{ ...first, part: { ...part, fault: 'haunted' } }] }, { placed: [{ ...first, part: null }] }, { placed: [7] },
  ];
  for (const change of wrong) expect(there({ ...good, ...change } as unknown as SavedGadget), JSON.stringify(change)).toBeUndefined();
});

test('a step this gadget no longer has starts it afresh', () => {
  const back = resume(lamp, { ...pack(run(start(lamp), press), 1), step: 'polish' });
  expect(back).toMatchObject({ board: start(lamp).board, stepId: 'try', aside: [] }); expect(back.did.size).toBe(0);
});

test('combining two copies', () => {
  const g = (changed: number, fixed: boolean, step: string) => ({ ...pack(start(lamp), changed), fixed, step });
  const save = (run: number, lampSave: SavedGadget): Save => ({ ...emptySave, run, gadgets: { lamp: lampSave } });
  const both = merge(save(0, g(1, true, 'end')), save(0, g(2, false, 'measure')));
  expect(both.gadgets.lamp).toMatchObject({ fixed: true, step: 'measure', changed: 2 });
  expect(merge(save(0, g(2, false, 'measure')), save(0, g(1, true, 'end')))).toEqual(both); // either way round
  expect(merge(save(0, g(9, true, 'end')), { ...emptySave, run: 3 }).gadgets).toEqual({}); // started over since
});

test('a lamp mended and left on in one copy stays on when the other copy never mended it', () => {
  const mended = { ...pack(start(lamp), 1), fixed: true, on: true }, not = pack(start(lamp), 2), off = { ...mended, changed: 3, on: false };
  const both = (a: SavedGadget, b: SavedGadget) => merge({ ...emptySave, gadgets: { lamp: a } }, { ...emptySave, gadgets: { lamp: b } }).gadgets.lamp!.on;
  expect(both(mended, not)).toBe(true); expect(both(mended, off)).toBe(false);
});

test('mended once is mended for good, and comes on by itself the first time', () => {
  const works = run(start(lamp), { type: 'swap', id: 'old-wire', part: spare(lamp, 'wire') }, press);
  const first = pack(works, 1); expect(first).toMatchObject({ fixed: true, on: true });
  expect(pack(play(works, press), 2, first)).toMatchObject({ fixed: true, on: true }); // the mat's switch isn't the room's
  expect(pack(start(lamp), 3, { ...first, on: false })).toMatchObject({ fixed: true, on: false });
  expect(pack(start(lamp), 1)).toMatchObject({ fixed: false, on: false });
});

test('a change always counts as later than the one before, even if the clock goes back', () => {
  expect(pack(start(lamp), 10, pack(start(lamp), 500)).changed).toBeGreaterThan(500);
});

// version 5: the newer mats, and which room you were in

const laid = (placed: Placed[]): SavedGadget => ({ changed: 1, fixed: false, on: false, placed, fuse: 'ok', aside: [], did: [], step: 'try' });
const { found, but } = circuits;

test('a record from each earlier version opens with everything mended, on the mats as they were left', () => {
  const all = [lamp, lights, torch, train, book], gadgets = Object.fromEntries(all.map((gadget, i) => [gadget.id, { ...pack(start(gadget), i + 1), fixed: true, on: i % 2 === 0 }]));
  for (const version of [1, 2, 3, 4, 5]) expect(parse(JSON.stringify({ version, run: 2, sound: false, gadgets }))).toEqual({ version: 6, run: 2, sound: false, room: 'living', gadgets });
});
test('every part of the hallway and the kitchen comes back, on its rails, whatever state it was in', () => {
  const mats = [circuits.nightLight, circuits.doorbell, circuits.stairLight, circuits.doorAlarm, circuits.porchLight, circuits.deskFan, circuits.handMixer, circuits.fridgeAlarm, circuits.kitchenScale, circuits.cookerFan, ...Object.values(found), but(circuits.stairLight, 'pack', { off: true }), but(circuits.stairLight, 'capacitor', { name: 'Burst 100 \u00b5F capacitor', fault: 'open' })];
  for (const placed of mats) expect(there(laid(placed))).toEqual(laid(placed));
  expect(there(laid(circuits.handMixer))!.placed.flatMap(legsOf)).toContain('+');
});
test('a button that was being held down comes back up', () => {
  const { placed } = hold({ placed: circuits.stairLight, fuse: 'ok' }, 'button', true); expect(there(laid(placed))).toEqual(laid(circuits.stairLight));
});
test('a new part that makes no sense drops only its own gadget', () => {
  const left = (from: Placed[], id: string, more: object) => Object.keys((parse(JSON.stringify({ ...emptySave, gadgets: { lamp: pack(start(lamp), 1), x: laid(from.map(q => (q.part.id === id ? { ...q, part: { ...q.part, ...more } as Placed['part'] } : q))) } })) as Save).gadgets);
  expect(left(circuits.stairLight, 'capacitor', {})).toEqual(['lamp', 'x']);
  for (const [from, id, more] of [
    [circuits.stairLight, 'capacitor', { farads: 0 }], [circuits.stairLight, 'capacitor', { farads: 'big' }], [circuits.stairLight, 'capacitor', { leak: -1 }], [circuits.stairLight, 'capacitor', { holds: null }], [circuits.stairLight, 'chip', { type: 'potato' }], [circuits.stairLight, 'button', { down: 'yes' }], [circuits.stairLight, 'pack', { off: 1 }],
    [circuits.fridgeAlarm, 'sensor', { level: 101 }], [circuits.fridgeAlarm, 'sensor', { of: 'smell' }], [circuits.fridgeAlarm, 'buzzer', { sound: 'moo' }], [circuits.fridgeAlarm, 'buzzer', { ohms: 0 }], [circuits.doorAlarm, 'door', { open: null }], [circuits.handMixer, 'dial', { ohms: 50_001 }], [circuits.handMixer, 'dial', { most: 0 }], [circuits.handMixer, 'motor', { size: 'huge' }], [circuits.kitchenScale, 'gauge', { full: 'yes' }], [circuits.handMixer, 'steering', { fault: 'bridged' }],
  ] as [Placed[], string, object][]) expect(left(from, id, more), `${id} ${JSON.stringify(more)}`).toEqual(['lamp']);
});
test('it remembers which room you were in, and anything odd there means the living room', () => {
  const room = (is: unknown) => (parse(JSON.stringify({ ...emptySave, room: is })) as Save).room; expect(room('hallway')).toBe('hallway'); for (const odd of [undefined, 7, '', '<b>', 'x'.repeat(99)]) expect(room(odd)).toBe('living');
  expect(merge({ ...emptySave, room: 'hallway' }, { ...emptySave, room: 'kitchen' }).room).toBe('kitchen'); // the copy that's being written
});

// version 6: a switch that holds current back
test('a corroded switch comes back corroded, and one that makes no sense drops only its own gadget', () => {
  const corroded = (ohms: unknown) => laid(start(lamp).board.placed.map(q => (q.part.id === 'switch' ? { ...q, part: { ...q.part, corroded: ohms } as Placed['part'] } : q)));
  expect(there(corroded(40))).toEqual(corroded(40)); for (const odd of [0, -1, 'some', null]) expect(there(corroded(odd)), String(odd)).toBeUndefined();
});
