// What the machines' tests share: trying a program, and playing a story by pressing things.
import { compile } from '../chip/compile';
import { pass, play, read, stepOf, type Action, type Game, type Machine } from '../game/game';

export const trial = (m: Machine, sheet: string) => {
  const got = compile(sheet);
  if ('mistake' in got) throw new Error(`line ${got.mistake.line}: ${got.mistake.says}\n${sheet}`);
  return m.trial(got.program);
};
/** The machine's own program with some of it changed. */
export const change = (m: Machine, ...swaps: [from: string | RegExp, to: string][]) => trial(m, swaps.reduce((s, [from, to]) => {
  const next = s.replace(from, to);
  if (next === s) throw new Error(`${from} isn't in the program`);
  return next;
}, m.program));
export const main = (body: string, above = '') => `#include "pico/stdlib.h"\n${above}\nint main() {\n  gpio_init(15); gpio_set_dir(15, GPIO_OUT); gpio_init(14); gpio_pull_up(14);\n${body}\n}`;

export const title = (g: Game) => read(stepOf(g).title, g), body = (g: Game) => read(stepOf(g).body, g);
export const act = (g: Game, ...actions: Action['type'][]) => actions.reduce((now, type) => play(now, { type } as Action), g);
export const wait = (g: Game, ms: number) => { for (let left = ms; left > 0; left -= 20) g = pass(g, Math.min(20, left) * 1000); return g; };
export const button = (g: Game, down: boolean) => play(g, { type: 'button', down });
export const press = (g: Game, ms = 120) => wait(button(wait(button(g, true), ms), false), 300);
export const steps = (g: Game, n: number) => { for (let i = 0; i < n; i++) g = play(g, { type: 'step' }); return g; };
export const choose = (g: Game, label: string) => {
  const index = stepOf(g).choices?.findIndex(c => c.label.startsWith(label)) ?? -1;
  if (index < 0) throw new Error(`"${label}" isn't on the card "${title(g)}"`);
  return play(g, { type: 'choose', index });
};
export const load = (g: Game, ...swaps: [string, string][]) => {
  const sheet = swaps.reduce((s, [from, to]) => { if (!s.includes(from)) throw new Error(`${from} isn't on the sheet`); return s.replace(from, to); }, g.sheet);
  return play(play(g, { type: 'write', sheet }), { type: 'load' });
};
