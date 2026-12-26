import { expect, test } from 'vitest';
import { openStore } from '../../../src/save/store';
import { play, resume, start, type Game, type MachineId } from '../game/game';
import { lantern } from '../machines/lantern';
import { FLOORS, roomCard, startsOn, suggested, type Floor } from '../machines/lighthouse';
import { keptAs } from '../machines/relief';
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
  const card = (s: Save, picked: MachineId | null = null) => roomCard(s, picked, 'boathouse'), next = (s: Save) => suggested(s, 'boathouse');
  expect(next(emptySave)).toBe('lantern'); expect(next(save({ lantern: m }))).toBe('bell'); expect(next(all)).toBeNull();
  expect(card(emptySave).title).toBe('The lighthouse is asleep');
  expect(card(save({ lantern: m }))).toMatchObject({ title: 'One machine is awake', body: 'Next, the doorbell.' });
  expect(card(save({ lantern: m, bell: m, foghorn: m })).title).toBe('Three machines are awake');
  expect(card(four)).toMatchObject({ title: 'Four machines are awake', buttons: [{ label: 'Design the mooring light' }] });
  expect(card(all)).toMatchObject({ title: 'The boathouse is awake', body: 'Everything here is running your programs. The clock room still needs you.', buttons: [{ label: 'Up to the clock room', does: 'stairs' }] });
  expect(card(emptySave, 'foghorn')).toMatchObject({ body: "This one's easier after the door lantern.", buttons: [{ label: 'Open it' }] });
  expect(card(all, 'bell').buttons.map(b => b.label)).toEqual(['Press its button', 'Open it again']);
  expect(card(all, 'mooring').buttons.map(b => b.label)).toEqual(['Press its button', 'Start it again', 'Open it again']);
  expect(card(save({ foghorn: { ...m, on: false } }), 'foghorn').buttons[0]!.label).toBe('Turn it on');
});

test('upstairs has cards of its own, and nothing is locked', () => {
  const m = pack(mended, 1), done = (floor: Floor) => Object.fromEntries(FLOORS[floor].flatMap(({ id }) => [[id, m], [keptAs(id), m]])); // and nothing left for the relief keeper
  const card = (s: Save, picked: MachineId | null = null) => roomCard(s, picked, 'clock room');
  expect(card(emptySave)).toMatchObject({ title: 'The clock room has stopped', buttons: [{ label: 'Open the tide board', does: 'open' }] });
  expect(card(emptySave).body).toContain("easier once the boathouse is awake"); expect(card(save(done('boathouse'))).body).not.toContain('easier');
  expect(card(save({ ...done('boathouse'), tide: m, signal: m, clock: m, counter: m }))).toMatchObject({ body: 'One thing is still missing: an egg timer. This one is yours to design.', buttons: [{ label: 'Design the egg timer' }] });
  expect(card(save({ tide: m })).body).toBe('Next, the harbour signal.');
  expect(card(save(done('clock room')))).toMatchObject({ title: 'The clock room is awake', body: expect.stringContaining('The weather room still needs you.'), buttons: [{ label: 'Up to the weather room', machine: 'reading' }] });
  expect(card(save({ ...done('clock room'), ...done('weather room'), ...done('engine room'), ...done('radio room'), ...done('watch room'), ...done('lamp room') }))).toMatchObject({ buttons: [{ label: 'Down to the boathouse', machine: 'lantern' }] });
  const all = save({ ...done('boathouse'), ...done('clock room'), ...done('weather room'), ...done('engine room'), ...done('radio room'), ...done('watch room'), ...done('lamp room') }); expect(card(all)).toMatchObject({ title: 'The lighthouse is awake', buttons: [{ label: 'Go outside', does: 'stairs', machine: 'lantern' }] });
  expect(roomCard(all, null, 'boathouse')).toMatchObject({ title: 'The lighthouse is awake', body: expect.stringContaining('so is the great lamp'), buttons: [{ label: 'Up to the lamp room', machine: 'great' }] });
  const top = (s: Save) => roomCard(s, null, 'lamp room'); expect(top(save({ controller: m, remote: m, fog: m }))).toMatchObject({ body: expect.stringContaining('Next, the great lamp.'), buttons: [{ label: 'Open the great lamp' }] }); expect(top(save({ controller: m, remote: m, fog: m, great: m }))).toMatchObject({ body: expect.stringContaining('still missing: a new machine'), buttons: [{ label: 'Design the new machine' }] });
  expect(roomCard(save({ ...done('boathouse'), tide: m }), null, 'weather room').body).toContain('easier once the clock room is awake');
  expect(roomCard(all, 'wind', 'weather room').buttons.map(b => b.label)).toEqual(['Blow on its sensor', 'Open it again']);
  expect(card(save({ clock: m }), 'clock').buttons.map(b => b.label)).toEqual(['Turn it off', 'Open it again']);
  expect(card(save({ egg: m }), 'egg').buttons.map(b => b.label)).toEqual(['Press its button', 'Open it again']);
  expect([startsOn(emptySave), startsOn(save(done('boathouse'))), startsOn(all)]).toEqual(['boathouse', 'clock room', 'lamp room']);
});
