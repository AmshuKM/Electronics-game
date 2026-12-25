// Each story from first card to last, and what happens when things are done out of order.
import { expect, test } from 'vitest';
import { pass, play, read, resume, start, stepOf, type Action, type Game, type Machine } from '../game/game';
import { bell } from './bell';
import { foghorn } from './foghorn';
import { lantern } from './lantern';
import { MACHINES } from './lighthouse';
import { mooring } from './mooring';
import { slipway } from './slipway';

const title = (g: Game) => read(stepOf(g).title, g), body = (g: Game) => read(stepOf(g).body, g);
const act = (g: Game, ...actions: Action['type'][]) => actions.reduce((now, type) => play(now, { type } as Action), g);
const wait = (g: Game, ms: number) => { for (let left = ms; left > 0; left -= 20) g = pass(g, Math.min(20, left) * 1000); return g; };
const button = (g: Game, down: boolean) => play(g, { type: 'button', down });
const press = (g: Game, ms = 120) => wait(button(wait(button(g, true), ms), false), 300);
const steps = (g: Game, n: number) => { for (let i = 0; i < n; i++) g = play(g, { type: 'step' }); return g; };
const choose = (g: Game, label: string) => {
  const index = stepOf(g).choices?.findIndex(c => c.label.startsWith(label)) ?? -1;
  if (index < 0) throw new Error(`"${label}" isn't on the card "${title(g)}"`);
  return play(g, { type: 'choose', index });
};
const load = (g: Game, ...swaps: [string, string][]) => {
  const sheet = swaps.reduce((s, [from, to]) => { if (!s.includes(from)) throw new Error(`${from} isn't on the sheet`); return s.replace(from, to); }, g.sheet);
  return play(play(g, { type: 'write', sheet }), { type: 'load' });
};
const FIX: Record<string, [string, string]> = {
  lantern: ['1);  // off', '0);  // off'], bell: ['if (gpio', 'if (!gpio'], slipway: ['    sleep_ms(10);', '    was = pressed;\n    sleep_ms(10);'], foghorn: ['i <= count', 'i < count'],
};
const mended = (m: Machine) => load(start(m), FIX[m.id]!);

test('the lantern, from start to finish', () => {
  let g = start(lantern);
  expect(g.stepId).toBe('watch');
  g = wait(act(g, 'run'), 2500); expect(g.stepId).toBe('step');
  g = act(g, 'pause'); g = steps(g, 5); expect(g.stepId).toBe('blame');
  expect(choose(g, 'Line 10').say).toContain('turned the lantern on');
  g = choose(g, 'Line 12'); expect(g.stepId).toBe('mend'); expect(title(g)).toContain('The note says off');
  g = load(g, FIX.lantern!); expect(g.stepId).toBe('works'); expect(g.event).toBe('lit'); expect(g.running).toBe(true);
  g = choose(choose(g, 'What if'), 'It looks always on'); expect(g.stepId).toBe('try');
  g = load(g, ['0);  // off\n    sleep_ms(500);', '0);']); expect(g.stepId).toBe('try');
  g = wait(g, 1600); expect(g.stepId).toBe('answer'); expect(title(g)).toContain('You called it');
  g = choose(g, 'Finish'); expect(body(g)).toContain('not by guessing');
});

test('the bell, from start to finish', () => {
  let g = wait(act(start(bell), 'run'), 500); expect(g.stepId).toBe('listen');
  g = press(g, 300); expect(g.stepId).toBe('step');
  g = steps(act(g, 'pause'), 5); expect(g.stepId).toBe('step');
  g = steps(button(g, true), 5); expect(g.stepId).toBe('blame');
  g = choose(button(g, false), 'Is the button up?');
  g = load(g, FIX.bell!); expect(g.stepId).toBe('works');
  g = choose(choose(g, 'What if'), 'Stay quiet');
  g = wait(load(g, ['  gpio_pull_up', '  // gpio_pull_up']), 1100); expect(g.stepId).toBe('answer'); expect(title(g)).not.toContain('You called it');
  g = choose(g, 'Finish'); expect(g.stepId).toBe('end');
});

