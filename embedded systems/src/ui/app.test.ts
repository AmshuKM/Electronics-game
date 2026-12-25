// @vitest-environment happy-dom
import { beforeEach, expect, test } from 'vitest';
import page from '../../index.html?raw';
import { openStore } from '../../../src/save/store';
import type { MachineId } from '../game/game';
import { FLOORS } from '../machines/lighthouse';
import { LAMPS } from '../machines/shared';
import { emptySave, merge, parse, type Save } from '../save/record';
import type { TowerState } from '../scene/towerView';
import { createApp, type App, type LightStage } from './app';
import { rich } from './panel';
import { lasted, trace } from './strip';

let room: TowerState, at: string, stored: string | null, refuse: boolean, clock: number, app: App, heard: string[];
const stage = {
  mat: { show() {}, where: () => ({ x: 0, y: 0 }), pick: () => true },
  room: { show(state: TowerState) { room = state; }, where: () => ({ x: 0, y: 0 }), pick: () => 'foghorn' },
  moving: false, go(to: string) { at = to; }, frame() {}, onFrame() {},
} as unknown as LightStage;
const storage = { getItem: () => stored, setItem(_: string, to: string) { if (refuse) throw new Error('full'); stored = to; } } as unknown as Storage;
const kind = { key: 'sleeping-lighthouse', empty: emptySave, parse, merge };
const saved = () => openStore(storage, kind).load() as Save;

const $ = (id: string) => document.getElementById(id)!;
const nameOf = (b: Element) => b.getAttribute('aria-label') ?? b.textContent!.trim();
const find = (name: string) => [...document.querySelectorAll('button')].find(b => !b.closest('[hidden]') && (!b.closest('dialog') || b.closest('dialog')!.open) && nameOf(b).startsWith(name));
const hit = (...names: string[]) => {
  for (const name of names) {
    const b = find(name);
    if (!b) throw new Error(`no button called ${name} on "${title()}"`);
    b.focus();
    b.click();
  }
};
const focused = () => nameOf(document.activeElement!);
const title = () => $('title').textContent, message = () => $('message').textContent, status = () => $('status').textContent;
const code = () => $('code') as HTMLTextAreaElement;
const type = (from: string | RegExp, to: string) => {
  const next = code().value.replace(from, to);
  if (next === code().value) throw new Error(`${from} isn't on the sheet`);
  code().value = next;
  code().dispatchEvent(new Event('input'));
};
const wait = (seconds: number) => { for (let left = seconds; left > 1e-9; left -= 0.05) app.tick(Math.min(0.05, left)); };
const boxes = () => Object.fromEntries([...$('memory').children].map(b => [b.children[0]!.textContent, b.children[1]!.textContent]));
const marked = () => [...$('ink').children].findIndex(l => l.classList.contains('now')) + 1;
const load = () => {
  document.body.innerHTML = page.slice(page.indexOf('<body>') + 6, page.indexOf('</body>')).replace(/<script.*<\/script>/, '');
  heard = [];
  app = createApp(stage, { on: true, play(e) { heard.push(e); } }, openStore(storage, kind), () => ++clock);
};
type Repair = Exclude<MachineId, 'mooring' | 'egg'>;
const FIX: Record<Repair, [string | RegExp, string]> = {
  lantern: [/1\);  \/\/ off/, '0);  // off'], bell: ['if (gpio', 'if (!gpio'], slipway: ['    sleep_ms(10);', '    was = pressed;\n    sleep_ms(10);'], foghorn: ['i <= count', 'i < count'],
  tide: ['bit == 1', 'bit != 0'], signal: ['gpio_out = 1', 'gpio_set = 1'],
  clock: [/( {2}while \(true\) \{[^]*?\n) {4}sleep_ms\(990\);/, '  uint32_t last = time_us_32();\n$1    while (time_us_32() - last < 1000000) { }\n    last += 1000000;'],
  counter: [/visitors\+\+;\n\}([^]*)EDGE_FALL,/, 'uint32_t now = time_us_32();\n  if (now - last > 50000 && (events & GPIO_IRQ_EDGE_FALL)) visitors++;\n  last = now;\n}$1EDGE_FALL | GPIO_IRQ_EDGE_RISE,'],
};
const LABEL: Record<Repair, string> = { lantern: 'Door lantern', bell: 'Doorbell', slipway: 'Slipway light', foghorn: 'Foghorn', tide: 'Tide board', signal: 'Harbour signal', clock: 'Striking clock', counter: 'Visitor counter' };
const mend = (id: Repair) => { hit(LABEL[id], 'Open it'); type(...FIX[id]); if (id === 'counter') type('void opened', 'uint32_t last = 0;\nvoid opened'); hit('Load'); };

