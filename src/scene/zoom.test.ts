import { expect, test } from 'vitest';
import { MOST, pinched, shift, WHOLE, type Zoom } from './zoom';

const mat = { x: 10, y: 200, width: 340, height: 190 }, middle = { x: 180, y: 295 };
type Point = { x: number; y: number };
/** Where a spot on the fitted mat has gone, in window pixels, and which spot is now under a place in the window. */
const goes = (z: Zoom, p: Point) => ({ x: z.by * p.x + shift(z, mat).x, y: z.by * p.y + shift(z, mat).y });
const under = (z: Zoom, p: Point) => ({ x: (p.x - shift(z, mat).x) / z.by, y: (p.y - shift(z, mat).y) / z.by });
const near = (a: Point, b: Point) => { expect(a.x).toBeCloseTo(b.x, 6); expect(a.y).toBeCloseTo(b.y, 6); };

test('the full view leaves everything where it was, and there is no going smaller', () => {
  near(goes(WHOLE, { x: 37, y: 215 }), { x: 37, y: 215 });
  expect(pinched(WHOLE, mat, { x: 60, y: 220 }, { x: 90, y: 300 }, 0.3)).toEqual(WHOLE);
  expect(pinched(WHOLE, mat, middle, { x: 300, y: 500 }, 1)).toEqual(WHOLE); // one finger can't push the whole mat about
});

test('it stops at three times', () => {
  expect(MOST).toBe(3); expect(pinched(WHOLE, mat, middle, middle, 50).by).toBe(3);
  expect(pinched(pinched(WHOLE, mat, middle, middle, 50), mat, middle, middle, 1 / 50)).toEqual(WHOLE);
});

test('the spot between the fingers stays between them, zooming in and out', () => {
  for (const at of [middle, { x: 60, y: 220 }, { x: 340, y: 380 }, { x: 11, y: 201 }]) {
    let z = WHOLE;
    for (const times of [1.3, 1.4, 1.2, 0.8, 0.9]) { const spot = under(z, at); z = pinched(z, mat, at, at, times); near(goes(z, spot), at); }
  }
});

test('fingers that move while they pinch take the spot with them', () => {
  const from = pinched(WHOLE, mat, middle, middle, 2), at = { x: 150, y: 280 }, to = { x: 170, y: 300 }, spot = under(from, at);
  near(goes(pinched(from, mat, at, to, 1.2), spot), to); near(goes(pinched(from, mat, at, to, 1), spot), to);
});

test('however far it is dragged, the mat still covers the place it sat in', () => {
  for (const by of [1.2, 2, 3]) for (const [dx, dy] of [[9000, 0], [-9000, 0], [0, 9000], [-9000, -9000], [700, -300]] as const) {
    const z = pinched(pinched(WHOLE, mat, middle, middle, by), mat, middle, { x: middle.x + dx, y: middle.y + dy }, 1);
    const first = goes(z, mat), last = goes(z, { x: mat.x + mat.width, y: mat.y + mat.height });
    expect(first.x).toBeLessThanOrEqual(mat.x + 1e-6); expect(first.y).toBeLessThanOrEqual(mat.y + 1e-6);
    expect(last.x).toBeGreaterThanOrEqual(mat.x + mat.width - 1e-6); expect(last.y).toBeGreaterThanOrEqual(mat.y + mat.height - 1e-6);
  }
});

test('when a new card makes the mat smaller, the same part of it stays in the middle', () => {
  const z = pinched(WHOLE, mat, { x: 95, y: 247.5 }, { x: 95, y: 247.5 }, 2), small = { x: 40, y: 80, width: 170, height: 95 }; // a quarter of the way in, each way
  const seen = (box: typeof mat) => ({ x: ((box.x + box.width / 2 - shift(z, box).x) / z.by - box.x) / box.width, y: ((box.y + box.height / 2 - shift(z, box).y) / z.by - box.y) / box.height });
  near(seen(small), seen(mat));
});
