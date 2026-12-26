import { expect, test } from 'vitest';
import { stripes } from './stripes';

test("a resistor's stripes spell out its ohms", () => {
  expect(stripes(68)).toEqual(['blue', 'grey', 'black', 'gold']);
  expect(stripes(10)).toEqual(['brown', 'black', 'black', 'gold']);
  expect(stripes(100)).toEqual(['brown', 'black', 'brown', 'gold']);
  expect(stripes(1000)).toEqual(['brown', 'black', 'red', 'gold']);
});
