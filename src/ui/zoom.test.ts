// @vitest-environment happy-dom
import { beforeEach, expect, test } from 'vitest';
import type { Zoom } from '../scene/zoom';
import { createZoom } from './zoom';

const mat = { x: 0, y: 0, width: 400, height: 300 };
let zoom: Zoom, taps: number, there: typeof mat | null, zooming: ReturnType<typeof createZoom>;
const $ = (id: string) => document.getElementById(id)!;
const finger = (type: string, id: number, x: number, y: number, on = $('label')) =>
  on.dispatchEvent(new PointerEvent(`pointer${type}`, { pointerId: id, clientX: x, clientY: y, buttons: type === 'up' ? 0 : 1, bubbles: true, cancelable: true }));
const click = (on = $('label'), detail = 1) => on.dispatchEvent(new MouseEvent('click', { detail, bubbles: true, cancelable: true }));
const tap = () => { finger('down', 9, 200, 150); finger('up', 9, 200, 150); click(); };

document.body.innerHTML = '<canvas id="mat"></canvas><section id="tags"><button id="label">LED</button></section><div id="card"><button id="answer">The LED is dead</button></div>';
zooming = createZoom({ box: () => there, free: () => mat, show: z => { zoom = z; } });
$('label').addEventListener('click', () => { taps++; }); $('answer').addEventListener('click', () => { taps++; });
beforeEach(() => { there = mat; zooming.reset(); taps = 0; });

test('a tap on a label works at once, even if the finger wobbles', () => {
  tap(); expect(taps).toBe(1);
  finger('down', 1, 200, 150); finger('move', 1, 204, 153); finger('up', 1, 204, 153); click(); expect(taps).toBe(2);
  expect(zoom.by).toBe(1);
});

test('dragging never also counts as a tap, and the next tap does', () => {
  zooming.step(2);
  finger('down', 1, 200, 150); finger('move', 1, 215, 150); finger('move', 1, 260, 170); finger('up', 1, 260, 170); click();
  expect(taps).toBe(0); expect(zoom.x).toBeLessThan(0.5);
  tap(); expect(taps).toBe(1);
});

test('two fingers zoom, starting on a label or on empty mat, and never count as a tap', () => {
  for (const on of [$('label'), $('mat')]) {
    zooming.reset();
    finger('down', 1, 180, 150, on); finger('down', 2, 220, 150, on);
    finger('move', 1, 160, 150, on); finger('move', 2, 240, 150, on); expect(zoom.by).toBeCloseTo(2, 5);
    finger('up', 1, 160, 150, on); finger('up', 2, 240, 150, on); click($('label')); expect(taps).toBe(0);
  }
  tap(); expect(taps).toBe(1);
});

test('lifting one finger of a pinch carries on as a drag, without a jump', () => {
  finger('down', 1, 180, 150); finger('down', 2, 220, 150); finger('move', 1, 140, 150); finger('move', 2, 260, 150);
  const pinchedTo = zoom; finger('up', 2, 260, 150); finger('move', 1, 141, 150);
  expect(zoom.by).toBe(pinchedTo.by); expect(Math.abs(zoom.x - pinchedTo.x)).toBeLessThan(0.01);
  finger('up', 1, 141, 150);
});

test('the full view stays put under one finger', () => {
  finger('down', 1, 200, 150); finger('move', 1, 260, 190); finger('move', 1, 300, 220); expect(zoom).toEqual({ by: 1, x: 0.5, y: 0.5 }); finger('up', 1, 300, 220);
});

test('fingers on the card, or in the room, do nothing to the mat', () => {
  finger('down', 1, 180, 150, $('answer')); finger('down', 2, 220, 150, $('answer')); finger('move', 1, 100, 150, $('answer')); finger('up', 1, 100, 150, $('answer')); finger('up', 2, 220, 150, $('answer'));
  expect(zoom.by).toBe(1); click($('answer')); expect(taps).toBe(1);
  there = null; finger('down', 1, 180, 150); finger('down', 2, 220, 150); finger('move', 1, 100, 150); finger('up', 1, 100, 150); finger('up', 2, 220, 150); expect(zoom.by).toBe(1);
});

test('Enter on a label still presses it after a drag', () => {
  finger('down', 1, 200, 150); finger('move', 1, 260, 150); finger('up', 1, 260, 150); click($('label'), 0);
  expect(taps).toBe(1);
});

test('a mouse button let go outside the window ends the drag', () => {
  zooming.step(2); finger('down', 1, 200, 150); finger('move', 1, 240, 150); const was = zoom;
  $('mat').dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, clientX: 20, clientY: 20, buttons: 0, bubbles: true })); expect(zoom).toEqual(was);
});

test('ctrl and the wheel zoom the mat, and the wheel alone does not', () => {
  // happy-dom leaves out ctrlKey and the position, so they're put on by hand
  const wheel = (ctrlKey: boolean, deltaY: number) => { const e = new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true }); for (const [name, value] of Object.entries({ ctrlKey, clientX: 100, clientY: 100 })) Object.defineProperty(e, name, { value }); $('mat').dispatchEvent(e); return e.defaultPrevented; };
  expect(wheel(false, -100)).toBe(false); expect(zoom.by).toBe(1);
  expect(wheel(true, -100)).toBe(true); expect(zoom.by).toBeGreaterThan(1.1); expect(zoom.by).toBeLessThan(1.5);
  for (let i = 0; i < 30; i++) wheel(true, 100);
  expect(zoom).toEqual({ by: 1, x: 0.5, y: 0.5 });
});

test('turning the phone goes back to the full view, and its bars sliding away does not', () => {
  zooming.step(2); dispatchEvent(new Event('resize')); expect(zoom.by).toBe(2);
  Object.defineProperty(window, 'innerWidth', { value: innerWidth + 300, configurable: true }); dispatchEvent(new Event('resize')); expect(zoom.by).toBe(1);
});
