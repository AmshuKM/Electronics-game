import { expect, test } from 'vitest';
import { say } from '../game/story';
import { STALLS, WAYS } from '../power/market';
import { fitsPlan, gatesIn, planStep, playPlan, resumePlan, startPlan, type Plan, type PlanAction } from '../power/plan';
import { bell } from './bell';
import { CHIPS, isPower } from './city';
import { crier } from './crier';
import { line } from './line';
import { market } from './market';
import { signal } from './signal';

const JOBS = CHIPS.filter(isPower), go = (g: Plan, ...actions: PlanAction[]) => actions.reduce(playPlan, g);
const pick = (g: Plan, label: string) => { const index = planStep(g).choices?.findIndex(c => c.label === label) ?? -1; if (index < 0) throw new Error(`no "${label}" on ${planStep(g).id}`); return playPlan(g, { type: 'choose', index }); };
const corner = (g: Plan, number: number) => { const at = g.places.findIndex(p => p.kind === 'corner' && p.number === number); if (at < 0) throw new Error(`no corner ${number}`); return playPlan(g, { type: 'pick', at }); };
const send: PlanAction = { type: 'send' }, add: PlanAction = { type: 'add' }, bigger: PlanAction = { type: 'size', by: 1 }, lower: PlanAction = { type: 'volts', by: -1 }, id = (g: Plan) => planStep(g).id;

test('every job starts broken in the way its story says', () => {
  expect(JOBS.map(c => [c.id, startPlan(c).word])).toEqual([['bell', 'late'], ['crier', 'late'], ['line', 'late'], ['market', 'flat'], ['signal', 'late']]);
  for (const c of JOBS) { expect(fitsPlan(c, c.drawing)).toBe(true); expect(c.steps.some(s => s.id === 'works')).toBe(true); }
});
test('the tram bell, from the first card to the last', () => {
  let g = go(startPlan(bell), { type: 'pick', at: 1 }); expect(id(g)).toBe('watch'); g = go(g, send); expect(id(g)).toBe('blame'); g = pick(pick(g, 'A smaller bell'), 'A bigger gate');
  g = go(g, bigger); expect(g.word).toBe('late'); expect(say(planStep(g).title, g)).toBe('Not quite'); g = go(g, bigger); expect(g).toMatchObject({ word: 'works', event: 'lit' }); g = go(g, bigger); expect(g.timing!.ticks).toBe(18); expect(id(g)).toBe('works');
  g = pick(pick(g, 'What if I make it as big as it goes?'), 'Sooner than ever'); for (let i = 0; i < 9; i++) g = go(g, bigger); expect(g.drawing).toBe('g1 g64'); expect(g.timing!.ticks).toBe(67); expect(id(g)).toBe('answer'); expect(id(pick(g, 'Finish'))).toBe('end');
});
test('the town crier, from the first card to the last', () => {
  let g = go(startPlan(crier), send); g = pick(pick(g, 'A gate for each listener'), 'Telling somebody bigger');
  for (let i = 0; i < 3; i++) g = go(g, add, bigger, bigger); expect(g).toMatchObject({ word: 'works', drawing: 'g1 g4 g16 g64' });
  g = pick(pick(g, 'What if the steps are smaller still?'), 'No, it takes longer'); g = pick(g, 'Draw it for me'); expect(g.timing!.ticks).toBe(24); expect(id(g)).toBe('answer');
});
test('the cross-town line, from the first card to the last', () => {
  let g = go(startPlan(line), send); expect(g.places).toHaveLength(16); g = pick(pick(g, 'A bigger gate at the start'), 'A fresh push on the way');
  for (const n of [4, 8]) g = go(corner(g, n), add); expect(g.timing!.ticks).toBeCloseTo(34); g = go(corner(g, 12), add); expect(g.timing!.ticks).toBeCloseTo(32); expect(g.word).toBe('works'); expect(say(planStep(g).body, g)).toContain('3 gates along the way');
  g = pick(pick(g, 'What if there is one on every corner?'), 'As long as with none'); g = pick(g, 'Draw it for me'); expect(gatesIn(g)).toBe(16); expect(g.timing!.ticks).toBe(50); expect(id(g)).toBe('answer');
});
test('taking a gate out of a wire leaves the corner there, to be used again', () => {
  const g = go(corner(startPlan(line), 5), add); expect(g.places[g.at]).toMatchObject({ kind: 'gate', size: 4 }); const out = go(g, { type: 'remove' }); expect(out.drawing).toBe(line.drawing); expect(out.places[out.at]).toMatchObject({ kind: 'corner', number: 5 });
});
test('the night market, from the first card to the last', () => {
  let g = go(startPlan(market), send); g = pick(pick(g, 'The work'), 'The clocks of stalls that are shut');
  const set = (at: number, way: (typeof WAYS)[number]): PlanAction[] => [{ type: 'pick', at }, { type: 'way', way }];
  for (let i = 0; i < 5; i++) g = go(g, ...set(i, 'clock')); expect(g.word).toBe('flat'); for (let i = 0; i < 5; i++) g = go(g, ...set(i, 'off')); expect(g.word).toBe('forgets'); expect(g.say).toContain('ledger');
  g = go(g, ...set(3, 'clock')); expect(g.word).toBe('works'); g = pick(pick(g, 'What if I halve the voltage?'), 'Far less energy, and far slower'); g = go(g, lower, lower, lower); expect(g).toMatchObject({ word: 'slow', drawing: 'off off off clock off v2' }); expect(id(g)).toBe('answer');
});
test('the tram signal can be made as its hint says, and never at full voltage', () => {
  let g = startPlan(signal); expect(id(g)).toBe('blank'); g = go(g, add, bigger, bigger); expect(id(g)).toBe('build'); g = go(corner(g, 4), add); g = go(corner(g, 7), add, bigger); expect(g.word).toBe('hungry'); g = go(g, lower); expect(g.word).toBe('works'); expect(g.drawing).toBe('g1 g4 w w w w g4 w w w g8 w v3');
  const sizes = [1, 2, 4, 8, 16]; // every way of putting up to two gates in, at full voltage
  for (let a = 0; a <= 8; a++) for (const s of sizes) for (let b = a; b <= 8; b++) for (const t of sizes) for (const second of [true, false]) {
    const word = signal.judge(resumePlan(signal, { drawing: `g1${' w'.repeat(a)} g${s}${' w'.repeat(b - a)}${second ? ` g${t}` : ''}${' w'.repeat(8 - b)}`, did: [], step: 'build' })).word; expect(word).not.toBe('works');
  }
});

