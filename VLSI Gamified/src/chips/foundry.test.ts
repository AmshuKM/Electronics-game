import { expect, test } from 'vitest';
import { say } from '../game/story';
import { average, fitsJob, playRun, resumeRun, runStep, startRun, type Job, type Run, type RunAction } from '../wafer/job';
import { MOST } from '../wafer/pack';
import { STEPS, type Do } from '../wafer/wafer';
import { bargain } from './bargain';
import { CHIPS, isJob } from './city';
import { first } from './first';
import { inverter, masksIn } from './inverter';
import { roof } from './roof';
import { watch } from './watch';

const JOBS = CHIPS.filter(isJob), go = (g: Run, ...actions: RunAction[]) => actions.reduce(playRun, g);
const at = (g: Run, does: Do) => { const i = g.cards.findIndex(c => c.does === does); if (i < 0) throw new Error(`no ${does}`); return playRun(g, { type: 'show', at: i + 1 }); };
const pick = (g: Run, label: string) => { const index = runStep(g).choices?.findIndex(c => c.label === label) ?? -1; if (index < 0) throw new Error(`no "${label}" on ${runStep(g).id}`); return playRun(g, { type: 'choose', index }); };
const add = (does: Do): RunAction => ({ type: 'add', does }), later: RunAction = { type: 'shift', by: 1 }, longer: RunAction = { type: 'time', by: 1 }, take: RunAction = { type: 'take' };
const id = (g: Run) => runStep(g).id;

test('every job starts broken in the way its story says', () => {
  expect(JOBS.map(c => [c.id, startRun(c).word])).toEqual([['first', 'blank'], ['watch', 'sometimes'], ['roof', 'broken'], ['bargain', 'waste'], ['inverter', 'green']]);
  for (const c of JOBS) { expect(fitsJob(c, c.drawing)).toBe(true); expect(c.steps.some(s => s.id === 'works')).toBe(true); expect(startRun(c).rows).toHaveLength(3); }
});

test('the first wafer, from the first card to the last', () => {
  let g = startRun(first); expect(g.at).toBe(6); expect(g.idle).toEqual([false, false, false, true, false, false]);
  g = at(g, 'develop'); expect(id(g)).toBe('watch'); g = at(g, 'etch'); expect(id(g)).toBe('blame');
  g = pick(pick(g, 'The light missed'), 'The resist was still whole'); expect(id(g)).toBe('mend');
  g = go(g, later); expect(g).toMatchObject({ word: 'works', event: 'lit', drawing: 'glass resist light develop etch strip' }); expect(g.cards[g.at - 1]!.does).toBe('etch');
  g = pick(pick(g, 'What if the light is left on too long?'), 'They come out too wide'); g = go(at(g, 'light'), longer); expect(g.word).toBe('wide'); expect(g.rows[1]!.is).toBe('6'); expect(id(g)).toBe('answer');
  expect(id(pick(g, 'Finish'))).toBe('end');
});
test("the watchmaker's switch, from the first card to the last", () => {
  let g = startRun(watch); expect(g.rows.map(r => r.is)).toEqual(['a gap', 'a switch', 'a gap']);
  g = go(g, { type: 'land' }); expect(id(g)).toBe('blame'); g = pick(g, 'Let the red show the way');
  g = go(at(g, 'masked'), take); expect(g.word).toBe('none'); g = go(at(g, 'gates'), add('dope')); expect(g.word).toBe('works'); expect(g.drawing).toBe('thin red gates dope');
  g = pick(pick(g, 'What is the thin glass for?'), 'A slower switch'); g = go(at(g, 'thin'), take); expect(g.word).toBe('touching'); expect(id(g)).toBe('answer');
});
test('doping last through its own mask still leaves a gap', () => {
  expect(go(startRun(watch), { type: 'show', at: 1 }, later, later, later)).toMatchObject({ drawing: 'thin red gates masked', word: 'sometimes' });
});
test('the rooftop wire, from the first card to the last', () => {
  let g = at(startRun(roof), 'blue'); expect(id(g)).toBe('blame'); g = pick(g, 'Lay it on something flat');
  g = go(at(g, 'insulate'), add('polish')); expect(g.word).toBe('works'); expect(g.rows.every(r => r.right)).toBe(true);
  g = pick(pick(g, 'What if I polish for too long?'), 'It touches the red strips'); g = go(at(g, 'polish'), longer); expect(g.word).toBe('touches'); expect(id(g)).toBe('answer');
});
test('the bargain bin, from the first card to the last', () => {
  let g = startRun(bargain); g = go(g, { type: 'wafer' }); expect(id(g)).toBe('look'); g = go(g, { type: 'wafer' }); expect(id(g)).toBe('blame');
  g = pick(g, "They're very big"); g = go(g, { type: 'cut', by: 1 }); expect(g).toMatchObject({ word: 'works', drawing: 'cut:2' }); expect(say(runStep(g).body, g)).toContain('4 chips');
  g = pick(pick(g, 'What if I cut them tiny?'), 'Yes, far more'); for (let i = 0; i < 20; i++) g = go(g, { type: 'cut', by: 1 }); expect(g.cut).toBe(MOST); expect(id(g)).toBe('answer');
  expect(average(MOST).sets).toBeLessThan(average(3).sets);
});

