// @vitest-environment happy-dom
// Labels on the hallway's mats, at the sizes a phone gives them. The pretend browser can't lay anything out, so it's told how big each label is.
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import page from '../../index.html?raw';
import { HOUSE } from '../gadgets/house';
import { porchLight } from '../gadgets/porch';
import { isRail, rowCol, type Placed } from '../mat/board';
import * as circuits from '../mat/circuits';
import { hallwayRoom } from '../rooms/hallway';
import type { Room } from '../rooms/rooms';
import { openStore } from '../save/store';
import type { HouseStage } from '../scene/stage';
import type { Spot } from '../scene/matView';
import { createApp } from './app';

let spread: [number, number] = [48, 43];
const place = (spot: Spot) => { if (!('post' in spot)) return { x: 100, y: 40 }; const [r, c] = rowCol(spot.post), [w, t] = spread, left = (360 - 4 * w) / 2; return { x: left + w * (Number.isNaN(c) ? 2.5 : c), y: 200 + t * r }; };
const shift = (e: Element) => (/translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec((e as HTMLElement).style.transform) ?? [0, 0, 0]).slice(1, 3).map(Number) as [number, number];
const tight = (e: Element) => !!e.closest('.tight'), said = (e: Element): string => (e.classList?.contains('long') || (e.classList?.contains('ohm') && e.closest('.bare')) ? '' : e.children.length ? [...e.childNodes].map(n => (n.nodeType === 3 ? n.textContent : said(n as Element))).join('') : e.textContent!);
const wideOf = (e: Element): number => (e.classList.contains('move') ? 24 : said(e).length * (tight(e) ? 5.6 : 6) + (tight(e) ? 11 : 14));
const stage = { mat: { show() {}, live() {}, zoom() {}, box: () => ({ x: 0, y: 0, width: 360, height: 300 }), where: place, pick: () => null }, room: { show() {}, where: () => ({ x: 0, y: 0 }), pick: () => null }, moving: false, go() {}, frame() {}, onFrame() {}, async enter() {} } as unknown as HouseStage;
const was = { w: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth')!, h: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight')!, r: HTMLElement.prototype.getBoundingClientRect };
beforeAll(() => {
  vi.stubGlobal('innerWidth', 360);
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get(this: HTMLElement) { return this.classList.contains('part') ? [...this.children].filter(c => !(c as HTMLElement).hidden && !c.classList.contains('tools')).reduce((sum, c) => sum + wideOf(c) + 4, -4) : wideOf(this); } });
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get(this: HTMLElement) { return tight(this) ? 17 : 24; } });
  HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
    const post = this.closest('.post'), [x, y] = shift(post ?? this.closest('.part') ?? this), w = wideOf(this), h = tight(this) ? 17 : 24, side = (n: string) => post?.classList.contains(n), mid = !post || this === post ? [x, y] : side('below') ? [x, y + 8 + h / 2] : side('left') ? [x - 9 - w / 2, y] : side('right') ? [x + 9 + w / 2, y] : [x, y - 9 - h / 2];
    return { x: mid[0]! - w / 2, y: mid[1]! - h / 2, width: w, height: h, left: mid[0]! - w / 2, top: mid[1]! - h / 2, right: mid[0]! + w / 2, bottom: mid[1]! + h / 2 } as DOMRect;
  };
});
afterAll(() => { vi.unstubAllGlobals(); Object.defineProperty(HTMLElement.prototype, 'offsetWidth', was.w); Object.defineProperty(HTMLElement.prototype, 'offsetHeight', was.h); HTMLElement.prototype.getBoundingClientRect = was.r; });

const { found } = circuits, MATS: [string, Placed[]][] = [['night-light', found.nightLight], ['night-light', circuits.nightLight], ['doorbell', found.doorbell], ['stair-light', found.stairLight], ['door-alarm', []], ['porch-light', circuits.porchLight]];
interface Label { name: string; x: number; y: number; w: number; h: number }
function lay(id: string, placed: Placed[]) {
  const things = hallwayRoom.things.map(t => (t.id === id && placed.length ? { ...t, gadget: { ...t.gadget, start: placed } } : t)), store = { getItem: () => null, setItem() {} } as unknown as Storage;
  document.body.innerHTML = page.slice(page.indexOf('<body>') + 6, page.indexOf('</body>')).replace(/<script.*<\/script>/, ''); const app = createApp(stage, { on: true, play() {} }, openStore(store), Date.now, { ...hallwayRoom, things } as Room, async () => hallwayRoom);
  const named = HOUSE[1]!.things.find(t => t.id === id)!.name, b = [...document.querySelectorAll('#things button')].find(b => b.textContent!.toLowerCase() === named) as HTMLElement; b.click(); (document.querySelector('#choices button') as HTMLElement).click(); app.tick(0.05);
  const box = (e: Element, name: string): Label => { const r = e.getBoundingClientRect(); return { name, x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; };
  const parts = [...document.querySelectorAll<HTMLElement>('#tags .part:not(.wire):not(.eight-legs)')].map(e => { const [x, y] = shift(e); return { name: said(e.querySelector('.pill')!), x, y, w: e.offsetWidth, h: e.offsetHeight }; }), letters = [...document.querySelectorAll('#tags .post .pill')].filter(e => !(e as HTMLElement).hidden && e.textContent).map(e => box(e, `post ${e.textContent}`)), posts = [...document.querySelectorAll('#tags .post:not(.rail)')].map(e => { const [x, y] = shift(e); return { name: e.getAttribute('aria-label')!, x, y, w: 8, h: 8 }; });
  return { parts, letters, posts };
}
const over = (a: Label, b: Label) => (a.w + b.w) / 2 - Math.abs(a.x - b.x) > 1.5 && (a.h + b.h) / 2 - Math.abs(a.y - b.y) > 1.5;
for (const [how, size] of [['held upright', [48, 43]], ['held upright, with a tall card', [45, 39]], ['held sideways', [34, 30]]] as const) test(`${how}, no label lies over another, over a post, or over the edge`, () => {
  spread = [...size]; const wrong: string[] = [];
  for (const [id, placed] of MATS) { const { parts, letters, posts } = lay(id, placed), all = [...parts, ...letters]; expect(parts.length, id).toBeGreaterThan(4); all.forEach((a, i) => { for (const b of all.slice(i + 1)) if (over(a, b)) wrong.push(`${id}: ${a.name} over ${b.name}`); }); for (const a of parts) { for (const b of posts) if (over(a, b)) wrong.push(`${id}: ${a.name} covers ${b.name}`); if (a.x - a.w / 2 < 0 || a.x + a.w / 2 > 360) wrong.push(`${id}: ${a.name} is off the edge`); } }
  expect(wrong).toEqual([]);
});
test('a resistor keeps its ohm sign wherever there is room for it', () => { spread = [48, 43]; const names = MATS.flatMap(([id, placed]) => lay(id, placed).parts.map(p => p.name)).filter(n => /^[\d,]+( \u03a9)?$/.test(n)); expect(names.length).toBeGreaterThan(15); expect(names.filter(n => / \u03a9$/.test(n)).length / names.length).toBeGreaterThan(0.7); expect(porchLight.id).toBe('porch-light'); });