test('undo goes back a change at a time, and neither picking nor sending is a change', () => {
  let g = go(startPlan(bell), { type: 'pick', at: 1 }, bigger, { type: 'pick', at: 0 }, send); g = go(g, { type: 'undo' }); expect(g.drawing).toBe(bell.drawing); expect(go(g, { type: 'undo' }).say).toContain('nothing to undo');
});
test('the first gate stays as it is, and there is only room for so many', () => {
  const g = startPlan(crier); expect(go(g, bigger).drawing).toBe('g1'); expect(go(g, { type: 'remove' }).drawing).toBe('g1'); expect(go(g, lower).drawing).toBe('g1');
  let full = g; for (let i = 0; i < 30; i++) full = go(full, add); expect(gatesIn(full)).toBe(16); expect(full.say).toContain('room');
});
test('a job is picked up where it was left, unless what was kept makes no sense', () => {
  const g = go(startPlan(line), send), saved = { drawing: g.drawing, did: [...g.did], step: g.stepId }; expect(id(resumePlan(line, saved))).toBe('blame');
  for (const bad of ['g4 w', 'g4', `${line.drawing} v3`, line.drawing.replace('g4', 'g8'), line.drawing.replace('w w', 'w g8 w'), 'on on on on on', 'bb']) expect(fitsPlan(line, bad)).toBe(false);
  expect(fitsPlan(market, 'g1')).toBe(false); expect(fitsPlan(signal, `${signal.drawing} v2`)).toBe(true); expect(resumePlan(line, { ...saved, step: 'gone' }).stepId).toBe('far');
});
test('nothing that can be done at random breaks it', () => {
  let seed = 9; const random = (n: number) => { seed = (seed * 16807) % 2147483647; return seed % n; };
  for (const c of JOBS) {
    let g = startPlan(c);
    for (let i = 0; i < 300; i++) {
      const by = random(2) ? 1 : -1, acts: PlanAction[] = [{ type: 'pick', at: random(20) }, { type: 'size', by }, add, { type: 'remove' }, { type: 'volts', by }, { type: 'way', way: WAYS[random(3)]! }, send, { type: 'undo' }, { type: 'stuck' }];
      g = go(g, acts[random(acts.length)]!); expect(fitsPlan(c, g.drawing)).toBe(true); expect(g.at).toBeLessThan(g.night ? STALLS.length : g.places.length); expect(say(planStep(g).body, g)).not.toBe(''); if (g.timing) expect(g.timing.ticks).toBeGreaterThan(0);
    }
  }
});