const build = (text: string) => text.split(' ').reduce((g, does) => playRun(g, add(does as Do)), startRun(inverter));
test('an inverter can be made in seven masks, or in six two ways', () => {
  const seven = build('glass islands well thin red gates masked yellow insulate polish holes blue wires'); expect(seven.word).toBe('works'); expect(masksIn(seven)).toBe(7);
  for (const six of ['well thin red gates masked yellow insulate polish holes blue wires', 'glass islands well thin red gates dope yellow insulate polish holes blue wires']) { const g = build(six); expect(g.word).toBe('works'); expect(masksIn(g)).toBe(6); expect(say(runStep(g).body, g)).toContain('saved one'); }
});
test('an inverter with something missing says what', () => {
  const g = startRun(inverter); expect(id(g)).toBe('blank'); expect(g.chip.brief!.checks(g).some(c => c.done)).toBe(false); expect(id(pick(g, 'Start me off'))).toBe('build');
  expect(build('well thin red gates dope yellow insulate polish holes blue wires').word).toBe('joined'); // the green runs into the well
  expect(build('well thin red gates masked').word).toBe('yellow'); expect(build('well thin red gates masked yellow').word).toBe('apart');
  expect(build('masked well yellow thin red gates insulate polish holes blue wires').word).toBe('green'); // the ends were doped first, but not where the red lands
});

test('undo goes back a change at a time, and picking a card is not a change', () => {
  let g = go(startRun(first), { type: 'show', at: 1 }, take); expect(g.drawing).not.toBe(first.drawing); g = go(g, { type: 'undo' }); expect(g.drawing).toBe(first.drawing); expect(go(g, { type: 'undo' }).say).toContain('nothing to undo');
});
test('cards stay inside the recipe, and the wafer that arrives cannot be moved', () => {
  const g = startRun(first); expect(go(g, later).drawing).toBe(g.drawing); expect(go(g, { type: 'show', at: 0 }, take).drawing).toBe(g.drawing); expect(go(g, { type: 'show', at: 99 }).at).toBe(6);
  let full = g; for (let i = 0; i < 40; i++) full = go(full, add('resist')); expect(full.cards).toHaveLength(30); expect(full.say).toContain('as long as');
});
test('a tap on the slice says what is there', () => {
  expect(go(at(startRun(first), 'light'), { type: 'tap', x: 9 }).say).toBe('Lit resist, then glass, then silicon.'); expect(go(startRun(first), { type: 'tap', x: 99 }).say).toBe('');
});
test('a job is picked up where it was left, unless what was kept makes no sense', () => {
  const g = go(at(startRun(first), 'etch'), later), saved = { drawing: g.drawing, did: [...g.did], step: g.stepId }; expect(resumeRun(first, saved)).toMatchObject({ word: 'works', stepId: g.stepId });
  for (const bad of ['polish', 'nonsense', 'cut:2', 'bbb']) expect(resumeRun(first, { ...saved, drawing: bad }).drawing).toBe(first.drawing);
  for (const bad of ['cut:0', 'cut:9', 'glass', '']) expect(fitsJob(bargain, bad)).toBe(false);
});
test('nothing that can be done at random breaks it', () => {
  let seed = 5; const random = (n: number) => { seed = (seed * 16807) % 2147483647; return seed % n; };
  for (const c of JOBS as Job[]) {
    let g = startRun(c); const shelf = c.wafer === 'whole' ? (Object.keys(STEPS) as Do[]) : c.wafer.shelf;
    for (let i = 0; i < 250; i++) {
      const whole = c.wafer === 'whole', by = random(2) ? 1 : -1, acts: RunAction[] = whole ? [{ type: 'cut', by }, { type: 'wafer' }, { type: 'undo' }] : [{ type: 'show', at: random(12) }, add(shelf[random(shelf.length)]!), { type: 'shift', by }, take, { type: 'time', by }, { type: 'land' }, { type: 'tap', x: random(60) }, { type: 'undo' }];
      g = go(g, acts[random(acts.length)]!); expect(fitsJob(c, g.drawing)).toBe(true); expect(g.at).toBeLessThanOrEqual(g.cards.length); expect(say(runStep(g).body, g)).not.toBe('');
    }
  }
});
