// @vitest-environment happy-dom
// From room to room: the door, the floor plan, a room that won't come, and a house that remembers where you were.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import page from '../../index.html?raw';
import { HOUSE, type Place } from '../gadgets/house';
import { nightLight } from '../gadgets/nightlight';
import { living } from '../rooms/living';
import { kit } from '../rooms/kit';
import type { Room } from '../rooms/rooms';
import { tryOutRoom } from '../rooms/tryout';
import { emptySave, type Save } from '../save/record';
import { openStore } from '../save/store';
import type { RoomState } from '../scene/roomView';
import type { HouseStage } from '../scene/stage';
import { createApp, type App } from './app';

const hall: Room = { ...living, id: 'hallway', name: 'hallway', kit, things: [{ id: 'night-light', name: 'night light', gadget: nightLight }], doors: [{ id: 'kitchen-door', to: 'kitchen' }], first: { title: 'It is dark in here', body: '' }, done: { title: 'It is light in here', body: '' } };
let stored: string | null, app: App, at: string, state: RoomState, entered: string[], arrive: (() => void) | null, fetched: string[], broken: boolean;
const stage = {
  mat: { show() {}, live() {}, zoom() {}, box: () => ({ x: 0, y: 0, width: 300, height: 300 }), where: () => ({ x: 9, y: 9 }), pick: () => null }, room: { show(to: RoomState) { state = to; }, where: () => ({ x: 0, y: 0 }), pick: () => 'door' },
  moving: false, go(to: string) { at = to; }, frame() {}, onFrame() {}, enter(room: { id: string }, by?: string) { entered.push(`${room.id} by ${by}`); return new Promise<void>(done => { arrive = done; }); },
} as unknown as HouseStage;
const storage = { getItem: () => stored, setItem(_: string, to: string) { stored = to; } } as unknown as Storage, saved = () => openStore(storage).load() as Save;
const $ = (id: string) => document.getElementById(id)!, nameOf = (b: Element) => b.getAttribute('aria-label') ?? b.textContent!.trim(), find = (name: string) => [...document.querySelectorAll('button')].find(b => !b.closest('[hidden]') && !b.closest('dialog:not([open])') && nameOf(b).startsWith(name));
const hit = (...names: string[]) => { for (const name of names) { const b = find(name); if (!b) throw new Error(`no button called ${name}`); b.focus(); b.click(); } };
const title = () => $('title').textContent, body = () => $('body').textContent!, message = () => $('message').textContent!, settle = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); }, land = async () => { await settle(); arrive?.(); arrive = null; await settle(); };
const fixed = (...ids: string[]) => Object.fromEntries(ids.map(id => [id, { changed: 1, fixed: true, on: true, placed: [], fuse: 'ok' as const, aside: [], did: [], step: 'end' }])), LIVING = ['lamp', 'lights', 'torch', 'train', 'book'];
const fetchRoom = async (id: string) => { fetched.push(id); if (broken) throw new Error('offline'); return id === 'hallway' ? hall : living; };
const load = (room: Room = living, gadgets = {}, missing?: string) => { if (Object.keys(gadgets).length) stored = JSON.stringify({ ...emptySave, room: room.id, gadgets }); document.body.innerHTML = page.slice(page.indexOf('<body>') + 6, page.indexOf('</body>')).replace(/<script.*<\/script>/, ''); app = createApp(stage, { on: true, play() {} }, openStore(storage), Date.now, room, fetchRoom, missing); };
beforeEach(() => { stored = null; entered = []; fetched = []; arrive = null; broken = false; vi.spyOn(console, 'error').mockImplementation(() => {}); load(); });
afterEach(() => { vi.restoreAllMocks(); });