test('the slipway light, from start to finish', () => {
  let g = act(start(slipway), 'run');
  for (const ms of [120, 300, 120]) g = press(g, ms);
  expect(g.stepId).toBe('step');
  g = steps(button(act(g, 'pause'), true), 14); expect(g.stepId).toBe('blame');
  g = choose(button(g, false), 'was'); g = load(g, FIX.slipway!); expect(g.stepId).toBe('works');
  g = choose(choose(g, 'What if'), 'It often misses');
  g = load(g, ['sleep_ms(10)', 'sleep_ms(1000)']); expect(g.stepId).toBe('try');
  for (let i = 0; i < 4; i++) g = press(g);
  expect(g.stepId).toBe('answer');
});

test('the foghorn, from start to finish', () => {
  let g = wait(act(start(foghorn), 'run'), 6000); expect(g.stepId).toBe('count');
  g = wait(g, 500); expect(g.stepId).toBe('step');
  g = steps(act(g, 'pause'), 25); expect(g.stepId).toBe('blame');
  expect(choose(g, 'int i = 0').say).toContain('that would work too');
  g = load(choose(g, 'i <= count'), FIX.foghorn!); expect(g.stepId).toBe('works');
  g = choose(choose(g, 'What if'), 'Never stop');
  g = wait(load(g, ['i++', '']), 5000); expect(g.stepId).toBe('answer');
});

