import { expect, test } from 'vitest';
import { lamp } from '../gadgets/lamp';
import { lights } from '../gadgets/lights';
import { play, start, type Action } from '../game/game';
import { emptySave, pack, type Save } from './record';
import { openStore } from './store';

const press: Action = { type: 'press', id: 'switch' };
const memory = (text: string | null = null, refuse = false) => {
  const held = { text };
  const storage = { getItem: () => held.text, setItem: (_: string, to: string) => { if (refuse) throw new Error('full'); held.text = to; } } as unknown as Storage;
  return { held, storage };
};
const mendedLamp = () => pack([{ type: 'swap', id: 'old-wire', part: lamp.spares[0]!.make() } as Action, press].reduce(play, start(lamp)), 1);

test('an old tab does not wipe out a newer repair', () => {
  const { storage } = memory(), a = openStore(storage), b = openStore(storage);
  const fromA = a.load() as Save, fromB = b.load() as Save;
  a.write({ ...fromA, gadgets: { lamp: mendedLamp() } });
  const now = b.write({ ...fromB, gadgets: { lights: pack(play(start(lights), press), 2) } }) as Save;
  expect(now.gadgets.lamp!.fixed).toBe(true); expect(now.gadgets.lights!.step).toBe('measure');
  expect(openStore(storage).load()).toEqual(now);
});

test('storage that refuses is reported, not thrown', () => {
  expect(openStore(memory(null, true).storage).write(emptySave)).toBe('failed');
  expect(openStore(null).write(emptySave)).toBe('failed'); expect(openStore(null).load()).toEqual(emptySave);
  const locked = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } } as unknown as Storage;
  expect(openStore(locked).load()).toEqual(emptySave); expect(openStore(locked).write(emptySave)).toBe('failed');
});

test('a record from a newer version is left alone', () => {
  const { held, storage } = memory('{"version":5,"rooms":7}');
  expect(openStore(storage).load()).toBe('newer');
  expect(openStore(storage).write(emptySave)).toBe('failed'); expect(held.text).toBe('{"version":5,"rooms":7}');
});
