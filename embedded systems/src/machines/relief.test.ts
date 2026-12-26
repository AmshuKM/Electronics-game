// What the relief keeper does to machines that were mended: each goes wrong in its own way, and can be mended again.
import { expect, test } from 'vitest';
import { play, resume, start, type Machine, type MachineId } from '../game/game';
import { emptySave, merge, pack, parse, type Save } from '../save/record';
import { FLOORS, MACHINES, machine, roomCard, waiting } from './lighthouse';
import { keptAs, returned, untouched } from './relief';
import { act, body, load, press, steps, title, trial, wait } from './testing';

/** What each one does wrong, and a repair, for those whose hint isn't just a line to change. */
const RETURNS: [MachineId, string, ...[string, string][]][] = [
  ['slipway', 'follows'], ['tide', 'ones'], ['signal', 'stays'],
  ['counter', 'each 2', ['    last = now;\n', ''], ['  if (still', '  last = now;\n  if (still']], ['foghorn', 'once'], ['log', 'wrong'], ['thermometer', 'wrong'],
  ['crane', 'crashes', ['  next(crate);\n}', '}'], ['  lift(1);', '  for (int n = 1; true; n++) lift(n);']], ['winch', 'tugs'],
  ['link', 'gives up', ['  int waves = listen();\n  while (waves >= 0) {\n    pwm_set_gpio_level(NEEDLE, waves);\n    waves = listen();\n  }', '  while (true) { int waves = listen(); if (waves >= 0) pwm_set_gpio_level(NEEDLE, waves); }']],
  ['pump', 'spills', ['{\n    watchdog_update();  // good dog\n  }', '{ }']],
  ['harbour', 'cut', ['    xSemaphoreGive(horn);  // all yours\n', ''], ['    wait_ms(1400);', '    xSemaphoreGive(horn);\n    wait_ms(1400);']],
];
/** The program with the last hint done to it, just as it says. */
const asHinted = ({ program, hints: [, exact] }: NonNullable<Machine['back']>) => {
  const [, line, says] = /Make line (\d+) say: (.*?)(?: and delete line 5\.| Or | Then press)/.exec(exact)!, lines = program.split('\n');
  lines[+line! - 1] = says!;
  if (exact.includes('delete line 5')) lines.splice(4, 1);
  return lines.join('\n');
};
const mendedOnce = (...ids: MachineId[]): Save['machines'] => Object.fromEntries(ids.map(id => [id, { ...untouched(machine('slipway'), 1), mended: `// ${id}, mine\nint main() { }` }]));
const save = (machines: Save['machines']): Save => ({ ...emptySave, machines });
/** Turns up, as the app has it: a record is made at once. */
const turnUp = (s: Save) => { const id = waiting(s)!; return save({ ...s.machines, [keptAs(id)]: s.machines[keptAs(id)] ?? untouched(machine(id), 2) }); };
const settle = (s: Save) => { const id = waiting(s)!; return save({ ...s.machines, [keptAs(id)]: { ...untouched(machine(id), 3), mended: 'int main() { }' } }); };

test('twelve come back, each a while after it was mended and just before it is needed', () => {
  const place = (id: MachineId) => MACHINES.indexOf(machine(id)), back = MACHINES.filter(m => m.back);
  expect(back.map(m => m.id).sort()).toEqual(RETURNS.map(r => r[0]).sort());
  for (const m of back) { const gap = place(m.back!.after) - place(m.id); expect(gap, m.id).toBeGreaterThanOrEqual(4); expect(gap, m.id).toBeLessThanOrEqual(14); }
  expect(new Set(back.map(m => m.back!.after)).size).toBe(12);
});

test('each goes wrong as its note says, in a way the card can explain, and fits on a narrow sheet', () => {
  for (const [id, word] of RETURNS) {
    const m = machine(id), { program, note } = m.back!;
    expect(trial(m, program), id).toBe(word); expect(m.instead(word), id).toMatch(/^[A-Z].*\.$/); expect(note.length).toBeGreaterThan(20);
    for (const line of program.split('\n')) expect(line.length, `${id}: ${line}`).toBeLessThanOrEqual(40);
  }
});

test('each can be opened, tried, saved, picked up again and mended by its last hint', () => {
  for (const [id, , ...swaps] of RETURNS) {
    const m = returned(machine(id));
    let g = start(m); expect(g.stepId).toBe('mend'); expect(title(g)).toBe('What have they changed?'); expect(body(g), id).toContain(machine(id).back!.note);
    g = act(act(g, 'stuck'), 'stuck'); expect(g.say).toBe(machine(id).back!.hints[1]);
    g = load(g, ['#include "pico/stdlib.h"', '#include "pico/stdlib.h"\n// a note']); expect(title(g)).toBe('Not quite'); expect(body(g)).toBe(m.instead(g.trial)); expect(act(act(g, 'stuck'), 'stuck').say).toContain("Reset to put the relief keeper's program back");
    const kept = parse(JSON.stringify(save({ [keptAs(id)]: pack(g, 1) }))) as Save;
    g = resume(m, kept.machines[keptAs(id)]!); expect(g.stepId).toBe('mend'); expect(g.sheet).toContain('// a note');
    const fixed = swaps.length ? swaps.reduce((s, [from, to]) => { expect(s, id).toContain(from); return s.replace(from, to); }, m.program) : asHinted(machine(id).back!);
    g = play(play(g, { type: 'write', sheet: fixed }), { type: 'load' });
    expect(g.trial, `${id}\n${fixed}`).toBe('works'); expect(g.stepId).toBe('works'); expect(g.event).toBe('lit'); expect(title(g)).toBe(`The ${m.name} works again`); expect(body(g).length).toBeGreaterThan(200);
    expect(act(g, 'again').loaded).toBe(machine(id).back!.program);
  }
});