test('the mooring light, from a blank sheet to a design', () => {
  const PATTERN = 'gpio_put(LIGHT, 1); sleep_ms(200); gpio_put(LIGHT, 0); sleep_ms(200);';
  let g = act(start(mooring), 'run'); expect(g.stepId).toBe('pattern'); expect(title(g)).toBe('A light of your own'); expect(body(g)).toContain('**character**');
  g = load(g, ['// your pattern goes here', PATTERN]); expect(title(g)).toBe('Not quite a character'); expect(body(g)).toContain('blinks evenly'); expect(g.say).toBe('');
  g = load(g, [PATTERN, `${PATTERN}\n${PATTERN.replaceAll('200', '700')}`]); expect(g.stepId).toBe('button'); expect(body(g)).toContain("That's a character.");
  g = load(g, ['sleep_ms(700);\n\n  }', 'sleep_ms(700);\n    if (!gpio_get(BUTTON)) break;\n  }\n  gpio_put(LIGHT, 0);']); expect(title(g)).toBe('It needs to listen'); expect(body(g)).toMatch(/Out of 8 quick taps, only \d sent it dark/);
  g = choose(g, 'Give me a wait'); expect(g.sheet).toContain('void pause_ms(int ms)'); expect(g.sheet.indexOf('pause_ms')).toBeLessThan(g.sheet.indexOf('int main')); expect(g.stepId).toBe('button');
  expect(choose(g, 'Give me a wait').say).toContain('already on your sheet');
  g = load(g, ['while (true)', 'while (!stop)'], ['1); sleep_ms(200); gpio_put(LIGHT, 0); sleep_ms(200)', '1); pause_ms(200); gpio_put(LIGHT, 0); pause_ms(200)'], ['1); sleep_ms(700); gpio_put(LIGHT, 0); sleep_ms(700)', '1); pause_ms(700); gpio_put(LIGHT, 0); pause_ms(700)']);
  expect(g.stepId).toBe('works'); expect(g.event).toBe('lit'); expect(g.say).toMatch(/^Your light's character: 2 flashes every 1\.8 seconds\.$/);
});

test('ready-made code needs a main to sit above', () => {
  const g = { ...start(mooring), stepId: 'button', sheet: 'nothing here' };
  expect(choose(g, 'Give me a wait')).toMatchObject({ sheet: 'nothing here', event: 'wrong' });
});

test('restarting the program it came with does not give the fault away', () => {
  for (const m of MACHINES) expect(act(start(m), 'load').say, m.id).toBe('');
});

test('what one line did is said, and is true', () => {
  let g = start(lantern);
  const said = (n = 1) => { g = steps(g, n); return g.say; };
  expect(said(4)).toBe('Line 10 turned pin 15 on.');
  expect(said()).toBe('Line 11 waited 500 ms.');
  expect(said()).toBe('Line 12 ran, and nothing changed.');
  g = start(slipway);
  expect(said(6)).toBe('Line 13 put false in was.');
  g = button(steps(g, 1), true);
  expect(said()).toBe('Line 16 put true in pressed.');
  expect(said(2)).toBe('Line 18 put true in on.');
  g = steps(start(bell), 5);
  expect(said()).toBe('Line 13 sent the chip to line 14.');
  g = button(steps(g, 3), true);
  expect(said()).toBe('Line 13 sent the chip to line 16.');
  g = steps(start(foghorn), 3);
  expect(said()).toBe('Line 19 went into blasts.');
});

const REPAIRS = MACHINES.filter(m => !m.brief);
for (const m of REPAIRS) {
  test(`${m.name}: mended before the fault was found`, () => {
    let g = mended(m);
    expect(g.stepId).toBe('early'); expect(title(g)).toContain('How did you know?');
    expect(choose(g, 'Carry on').stepId).toBe('works');
    g = choose(g, 'Let me see'); expect(g.sheet).toBe(m.program); expect(g.stepId).toBe(m.steps[0]!.id);
    g = choose(choose(mended(m), 'Carry on'), 'What if'); expect(g.stepId).toBe('guess');
  });

  test(`${m.name}: a change that doesn't mend it says what it does now`, () => {
    const g = load(start(m), ['int main() {', 'int main() {\n  while (true) { }']);
    expect(g.stepId).toBe('mend'); expect(body(g)).toBe(m.instead(g.trial)); expect(title(g)).toBe('Not quite');
    expect(load(g, ['\n  while (true) { }', '']).stepId).toBe(m.steps[0]!.id); // the old program again
  });

  test(`${m.name}: every card has two hints and says something`, () => {
    for (const s of [...m.steps, m.early!]) {
      const g = { ...start(m), stepId: s.id };
      for (const words of [s.title, s.body, ...s.hints]) expect(read(words, g).length).toBeGreaterThan(5);
    }
  });

  test(`${m.name}: the ending only praises finding the fault if they did`, () => {
    const end = m.steps.at(-1)!;
    expect(read(end.body, { ...start(m), did: new Set() })).not.toContain('You found');
    expect(read(end.body, { ...start(m), did: new Set(['found']) })).toContain('You found');
  });
}

test('a program that cannot be read is not loaded, and the chip keeps the old one', () => {
  const g = wait(act(start(lantern), 'run'), 300), next = load(g, ['sleep_ms(500);', 'sleep_ms(500)']);
  expect(next.mistake).not.toBeNull(); expect(next.say).toMatch(/^Line \d+\. /); expect(next.event).toBe('wrong');
  expect(next.chip).toBe(g.chip); expect(next.running).toBe(true); expect(next.loaded).toBe(lantern.program);
  expect(play(next, { type: 'write', sheet: lantern.program }).mistake).toBeNull(); // typing clears it
});

test('typing changes the sheet and nothing else', () => {
  const g = act(start(lantern), 'run'), typed = play(g, { type: 'write', sheet: 'hello' });
  expect(typed.sheet).toBe('hello'); expect(typed.chip).toBe(g.chip); expect(typed.stepId).toBe(g.stepId);
});

test('a crash stops the chip and says why, and Run starts it again', () => {
  let g = load(start(lantern), ['sleep_ms(500);', 'int a = 1 / 0;']);
  g = wait(g, 100); expect(g.running).toBe(false); expect(g.say).toContain('divides by zero');
  g = act(g, 'run'); expect(g.running).toBe(true); expect(g.chip.stopped).toBeNull();
});

test('running and coming back gives the same story back when nothing has happened', () => {
  const g = act(start(lantern), 'run');
  expect(pass(g, 1000)).toBe(g);
  expect(pass(start(lantern), 1000).chip.now).toBe(0); // paused, so no time passes
});

test('a saved machine opens where it was left', () => {
  const g = choose(mended(bell), 'Carry on'), back = resume(bell, { sheet: g.sheet + '\n// more', loaded: g.loaded, did: [...g.did], step: g.stepId });
  expect(back.stepId).toBe('works'); expect(back.sheet).toContain('// more'); expect(back.trial).toBe('works'); expect(back.running).toBe(false);
  expect(resume(bell, { sheet: 'x', loaded: 'not a program', did: [], step: 'works' }).loaded).toBe(bell.program); // damaged
  expect(resume(bell, { sheet: 'x', loaded: bell.program, did: [], step: 'gone' }).sheet).toBe(bell.program); // the story has changed since
});

test('a dense stream of changes does not pile up for ever', () => {
  let g = load(start(lantern), ['while (true) {', 'while (true) { gpio_put(LANTERN, 0); gpio_put(LANTERN, 1); }\n  while (true) {']);
  g = wait(g, 12_000);
  expect(g.chip.edges.length).toBeLessThan(260_000);
});

test('foghorn: a fix that works by luck gets a kind word of warning', () => {
  expect(load(start(foghorn), ['blasts(3)', 'blasts(2)']).say).toContain('might puzzle');
});
