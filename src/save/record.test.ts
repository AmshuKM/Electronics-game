import { expect, test } from 'vitest';
import { lamp } from '../gadgets/lamp';
import { lights } from '../gadgets/lights';
import { play, read, readouts, resume, start, stepOf, type Action, type Gadget, type Game } from '../game/game';
import { canPlace, COLS, post, ROWS } from '../mat/board';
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

test('whatever someone does to a mat, it can be saved and brought back', () => {
  let seed = 5;
  const pick = <T>(from: readonly T[]) => from[(seed = (seed * 16807) % 2147483647) % from.length]!;
  const posts = Array.from({ length: ROWS * COLS }, (_, i) => post(Math.floor(i / COLS), i % COLS));
  for (const gadget of [lamp, lights]) {
    let g = start(gadget);
    for (let i = 0; i < 400; i++) {
      const { part } = pick(g.board.placed.length ? g.board.placed : gadget.start), held = pick([...gadget.spares.map(s => s.make()), ...g.aside]);
      const same = g.board.placed.filter(p => p.part.kind === held.kind), a = pick(posts), b = pick(posts);
      g = play(g, pick<Action>([
        { type: 'lift', id: part.id }, { type: 'turn', id: part.id }, { type: 'press', id: 'switch' }, { type: 'reset-fuse' }, { type: 'measure', post: a }, { type: 'measure', post: b },
        { type: 'choose', index: pick([0, 1, 2]) }, { type: 'stuck' }, { type: 'test', part: held },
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
  expect(parse('{"version":2}')).toBe('newer');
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