test('the door has a label, and says that it is easier later until the living room is finished', () => {
  hit('Hallway'); expect(title()).toBe('The hallway'); expect(body()).toMatch(/This one's easier after the living room\./); expect(find('Go through')).toBeDefined(); app.click(5, 5); expect(title()).toBe('The hallway');
  load(living, fixed(...LIVING)); expect(title()).toBe('The living room is finished'); expect(body()).not.toMatch(/That's as far/); expect(find('Go through')).toBeDefined(); expect(state.ready).toBe(true); expect(state.next).toBeNull(); hit('Hallway'); expect(body()).not.toMatch(/easier/);
});
test('through the door and back again, and the house remembers which room it was', async () => {
  hit('Hallway', 'Go through'); expect(document.querySelector('main')!.inert).toBe(true); await settle(); expect(entered).toEqual(['hallway by door']); expect(title()).toBe('The hallway'); expect(document.body.classList.contains('through')).toBe(true); await land();
  expect(title()).toBe('It is dark in here'); expect(document.querySelector('main')!.inert).toBe(false); expect(document.activeElement).toBe($('title')); expect(saved().room).toBe('hallway'); expect(document.body.dataset.room).toBe('hallway'); expect(find('Night light')).toBeDefined(); expect(find('Reading lamp')).toBeUndefined();
  hit('Rooms'); hit('Living room'); expect(($('rooms') as HTMLDialogElement).open).toBe(false); await land(); expect(entered.at(-1)).toBe('living by undefined'); expect(saved().room).toBe('living'); expect(find('Reading lamp')).toBeDefined();
});
test('the floor plan says what is mended in each room, from a mat as well, and the kitchen cannot be gone to', async () => {
  load(living, fixed('lamp', 'torch', 'night-light')); hit('Open the fairy lights', 'Rooms'); const says = $('plan').textContent!; expect(says).toMatch(/Living room.*You're here.*reading lamp, torch/s); expect(says).toMatch(/Hallway.*night light/s); expect(says).toMatch(/Kitchen.*Not built yet/s);
  expect(find('Kitchen')).toBeUndefined(); expect(find('Living room')!.getAttribute('aria-current')).toBe('true'); hit('Living room'); expect(at).toBe('room'); expect(entered).toEqual([]); hit('Open the fairy lights', 'Rooms', 'Hallway'); await land(); expect(title()).toBe('It is light in here'); expect(find('Back to the room')).toBeUndefined();
});
test('every room the house has is on the plan, and only one that is built can be entered', () => { expect(HOUSE.map(r => r.id)).toEqual(['living', 'hallway', 'kitchen']); expect(HOUSE.filter(r => !r.built).map(r => r.id)).toEqual(['kitchen']); });
test('the kitchen door says that there is no kitchen yet, and leads nowhere', async () => { load(hall); hit('Kitchen'); expect(title()).toBe('The kitchen'); expect(body()).toMatch(/isn't built yet/); expect($('choices').children).toHaveLength(0); });
test('a hallway that cannot be fetched leaves you where you are, says so, and works the next time', async () => {
  broken = true; hit('Hallway', 'Go through'); await settle(); expect(entered).toEqual([]); expect(message()).toMatch(/^The hallway didn't arrive, so you're still here\./); expect(message()).not.toMatch(/offline|because/); expect(document.querySelector('main')!.inert).toBe(false); expect(saved().room).toBe('living'); expect(find('Go through')).toBe(document.activeElement);
  broken = false; hit('Go through'); await land(); expect(title()).toBe('It is dark in here'); expect(message()).toBe('');
});
test('one that cannot be fetched as the game opens leaves the saved room as it was', () => { stored = JSON.stringify({ ...emptySave, room: 'hallway' }); load(living, {}, 'hallway'); expect(message()).toMatch(/^The hallway didn't arrive, so this is the living room\./); hit('Hallway'); expect(saved().room).toBe('hallway'); });
test('a trip that goes wrong half way ends where it began', async () => { const was = stage.enter; stage.enter = async () => { throw new Error('no memory'); }; hit('Hallway', 'Go through'); await settle(); stage.enter = was; expect(title()).toBe('The hallway'); expect(message()).toMatch(/still here/); expect(document.body.classList.contains('through')).toBe(false); expect(find('Reading lamp')).toBeDefined(); });
test('while a door swings, nothing else can be started', async () => { hit('Hallway', 'Go through'); await settle(); app.click(5, 5); app.escape(); hit('Go through'); await settle(); expect(entered).toHaveLength(1); await land(); expect(title()).toBe('It is dark in here'); });
test('the hallway is fetched ahead once its door stands ajar, and not before', async () => { load(living, fixed('lamp')); await settle(); expect(fetched).toEqual([]); load(living, fixed(...LIVING)); await settle(); expect(fetched).toEqual(['hallway']); hit('Reading lamp'); await settle(); expect(fetched).toEqual(['hallway']); });
test('the try-out mat is not part of the house', () => { load(tryOutRoom); expect(find('Rooms')).toBeUndefined(); });
test('"Remind me" shows two circuits, closes, and gives the focus back', async () => {
  const { porchLight } = await import('../gadgets/porch'); load({ ...hall, things: [{ id: 'porch-light', name: 'porch light', brief: true, gadget: porchLight }] } as Place & Room); hit('Open the porch light', 'Remind me'); const dialog = $('remind') as HTMLDialogElement; expect(dialog.open).toBe(true); expect(dialog.querySelectorAll('svg')).toHaveLength(2); expect(dialog.textContent).toMatch(/Night light.*Stair light/s);
  hit('Back to the mat'); expect(dialog.open).toBe(false); expect(document.activeElement).toBe(find('Remind me')); expect($('bars').children).toHaveLength(4);
});
