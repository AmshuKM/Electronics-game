// @vitest-environment happy-dom
// The new mat in a pretend browser: one and two taps, holding, sliders, the strip, and coming and going.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import page from '../../index.html?raw';
import type { Game } from '../game/game';
import { openStore } from '../save/store';
import type { Save } from '../save/record';
import type { HouseStage } from '../scene/stage';
import { living } from '../rooms/living';
import { tryOutRoom } from '../rooms/tryout';
import { isRail, post, rowCol, type Placed } from '../mat/board';
import { createApp, type App } from './app';
import type { Spot } from '../scene/matView';

let stored: string | null, clock: number, app: App, at: string, entered: string[], picked: Spot | null, near: string | null;
let spread: [number, number] = [50, 44];
const place = (spot: Spot) => { if (!('post' in spot)) return { x: 100, y: 100 }; const [r, c] = rowCol(spot.post); return { x: 90 + spread[0] * (Number.isNaN(c) ? 2.5 : c), y: 100 + spread[1] * r }; };
const middleOf = ({ part, a, b }: Placed) => { if (part.kind === 'transistor') return place({ post: a }); const [p, q] = [place({ post: a }), place({ post: b })]; return isRail(a) ? { x: q.x, y: (p.y + q.y) / 2 } : isRail(b) ? { x: p.x, y: (p.y + q.y) / 2 } : { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }; };
const stage = {
  mat: { show() {}, live() {}, zoom() {}, box: () => ({ x: 0, y: 0, width: 300, height: 300 }), where: place, pick: () => picked, wireAt: () => near },
  room: { show() {}, where: () => ({ x: 0, y: 0 }), pick: () => null }, moving: false, go(to: string) { at = to; }, frame() {}, onFrame() {}, enter(room: { id: string }) { entered.push(room.id); },
} as unknown as HouseStage;
const storage = { getItem: () => stored, setItem(_: string, to: string) { stored = to; } } as unknown as Storage, saved = () => openStore(storage).load() as Save;
const $ = (id: string) => document.getElementById(id)!, nameOf = (b: Element) => b.getAttribute('aria-label') ?? b.textContent!.trim();
const find = (name: string | RegExp) => [...document.querySelectorAll('button')].find(b => !b.closest('[hidden]') && !b.closest('dialog:not([open])') && (typeof name === 'string' ? nameOf(b).startsWith(name) : name.test(nameOf(b))));
const hit = (...names: (string | RegExp)[]) => { for (const name of names) { const b = find(name); if (!b) throw new Error(`no button called ${name}`); b.focus(); b.click(); } };
const tile = (id: string) => (document.querySelector(`#tray [data-id="${id}"]`) as HTMLButtonElement).click(), said = () => $('message').textContent!, card = () => $('body').textContent!;
const run = (seconds: number) => { for (let t = 0; t < seconds - 1e-9; t += 1 / 30) app.tick(1 / 30); };
const pointer = (el: Element, type: string, id = 1) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: id, button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: 5, clientY: 5 }));
const press = (el: Element, type: 'keydown' | 'keyup', key: string, repeat = false) => el.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true, cancelable: true, repeat }));
const reads = () => $('reads').textContent!;

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false })); HTMLCanvasElement.prototype.getContext = (() => new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 10 }) : () => {}), set: () => true })) as never;
  document.body.innerHTML = page.slice(page.indexOf('<body>') + 6, page.indexOf('</body>')).replace(/<script.*<\/script>/, ''); stored = null; clock = 0; at = ''; entered = []; picked = near = null;
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get() { const e = this as HTMLElement, shows = e.classList.contains('part') ? [...e.children].filter(c => c.classList.contains('pill') && !(c as HTMLElement).hidden) : [e]; return shows.reduce((sum, c) => sum + 14 + 7 * c.textContent!.length, 0); } }); // about as wide as what shows on it Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get() { return 24; } });
  app = createApp(stage, { on: true, play() {} }, openStore(storage), () => ++clock, tryOutRoom, async () => living); run(0.2);
});
afterEach(() => vi.unstubAllGlobals());

