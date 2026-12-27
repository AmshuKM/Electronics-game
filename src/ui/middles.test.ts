// @vitest-environment happy-dom
// Whether a finger on the middle of a part's label finds that part, on every mat with rails, at every size a phone gives it, with and without the leads that its story asks for.
// The camera is the real one. The pretend browser can't measure text, so it's told how wide each character is, as Chrome draws them.
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import page from '../../index.html?raw';
import { HOUSE } from '../gadgets/house';
import type { Placed } from '../mat/board';
import * as circuits from '../mat/circuits';
import { hallwayRoom } from '../rooms/hallway';
import { kitchenRoom } from '../rooms/kitchen';
import type { Room } from '../rooms/rooms';
import { openStore } from '../save/store';
import { createMatView, type MatView } from '../scene/matView';
import { RAILS } from '../scene/railMat';
import type { HouseStage } from '../scene/stage';
import { createApp } from './app';

const WIDE: Record<string, number> = { ' ': 3.64, '0': 8.42, '1': 5.23, '2': 7.14, '3': 7.46, '4': 7.98, '5': 7.58, '6': 7.77, '7': 6.63, '8': 7.99, '9': 7.77, ',': 2.66, '.': 2.66, ':': 2.66, '\u03a9': 9.81, '\u00b5': 7.21, B: 8.05, D: 8.75, F: 7.12, G: 9.23, L: 7.01, M: 10.66, S: 7.75, T: 7.25, W: 10.92, i: 3.61, l: 3.11, f: 4.04, t: 4.21, r: 4.42, m: 10.93, w: 8.5 }; // at 13 pixels. The rest are about 7
const tight = (e: Element) => !!e.closest('.tight'), said = (e: Element): string => (e.classList?.contains('long') || (e.classList?.contains('ohm') && e.closest('.bare')) ? '' : e.children.length ? [...e.childNodes].map(n => (n.nodeType === 3 ? n.textContent : said(n as Element))).join('') : e.textContent!);
const wideOf = (e: Element): number => (e.classList.contains('move') ? 24 : [...said(e)].reduce((sum, c) => sum + (WIDE[c] ?? 7), 0) * (tight(e) ? 11.5 / 13 : 1) + (tight(e) ? 10 : 18)), tallOf = (e: Element) => (tight(e) ? 17 : 24);
const shift = (e: Element) => (/translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec((e as HTMLElement).style.transform) ?? [0, 0, 0]).slice(1, 3).map(Number) as [number, number];
const was = { w: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth')!, h: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight')!, r: HTMLElement.prototype.getBoundingClientRect };
/** A part's own label within the part's row, which can have a button beside it. */
const boxOf = (e: Element): { x: number; y: number; w: number; h: number } => {
  const post = e.closest('.post'), part = e.closest<HTMLElement>('.part'), w = wideOf(e), h = tallOf(e), [x, y] = shift(post ?? part ?? e), side = (n: string) => post?.classList.contains(n);
  if (part && e !== part) { const row = [...part.children].filter(c => !(c as HTMLElement).hidden && !c.classList.contains('tools')), before = row.slice(0, row.indexOf(e)).reduce((sum, c) => sum + wideOf(c) + 4, 0); return { x: x - part.offsetWidth / 2 + before + w / 2, y, w, h }; }
  return { x: post && post !== e ? x + (side('left') ? -9 - w / 2 : side('right') ? 9 + w / 2 : 0) : x, y: post && post !== e ? y + (side('below') ? 8 + h / 2 : side('left') || side('right') ? 0 : -9 - h / 2) : y, w, h };
};
beforeAll(() => {
  const nothing: unknown = new Proxy(() => nothing, { get: (_, name) => (name === 'canvas' ? { width: 64, height: 64 } : name === Symbol.toPrimitive ? () => 0 : nothing), set: () => true });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => nothing as never);
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get(this: HTMLElement) { return this.classList.contains('part') ? [...this.children].filter(c => !(c as HTMLElement).hidden && !c.classList.contains('tools')).reduce((sum, c) => sum + wideOf(c) + 4, -4) : wideOf(this); } });
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get(this: HTMLElement) { return tallOf(this); } });
  HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) { const { x, y, w, h } = boxOf(this); return new DOMRect(x - w / 2, y - h / 2, w, h); };
});
afterAll(() => { vi.restoreAllMocks(); Object.defineProperty(HTMLElement.prototype, 'offsetWidth', was.w); Object.defineProperty(HTMLElement.prototype, 'offsetHeight', was.h); HTMLElement.prototype.getBoundingClientRect = was.r; });

