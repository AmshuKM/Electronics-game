import { expect, test } from 'vitest';
import { openStore } from '../../../src/save/store';
import { play, resume, start, type Game } from '../game/game';
import { lantern } from '../machines/lantern';
import { roomCard, suggested } from '../machines/lighthouse';
import { emptySave, LONGEST, merge, pack, parse, type Save } from './record';

const load = (g: Game, from: string, to: string) => play(play(g, { type: 'write', sheet: g.sheet.replace(from, to) }), { type: 'load' });
const mended = load(start(lantern), '1);  // off', '0);  // off');
const save = (machines: Save['machines'], run = 0): Save => ({ ...emptySave, run, machines });
const text = (s: unknown) => JSON.stringify(s);

test('what is kept comes back the same', () => {
  const s = save({ lantern: pack(mended, 5) });
  expect(parse(text(s))).toEqual(s);
  expect(resume(lantern, (parse(text(s)) as Save).machines.lantern!).stepId).toBe('early');
});

test('the latest program that worked is kept, whatever is loaded after it', () => {
  const first = pack(mended, 1), broken = pack(load(mended, 'sleep_ms(500)', 'sleep_ms(1)'), 2, first);
  expect(broken.mended).toBe(mended.loaded); expect(broken.loaded).not.toBe(mended.loaded); expect(broken.on).toBe(true);
  const slower = load(mended, 'sleep_ms(500)', 'sleep_ms(900)');
  expect(pack(slower, 3, broken).mended).toBe(slower.loaded);
  expect(pack(start(lantern), 4, first).mended).toBe(mended.loaded); // "Break it again"
  expect(pack(start(lantern), 4)).not.toHaveProperty('mended');
});

test('stored text can be anything at all', () => {
  for (const t of [null, '', '{', '[]', '7', 'null', '{"version":0}', '{"version":1,"machines":[1]}']) expect(parse(t), String(t)).toEqual(emptySave);
  expect(parse('{"version":2}')).toBe('newer');
  const good = pack(mended, 1);
  for (const bad of [{ changed: -1 }, { on: 1 }, { sheet: 7 }, { sheet: 'x'.repeat(LONGEST + 1) }, { loaded: 'not C' }, { mended: 'not C' }, { did: [3] }, { step: '' }]) {
    expect(Object.keys((parse(text(save({ lantern: { ...good, ...bad } as never, bell: good }))) as Save).machines), text(bad).slice(0, 40)).toEqual(['bell']);
  }
});

test('two copies: mended anywhere is mended, and the newer sheet wins', () => {
  const old = pack(mended, 1), newer = { ...pack(start(lantern), 2), sheet: 'newer' };
  for (const both of [merge(save({ lantern: old }), save({ lantern: newer })), merge(save({ lantern: newer }), save({ lantern: old }))]) {
    expect(both.machines.lantern).toMatchObject({ mended: mended.loaded, sheet: 'newer', on: true });
  }
  expect(merge(save({ lantern: old }, 1), save({}, 2)).machines).toEqual({}); // started over
});

test('it sits beside the house in the same browser, and neither touches the other', () => {
  const held = new Map([['living-house', 'the house']]);
  const storage = { getItem: (k: string) => held.get(k) ?? null, setItem: (k: string, v: string) => held.set(k, v) } as unknown as Storage;
  const store = openStore(storage, { key: 'sleeping-lighthouse', empty: emptySave, parse, merge });
  store.write(save({ lantern: pack(mended, 1) }));
  expect(held.get('living-house')).toBe('the house'); expect((store.load() as Save).machines.lantern!.mended).toBe(mended.loaded);
});

test('the lighthouse card says what to do next', () => {
  const m = pack(mended, 1), four = save({ lantern: m, bell: m, slipway: m, foghorn: m }), all = save({ ...four.machines, mooring: m });
  expect(suggested(emptySave)).toBe('lantern'); expect(suggested(save({ lantern: m }))).toBe('bell'); expect(suggested(all)).toBeNull();
  expect(roomCard(emptySave, null).title).toBe('The lighthouse is asleep');
  expect(roomCard(save({ lantern: m }), null)).toMatchObject({ title: 'One machine is awake', body: 'Next, the doorbell.' });
  expect(roomCard(save({ lantern: m, bell: m, foghorn: m }), null).title).toBe('Three machines are awake');
  expect(roomCard(four, null)).toMatchObject({ title: 'Four machines are awake', buttons: [{ label: 'Design the mooring light' }] });
  expect(roomCard(all, null)).toMatchObject({ title: 'The boathouse is awake', buttons: [] });
  expect(roomCard(emptySave, 'foghorn')).toMatchObject({ body: "This one's easier after the door lantern.", buttons: [{ label: 'Open it' }] });
  expect(roomCard(all, 'bell').buttons.map(b => b.label)).toEqual(['Press its button', 'Open it again']);
  expect(roomCard(save({ foghorn: { ...m, on: false } }), 'foghorn').buttons[0]!.label).toBe('Turn it on');
});