test('it opens straight onto the stair light, says what it is, and has every button by name', () => {
  expect(at).toBe('mat'); expect($('title').textContent).toBe('The try-out mat'); expect(card()).toMatch(/isn't part of the game yet/); expect($('strip').hidden).toBe(false);
  for (const name of ['Plus rail', 'Minus rail', /^Post, row 2, column 3, leg 6 of the timer chip/, /^Battery: on/, 'Button', '100,000 ohm resistor', 'Pause', 'Speed: real time']) expect(find(name), String(name)).toBeDefined();
});
test('a chip goes down with one tap, and a tap that cannot work says why', () => {
  hit('Empty mat'); tile('timer'); expect($('held').textContent).toMatch(/leg 1/); hit(/^Post, row 1, column 3/); expect(said()).toMatch(/two lit posts/); expect($('holding').hidden).toBe(false);
  hit(/^Post, row 3, column 2/); expect(find(/^Timer chip/)).toBeDefined(); expect(saved().gadgets['try-out']!.placed.at(-1)).toMatchObject({ a: post(2, 1), b: post(1, 1) });
  tile('comparator'); hit(/^Post, row 3, column 1/); expect(said()).toMatch(/already/);
});
test('a transistor takes two taps: its middle leg, then the side that faces the load', () => {
  hit('Empty mat'); tile('transistor'); expect($('held').textContent).toMatch(/middle leg/); hit(/^Post, row 2, column 5/); expect($('held').textContent).toMatch(/faces the part it works/); hit(/^Post, row 1, column 5/);
  expect(nameOf(find(/^Transistor/)!)).toMatch(/middle leg on Post, row 2, column 5.*facing Post, row 1, column 5.*Post, row 3, column 5/);
  hit(/^Transistor/, 'Turn round transistor'); expect(nameOf(find(/^Transistor/)!)).toMatch(/facing Post, row 3, column 5/);
  tile('transistor'); hit(/^Post, row 2, column 1/, /^Post, row 2, column 2/); expect(said()).toMatch(/no room/i);
});
test('a part goes from a rail to the post beside it, and a wire from anywhere', () => {
  hit('Empty mat'); tile('r1000'); hit('Plus rail', /^Post, row 1, column 2/); expect(find(/^1000 ohm resistor.*from Plus rail to Post, row 1, column 2/)).toBeDefined(); tile('led'); hit('Minus rail', /^Post, row 1, column 2/); expect(said()).toMatch(/only reaches/);
  tile('wire'); hit(/^Post, row 1, column 2/, 'Minus rail'); expect(find(/^Wire.*Minus rail/)).toBeDefined();
});
test('the button works for as long as it is held, by a finger, the space bar, or one press of Enter', () => {
  const b = find('Button')!, lit = () => { hit(/^Post, row 3, column 3/, 'Minus rail'); run(0.2); const v = parseFloat(reads()); return v > 4; };
  pointer(b, 'pointerdown'); expect(nameOf(find('Button')!)).toMatch(/held down/); run(0.3); pointer(b, 'pointerup'); expect(nameOf(find('Button')!)).not.toMatch(/held down/); b.click(); // the click that follows a finger isn't a second press
  expect(lit()).toBe(true); hit(/^Battery: on/, /^Battery: off/); run(0.3); expect(parseFloat(reads())).toBeLessThan(0.1);
  b.focus(); press(b, 'keydown', ' '); press(b, 'keydown', ' ', true); run(0.5); expect(nameOf(find('Button')!)).toMatch(/held down/); press(b, 'keyup', ' '); run(0.2); expect(nameOf(find('Button')!)).not.toMatch(/held down/); expect(parseFloat(reads())).toBeGreaterThan(4);
  hit(/^Battery: on/, /^Battery: off/); run(0.3); b.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 })); run(0.3); expect(parseFloat(reads())).toBeGreaterThan(4);
});
test('a finger that never comes up is let go of', () => {
  const b = find('Button')!; for (const end of [() => pointer(b, 'pointercancel'), () => dispatchEvent(new Event('blur')), () => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); Object.defineProperty(document, 'hidden', { value: false, configurable: true }); }]) { pointer(b, 'pointerdown'); run(0.2); expect(nameOf(find('Button')!)).toMatch(/held down/); end(); run(0.2); expect(nameOf(find('Button')!)).not.toMatch(/held down/); }
});
test('pressing the painted button on the mat works too, and only once', () => {
  picked = { part: 'button' }; app.down(1, 1); expect(nameOf(find('Button')!)).toMatch(/held down/); run(0.3); app.up(); app.click(1, 1); run(0.05); expect(nameOf(find('Button')!)).not.toMatch(/held down/);
});
test('the strip reads the meter, says how fast the clock goes, and pauses it', () => {
  hit(/^Post, row 2, column 3/, 'Minus rail'); run(0.3); expect(reads()).toMatch(/^0\.0 V/); hit('Button'); run(6); const at6 = parseFloat(reads()); expect(at6).toBeGreaterThan(2); expect(at6).toBeLessThan(3.3);
  hit('Pause'); run(3); expect(parseFloat(reads())).toBe(at6); expect(find('Carry on')).toBeDefined(); hit('Carry on'); run(1); expect(parseFloat(reads())).toBeGreaterThan(at6);
  const speeds = ['real time', '60x faster', '10x slower', '1000x slower', 'real time']; speeds.forEach((s, i) => { expect($('speed').textContent).toContain(s); if (i < 4) hit('Speed'); });
});
test('when only the drawing is slow, the clock says it runs behind, and blames nothing', () => {
  const heard = () => document.querySelector('#strip [role=status]')!.textContent!, slowly = () => { for (let i = 0; i < 60; i++) app.tick(0.2); };
  for (const mat of ['Stair light', 'Empty mat']) { // neither takes any working out
    hit(mat); slowly(); expect($('speed').textContent, mat).toMatch(/only managing 50%/); expect(heard()).toBe("The mat's clock is running slower than it says."); run(3); expect($('speed').textContent).not.toMatch(/managing/); expect(heard()).toBe("The mat's clock has caught up.");
  }
});
test('the paper reads back any moment, by dragging or by the arrow keys', () => {
  hit(/^Post, row 2, column 3/, 'Minus rail'); hit('Button'); run(9); const along = $('along') as HTMLInputElement; along.focus(); expect(along.getAttribute('aria-valuetext')).toMatch(/ V at [89]\.\d seconds$/); along.value = String(Math.round((7 / 16) * 400)); along.dispatchEvent(new Event('input', { bubbles: true }));
  expect(along.getAttribute('aria-valuetext')).toMatch(/^3\.0 V at [67]\.\d seconds$/); expect(reads()).toMatch(/^3\.0 V at/); along.value = '400'; along.dispatchEvent(new Event('input', { bubbles: true })); expect(along.getAttribute('aria-valuetext')).toMatch(/nothing drawn/i);
  along.blur(); run(0.3); expect(reads()).not.toMatch(/ at /);
});
test('sensors and dials open a slider that says where it is in words', () => {
  hit('Empty mat'); tile('light'); hit(/^Post, row 4, column 2/, 'Minus rail'); hit(/^Light sensor/); expect($('turning').hidden).toBe(false); const slide = $('slide') as HTMLInputElement; expect(slide.getAttribute('aria-label')).toMatch(/light/i);
  const to = (v: string) => { slide.value = v; slide.dispatchEvent(new Event('input', { bubbles: true })); slide.dispatchEvent(new Event('change', { bubbles: true })); return slide.getAttribute('aria-valuetext')!; }; expect(to('0')).toMatch(/dark/i); expect(to('100')).toMatch(/daylight/i); expect(saved().gadgets['try-out']!.placed.at(-1)!.part).toMatchObject({ level: 1000 });
  hit('Done'); hit('Hand mixer', /^Dial/); expect(slide.max).toBe('50000'); expect(to('50000')).toMatch(/50,000 ohms/); expect($('turning').hidden).toBe(false);
});
test('the back of the mat draws every new part in symbols, with its rails', () => {
  hit('Flip'); const drawn = $('back-of-mat').innerHTML; for (const words of ['6 V battery', 'Timer chip', '100 \u00b5F capacitor', 'Transistor', 'Push button', 'plus rail', 'minus rail']) expect(drawn, words).toContain(words); expect(drawn).not.toMatch(/NaN|undefined/);
});
test('focus is never dropped when a part or a layout goes', () => { hit(/^100,000 ohm resistor/, 'Lift off 100,000 ohm resistor'); expect(document.activeElement).not.toBe(document.body); hit('Put in the tray'); expect(document.activeElement).not.toBe(document.body); hit('Empty mat'); expect(document.activeElement).not.toBe(document.body); });
test('on every circuit, the part a label is up against is its own', () => {
  for (const [name, wide, tall] of [['Stair light', 47, 42], ['Hand mixer', 47, 42], ['Stair light', 68, 62], ['Hand mixer', 68, 62]] as const) {
    spread = [wide, tall]; hit(name); run(0.1);
    const labels = [...document.querySelectorAll<HTMLElement>('#tags .part:not(.wire):not(.eight-legs):not(.pack)')], where = (e: HTMLElement) => /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(e.style.transform)!.slice(1, 3).map(Number) as [number, number];
    expect(labels.length).toBeGreaterThan(6);
    for (const e of labels) { const at = where(e), own = saved().gadgets['try-out']!.placed.filter(p => !['wire', 'chip', 'pack'].includes(p.part.kind)).map(p => { const m = middleOf(p); return { id: p.part.name, d: Math.hypot(Math.max(0, Math.abs(m.x - at[0]) - e.offsetWidth / 2), Math.max(0, Math.abs(m.y - at[1]) - e.offsetHeight / 2)) }; }).sort((x, y) => x.d - y.d)[0]!; expect(nameOf(e.querySelector('button')!), `${name} at ${wide}: nearest is ${own.id}`).toContain(own.id === 'Button' ? 'Button' : own.id); }
  }
});
test('on a phone, no label lies over the middle of a post', () => {
  for (const name of ['Stair light', 'Hand mixer']) {
    spread = [47, 42]; hit(name); run(0.1); const where = (e: HTMLElement) => /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(e.style.transform)!.slice(1, 3).map(Number) as [number, number];
    for (const e of document.querySelectorAll<HTMLElement>('#tags .part:not(.wire):not(.eight-legs):not(.pack)')) for (const post of document.querySelectorAll<HTMLElement>('#tags .post:not(.rail)')) { const [x, y] = where(e), [px, py] = where(post); expect(Math.abs(px - x) < e.offsetWidth / 2 && Math.abs(py - y) < e.offsetHeight / 2, `${name}: ${nameOf(e.querySelector('button')!).slice(0, 30)} over ${nameOf(post)}`).toBe(false); }
  }
});
test('a message can be put away, stays away, and the next one still shows', () => {
  hit(/^Post, row 2, column 3/); expect(said()).toMatch(/Leg 6/); $('message').click(); expect(said()).toBe(''); run(1); hit('Pause', 'Carry on'); expect(said()).toBe(''); hit('Minus rail', /^Post, row 3, column 3/); expect(said()).toMatch(/Leg 3/); app.escape(); expect(said()).toBe('');
});
test('timing this device gives numbers, and says what they mean', () => { hit('Speed test'); expect(said()).toMatch(/Timing/); run(8); expect(said()).toMatch(/one second of it took \d\.\d+ seconds/); expect(said()).toMatch(/stair light/i); });
test('a mat left half built is there after a reload, with nobody pressing anything', () => {
  hit('Empty mat'); tile('timer'); hit(/^Post, row 3, column 1/); document.body.innerHTML = page.slice(page.indexOf('<body>') + 6, page.indexOf('</body>')).replace(/<script.*<\/script>/, ''); app = createApp(stage, { on: true, play() {} }, openStore(storage), () => ++clock, tryOutRoom, async () => living); expect(find(/^Timer chip/)).toBeDefined(); expect(saved().room).toBe('living');
});
test('the way back leads to the living room, which works as it always has', async () => {
  hit('Back to the room'); await vi.waitFor(() => expect(entered.at(-1)).toBe('living')); expect(at).toBe('room'); expect($('title').textContent).toBe("The reading lamp won't turn on"); expect($('strip').hidden).toBe(true); expect(find('Reading lamp')).toBeDefined(); expect(find(/^Plus rail/)).toBeUndefined();
  hit('Open the reading lamp', 'Switch: off'); expect(find('Plus rail')).toBeUndefined(); expect(saved().gadgets.lamp!.step).toBe('measure');
});
test('with a wire in hand, no other wire gets between a finger and a post', () => { tile('wire'); expect(document.querySelectorAll('#tags .part.match')).toHaveLength(0); expect($('held').textContent).not.toMatch(/swap/); hit('Put in the tray'); tile('r1000'); expect(document.querySelectorAll('#tags .part.match').length).toBeGreaterThan(0); });
test('a tap that is off the middle of a post and right on a wire means the wire, but not while a post is being waited for', () => {
  const tap = (col: number, dx: number) => { const { x, y } = place({ post: post(0, col) }); find(new RegExp(`^Post, row 1, column ${col + 1}`))!.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1, clientX: x + dx, clientY: y })); }, tools = () => [...document.querySelectorAll('.part.wire .tools')].filter(t => !(t as HTMLElement).hidden).length;
  near = 'wire-1'; tap(3, 4); expect(tools()).toBe(0); expect(find(/^Post, row 1, column 4.*red lead/)).toBeDefined(); tap(4, 17); expect(tools()).toBe(0); expect(find(/^Post, row 1, column 5.*black lead/)).toBeDefined();
  tap(3, 17); expect(tools()).toBe(1); expect(find('Lift off wire')).toBeDefined(); near = null; tap(3, 17); expect(tools()).toBe(0);
  near = 'wire-1'; tile('wire'); tap(3, 17); expect($('held').textContent).toMatch(/second post/); hit('Put in the tray', /^Post, row 1, column 4/); expect(tools()).toBe(0);
});
test('the dotted line is where things are now, and not where they were when something last happened', () => {
  stored = null; document.body.innerHTML = page.slice(page.indexOf('<body>') + 6, page.indexOf('</body>')).replace(/<script.*<\/script>/, ''); const seen: (number | null)[] = []; const usual = tryOutRoom.things[0]!.gadget, store: Placed = { part: { id: 'store', name: '1000 \u00b5F capacitor', kind: 'capacitor', farads: 1e-3 }, a: '+', b: '-' }, gadget = { ...usual, start: [...usual.start, store], dotted: (g: Game) => { seen.push(g.reading ? g.reading.volts('+', '-') : null); return []; } };
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 200 }); app = createApp(stage, { on: true, play() {} }, openStore(storage), () => ++clock, { ...tryOutRoom, things: [{ ...tryOutRoom.things[0]!, gadget }] }, async () => living); run(0.2);
  hit(/^Battery: on/); run(0.1); hit('Speed', 'Speed', 'Speed'); expect(nameOf(find('Speed')!)).toMatch(/slower/); hit(/^Battery: off/); run(0.1); expect(seen.at(-1)).toBeLessThan(4); run(9); expect(seen.at(-1)).toBeGreaterThan(5.9); // a capacitor across the battery holds it down at first
});
