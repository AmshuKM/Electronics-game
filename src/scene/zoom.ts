// How far the mat is zoomed in, and on which part of it. Only arithmetic: the camera and the back of the mat both use it.
import type { Rect } from './camera';

/** x and y say which part of the mat is in the middle, from 0 to 1 across it, so they still hold when the mat is fitted into a different space. */
export interface Zoom { by: number; x: number; y: number }
export const WHOLE: Zoom = { by: 1, x: 0.5, y: 0.5 }, MOST = 3;

const between = (low: number, n: number, high: number) => Math.max(low, Math.min(high, n));

/** Zooms this many times further, and moves the mat so that what was at one place in the window ends up at another. The mat never uncovers the place it sat in. */
export function pinched(from: Zoom, box: Rect, at: { x: number; y: number }, to: { x: number; y: number }, times: number): Zoom {
  const by = between(1, from.by * times, MOST), edge = 0.5 / by;
  const along = (now: number, was: number, is: number, start: number, size: number) => {
    const middle = start + size / 2;
    return between(edge, now + (was - middle) / (from.by * size) - (is - middle) / (by * size), 1 - edge);
  };
  return { by, x: along(from.x, at.x, to.x, box.x, box.width), y: along(from.y, at.y, to.y, box.y, box.height) };
}

/** Something at p when the mat is fitted into this box goes to by * p + shift. */
export const shift = ({ by, x, y }: Zoom, box: Rect) => ({
  x: box.x + box.width / 2 - by * (box.x + x * box.width),
  y: box.y + box.height / 2 - by * (box.y + y * box.height),
});
