import { expect, test } from 'vitest';
import { gaugeSays, needle } from './gauge';

test('the gauge in words', () => {
  expect([5.9, 3, 2.9, 2.6, 2.2, 1.5, 0.75, 0, -3].map(gaugeSays)).toEqual(['full', 'full', 'full', 'nearly full', 'three quarters', 'half', 'a quarter', 'empty', 'empty']);
  expect([5.9, 1.5, -3].map(needle)).toEqual([1, 0.5, 0]);
});
