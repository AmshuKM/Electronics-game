// @vitest-environment happy-dom
// From room to room: the door, the floor plan, a room that won't come, and a house that remembers where you were.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import page from '../../index.html?raw';
import { HOUSE, type Place } from '../gadgets/house';
import { nightLight } from '../gadgets/nightlight';
import type { Placed } from '../mat/board';
import { porchLight as design } from '../mat/circuits';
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
const fixed = (...ids: string[]) => Object.fromEntries(ids.map(id => [id, { changed: 1, fixed: true, on: true, placed: [], fuse: 'ok' as const, aside: [], did: [], step: 'end' }])), LIVING = ['lamp', 'lights', 'torch', 'train', 'book'], KITCHEN = ['desk-fan', 'hand-mixer', 'fridge-alarm', 'kitchen-scale', 'cooker-fan'];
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
test('the floor plan says what is mended in each room, from a mat as well, and a room that is not built cannot be gone to', async () => {
  load(living, fixed('lamp', 'torch', 'night-light')); hit('Open the fairy lights', 'Rooms'); const says = $('plan').textContent!; expect(says).toMatch(/Living room.*You're here.*reading lamp, torch/s); expect(says).toMatch(/Hallway.*night light/s); expect(says).toMatch(/Kitchen.*To do: desk fan, hand mixer, fridge alarm, kitchen scale, cooker fan\..*Music room.*Not built yet/s);
  expect(find('Music room')).toBeUndefined(); expect(find('Kitchen')).toBeDefined(); expect(find('Living room')!.getAttribute('aria-current')).toBe('true'); hit('Living room'); expect(at).toBe('room'); expect(entered).toEqual([]); hit('Open the fairy lights', 'Rooms', 'Hallway'); await land(); expect(title()).toBe('It is light in here'); expect(find('Back to the room')).toBeUndefined();
});
test('every room the house has is on the plan, and only one that is built can be entered', () => { expect(HOUSE.map(r => r.id)).toEqual(['living', 'hallway', 'kitchen', 'music']); expect(HOUSE.filter(r => !r.built).map(r => r.id)).toEqual(['music']); });
test("the kitchen door leads to the kitchen, and the kitchen's own door says that there is no music room yet", async () => {
  load(hall); hit('Kitchen'); expect(title()).toBe('The kitchen'); expect(body()).toMatch(/This one's easier after the hallway\./); expect(find('Go through')).toBeDefined();
  const { kitchenRoom } = await import('../rooms/kitchen'); load(kitchenRoom); expect(title()).toBe('Just before dawn'); hit('Music room'); expect(title()).toBe('The music room'); expect(body()).toBe("The music room isn't built yet. That's as far as the house goes for now."); expect($('choices').children).toHaveLength(0); load(kitchenRoom, fixed(...KITCHEN)); expect(title()).toBe('The kitchen is finished'); expect(find('Go through')).toBeUndefined(); expect(state.ready).toBe(true); hit('Music room'); expect(body()).toMatch(/^The door has opened a crack, but the music room isn't built yet\./);
});
test('nothing anywhere says that the kitchen is not built, or that the house ends before it', async () => {
  const { hallwayRoom } = await import('../rooms/hallway'); for (const room of [living, hallwayRoom]) for (const ids of [[], [...LIVING], [...LIVING, ...HOUSE[1]!.things.map(t => t.id)]]) { load(room, fixed(...ids)); const doors = room.doors.map(d => HOUSE.find(r => r.id === d.to)!.name); for (const name of ['', ...doors]) { if (name) hit(name[0]!.toUpperCase() + name.slice(1)); expect(`${title()} ${body()}`).not.toMatch(/isn't built|as far as the house goes/); } }
});
test("everything the kitchen's description names is in the house's own list, in the same order", async () => { const { kitchenRoom } = await import('../rooms/kitchen'); expect(kitchenRoom.things.map(({ id, name, brief }) => ({ id, name, ...(brief && { brief }) }))).toEqual(HOUSE[2]!.things); });
test('morning in the kitchen comes with mending, and not with what is switched on', async () => {
  const { kitchenRoom } = await import('../rooms/kitchen'), warmth = () => document.documentElement.style.getPropertyValue('--warmth'); load(kitchenRoom, fixed('desk-fan')); expect(state.mended).toEqual(['desk-fan']); expect(warmth()).toBe('0.200'); hit('Desk fan', 'Turn it off'); expect(state.on).toEqual([]); expect(state.mended).toEqual(['desk-fan']); expect(warmth()).toBe('0.200'); load(kitchenRoom, fixed(...KITCHEN)); expect(warmth()).toBe('1.000');
});
test('mended things in the kitchen do what they do when asked, and stop by themselves', async () => {
  const { kitchenRoom } = await import('../rooms/kitchen'); let heard: string[] = []; load({ ...kitchenRoom, kit: { ...kit, hum: () => ({ play(voices: ReadonlyMap<string, { kind: string }>) { heard = [...voices.values()].map(v => v.kind); } }) } } as Room, fixed(...KITCHEN));
  for (const [name, label, sound] of [['Hand mixer', 'Mix the batter', 'motor'], ['Fridge alarm', 'Leave the fridge open', 'buzzer'], ['Kitchen scale', 'Weigh some flour', undefined], ['Cooker fan', 'Turn up the hob', 'motor']] as const) { hit(name, label); run(1); expect(state.playing, name).toHaveLength(1); expect(heard, name).toEqual(sound ? [sound] : []); run(11); expect(state.playing, name).toBeUndefined(); expect(heard).toEqual([]); }
});
test('the lamp comes back once anything in the kitchen is mended, if it was mended before, and never otherwise', async () => {
  const { kitchenRoom } = await import('../rooms/kitchen'); for (const id of KITCHEN) { load(living, fixed('lamp', id)); expect(state, id).toMatchObject({ dim: true, next: 'lights' }); hit('Rooms'); expect($('plan').textContent).toMatch(/The reading lamp needs another look/); hit('Close', 'Reading lamp', 'Open it'); expect(title()).toBe('The lamp by the armchair again'); load(living, fixed(id)); expect(state.dim).toBeUndefined(); }
  load(kitchenRoom, fixed('lamp', ...KITCHEN)); expect(body()).toMatch(/somebody has left a new note in the living room/); expect(find('Go to the living room')).toBeDefined(); load(kitchenRoom, fixed('lamp', 'lamp-dim', ...KITCHEN)); expect(body()).not.toMatch(/new note/);
});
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

// what mended things do in the hallway, and an evening in twenty seconds
const run = (seconds: number) => { for (let t = 0; t < seconds - 1e-9; t += 0.05) app.tick(0.05); };
const inHall = async (...ids: string[]) => { const { hallwayRoom } = await import('../rooms/hallway'); let heard: string[] = []; const hums = { ...hallwayRoom, kit: { ...kit, hum: () => ({ play(voices: ReadonlyMap<string, { kind: string }>) { heard = [...voices.values()].map(v => v.kind); } }) } } as Room; load(hums, fixed(...ids)); return { heard: () => heard }; };
test('the bell rings for a few seconds, and can be heard', async () => { const { heard } = await inHall('doorbell'); hit('Doorbell', 'Ring the bell'); run(1); expect(state.playing).toEqual(['doorbell']); expect(heard()).toEqual(['chime']); expect(find('Ring the bell')).toBeUndefined(); run(4); expect(state.playing).toBeUndefined(); expect(heard()).toEqual([]); expect(find('Ring the bell')).toBeDefined(); });
test('the stair light goes out by itself, later than on the mat', async () => { await inHall('stair-light'); hit('Stair light', 'Press the button'); run(20); expect(state.playing).toEqual(['stair-light']); run(11); expect(state.playing).toBeUndefined(); });
test('the alarm goes on until quiet is pressed, or until they go somewhere else', async () => {
  const { heard } = await inHall('door-alarm', 'doorbell'); hit('Door alarm', 'Open the cupboard'); run(60); expect(state.playing).toEqual(['door-alarm']); expect(heard()).toEqual(['buzzer']); hit('Shut the door and press quiet'); expect(state.playing).toBeUndefined(); run(0.1); expect(heard()).toEqual([]);
  hit('Open the cupboard', 'Open it again'); run(0.2); expect(heard()).toEqual([]); hit('Back to the room'); expect(state.playing).toBeUndefined();
});
test('with the sound off nothing is heard, but it still shows', async () => { const { heard } = await inHall('doorbell'); hit('Doorbell', 'Ring the bell'); run(0.2); expect(heard()).toEqual(['chime']); hit('Sound on'); run(0.2); expect(heard()).toEqual([]); expect(state.playing).toEqual(['doorbell']); });
test('something that was only just mended does its thing once, on the way back', async () => { await inHall('night-light'); hit('Open the doorbell'); run(0.2); const spare = [...document.querySelectorAll<HTMLElement>('#tray button')].find(b => b.dataset.id === 'c220')!; spare.click(); hit('220'); run(0.3); hit('Back to the room'); expect(state.playing).toEqual(['doorbell']); run(6); hit('Doorbell', 'Open it again', 'Back to the room'); expect(state.playing).toBeUndefined(); });

const sky: ({ lux: number; lit: boolean } | null)[] = [], evening = async (placed: Placed[]) => {
  const { hallwayRoom } = await import('../rooms/hallway'), { porchLight } = await import('../gadgets/porch'); sky.length = 0; (stage.room as { evening?: (as: (typeof sky)[number]) => void }).evening = as => { sky.push(as); };
  load({ ...hallwayRoom, things: [{ id: 'porch-light', name: 'porch light', brief: true, gadget: { ...porchLight, start: placed } }] }); hit('Open the porch light');
};
test('"Run an evening" shows in the room what the trial saw, can be run again, and leads back to the mat', async () => {
  await evening(design); for (let i = 0; i < 40 && !/There's a light on the porch/.test(title()!); i++) app.tick(0.02); hit('Run an evening'); expect(at).toBe('room'); expect(title()).toBe('Dusk'); expect(body()).toMatch(/hasn't come on yet/); const seen = new Set<string>(); for (let t = 0; t < 21; t += 0.1) { app.tick(0.1); seen.add(`${title()}: ${body()}`); }
  expect([...seen].some(s => /^Dusk: .*The light has come on\./.test(s))).toBe(true); expect([...seen].some(s => /^Dawn: /.test(s))).toBe(true); expect(title()).toBe('One evening and one night'); expect(body()).toMatch(/came on once/); const on = sky.flatMap(s => (s ? [s.lit] : [])); expect(on.filter((is, i) => is && !on[i - 1])).toHaveLength(1); expect(sky[0]!.lux).toBeGreaterThan(300); expect(Math.min(...sky.flatMap(s => (s ? [s.lux] : [])))).toBeLessThan(0.1);
  hit('Run it again'); expect(title()).toBe('Dusk'); hit('Back to the mat'); expect(at).toBe('mat'); expect(sky.at(-1)).toBeNull(); for (let i = 0; i < 40 && !find('Run an evening'); i++) app.tick(0.02); hit('Run an evening', 'Kitchen'); expect(sky.at(-1)).toBeNull(); expect(title()).toBe('The kitchen');
});
test('before there is a whole evening to show, it says so', async () => { await evening(design.slice(0, 2)); hit('Run an evening'); expect(at).toBe('mat'); expect(message()).toBe("There's no whole evening to show yet."); await evening(design); hit('Run an evening'); expect(message()).toBe('The two evenings were still being worked out, so there was nothing to show. Try again in a moment.'); app.tick(0.5); for (let i = 0; i < 40 && !/There's a light on the porch/.test(title()!); i++) app.tick(0.02); expect(message()).not.toMatch(/still being worked out, so try/); });

test('the lamp comes back dim: the plan says so, it can be opened and mended, and it is bright again', () => {
  load(living, fixed(...LIVING, ...HOUSE[1]!.things.map(t => t.id))); expect(state).toMatchObject({ dim: true, ready: true, next: 'lamp' }); expect(find('Reading lamp')!.getAttribute('aria-label')).toMatch(/dim/); hit('Rooms'); expect($('plan').textContent).toMatch(/The reading lamp needs another look/); hit('Close');
  hit('Open the reading lamp'); expect(at).toBe('mat'); expect(title()).toBe('The lamp by the armchair again'); hit('New switch', 'Switch: off', 'Switch: off'); hit('Back to the room'); expect(state.dim).toBeUndefined(); expect(saved().gadgets['lamp-dim']!.fixed).toBe(true); expect(saved().gadgets.lamp!.fixed).toBe(true); hit('Reading lamp', 'The snapped wire', 'Reset'); expect(title()).toBe('Three parts and some wire');
});
test('a finished porch light has nothing to turn off, since it comes on by itself', async () => {
  const { hallwayRoom } = await import('../rooms/hallway'); load(hallwayRoom, fixed('porch-light')); hit('Porch light'); expect(title()).toBe('The porch light works'); expect(find('Turn it')).toBeUndefined(); hit('Let it be dusk'); expect(state.playing).toEqual(['porch-light']); expect(find('Let it be dusk')).toBeUndefined();
});
test('an evening says of a light that was on from the start that it was on already', async () => {
  const { hallwayRoom } = await import('../rooms/hallway'), says = (spells: { from: number; to: number | null }[], at: number) => hallwayRoom.evening!({ works: false, spells: spells.map(s => ({ ...s, lux: 300 })), nights: 9, waits: 1, lights: 1, most: 1 }, at)!.card.body;
  const always = [{ from: 0, to: null }], day = [{ from: 0, to: 2000 }, { from: 43_000, to: null }], noon = [{ from: 0, to: 2000 }];
  expect(says(always, 6)).toMatch(/The light was on already\.$/); expect(says(always, 20)).toBe('The light is still on.'); expect(says(noon, 1)).toMatch(/was on already\.$/); expect(says(noon, 14)).toMatch(/The light was on already, and it has gone out by itself\.$/); expect(says(noon, 20)).toBe('The light was on already, and it went out by itself.');
  expect(says(day, 19)).toMatch(/The light has come on again\.$/); expect(says([...day.slice(0, 1), { from: 43_000, to: 43_100 }], 20)).toBe('The light was on already, and it went out by itself. Then it came on again once, and went out.');
});
test('what has happened in one room is not said of the whole house', async () => {
  load(living, fixed('night-light')); expect(body()).toMatch(/^Everything in this room has stopped working\./); stored = null; load(); expect(body()).toMatch(/^Everything in this house has stopped working\./);
  const { hallwayRoom } = await import('../rooms/hallway'); load(hallwayRoom, fixed('stair-light', 'night-light')); expect(nameOf(find('Stair light')!)).toBe('Stair light, mended'); expect(nameOf(find('Night light')!)).toBe('Night light, mended and on');
});