beforeEach(() => { stored = null; refuse = false; clock = 0; load(); });

test('the first thing seen is the sleeping lighthouse, with one thing to open', () => {
  expect(title()).toBe('The lighthouse is asleep'); expect(room).toEqual({ floor: 'boathouse', next: 'lantern', awake: [], chips: {} });
  expect($('sheet').hidden).toBe(true); expect(find('Run')).toBeUndefined();
  hit('Open the door lantern');
  expect(at).toBe('mat'); expect(title()).toBe('It should blink'); expect(focused()).toBe('It should blink');
  expect(status()).toBe('Paused. Line 6 is next.'); expect(marked()).toBe(6);
});

test('the lantern can be mended by pressing buttons and typing', () => {
  hit('Open the door lantern', 'Run');
  expect(find('Pause')).toBeDefined();
  wait(2.5); expect(title()).toBe('It came on, and stayed on');
  hit('One line'); expect(find('Run')).toBeDefined(); expect(message()).toMatch(/^Line \d+ waited/);
  hit(...Array(5).fill('One line')); expect(title()).toBe('Which line is wrong?');
  hit('Line 12'); expect(title()).toContain('The note says off'); expect(find('Restart')).toBeDefined();
  type(...FIX.lantern); expect(status()).toContain('The chip still has the old program'); expect(marked()).toBe(0);
  hit('Load'); expect(title()).toBe('And it blinks'); expect(heard).toContain('lit'); expect(find('Restart')).toBeDefined();
  hit('Back to the lighthouse');
  expect(title()).toBe('One machine is awake'); expect(room).toMatchObject({ next: 'bell', awake: ['lantern'] });
});

test("the lighthouse runs the learner's own program", () => {
  mend('lantern'); hit('Back to the lighthouse');
  const levels = () => { const seen = []; for (let i = 0; i < 20; i++) { wait(0.1); seen.push(room.chips.lantern!.level(15)); } return seen.join(''); };
  expect(levels()).toMatch(/1{4,6}0{4,6}1{4,6}/);
  hit('Door lantern', 'Turn it off'); expect(room.chips).toEqual({}); expect(focused()).toBe('Turn it on');
  load(); expect(room).toMatchObject({ awake: ['lantern'], chips: {} });
  hit('Door lantern', 'Turn it on'); expect(room.chips.lantern).toBeDefined();
});

test('breaking a mended machine again leaves it awake in the lighthouse', () => {
  mend('foghorn'); hit('Reset'); expect(code().value).toContain('i <= count');
  hit('Back to the lighthouse'); expect(room.awake).toEqual(['foghorn']);
  wait(8); expect(heard.filter(e => e === 'horn')).toHaveLength(6); // three, a gap, and three more
});

test('the bell rings for a press in the lighthouse, and is quiet again after', () => {
  mend('bell'); hit('Back to the lighthouse', 'Doorbell'); wait(1); expect(heard).not.toContain('bell');
  hit('Press its button'); wait(0.2); expect(room.chips.bell!.level(15)).toBe(1); expect(heard).toContain('bell');
  wait(1); expect(room.chips.bell!.level(15)).toBe(0);
});

const DESIGN = `#include "pico/stdlib.h"
int main() {
  gpio_init(15);
  gpio_set_dir(15, GPIO_OUT);
  gpio_init(14);
  gpio_pull_up(14);
  int t = 0;
  while (gpio_get(14)) {
    gpio_put(15, t < 200 || (t > 400 && t < 1000));
    sleep_ms(1);
    t = (t + 1) % 2000;
  }
  gpio_put(15, 0);
}`;
const typeAll = (sheet: string) => { code().value = sheet; code().dispatchEvent(new Event('input')); };
const checks = () => [...$('checks').children].map(c => c.textContent);

