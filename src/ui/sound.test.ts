import { afterEach, expect, test, vi } from 'vitest';
import type { GameEvent } from '../game/game';
import { createSound } from './sound';

const EVENTS: GameEvent[] = ['press', 'place', 'lift', 'probe', 'fuse', 'lit', 'wrong'];
afterEach(() => vi.unstubAllGlobals());

test('stays silent, without errors, where there is no audio or it is refused', () => {
  for (const e of EVENTS) expect(() => createSound().play(e)).not.toThrow();
  vi.stubGlobal('AudioContext', class { constructor() { throw new Error('refused'); } });
  for (const e of EVENTS) expect(() => createSound().play(e)).not.toThrow();
});

test('turned off, it never opens audio at all', () => {
  let opened = 0;
  vi.stubGlobal('AudioContext', class { constructor() { opened++; } });
  const sound = createSound();
  sound.on = false;
  sound.play('lit');
  expect(opened).toBe(0);
});
