// @vitest-environment happy-dom
// What the kitchen adds to the mat, in a pretend browser: the note and the notebook, hints and being walked through, the finer meter, and the blue lead.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import page from '../../index.html?raw';
import { kitchenRoom } from '../rooms/kitchen';
import { hallwayRoom } from '../rooms/hallway';
import type { Room } from '../rooms/rooms';
import { emptySave, type Save } from '../save/record';
import { openStore } from '../save/store';
import type { HouseStage } from '../scene/stage';
import { rowCol } from '../mat/board';
import type { Spot } from '../scene/matView';
import { createApp, type App } from './app';

let stored: string | null, app: App;
const place = (spot: Spot) => { if (!('post' in spot)) return { x: 100, y: 100 }; const [r, c] = rowCol(spot.post); return { x: 90 + 50 * (Number.isNaN(c) ? 2.5 : c), y: 100 + 44 * r }; };
const stage = { mat: { show() {}, live() {}, zoom() {}, box: () => ({ x: 0, y: 0, width: 300, height: 300 }), where: place, pick: () => null, wireAt: () => null }, room: { show() {}, where: () => ({ x: 0, y: 0 }), pick: () => null }, moving: false, go() {}, frame() {}, onFrame() {}, enter: async () => {} } as unknown as HouseStage;
const storage = { getItem: () => stored, setItem(_: string, to: string) { stored = to; } } as unknown as Storage, saved = () => openStore(storage).load() as Save;
const $ = (id: string) => document.getElementById(id)!, nameOf = (b: Element) => b.getAttribute('aria-label') ?? b.textContent!.trim();
const find = (name: string | RegExp) => [...document.querySelectorAll('button')].find(b => !b.closest('[hidden]') && !b.closest('dialog:not([open])') && (typeof name === 'string' ? nameOf(b).startsWith(name) : name.test(nameOf(b))));
const hit = (...names: (string | RegExp)[]) => { for (const name of names) { const b = find(name); if (!b) throw new Error(`no button called ${name}`); b.focus(); b.click(); } };
const run = (seconds: number) => { for (let t = 0; t < seconds - 1e-9; t += 1 / 30) app.tick(1 / 30); }, title = () => $('title').textContent, said = () => $('message').textContent!, notes = () => [...$('notebook').children].map(li => li.textContent!), tile = (id: string) => (document.querySelector(`#tray [data-id="${id}"]`) as HTMLButtonElement).click();
const load = (room: Room = kitchenRoom) => { document.body.innerHTML = page.slice(page.indexOf('<body>') + 6, page.indexOf('</body>')).replace(/<script.*<\/script>/, ''); app = createApp(stage, { on: true, play() {} }, openStore(storage), Date.now, room); };
beforeEach(() => { vi.stubGlobal('matchMedia', () => ({ matches: false })); HTMLCanvasElement.prototype.getContext = (() => new Proxy({}, { get: () => () => {}, set: () => true })) as never; stored = null; load(); });
afterEach(() => vi.unstubAllGlobals());
const open = (name: string) => { hit(name[0]!.toUpperCase() + name.slice(1), 'Open it'); run(0.3); };

