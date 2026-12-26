import { expect, test } from 'vitest';
import { arrange, type Box } from './arrange';

const at = (x: number, y = 0): Box => ({ x, y, w: 10, h: 10 });

test('each label takes the first of its spots that is clear of the ones before it', () => {
  expect(arrange([[at(0), at(20)], [at(3), at(23), at(40)], [at(100)]])).toEqual([0, 1, 0]);
  expect(arrange([[at(0), at(20)], [at(1), at(21)]])).toEqual([0, 1]);
});
test('with nowhere clear, it takes the spot that covers least', () => { expect(arrange([[at(0)], [at(2), at(8), at(5)]])).toEqual([0, 1]); });
test('it keeps clear of what is there already, and labels that only touch are clear', () => {
  expect(arrange([[at(0), at(30)]], [at(4)])).toEqual([1]); expect(arrange([[at(0)], [at(10), at(50)]])).toEqual([0, 0]);
});
test('given time to think again, two that both wanted the same gap move apart', () => {
  const box = (x: number) => ({ x, y: 0, w: 60, h: 20 }), labels = [[box(130), box(70)], [box(170), box(110)]]; // the first takes the gap between them, and the second can only cover some of it
  expect(arrange(labels)).toEqual([0, 0]); expect(arrange(labels, [], 2)).toEqual([1, 0]);
});