test('the mooring light can be designed, and its list follows the program', () => {
  hit('Mooring light'); expect($('note').textContent).toContain('could only be ours'); expect($('body').textContent).toContain('once everything else works');
  hit('Design it'); expect(title()).toBe('A light of your own');
  expect(checks()).toEqual(['Goes round and round: not yet', 'Has a rhythm of its own: not yet', 'Goes dark for any tap: not yet']);
  typeAll(DESIGN); hit('Load'); expect(title()).toBe('Nobody could mistake it'); expect(message()).toBe("Your light's character: 2 flashes every 2.2 seconds.");
  expect(checks().every(c => c!.endsWith(': yes'))).toBe(true);
  hit('Back to the lighthouse', 'Mooring light'); wait(1); hit('Press its button'); wait(3); expect(room.chips.mooring!.level(15)).toBe(0); expect(room.chips.mooring!.stopped).not.toBeNull();
  hit('Start it again'); wait(0.1); expect(room.chips.mooring!.level(15)).toBe(1);
  hit('Door lantern', 'Open it'); expect($('checks').hidden).toBe(true);
});

test('all of them, in any order, wake the boathouse', () => {
  for (const id of ['foghorn', 'slipway', 'bell', 'lantern'] as const) { mend(id); hit('Back to the lighthouse'); }
  expect(title()).toBe('Four machines are awake'); expect($('body').textContent).toContain('yours to design'); expect(room.next).toBe('mooring');
  hit('Design the mooring light'); typeAll(DESIGN); hit('Load', 'Back to the lighthouse');
  expect(title()).toBe('The boathouse is awake'); expect(room.next).toBeNull(); expect(room.awake).toEqual(FLOORS.boathouse.map(m => m.id));
  hit('Up to the clock room'); expect(title()).toBe('The clock room has stopped'); expect(room).toMatchObject({ floor: 'clock room', next: 'tide' }); expect(focused()).toBe('The clock room has stopped');
  load(); expect(room.floor).toBe('clock room'); // it opens where there's something to do
});

test('the stairs are always there, and each floor shows only its own things', () => {
  const upstairs = 'Up to the clock room', downstairs = 'Down to the boathouse';
  expect(find('Tide board')).toBeUndefined(); hit(upstairs); expect(find('Door lantern')).toBeUndefined(); expect(find(upstairs)).toBeUndefined();
  hit('Striking clock'); expect($('note').textContent).toContain('four minutes a day'); expect($('body').textContent).toContain('easier after the tide board');
  hit(downstairs); expect(title()).toBe('The lighthouse is asleep'); expect(find('Door lantern')).toBeDefined();
  hit(upstairs, 'Tide board', 'Open it', 'Back to the lighthouse'); expect(room.floor).toBe('clock room');
});

test('all of the clock room can be mended, and the lighthouse runs it', () => {
  hit('Up to the clock room');
  for (const id of ['counter', 'clock', 'signal', 'tide'] as const) { mend(id); expect(room.awake, id).toContain(id); hit('Back to the lighthouse'); }
  expect(title()).toBe('Four machines are awake'); expect($('body').textContent).toContain('an egg timer');
  hit('Tide board', 'Press its button'); wait(1); hit('Press its button'); wait(1); expect(LAMPS.map(room.chips.tide!.level)).toEqual([0, 0, 1, 0]);
  hit('Visitor counter', 'Press its button'); wait(1); expect(LAMPS.map(room.chips.counter!.level)).toEqual([0, 0, 0, 1]); // its switch chatters here too
  heard.length = 0; wait(12); expect(heard).toContain('bell'); // the clock strikes
  hit('Down to the boathouse'); heard.length = 0; wait(20); expect(heard).not.toContain('bell'); // out of earshot
});

test('labels say what the new parts are doing', () => {
  const says = () => [...$('tags').children].map(t => t.textContent);
  hit('Up to the clock room', 'Tide board', 'Open it', 'Run'); for (let i = 0; i < 3; i++) { hit('Button'); wait(0.3); }
  expect(says()).toEqual(['Button: up', 'pin 14: 1', 'Board: 1', 'pins 13\u201310: 0001']); expect($('strip').textContent).toContain('Pins 13 to 10 board reads 0001');
  hit('Back to the lighthouse', 'Harbour signal', 'Open it', 'Run'); wait(0.7); expect(says()).toEqual(['Lamps: white', 'pins 13\u201311: 010']);
  type('gpio_out = 1', 'gpio_set = 1'); hit('Load'); expect(says()[0]).toBe('Lamps: all dark'); wait(0.7); expect(says()[0]).toBe('Lamps: red, white'); wait(1); expect(says()[0]).toBe('Lamps: all three');
  hit('Back to the lighthouse', 'Striking clock', 'Open it', 'Run'); wait(5); expect(says()[0]).toBe('Clock: on time'); wait(10); expect(says()[0]).toMatch(/^Clock: [45] s behind$/);
});

