// @vitest-environment happy-dom
import { BoxGeometry, Mesh, MeshStandardMaterial, Scene, SpotLight, Sprite, SpriteMaterial, Texture } from 'three';
import { expect, test } from 'vitest';
import { LIVING, roomCard, type Place } from '../gadgets/house';
import { emptySave } from '../save/record';
import { freeScene } from '../scene/stage';
import { living } from './living';
import { ADDRESSES, roomCalled } from './rooms';

test('a room this game does not have, or a name that means something else, is the living room', async () => { for (const id of ['living', 'attic', '', 'constructor', '__proto__']) expect(await roomCalled(id), id).toBe(living); });
test('the living room is the place its things and words say it is', () => { expect(living).toMatchObject(LIVING); expect(living.kit).toBeUndefined(); expect(living.only).toBeUndefined(); expect(living.warmth(id => id === 'lamp')).toBe(1); expect(living.warmth(id => id === 'lights')).toBeCloseTo(0.3, 9); expect(living.warmth(() => false)).toBe(0); });
test('another room says its own words about its own things', () => {
  const hall: Place = { ...LIVING, id: 'hall', name: 'hallway', doors: [], things: LIVING.things.slice(0, 2), first: { title: 'Dark', body: 'It is.' }, done: { title: 'Light', body: 'At last.' } }, mended = (...ids: string[]) => ({ ...emptySave, gadgets: Object.fromEntries(ids.map(id => [id, { changed: 1, fixed: true, on: true, placed: [], fuse: 'ok' as const, aside: [], did: [], step: 'end' }])) });
  expect(roomCard(emptySave, null, hall).title).toBe('Dark'); expect(roomCard(mended('lamp'), null, hall)).toMatchObject({ title: 'One thing works again', body: 'Next, the fairy lights.' }); expect(roomCard(mended('lamp', 'lights'), null, hall)).toMatchObject({ title: 'Light', buttons: [] });
});
test('the try-out mat has an address, opens straight onto its mat, and leads back to the living room', async () => {
  expect(Object.keys(ADDRESSES)).toEqual(['#try']); const room = await ADDRESSES['#try']!(); expect(room.only).toEqual({ opens: 'try-out', back: 'living' }); expect(room.things.map(t => t.id)).toEqual(['try-out']); expect(room.kit).toBeDefined(); expect(living.things.map(t => t.id)).not.toContain('try-out');
});
test('leaving a room frees every shape, paint, picture and shadow in it', () => {
  const gone: string[] = [], scene = new Scene(), picture = new Texture(), paint = new MeshStandardMaterial({ map: picture }), shape = new BoxGeometry(), light = new SpotLight(), halo = new Sprite(new SpriteMaterial());
  for (const [name, thing] of Object.entries({ picture, paint, shape, halo: halo.material })) (thing as Texture).addEventListener('dispose', () => gone.push(name));
  light.shadow.dispose = () => { gone.push('shadow'); }; const inside = new Scene(); inside.add(new Mesh(shape, paint), halo); scene.add(inside, light); freeScene(scene); expect(gone.sort()).toEqual(['halo', 'paint', 'picture', 'shadow', 'shape']);
});
