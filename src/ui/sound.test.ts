import { afterEach, expect, test, vi } from 'vitest';
import type { GameEvent } from '../game/game';
import { createSound } from './sound';

const EVENTS: GameEvent[] = ['press', 'place', 'lift', 'probe', 'fuse', 'blown', 'lit', 'wrong'];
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

test('every event makes a sound, and a blown bulb is a short pop', () => {
  const ends: number[] = [];
  const step = { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: () => step };
  vi.stubGlobal('AudioContext', class {
    currentTime = 0;
    createGain = () => step;
    createOscillator = () => ({ frequency: {}, connect: () => step, start() {}, stop: (at: number) => ends.push(at) });
  });
  const sound = createSound();
  for (const e of EVENTS) { ends.length = 0; sound.play(e); expect(ends.length, e).toBeGreaterThan(0); }
  ends.length = 0; sound.play('blown'); expect(Math.max(...ends)).toBeLessThan(0.2);
});