test("the manual and the register are there for the machines that need them", () => {
  hit('Open the door lantern'); expect($('manual').hidden).toBe(true); expect($('register').hidden).toBe(true); hit('Back to the lighthouse');
  hit('Up to the clock room', 'Harbour signal', 'Open it'); expect($('manual').hidden).toBe(false); expect($('manual').textContent).toContain('sio_hw->gpio_set');
  expect($('register').getAttribute('aria-label')).toBe('The register gpio_out. Every bit is 0.');
  hit('Run'); wait(0.2); expect($('register').getAttribute('aria-label')).toBe('The register gpio_out. There is a 1 for pin 13.'); expect($('bits').textContent).toBe('0010000000000000');
  hit('Back to the lighthouse', 'Tide board', 'Open it'); expect($('manual').hidden).toBe(true); expect($('register').hidden).toBe(true);
});

test('a chattering switch can be stepped through', () => {
  hit('Up to the clock room', 'Visitor counter', 'Open it', 'Run'); wait(1); hit('Door switch'); wait(0.5); expect(boxes().visitors).toBe('5'); expect(title()).toBe('It counts them in fives');
  hit('Pause', 'Door switch', 'One line'); expect(message()).toContain('went into opened'); expect(marked()).toBe(9);
  hit('One line'); expect(message()).toBe('Line 9 put 6 in visitors, and the chip went back to main.');
});

test('a mistake is explained and marked, and the old program stays on the chip', () => {
  hit('Open the door lantern', 'Run'); wait(0.2); type('sleep_ms(500);', 'sleep_ms(500)'); hit('Load');
  expect(message()).toBe('Line 11. There should be a ; at the end of this line.');
  expect([...$('ink').children].findIndex(l => l.classList.contains('wrong')) + 1).toBe(11);
  expect(find('Pause')).toBeDefined(); expect(status()).toContain('still has the old program');
  type('sleep_ms(500)', 'sleep_ms(500);'); expect(message()).toBe(''); expect(document.querySelector('.wrong')).toBeNull();
});

test('typing that was never loaded is still there after leaving, and after a reload', () => {
  hit('Open the door lantern'); type('// on', '// my note'); hit('Back to the lighthouse', 'Open the door lantern');
  expect(code().value).toContain('// my note'); expect(status()).toContain('still has the old program');
  load(); hit('Open the door lantern'); expect(code().value).toContain('// my note');
});

test('"Reset" on one machine leaves the others alone', () => {
  hit('Doorbell', 'Open it'); type('// ring', '// ding'); hit('Back to the lighthouse', 'Open the door lantern'); type('// on', '// lit'); hit('Reset');
  expect(saved().machines.bell!.sheet).toContain('// ding'); expect(saved().machines.lantern!.sheet).not.toContain('// lit');
});

test('the button is held while the chip runs, and pressed on and off while it is paused', () => {
  hit('Doorbell', 'Open it', 'Run'); wait(0.3);
  const press = find('Button')!, key = (what: string) => press.dispatchEvent(new KeyboardEvent(what, { key: ' ' }));
  key('keydown'); wait(0.5); expect(nameOf(press)).toBe('Button: down'); expect(press.getAttribute('aria-pressed')).toBe('true');
  key('keyup'); wait(0.05); expect(nameOf(press)).toBe('Button: up'); press.click(); // the click a browser sends after the key
  expect(nameOf(press)).toBe('Button: up'); expect(title()).toBe("It's exactly backwards");
  hit('Pause', 'Button'); wait(1); expect(nameOf(press)).toBe('Button: down');
  hit('One line', 'One line'); expect(nameOf(press)).toBe('Button: down');
  hit('Button'); expect(nameOf(press)).toBe('Button: up');
  hit('Button', 'Run'); expect(nameOf(press)).toBe('Button: up'); // nobody can hold it and press Run
});

