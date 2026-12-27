import { expect, test } from 'vitest';
import { canTake, chartOf, fitsTurn, playTurn, resumeTurn, startTurn, turnStep, type Turn, type TurnAction } from '../clock/turn';
import { say } from '../game/story';
import { adder } from './adder';
import { CHIPS, isClock } from './city';
import { coats } from './coats';
import { station } from './station';
import { tower } from './tower';
import { turnstile } from './turnstile';

const JOBS = CHIPS.filter(isClock), go = (g: Turn, ...actions: TurnAction[]) => actions.reduce(playTurn, g), id = (g: Turn) => turnStep(g).id;
const choose = (g: Turn, label: string) => { const index = turnStep(g).choices?.findIndex(c => c.label === label) ?? -1; if (index < 0) throw new Error(`no "${label}" on ${id(g)}`); return playTurn(g, { type: 'choose', index }); };
const at = (n: number): TurnAction => ({ type: 'pick', at: n }), send: TurnAction = { type: 'send' }, add: TurnAction = { type: 'add' }, quicker: TurnAction = { type: 'beat', by: -1 };

test('every job starts broken in the way its story says', () => {
  expect(JOBS.map(c => [c.id, startTurn(c).word])).toEqual([['coats', 'forgets'], ['turnstile', 'stream'], ['tower', 'wrong'], ['station', 'slips'], ['adder', 'slow']]);
  for (const c of JOBS) { expect(fitsTurn(c, c.drawing)).toBe(true); expect(c.steps.some(s => s.id === 'works')).toBe(true); }
});
test('the cloakroom, from the first card to the last', () => {
  let g = go(startTurn(coats), send); g = choose(choose(g, 'A bigger wire'), 'Something to top it up'); expect(go(g, at(1)).word).toBe('works'); g = go(g, at(2)); expect(g).toMatchObject({ word: 'works', event: 'lit' });
  g = choose(choose(g, 'What if the loop is stronger?'), 'It remembers even longer'); g = go(g, at(3)); expect(g.rows.map(r => r.is)).toEqual(['0', '0', '0']); expect(id(g)).toBe('answer'); expect(id(choose(g, 'Finish'))).toBe('end');
});
test('the turnstile, from the first card to the last', () => {
  let g = go(startTurn(turnstile), send); expect(g.rows[0]!.is).toBe('3'); g = choose(choose(g, 'A slower clock'), 'Doors that take turns'); g = go(g, at(1), { type: 'flip' }); expect(g).toMatchObject({ word: 'works', drawing: 'h l h p12' });
  g = choose(choose(g, 'Would a slower clock have done it?'), 'Only one'); g = choose(g, 'Draw it for me'); expect(g.rows[0]!.is).toBe('6'); expect(id(g)).toBe('answer');
});
test('the tower clock, from the first card to the last', () => {
  let g = go(startTurn(tower), send); g = choose(choose(g, 'A slower beat'), 'Doing half of it, then the rest'); g = go(g, at(2), add); expect(g).toMatchObject({ word: 'works', drawing: 'f g2 g4 f g4 g2 f p8' }); expect(say(turnStep(g).body, g)).toContain('takes 2 beats');
  g = choose(choose(g, 'What if I cut it even smaller?'), 'Yes, but only just'); g = choose(g, 'Draw it for me'); expect(g.word).toBe('wrong'); expect(id(g)).toBe('answer');
});
test('slowing the tower clock makes it right, but too slow for noon', () => {
  let g = startTurn(tower); for (let i = 0; i < 3; i++) g = go(g, { type: 'beat', by: 1 }); expect(g).toMatchObject({ beat: 14, word: 'slow' });
});
test('the station clock, from the first card to the last', () => {
  let g = go(startTurn(station), send); g = choose(choose(g, 'The right moment to look'), 'Time to come down'); g = go(g, add); expect(g.word).toBe('works'); expect(g.rows[0]!.is).toBe('800 years');
  g = choose(choose(g, 'Would a third one settle it for good?'), 'No, never again'); g = go(g, add); expect(g.rows[0]!.is).toBe('a billion years'); expect(id(g)).toBe('answer');
  for (let i = 0; i < 9; i++) g = go(g, add); expect(g.pieces).toHaveLength(5); expect(g.rows[0]!.is).toBe('over a million million years');
});
test('the adding machine can be made as its hint says', () => {
  let g = startTurn(adder); expect(id(g)).toBe('blank'); expect(go(g, quicker).word).toBe('wrong'); g = go(g, at(2), add); g = go(g, at(5), add); expect(g.drawing).toBe('f g3 g5 f g2 g6 f g4 g4 f p26'); expect(g.word).toBe('slow');
  for (let i = 0; i < 5; i++) g = go(g, quicker); expect(g).toMatchObject({ beat: 10, word: 'works' }); expect(say(turnStep(g).body, g)).toContain('as short a wait'); expect(go(g, quicker).word).toBe('wrong');
  expect(chartOf(g).tracks.at(-1)!.spans.every(s => s.look === 'muddle' || /^\d+$/.test(s.says))).toBe(true);
});
test('the ends of a line stay, and so does the work', () => {
  const g = startTurn(tower); expect(canTake(g)).toBe(false); expect(go(g, { type: 'remove' }).drawing).toBe(g.drawing); expect(go(g, at(2), { type: 'remove' }).drawing).toBe(g.drawing); expect(go(g, at(5), add).drawing).toBe(g.drawing); expect(go(startTurn(station), { type: 'remove' }).drawing).toBe('f');
  const cut = go(g, at(2), add); expect(go(cut, { type: 'remove' }).drawing).toBe(g.drawing); expect(go(cut, { type: 'undo' }).drawing).toBe(g.drawing);
});
test('a job is picked up where it was left, unless what was kept makes no sense', () => {
  const g = go(startTurn(tower), send); expect(id(resumeTurn(tower, { drawing: g.drawing, did: [...g.did], step: g.stepId }))).toBe('blame');
  for (const bad of ['', 'f', 'f g2 g4 g4 g2 f', 'f g2 g4 g4 g2 f p7', 'g2 f g4 g4 g2 f p8', 'f g2 g4 g2 g4 f p8', 'f g2 g4 g4 g2 p8', 'none']) expect(fitsTurn(tower, bad)).toBe(false);
  expect(fitsTurn(coats, 'huge')).toBe(false); expect(fitsTurn(turnstile, 'h l p12')).toBe(false); expect(fitsTurn(station, 'f f f f f f')).toBe(false);
});
test('nothing that can be done at random breaks it', () => {
  let seed = 3; const random = (n: number) => { seed = (seed * 16807) % 2147483647; return seed % n; };
  for (const c of JOBS) { let g = startTurn(c); for (let i = 0; i < 250; i++) { const acts: TurnAction[] = [at(random(12)), { type: 'flip' }, add, { type: 'remove' }, { type: 'beat', by: random(2) ? 1 : -1 }, send, { type: 'undo' }, { type: 'stuck' }]; g = go(g, acts[random(acts.length)]!); expect(fitsTurn(c, g.drawing)).toBe(true); expect(say(turnStep(g).body, g)).not.toBe(''); expect(chartOf(g).tracks.length).toBeGreaterThan(1); } }
});
