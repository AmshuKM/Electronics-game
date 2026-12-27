import { expect, test } from 'vitest';
import { fitsPage, pageStep, playPage, resumePage, startPage, tracksOf, type Page, type PageAction } from '../code/page';
import { say } from '../game/story';
import { CHIPS, isCode } from './city';
import { ballots, crossroads, door, lift, post } from './town';

const JOBS = CHIPS.filter(isCode), go = (g: Page, ...a: PageAction[]) => a.reduce(playPage, g), id = (g: Page) => pageStep(g).id, at = (n: number): PageAction => ({ type: 'pick', at: n });
const type = (g: Page, from: string, to: string) => { if (!g.drawing.includes(from)) throw new Error(`no "${from}"`); return playPage(g, { type: 'code', text: g.drawing.replace(from, to) }); };
const choose = (g: Page, label: string) => { const index = pageStep(g).choices?.findIndex(c => c.label === label) ?? -1; if (index < 0) throw new Error(`no "${label}" on ${id(g)}`); return playPage(g, { type: 'choose', index }); };
const passes = (g: Page) => g.faults.map(f => (f ? 'x' : '.')).join('');

test('every job starts with some tests that pass and some that fail', () => { expect(JOBS.map(c => [c.id, passes(startPage(c))])).toEqual([['ballots', '.xx'], ['lift', '.x.'], ['crossroads', '.xx'], ['post', '.x.'], ['door', '.xxx.']]); });
test('the ballot counter, from the first card to the last', () => {
  let g = go(startPage(ballots), at(1)); expect(g.faults[1]).toEqual({ beat: 3, says: 'right is 9, and should be 5' }); g = choose(choose(g, 'It does nothing'), 'It changes left there and then');
  expect(type(g, 'left = right', 'left <= right').word).toBe('works'); // one is enough, as it is in real Verilog: the old right is read before it's changed
  g = type(g, 'right = left', 'right <= left'); expect(g.word).not.toBe('works'); g = type(g, 'left = right', 'left <= right'); expect(g).toMatchObject({ word: 'works', event: 'lit' });
  g = choose(choose(g, 'What if I swap the two lines?'), 'Nothing at all'); g = choose(g, 'Draw it for me'); expect(id(g)).toBe('answer'); expect(id(choose(g, 'Finish'))).toBe('end');
});
test('the lift, from the first card to the last, and mended the other way', () => {
  let g = go(startPage(lift), at(1)); expect(g.made!.latches.map(l => l.name)).toEqual(['floor']); g = choose(choose(g, 'Three gates'), 'A memory nobody wanted');
  expect(type(g, 'begin\n', 'begin\n floor = 0;\n').word).toBe('works'); g = type(g, 'floor = 0;', 'floor = 0;\n else floor = 0;'); expect(g.word).toBe('works'); expect(g.made!.latches).toEqual([]);
  g = choose(choose(g, 'What if the usual value comes last?'), 'Just the same'); g = choose(g, 'Draw it for me'); expect(g.word).toBe('home'); expect(id(g)).toBe('answer');
});
test('the crossroads, from the first card to the last, and what each cure does by itself', () => {
  let g = go(startPage(crossroads), at(1)); expect(g.faults[1]!.says).toBe('both roads are green'); g = choose(choose(g, 'It counts down to 0'), 'It stays there for ever'); expect(passes(type(g, 'case (state)', "if (reset) state <= 0; else case (state)"))).toBe('..x');
  g = type(g, 'endcase', "default: state <= 2'd0;\n endcase"); expect(g.word).toBe('works'); g = choose(choose(g, 'Would a reset have been enough?'), 'Both stay green'); g = choose(g, 'Draw it for me'); expect(g.word).toBe('knocked'); expect(id(g)).toBe('answer');
});
test('the post office, from the first card to the last', () => {
  let g = go(startPage(post), at(1)); expect(g.faults[1]!.says).toContain('the turn of 21'); g = choose(choose(g, 'Never'), 'Only once five are in'); expect(passes(type(g, 'count > 4', 'count >= 4'))).toBe('...'); g = type(g, 'count > 4', 'count == 4'); expect(g.word).toBe('works');
  g = choose(choose(g, 'What if it says so one early?'), 'The third parcel is lost'); g = choose(g, 'Draw it for me'); expect(passes(g)).toBe('..x'); expect(g.word).toBe('early'); expect(id(g)).toBe('answer');
});
test('the door can be written as its hint says, or another way', () => {
  let g = choose(startPage(door), 'Start me off'); expect(id(g)).toBe('build'); g = type(g, 'left <= 0;', 'left <= 0;\n else if (knock) left <= 3;\n else if (left != 0) left <= left - 1;'); expect(g.word).toBe('works');
  const other = 'module door(input clk, input reset, input knock, output open);\nreg [2:0] on;\nassign open = |on;\nalways @(posedge clk) if (reset) on <= 0; else on <= knock ? 7 : on >> 1;\nendmodule'; expect(go(startPage(door), { type: 'code', text: other }).word).toBe('works');
});
test('code that cannot be read says why, and nothing is lost', () => {
  let g = type(startPage(lift), 'floor = 2;', 'floor = 2'); expect(g.word).toBe('typo'); expect(say(pageStep(g).body, g)).toContain('Line 6: I expected ";"'); expect(tracksOf(g).tracks).toEqual([]); g = go(g, { type: 'undo' }); expect(g.drawing).toBe(lift.drawing);
  expect(type(startPage(lift), 'output reg [1:0] floor', 'output reg [1:0] flor').trouble!.says).toBeTruthy(); expect(go(startPage(lift), { type: 'code', text: 'x'.repeat(5000) }).drawing).toBe(lift.drawing);
  expect(resumePage(lift, { drawing: 'half a thou', did: [], step: 'mend' }).trouble).not.toBeNull(); expect(fitsPage(lift, '')).toBe(false);
});