test('even the quickest tap lasts long enough for the chip to see', () => {
  mend('slipway'); wait(0.3);
  app.down(0, 0); app.up(); wait(0.05); expect(nameOf(find('Button')!)).toBe('Button: down');
  wait(0.3); expect(nameOf(find('Button')!)).toBe('Button: up'); expect(boxes().on).toBe('true');
  hit('Button'); wait(0.3); expect(boxes().on).toBe('false'); // a screen reader's click
});

test('the memory boxes show what can be seen from the marked line', () => {
  hit('Slipway light', 'Open it'); expect(boxes()).toEqual({});
  hit(...Array(7).fill('One line')); expect(boxes()).toEqual({ on: 'false', was: 'false' });
  hit('One line'); expect(boxes()).toEqual({ on: 'false', was: 'false', pressed: 'false' });
});

test('focus is never lost when the card changes', () => {
  hit('Open the door lantern', 'One line', 'One line', 'One line', 'One line', 'One line', 'One line', 'One line'); expect(focused()).toBe('One line');
  hit('Line 12'); expect(document.activeElement).toBe($('title'));
  hit('Stuck?'); expect(message()).toBe('Which number means off?'); hit('Stuck?'); expect(message()).toContain('change the 1 to a 0');
});

test('a tab that was in the background does not leap ahead', () => {
  hit('Open the door lantern', 'Run'); app.tick(3600); expect($('clock').textContent).toBe('0.1 s');
});

test('a program that crashes says so, and can be started again', () => {
  hit('Open the door lantern'); type('sleep_ms(500);', 'int a = 1 / 0;'); hit('Load'); wait(0.2);
  expect(status()).toBe('The chip has crashed.'); expect(message()).toContain('divides by zero');
  hit('One line'); expect(message()).toContain('Press Restart'); hit('Restart'); expect(find('Pause')).toBeDefined();
});

test('if the browser will not save, the game still works and says so once', () => {
  refuse = true; hit('Open the door lantern'); type('// on', '// a'); expect(message()).toContain("won't save");
  type('// a', '// b'); expect(message()).toBe(''); type(...FIX.lantern); hit('Load', 'Back to the lighthouse'); expect(room.awake).toEqual(['lantern']);
});

test('starting over clears everything, in every tab', () => {
  mend('lantern'); hit('Back to the lighthouse');
  const old = app; load(); hit('Start over'); document.querySelector<HTMLDialogElement>('#start-over')!.querySelectorAll('button')[1]!.click();
  expect(title()).toBe('The lighthouse is asleep'); expect(saved().machines).toEqual({}); expect(old).not.toBe(app);
});

test('"Start over" in another tab clears the mat this one has open', () => {
  hit('Open the door lantern'); stored = JSON.stringify({ ...emptySave, run: 99 }); type('// on', '// a');
  expect(message()).toContain('started over in another tab'); expect(code().value).toContain('// on');
});

test('what is typed only ever goes on the page as text', () => {
  hit('Open the door lantern'); type('// on', '<img src=x onerror=alert(1)>');
  expect($('ink').querySelector('img')).toBeNull(); expect($('ink').textContent).toContain('<img');
  expect(rich('a **b** `c < d` e').map(n => [n.nodeName, n.textContent])).toEqual([['#text', 'a '], ['B', 'b'], ['#text', ' '], ['CODE', 'c < d'], ['#text', ' e']]);
});

test('the strip draws every change, even one too quick to see', () => {
  const chip = (...changes: number[]) => ({ now: 1e6, level: () => (changes.length % 2) as 0 | 1, edges: changes.map((t, i) => ({ at: t * 1000, pin: 15, level: ((i + 1) % 2) as 0 | 1 })) });
  expect(trace(chip(), 15, 1)).toBe('M0 34H600');
  expect(trace(chip(500), 15, 1)).toBe('M0 34H300V6H600');
  expect(trace(chip(250, 500, 500.04), 15, 1)).toBe('M0 34H150V6H300V34V6H600'); // a dip far thinner than the pen
  expect(trace({ ...chip(500), now: 2e6 }, 15, 1)).toBe('M0 6H600'); // it changed before the paper starts
  expect(lasted(chip(250, 500, 500.04), 15)).toBe('on 250 ms, off 0.04 ms');
  expect(lasted(chip(250), 15)).toBe('');
});
