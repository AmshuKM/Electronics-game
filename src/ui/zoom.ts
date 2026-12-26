// Zooming the mat and moving it about, with fingers, the mouse, or ctrl and the wheel. A finger that moves is never also a tap.
import type { Rect } from '../scene/camera';
import { pinched, WHOLE, type Zoom } from '../scene/zoom';

const SLOP = 10; // pixels a finger can wander and still be tapping
const middle = ({ x, y, width, height }: Rect) => ({ x: x + width / 2, y: y + height / 2 });
const mean = (all: number[]) => all.reduce((sum, n) => sum + n, 0) / all.length;

/** box is where the mat sits in the full view, or null when there's no mat to zoom. free is the part of the window it can be seen in. */
export function createZoom({ box, free, show }: { box(): Rect | null; free(): Rect; show(zoom: Zoom): void }) {
  const fingers = new Map<number, { x: number; y: number }>();
  let zoom = WHOLE, moved = false, wide = innerWidth, from = { zoom, at: { x: 0, y: 0 }, apart: 0 };

  const set = (to: Zoom) => { zoom = to; show(zoom); };
  const reset = () => { fingers.clear(); set(WHOLE); };
  /** Where the fingers are on average, and how far apart. */
  const held = () => {
    const all = [...fingers.values()], at = { x: mean(all.map(p => p.x)), y: mean(all.map(p => p.y)) };
    return { at, apart: mean(all.map(p => Math.hypot(p.x - at.x, p.y - at.y))) };
  };
  /** Whatever the fingers do next is measured from here. */
  const grip = () => { if (fingers.size) from = { zoom, ...held() }; };
  const letGo = (e: PointerEvent) => { if (fingers.delete(e.pointerId)) grip(); };
  const onMat = (e: Event) => !!box() && e.target instanceof Element && !!e.target.closest('#mat, #tags, #back-of-mat');

  addEventListener('pointerdown', e => {
    if (!fingers.size) moved = false;
    if (e.button || !onMat(e) || (e.target as Element).closest('.button')) return; // a finger holding a button down isn't moving the mat, so another can still tap
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved ||= fingers.size > 1;
    grip();
  }, true);
  addEventListener('pointermove', e => {
    const around = box();
    if (!around || !fingers.has(e.pointerId)) return;
    if (!e.buttons) return letGo(e); // let go outside the window
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const { at, apart } = held();
    if (!moved) {
      if (Math.hypot(at.x - from.at.x, at.y - from.at.y) < SLOP) return;
      moved = true;
      return grip(); // from here, so the mat doesn't jump
    }
    set(pinched(from.zoom, around, from.at, at, from.apart ? apart / from.apart : 1));
  }, true);
  addEventListener('pointerup', letGo, true);
  addEventListener('pointercancel', letGo, true);
  addEventListener('click', e => { if (moved && e.detail) { e.stopPropagation(); e.preventDefault(); } }, true); // detail is 0 when it came from the keyboard

  addEventListener('wheel', e => { // a trackpad's pinch arrives as ctrl and the wheel too
    const around = box(), at = { x: e.clientX, y: e.clientY };
    if (!e.ctrlKey || !around || !onMat(e)) return;
    e.preventDefault();
    set(pinched(zoom, around, at, at, Math.exp(-Math.max(-25, Math.min(25, e.deltaY)) / 100)));
  }, { passive: false });
  addEventListener('resize', () => { if (innerWidth !== wide) { wide = innerWidth; reset(); } }); // turned round. A phone's bars sliding away only change the height
  addEventListener('focusin', e => { // someone on a keyboard has reached a label that's out of view
    const around = box(), label = e.target as Element, seen = free();
    if (!around || zoom.by === 1 || !label.closest('#tags') || !label.matches(':focus-visible')) return;
    const at = middle(label.getBoundingClientRect());
    if (at.x < seen.x || at.x > seen.x + seen.width || at.y < seen.y || at.y > seen.y + seen.height) set(pinched(zoom, around, at, middle(around), 1));
  });

  return {
    reset,
    /** Zooms in or out about the middle, for the buttons. */
    step(times: number) { const around = box(); if (around) set(pinched(zoom, around, middle(around), middle(around), times)); },
  };
}