test('a repair opens with its note on the card, and nothing in the notebook yet', () => { open('desk fan'); expect(title()).toBe("The desk fan"); expect($('note').textContent).toMatch(/^It works once\./); expect($('notebook').hidden).toBe(true); expect($('card').classList.contains('open')).toBe(true); expect(find('Stuck?')).toBeDefined(); expect(find('Walk me')).toBeUndefined(); });
test('what is found out goes into the notebook, is read out, and is there after a reload', () => {
  open('desk fan'); hit('Switch: off', 'Switch: on'); expect(notes()).toEqual(['With the switch off, the fan went on turning.']); expect($('announce').textContent).toBe('Written down: With the switch off, the fan went on turning.'); expect($('body').textContent).toBe(''); hit('Post A', 'Minus rail'); expect(notes()).toHaveLength(2); expect($('announce').textContent).toMatch(/^Written down: With the switch off, there were 0\.00 V/); load(); open('desk fan'); expect(notes()).toHaveLength(2);
});
test('three hints, then the offer. Being walked through can be turned off again, and the focus is never lost', () => {
  open('hand mixer'); const hints: string[] = []; for (let i = 0; i < 3; i++) { expect(find('Walk me')).toBeUndefined(); hit('Stuck?'); hints.push(said()); } expect(new Set(hints).size).toBe(3); hit('Walk me through the rest'); expect(title()).toBe('The dial does nothing'); expect($('note').textContent).toBe(''); expect($('notebook').hidden).toBe(true); expect($('card').classList.contains('open')).toBe(false); expect(document.activeElement).toBe($('title')); expect($('walk').textContent).toBe("I'll take it from here");
  hit('Stuck?'); hit("I'll take it from here"); expect(title()).toBe('The hand mixer'); expect($('note').textContent).toMatch(/batter on the ceiling/); expect(find('Walk me')).toBeUndefined(); expect(document.activeElement).not.toBe(document.body); expect(saved().gadgets['hand-mixer']!.did).not.toContain('walked');
});
test('it is still walking after a reload', () => { open('fridge alarm'); for (let i = 0; i < 3; i++) hit('Stuck?'); hit('Walk me'); load(); open('fridge alarm'); expect(title()).toBe("It can't make up its mind"); expect(find("I'll take it from here")).toBeDefined(); });
test('the finer meter reads two decimal places, and thousandths below a tenth of a volt', () => {
  open('kitchen scale'); hit(/^Beam/); const slide = $('slide') as HTMLInputElement; slide.value = '5'; slide.dispatchEvent(new Event('input', { bubbles: true })); slide.dispatchEvent(new Event('change', { bubbles: true })); hit('Done', 'Post A', 'Post B'); run(0.4); expect($('reads').textContent).toBe('4.5 mV'); hit('Plus rail', 'Minus rail'); run(0.4); expect($('reads').textContent).toMatch(/^4\.(49|50) V$/); expect(notes()).toContain('With 5 kg on the pan, the bridge gave 4.5 mV.');
});
test('the blue lead: from the tray to a post, its own number, moved, and off again', () => {
  open('fridge alarm'); hit('Post A', 'Minus rail'); run(0.3); hit('Blue lead'); expect($('holding').hidden).toBe(false); expect($('held').textContent).toMatch(/^Blue lead: tap the post it should read/); expect($('test').hidden).toBe(true); expect(find('Blue lead')!.getAttribute('aria-pressed')).toBe('true'); hit('Post B'); run(0.4); expect($('holding').hidden).toBe(true); expect([...$('reads').children].map(e => e.textContent!)).toEqual([expect.stringMatching(/^3\.[23]\d V$/), '2.99 V']); expect(nameOf(find(/^Post B/)!)).toMatch(/blue lead/); expect(nameOf(find(/^Post A/)!)).toMatch(/red lead/);
  const along = $('along') as HTMLInputElement; run(3); along.focus(); along.value = '40'; along.dispatchEvent(new Event('input', { bubbles: true })); expect(along.getAttribute('aria-valuetext')).toMatch(/^Red 3\.\d\d V, blue 2\.99 V, at 1\.\d seconds$/); along.blur();
  hit('Blue lead off'); run(0.2); expect($('reads').textContent).toMatch(/^3\.\d\d V$/); expect(document.activeElement).toBe(find('Blue lead')); hit('Blue lead', 'Put in the tray'); expect($('holding').hidden).toBe(true); hit('Blue lead'); app.escape(); expect($('holding').hidden).toBe(true);
});
test('with the blue lead in hand a tap on a part says what to do, and picking up a part puts it down', () => { open('fridge alarm'); hit('Blue lead', /^22,000 ohm resistor/); expect(said()).toBe('Tap a post for the blue lead.'); tile('r220000'); expect($('held').textContent).toMatch(/^220,000 ohm resistor/); expect($('test').hidden).toBe(false); expect(find('Blue lead')!.getAttribute('aria-pressed')).toBe('false'); });
test('the hallway has no blue lead, no notebook and one decimal place', () => { load(hallwayRoom); open('night light'); expect(find('Blue lead')).toBeUndefined(); expect($('notebook').hidden).toBe(true); expect($('note').textContent).toBe(''); hit('Post A', 'Minus rail'); run(0.3); expect($('reads').textContent).toBe('0.2 V'); for (let i = 0; i < 4; i++) hit('Stuck?'); expect(find('Walk me')).toBeUndefined(); });
test("the fridge's slider goes from 0 to 20, says that the air moves, and stays where it is put", () => { open('fridge alarm'); hit(/^Warmth sensor/); const slide = $('slide') as HTMLInputElement; expect([slide.min, slide.max, slide.step]).toEqual(['0', '20', '0.2']); expect($('turned').textContent).toBe('Warmth: about 4 \u00b0C.'); slide.value = '8.4'; slide.dispatchEvent(new Event('input', { bubbles: true })); slide.dispatchEvent(new Event('change', { bubbles: true })); run(2); expect(slide.value).toBe('8.4'); expect(saved().gadgets['fridge-alarm']!.placed.find(p => p.part.kind === 'sensor')!.part).toMatchObject({ level: 8.4 }); });
test('the cooker fan asks which chip, keeps count with four bars, and shows two circuits to look back at', () => {
  open('cooker fan'); expect(title()).toBe('Pick a chip to begin with'); expect($('note').textContent).toBe(''); expect($('bars').children).toHaveLength(4); hit('Remind me'); expect($('remind').textContent).toMatch(/Hand mixer.*Fridge alarm/s); hit('Back to the mat', 'Timer'); expect(title()).toBe('A fan that minds itself'); expect(find('Undo')).toBeDefined(); hit('Stuck?'); expect(find('Walk me')).toBeUndefined(); hit('Stuck?', 'Walk me through the rest'); expect(title()).toBe('Next, a motor'); hit('Undo'); expect(title()).toMatch(/Pick a chip|Next/);
});
test('Start over clears the kitchen with everything else, and leaves them there', () => { stored = JSON.stringify({ ...emptySave, room: 'kitchen', gadgets: {} }); load(); open('desk fan'); hit('Switch: off', 'Switch: on', 'Back to the room', 'Start over'); hit(/^Start over$/); const all = [...document.querySelectorAll<HTMLButtonElement>('#start-over button')]; all[1]!.click(); expect(saved().gadgets).toEqual({}); expect(saved().room).toBe('kitchen'); });
test('a finger on a post means that post, wherever the browser says it was, and an open menu still works', () => {
  open('kitchen scale'); const label = find(/^1800 ohm resistor/)!, B = place({ post: 'r3c1' as never }), under = vi.spyOn(document, 'elementFromPoint');
  const touch = (at: { x: number; y: number }, there: Element, moved: HTMLElement) => { under.mockReturnValue(there); moved.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', clientX: at.x, clientY: at.y })); moved.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1, clientX: at.x + 8, clientY: at.y + 8 })); };
  const menu = () => !!find('Lift off 1800'), red = () => document.querySelector('.post.red')?.getAttribute('aria-label'); label.getBoundingClientRect = () => new DOMRect(B.x + 4, B.y - 9, 44, 18);
  touch(B, find('Post B')!, label); expect(menu()).toBe(false); expect(red()).toMatch(/^Post B/); // the browser had moved it to the label
  touch({ x: B.x + 26, y: B.y }, label, label); expect(menu()).toBe(true); const off = find('Lift off 1800')!;
  touch(B, off, off); expect(find('Put in the tray')).toBeDefined(); expect(find(/^1800 ohm resistor, from/)).toBeUndefined(); // the menu lay over the post
});
test("a finger on a post's letter means the post, even with a wire behind it", () => {
  const { wireAt } = stage.mat as { wireAt: unknown }; Object.assign(stage.mat, { wireAt: () => 'wire-3' }); open('kitchen scale'); const post = find('Post B')!, letter = post.querySelector('.pill')!, B = place({ post: 'r3c1' as never }), under = vi.spyOn(document, 'elementFromPoint');
  const tap = (there: Element) => { under.mockReturnValue(there); post.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1, clientX: B.x - 20, clientY: B.y })); };
  tap(letter); expect(document.querySelector('.post.red')).not.toBeNull(); hit('Post B'); tap(post); expect(document.querySelector('.post.red')).toBeNull(); expect(find('Lift off wire')).toBeDefined(); Object.assign(stage.mat, { wireAt });
});
describe('a message that was put away', () => {
  const away = () => { $('message').click(); expect(said()).toBe(''); };
  test.each([['the kitchen', kitchenRoom, 'fridge alarm'], ['the hallway', hallwayRoom, 'night light']] as const)('"Stuck?" shows its last hint again, however often it is asked, in %s', (_, room, name) => {
    load(room); open(name); for (let i = 0; i < 4; i++) hit('Stuck?'); const last = said(); expect(last).not.toBe(''); for (let i = 0; i < 3; i++) { away(); run(0.5); expect(said()).toBe(''); hit('Stuck?'); expect(said()).toBe(last); }
  });
  test('so does the same wrong answer, the same reading, and the same warning about what is in hand', () => {
    open('kitchen scale'); hit(/^Beam/); const slide = $('slide') as HTMLInputElement; slide.value = '5'; for (const e of ['input', 'change']) slide.dispatchEvent(new Event(e, { bubbles: true })); hit('Done', 'Post A', 'Post B', 'Post C', 'Post B'); for (let i = 0; i < 3; i++) hit('Stuck?'); hit('Walk me', 'In the beam'); const wrong = said(); expect(wrong).toMatch(/^Not the beam/); away(); hit('In the beam'); expect(said()).toBe(wrong);
    hit('Post A'); const leg = said(); expect(leg).toMatch(/Leg 3/); away(); hit('Post A', 'Post A'); expect(said()).toBe(leg);
    hit(/^2200/, 'Post B', 'Post C'); const inTheWay = said(); expect(inTheWay).toMatch(/already/); away(); hit('Post B', 'Post C'); expect(said()).toBe(inTheWay);
  });
  test('but it never comes back by itself: not with time, not as the mat is drawn again, and not after another message has come and gone', () => {
    open('kitchen scale'); hit('Post A'); const leg = said(); expect(leg).toMatch(/Leg 3/); away(); run(1); hit('Pause', 'Carry on'); expect(said()).toBe('');
    hit(/^2200/); expect(said()).toBe(''); hit('Post B', 'Post C'); expect(said()).toMatch(/already/); hit('Put in the tray'); expect(said()).toBe('');
  });
  test('and a second part that dies in the same way says so again', () => { open('desk fan'); expect(said()).toBe(''); for (let i = 0; i < 2; i++) { hit('New transistor', i ? /^Dead transistor/ : /^Transistor/); run(0.5); hit(/^Switch: o/); run(1.2); hit(/^Switch: o/); run(0.3); expect(said()).toMatch(/^The transistor died/); away(); } });
});
