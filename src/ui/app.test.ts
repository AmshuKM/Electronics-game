// @vitest-environment happy-dom
import { beforeEach, expect, test } from 'vitest';
import page from '../../index.html?raw';
import type { Stage } from '../scene/stage';
import { createApp } from './app';

const stage: Stage = {
  mat: { show() {}, where: () => ({ x: 0, y: 0 }), pick: () => null }, room: { show() {}, where: () => ({ x: 0, y: 0 }), pick: () => null },
  moving: false, go() {}, frame() {}, onFrame() {},
};
const $ = (id: string) => document.getElementById(id)!;
const nameOf = (b: Element) => b.getAttribute('aria-label') ?? b.textContent!.trim();
const hit = (name: string) => {
  const b = [...document.querySelectorAll('button')].find(b => !b.closest('[hidden]') && nameOf(b).startsWith(name));
  if (!b) throw new Error(`no button called ${name}`);
  b.focus();
  b.click();
};
const focused = () => nameOf(document.activeElement!);

beforeEach(() => {
  document.body.innerHTML = page.slice(page.indexOf('<body>') + 6, page.indexOf('</body>')).replace(/<script.*<\/script>/, '');
  createApp(stage, { on: false, play() {} });
});

test('"Stuck?" leaves the part in hand', () => {
  hit('New wire'); hit('Post B'); hit('Stuck?');
  expect($('holding').hidden).toBe(false);
  expect(document.querySelector('.post.first')).not.toBeNull();
  expect($('message').textContent).toBe('The switch is the red rocker at the top.');
});

test('a new card is announced, including when the lamp lights', () => {
  hit('Switch: off');
  expect($('announce').textContent).toContain('where does the push stop?');
  for (const name of ['Post A', 'Post B', 'Post C', 'Post D', 'Wire from B to C', 'Switch: on', 'New wire', 'Snapped wire', 'Switch: off']) hit(name);
  expect($('announce').textContent).toContain('Let there be lamp');
});

test('focus follows the part when its button goes', () => {
  hit('New wire'); hit('Wire, from Post B');
  expect(focused()).toMatch(/^Wire, from Post B to Post C/);
  hit('Bulb'); hit('Lift off');
  expect(focused()).toBe('Post C');
  hit('Put it back');
  expect(focused()).toBe('Old bulb');
  hit('6 V pack, from'); hit('Turn round');
  expect(focused()).toMatch(/^6 V pack, from/);
});

test('focus returns to the tray after putting a part back', () => {
  hit('New wire'); hit('Put it back');
  expect(focused()).toBe('New wire');
});

test('focus goes to the card once the fuse is mended', () => {
  hit('New wire'); hit('Post, row 2, column 1'); hit('Post, row 3, column 1');
  hit('Wire, from Post, row 2, column 1 to Post, row 3'); hit('Lift off'); hit('Press the fuse');
  expect(document.activeElement).toBe($('title'));
});
