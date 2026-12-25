// @vitest-environment happy-dom
import { beforeEach, expect, test, vi } from 'vitest';
import page from '../../index.html?raw';
import { BREADBOARD } from '../gadgets/build';
import { rails } from '../gadgets/mats';
import { createGuide } from './guide';

const $ = (id: string) => document.getElementById(id)!;
const button = (name: string) => [...$('guide').querySelectorAll('button')].find(b => b.textContent === name)!;
let closed: ReturnType<typeof vi.fn<() => void>>, guide: ReturnType<typeof createGuide>;
beforeEach(() => {
  document.body.innerHTML = page.slice(page.indexOf('<body>') + 6, page.indexOf('</body>')).replace(/<script.*<\/script>/, '');
  closed = vi.fn<() => void>(); guide = createGuide(closed);
});

test('it opens over everything, with focus on its heading and nothing behind it in reach', () => {
  expect($('guide').hidden).toBe(true); guide.open(rails(1000, [100, 100, 100]));
  expect($('guide').hidden).toBe(false); expect(document.activeElement).toBe($('guide').querySelector('h2')); expect(document.body.classList.contains('guiding')).toBe(true);
  for (const el of [document.querySelector('main')!, $('top'), $('mat')]) expect(el.inert, el.id).toBe(true);
  expect($('guide').textContent).toContain('3 white LEDs, each with a 100 ohm resistor'); expect($('guide').textContent).not.toMatch(/undefined|NaN|\*\*/);
});
test('the box about what differs is only there when something does', () => {
  guide.open(rails(1000, [100, 100, 100])); expect($('guide').querySelector('.differs')).toBeNull(); guide.close();
  guide.open(rails(2000, [47, 47, 47])); expect($('guide').querySelector('.differs')!.textContent).toContain('Your mat has 47 ohms, and this page has 68');
});
test('every leg and wire in the picture ends on the hole its step names, and every hole is described in words', () => {
  guide.open(rails(1000, [68, 68])); const holes = Object.values(BREADBOARD).flat();
  const at = (hole: string) => { const [x, y] = ['cx', 'cy'].map(k => $('guide').querySelector(`[data-hole="${hole}"]`)!.getAttribute(k)); return `${x},${y}`; };
  const ends = [...$('guide').querySelectorAll('[data-ends]')].flatMap(e => e.getAttribute('data-ends')!.split(' ')); expect([...ends].sort()).toEqual([...holes].sort());
  for (const e of $('guide').querySelectorAll('[data-ends]')) for (const hole of e.getAttribute('data-ends')!.split(' ')) expect(e.innerHTML + e.outerHTML, `${hole} isn't where it's drawn`).toContain(at(hole));
  const said = $('guide').querySelector('.breadboard desc')!.textContent!; for (const hole of holes.filter(h => /^[a-j]/.test(h))) expect(said).toContain(hole);
  expect($('guide').querySelectorAll('.breadboard .step')).toHaveLength(6);
});
test('no two things on the page share an id, even after the mat has been turned over', () => {
  $('back-of-mat').innerHTML = '<svg><title id="schematic-title"></title><desc id="schematic-words"></desc></svg>'; guide.open(rails(1000, [68, 68]));
  const ids = [...document.querySelectorAll('[id]')].map(e => e.id); expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
});
test('"Print this page" prints, and says what to do instead when the browser cannot', () => {
  guide.open(rails(1000, [68, 68])); const print = vi.fn(); vi.stubGlobal('print', print); button('Print this page').click(); expect(print).toHaveBeenCalledOnce(); expect($('guide').textContent).toContain('Save as PDF');
  for (const cannot of [undefined, () => { throw new Error('blocked'); }]) { vi.stubGlobal('print', cannot); button('Print this page').click(); expect($('guide').querySelector('[role="status"]')!.textContent).toBe("Use your browser's own menu to print this page."); }
  vi.unstubAllGlobals();
});
test('the button, Escape and the browser\'s own Back all close it, once each', () => {
  const shut = [() => button('Back to the mat').click(), () => guide.close(), () => { window.dispatchEvent(new PopStateEvent('popstate')); }];
  shut.forEach((close, i) => {
    guide.open(rails(1000, [68, 68])); close(); window.dispatchEvent(new PopStateEvent('popstate')); // a real browser follows a button with one of these
    expect($('guide').hidden).toBe(true); expect(document.querySelector('main')!.inert).toBe(false); expect(document.body.classList.contains('guiding')).toBe(false); expect(closed).toHaveBeenCalledTimes(i + 1);
  });
});
