import { expect, test } from 'vitest';
import { post } from '../mat/board';
import { found, handMixer, stairLight } from '../mat/circuits';
import { finish, imagine } from './trial';

const board = { placed: stairLight, fuse: 'ok' as const };
test('an imagined mat goes its own way, and leaves the board it came from alone', () => {
  const was = JSON.stringify(board), m = imagine(board); m.go(0.5); m.hold('button', true); m.go(0.1); expect(m.amps('bulb')).toBeGreaterThan(0.09); expect(JSON.stringify(board)).toBe(was);
});
test('however it is sliced, it ends in the same place at the same time', () => {
  const mixer = { placed: handMixer, fuse: 'ok' as const }, whole = imagine(mixer), sliced = imagine(mixer);
  whole.go(0.1); const slices = sliced.wait(0.1); let n = 0; while (!slices.next().done) n++; expect(n).toBeGreaterThan(0); expect(sliced.seconds).toBeCloseTo(0.1, 9); expect(sliced.speed('motor')).toBe(whole.speed('motor'));
});
test('what gives out on it stays broken for whatever is done next', () => {
  const m = imagine({ placed: found.deskFan, fuse: 'ok' }); m.press('switch'); m.go(1); m.press('switch'); m.go(0.1); expect(m.board.placed.find(p => p.part.id === 'transistor')!.part.fault).toBe('bridged');
  m.swap('diode', { id: 'diode', name: 'Diode', kind: 'diode' }); m.go(1); expect(m.amps('motor')).toBeGreaterThan(0.13);
});
test('switching its battery off and on empties it, and lines are still watched', () => {
  const m = imagine(board); m.watch([{ id: 'three', post: post(1, 2), volts: 3, from: '-' }]); m.go(0.2); m.hold('button', true); m.go(0.1); m.hold('button', false); expect(m.go(9).map(h => h.id)).toContain('three'); m.battery(false); m.go(1); expect(m.volts(post(1, 2))).toBeCloseTo(0, 6);
  m.battery(true); m.go(0.2); m.hold('button', true); m.go(0.1); m.hold('button', false); expect(m.go(9).some(h => h.id === 'three' && h.what === 'rose')).toBe(true);
});
test('finish gives back what a trial returned', () => expect(finish((function* () { yield; yield; return 7; })())).toBe(7));