test('the winch can have its third state back instead, as its hint says', () => {
  const { back } = machine('winch'), home = back!.program.replace('#define HAULING 1', '#define HAULING 1\n#define HOME 2').replace('if (home) state = WAITING;', 'if (home) state = HOME;\n    } else if (state == HOME) {\n      if (!home) state = WAITING;');
  expect(trial(machine('winch'), home)).toBe('works');
});

test('what the notes say can be seen on the mat', () => {
  let g = press(act(start(returned(machine('slipway'))), 'run'), 600); expect(g.chip.level(15)).toBe(0);
  g = wait(act(start(returned(machine('foghorn'))), 'run'), 12_000); expect(g.chip.edges.filter(e => e.level).length).toBe(3);
  g = wait(act(start(returned(machine('crane'))), 'run'), 14_000); expect(g.chip.stopped?.crashed).toBe(true); expect(g.world.done).toBe(12);
  g = wait(act(start(returned(machine('pump'))), 'run'), 11_000); expect(g.world.trouble).toBeGreaterThan(0); expect(g.chip.restarts).toBe(0);
  g = wait(act(start(returned(machine('link'))), 'run'), 5000); expect(g.chip.stopped?.crashed).toBe(false);
  g = steps(start(returned(machine('tide'))), 3); expect(g.say).toMatch(/^Line/);
});

test('only one is ever waiting, and it stays until it has been dealt with', () => {
  expect(waiting(emptySave)).toBeNull(); expect(waiting(save(mendedOnce('slipway')))).toBeNull(); expect(waiting(save(mendedOnce('clock')))).toBeNull();
  let s = turnUp(save(mendedOnce('tide', 'reading'))); expect(waiting(s)).toBe('tide');
  s = save({ ...s.machines, ...mendedOnce('slipway', 'clock') }); expect(waiting(s)).toBe('tide'); // the slipway light would have come first, but this one is already here
  s = settle(s); expect(waiting(s)).toBe('slipway');
  expect(waiting(settle(s))).toBeNull();
});

test('someone who has finished everything gets all twelve, one after another', () => {
  let s = save(mendedOnce(...MACHINES.map(m => m.id))); const seen: MachineId[] = [];
  while (waiting(s)) { seen.push(waiting(s)!); s = settle(turnUp(s)); }
  expect(seen).toEqual(RETURNS.map(r => r[0]));
});

test('the lighthouse says so once, and offers a way back', () => {
  const s = turnUp(save(mendedOnce('lantern', 'bell', 'slipway', 'foghorn', 'mooring', 'tide', 'signal', 'clock'))), labels = (c: ReturnType<typeof roomCard>) => c.buttons.map(b => b.label);
  const card = roomCard(s, null, 'clock room');
  expect(card).toMatchObject({ title: 'Three machines are awake', body: 'Next, the visitor counter. The relief keeper has been, too, and the slipway light has gone wrong again.' }); expect(labels(card)).toEqual(['Open the visitor counter', 'See the slipway light']);
  expect(roomCard(s, null, 'boathouse')).toMatchObject({ title: 'The boathouse is awake', body: "You've mended everything here. The clock room still needs you. The relief keeper has been, too, and the slipway light has gone wrong again." });
  const it = roomCard(s, 'slipway', 'boathouse'); expect(it).toMatchObject({ title: 'The slipway light has gone wrong again', note: machine('slipway').back!.note }); expect(labels(it)).toEqual(['Open it', 'Put my program back', 'Press its button']);
  expect(labels(roomCard(s, 'bell', 'boathouse'))).toEqual(['Press its button', 'Open it again']);
  const after = settle(s); expect(roomCard(after, null, 'boathouse').body).not.toContain('relief'); expect(labels(roomCard(after, 'slipway', 'boathouse'))).toEqual(['Press its button', 'Open it again', "Open the relief keeper's version"]);
});

test('the lighthouse is not said to be finished while something is waiting', () => {
  let s = turnUp(save(mendedOnce(...Object.values(FLOORS).flat().map(m => m.id))));
  for (const floor of ['boathouse', 'lamp room'] as const) { const c = roomCard(s, null, floor); expect(c.body).toContain('the slipway light has gone wrong again'); expect(c.body).not.toContain('nothing left'); expect(c.buttons).toHaveLength(2); }
  while (waiting(s)) s = settle(s);
  expect(roomCard(s, null, 'lamp room').body).toContain('nothing left to mend');
});

test('two tabs that each had a different one turn up still only show one', () => {
  const one = (id: MachineId, after: MachineId): Save => turnUp(save(mendedOnce(id, after))), both = merge(one('tide', 'reading'), one('slipway', 'clock'));
  expect(Object.keys(both.machines)).toHaveLength(6); expect(waiting(both)).toBe('slipway'); expect(waiting(settle(both))).toBe('tide');
});