const { found, but } = circuits, loaded = (placed: Placed[]) => but(placed, 'beam', { level: 5 }), less = (placed: Placed[], ...ids: string[]) => placed.filter(p => !ids.includes(p.part.id));
const own = (ohms: number, a: string, b: string, id = 'own'): Placed => ({ part: { id, name: `${ohms >= 1e4 ? ohms.toLocaleString('en') : ohms} ohm resistor`, kind: 'resistor', ohms }, a, b });
const A = 'Post A', B = 'Post B', C = 'Post C', M = 'Minus rail';
/** Each mat, how it lies, and the leads that its story asks for. The third lead is the blue one. */
const MATS: [name: string, id: string, placed: Placed[], leads: string[][]][] = [
  ['the night light', 'night-light', found.nightLight, [[A, M], [B, M]]], ['the doorbell', 'doorbell', found.doorbell, [[A, M]]], ['the stair light', 'stair-light', found.stairLight, [[A, M]]], ['the door alarm', 'door-alarm', found.doorAlarm, [[A, M]]], ['the porch light', 'porch-light', circuits.porchLight, []],
  ['the desk fan', 'desk-fan', found.deskFan, [[A, M]]], ['the hand mixer', 'hand-mixer', found.handMixer, [[A, M], [B, M]]], ['the fridge alarm', 'fridge-alarm', found.fridgeAlarm, [[A, M], [A, M, B]]], ['the fridge alarm, mended', 'fridge-alarm', circuits.fridgeAlarm, [[A, M, B]]],
  ['the kitchen scale', 'kitchen-scale', found.kitchenScale, [[A, B], [C, B]]], ['the kitchen scale, loaded', 'kitchen-scale', loaded(found.kitchenScale), [[A, B], [C, B]]], ['the kitchen scale, mended', 'kitchen-scale', loaded(circuits.kitchenScale), [[C, B]]], ['the kitchen scale, with nothing coming back', 'kitchen-scale', loaded(less(circuits.kitchenScale, 'feedback')), [[C, B]]],
  ['the cooker fan with pulses', 'cooker-fan', circuits.cookerFan, []], ['the cooker fan with two comparators', 'cooker-fan', circuits.rampFan, []], ['the cooker fan with its sensor straight on', 'cooker-fan', circuits.plainFan, []], ['a cooker fan half built', 'cooker-fan', [...less(circuits.cookerFan, 'sensor', 'wire-6', 'capacitor'), own(10_000, 'r0c1', 'r0c2')], []],
];
const nameOf = (b: Element) => b.getAttribute('aria-label') ?? b.textContent!.trim();
/** Lays this mat out in a window that can change its size. */
function lay(id: string, placed: Placed[]) {
  const room = [hallwayRoom, kitchenRoom].find(r => r.things.some(t => t.id === id))!, things = room.things.map(t => (t.id === id ? { ...t, gadget: { ...t.gadget, start: placed } } : t)), frames: (() => void)[] = [], view = createMatView(true, RAILS);
  Object.assign(window, { innerWidth: 360, innerHeight: 740 }); view.point({ x: 0, y: 118, width: 360, height: 300 });
  const mat = { show(g: Parameters<MatView['show']>[0]) { view.show(g); view.tick(1 / 30); view.scene.updateMatrixWorld(); }, live() {}, zoom() {}, box: () => ({ x: 0, y: 0, width: 360, height: 300 }), where: view.where, pick: () => null, wireAt: () => null };
  const stage = { mat, room: { show() {}, where: () => ({ x: 0, y: 0 }), pick: () => null }, moving: false, go() {}, frame() {}, onFrame: (fn: () => void) => { frames.push(fn); }, async enter() {} } as unknown as HouseStage, store = { getItem: () => null, setItem() {} } as unknown as Storage;
  document.body.innerHTML = page.slice(page.indexOf('<body>') + 6, page.indexOf('</body>')).replace(/<script.*<\/script>/, ''); const app = createApp(stage, { on: true, play() {} }, openStore(store), Date.now, { ...room, things } as Room, async () => room);
  const hit = (find: (b: HTMLElement) => boolean) => { const b = [...document.querySelectorAll<HTMLElement>('button')].find(b => !b.closest('[hidden]') && find(b)); if (!b) throw new Error('no such button'); b.click(); }, thing = HOUSE.flatMap(p => p.things).find(t => t.id === id)!.name;
  hit(b => !!b.closest('#things') && nameOf(b).toLowerCase().startsWith(thing)); hit(b => !!b.closest('#choices')); for (let i = 0; i < 6; i++) app.tick(0.05);
  return {
    size(w: number, free: number) { Object.assign(window, { innerWidth: w, innerHeight: free + 440 }); view.point({ x: 0, y: 118, width: w, height: free }); view.scene.updateMatrixWorld(); for (const f of frames) f(); },
    leads(...on: string[]) { on.forEach((post, i) => { if (i === 2) hit(b => b.dataset.id === 'blue'); hit(b => b.classList.contains('post') && nameOf(b).startsWith(post)); }); },
    /** Lays the labels out afresh, as after any tap, and not only for a new size. */
    again() { hit(b => b.id === (id === 'porch-light' ? 'again' : 'stuck')); },
    /** Every label whose middle is on another part's label, by name, or on the 4 pixels above and below one and the 2 beside it that can be touched as well. */
    lost(): string[] { const all = [...document.querySelectorAll<HTMLElement>('#tags .part:not(.wire):not(.eight-legs)')].map(part => ({ part, main: part.querySelector('.pill')!, box: boxOf(part.querySelector('.pill')!) })); return all.flatMap(a => all.flatMap(b => (a !== b && Math.abs(a.box.x - b.box.x) < b.box.w / 2 + 2 && Math.abs(a.box.y - b.box.y) < b.box.h / 2 + 4 ? [`"${said(a.main)}" is under "${said(b.main)}"`] : []))); },
  };
}
const SIZES = [360, 412].flatMap(w => Array.from({ length: 52 }, (_, i): [number, number] => [w, 120 + 6 * i])); // the heights that are left for the mat in windows from 600 to 930 high, whatever the card needs
test.each(MATS)('on %s, a finger on the middle of a label finds that part', (_, id, placed, leads) => {
  const mat = lay(id, placed), wrong = new Map<string, string[]>(), look = (how: string, [w, free]: [number, number]) => { for (const l of mat.lost()) wrong.set(`${how}: ${l}`, [...(wrong.get(`${how}: ${l}`) ?? []), `${w}x${free}`]); };
  for (const on of [[], ...leads]) { mat.leads(...on); for (const size of SIZES) { mat.size(...size); look(on.join(', ') || 'no leads', size); mat.again(); look(`${on.join(', ') || 'no leads'}, after a tap`, size); } }
  expect([...wrong].map(([what, sizes]) => `${what} at ${sizes.length}: ${sizes.slice(0, 5).join(' ')}`)).toEqual([]);
}, 120_000);
