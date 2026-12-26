// @vitest-environment happy-dom
import { beforeEach, expect, test } from 'vitest';
import page from '../../index.html?raw';
import { openStore } from '../../../src/save/store';
import type { MachineId } from '../game/game';
import { FLOORS } from '../machines/lighthouse';
import { ENGINE_ROOM, LAMP_ROOM, RADIO_ROOM, WATCH_ROOM } from '../machines/testing';
import { alsoNeeds, buildFile, kitFor } from './board';
import { LAMPS } from '../machines/shared';
import { emptySave, merge, parse, type Save } from '../save/record';
import type { TowerState } from '../scene/towerView';
import { createApp, type App, type LightStage } from './app';
import { busLines, counterLines, holding, letterOf, messagesIn, piecesOf, turnsOf, verdict } from './figures';
import { rich } from './panel';
import { graph, lasted, trace } from './strip';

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
type Engine = 'winch' | 'motor' | 'pump' | 'crane';
type Signal = 'radio' | 'chart' | 'link' | 'logbook';
type Watch = 'desk' | 'ships' | 'harbour' | 'beacon';
type Keeps = 'controller' | 'remote' | 'fog' | 'great';
type Repair = Exclude<MachineId, 'mooring' | 'egg' | 'station' | 'hoist' | 'buoys' | 'winter' | 'own' | Engine | Signal | Watch | Keeps>;
const FIX: Record<Repair, [string | RegExp, string]> = {
  lantern: [/1\);  \/\/ off/, '0);  // off'], bell: ['if (gpio', 'if (!gpio'], slipway: ['    sleep_ms(10);', '    was = pressed;\n    sleep_ms(10);'], foghorn: ['i <= count', 'i < count'],
  reading: ['slice, 4)', 'slice, 99)'], wind: ['0x90', '0x48'], log: [/19200([^]*)total = rain/, '9600$1total += rain'],
  thermometer: [/int raw = adc_read\(\);\n    int mv = raw \* 3300 \/ 4096;\n.*\n([^]*)degrees \* 10/, 'int sum = 0;\n    for (int i = 0; i < 64; i++) sum += adc_read();\n    int mv = sum * 3300 / 64 / 4096;\n$1mv - 500'],
  tide: ['bit == 1', 'bit != 0'], signal: ['gpio_out = 1', 'gpio_set = 1'],
  clock: [/( {2}while \(true\) \{[^]*?\n) {4}sleep_ms\(990\);/, '  uint32_t last = time_us_32();\n$1    while (time_us_32() - last < 1000000) { }\n    last += 1000000;'],
  counter: [/visitors\+\+;\n\}([^]*)EDGE_FALL,/, 'uint32_t now = time_us_32();\n  if (now - last > 50000 && (events & GPIO_IRQ_EDGE_FALL)) visitors++;\n  last = now;\n}$1EDGE_FALL | GPIO_IRQ_EDGE_RISE,'],
};
const LABEL: Record<Repair, string> = { lantern: 'Door lantern', bell: 'Doorbell', slipway: 'Slipway light', foghorn: 'Foghorn', tide: 'Tide board', signal: 'Harbour signal', clock: 'Striking clock', counter: 'Visitor counter', reading: 'Reading light', thermometer: 'Thermometer', log: 'Weather log', wind: 'Wind gauge' };
const mend = (id: Repair) => { hit(LABEL[id], 'Open it'); type(...FIX[id]); if (id === 'counter') type('void opened', 'uint32_t last = 0;\nvoid opened'); hit('Load'); };

beforeEach(() => { stored = null; refuse = false; clock = 0; load(); });

test('the first thing seen is the sleeping lighthouse, with one thing to open', () => {
  expect(title()).toBe('The lighthouse is asleep'); expect(room).toEqual({ floor: 'boathouse', next: 'lantern', awake: [], chips: {}, worlds: {} });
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

test('there are stairs up and down from the middle floor', () => {
  hit('Up to the clock room'); expect(find('Down to the boathouse')).toBeDefined(); hit('Up to the weather room');
  expect(title()).toBe('The weather room is all at sea'); expect($('body').textContent).toContain('easier once the boathouse is awake'); expect(room).toMatchObject({ floor: 'weather room', next: 'reading' });
  expect(find('Up to the engine room')).toBeDefined(); expect(find('Tide board')).toBeUndefined(); hit('Down to the clock room'); expect(room.floor).toBe('clock room');
});

const upstairs = () => hit('Up to the clock room', 'Up to the weather room');
test('all of the weather room can be mended, and the lighthouse runs it', () => {
  upstairs();
  for (const id of ['wind', 'log', 'thermometer', 'reading'] as const) { mend(id); expect(room.awake, id).toContain(id); hit('Back to the lighthouse'); }
  expect(title()).toBe('Four machines are awake'); expect($('body').textContent).toContain('a weather station');
  hit('Reading light', 'Press its button'); wait(1); expect(room.chips.reading!.level(15)).toBe(0.25);
  const breeze = room.chips.wind!.level(15); hit('Wind gauge', 'Blow on its sensor'); wait(3); expect(room.chips.wind!.level(15)).toBeGreaterThan(breeze + 0.3); expect(room.worlds.wind!.knots).toBeGreaterThan(30);
  wait(5); expect(room.chips.wind!.level(15)).toBeCloseTo(breeze, 1); // and it dies down
  hit('Weather log', 'Tip its bucket'); wait(4); expect(room.worlds.log!.printer!.text(room.chips.log!.now)).toMatch(/: 1 mm, total 1\n/);
});

const ENGINES: Record<Engine, string> = { winch: 'Boat winch', motor: 'Lamp motor', pump: 'Oil pump', crane: 'Supply crane' };
const engineRoom = () => { upstairs(); hit('Up to the engine room'); }, repair = (id: Engine) => { hit(ENGINES[id], 'Open it'); for (const swap of ENGINE_ROOM[id]!) type(...swap); hit('Load'); }, says = () => [...$('tags').children].map(t => t.textContent);
test('all of the engine room can be mended, and the lighthouse runs it', () => {
  engineRoom(); expect(title()).toBe('The engine room has seized up'); expect(find('Up to the radio room')).toBeDefined(); expect(room).toMatchObject({ floor: 'engine room', next: 'winch' });
  for (const id of ['crane', 'pump', 'motor', 'winch'] as const) { repair(id); expect(room.awake, id).toContain(id); hit('Back to the lighthouse'); }
  expect(title()).toBe('Four machines are awake'); expect($('body').textContent).toContain('a lifeboat hoist'); expect(room.next).toBe('hoist');
  hit('Boat winch', 'Press its button'); wait(5); expect(room.worlds.winch!.place).toBe(1); expect(room.chips.winch!.level(15)).toBe(0);
  const steady = room.worlds.motor!.speed!; hit('Lamp motor', 'Blow on the lens'); wait(0.7); expect(room.worlds.motor!.speed).toBeLessThan(steady - 15); wait(3); expect(room.worlds.motor!.speed).toBeGreaterThan(190);
  hit('Oil pump', 'Put foam on its gauge'); wait(3); expect(room.worlds.pump!.foam).toBe(true); expect(room.chips.pump!.restarts).toBeGreaterThan(0); wait(20); expect(room.worlds.pump!.trouble).toBe(0); expect(room.worlds.crane!.done).toBeGreaterThan(25);
});

test('the plan lights up the state it is in, and says so', () => {
  hit('Open the door lantern'); for (const id of ['plan', 'stack']) expect($(id).hidden, id).toBe(true); hit('Back to the lighthouse'); engineRoom(); hit('Boat winch', 'Open it'); expect($('plan').hidden).toBe(false);
  const lit = () => [...$('plan').querySelectorAll('circle')].map(c => +c.classList.contains('on')).join(''); expect(lit()).toBe('000'); expect($('plan').getAttribute('aria-label')).toContain("hasn't started yet");
  hit('Run'); wait(0.3); expect(lit()).toBe('100'); hit('Button'); wait(0.5); expect(lit()).toBe('010'); expect($('plan').getAttribute('aria-label')).toBe('The plan. From waiting to hauling when the button is pressed. From hauling to home when the boat is home. From home to waiting when the boat has gone. The program is at hauling now.');
  wait(6); expect(says()).toEqual(['Switch: shut', 'pin 9: 0', 'Button: up', 'pin 14: 1', 'Boat: still pulling', 'pin 15: 1']);
});

test('the stack is drawn as it fills, and turns into a crash report', () => {
  engineRoom(); hit('Supply crane', 'Open it', 'Run'); wait(3.2); expect($('stack-says').textContent).toBe('The stack is holding 584 of 2048 bytes.'); expect($('stack-bar').children).toHaveLength(5); expect($('counter').hidden).toBe(true);
  wait(12); expect(status()).toBe('The chip has crashed.'); expect(find('Run')).toBeDefined(); expect($('stack-says').textContent).toBe('Crash report. The stack held 2024 of 2048 bytes.'); expect($('stack').classList.contains('crashed')).toBe(true);
  expect([...$('stack-calls').children].map(c => c.textContent)).toEqual(['lift \u00d7 14, at line 33: 144 bytes each', 'main, at line 39: 8 bytes']);
  expect(holding([{ name: 'main', line: 9, bytes: 8 }, { name: 'f', line: 3, bytes: 16 }, { name: 'f', line: 4, bytes: 16 }])).toEqual(['f, at line 4: 16 bytes', 'f, at line 3: 16 bytes', 'main, at line 9: 8 bytes']);
});

test('a speed is drawn as a graph, against the line it should keep to', () => {
  expect(graph([{ at: 0, value: 9 }, { at: 1e6, value: 0 }, { at: 1.5e6, value: 0.5 }, { at: 2e6, value: 1 }], 2e6, 1, 1, 0.5)).toEqual({ line: 'M0.0 37.0L300.0 20.0L600.0 3.0', wants: 'M0 20.0H600' }); // what's older than the paper is left out
  engineRoom(); hit('Lamp motor', 'Open it', 'Run'); wait(3); expect($('strip').textContent).toMatch(/The speed of the lens (99|100|101)%/); expect(says().slice(0, 2)).toEqual(['Lens: calm', 'pin 13: ticking']); expect($('strip').querySelector('.wants')!.getAttribute('d')).toMatch(/^M0 [\d.]+H600$/);
});

test('a part can be broken from the card, and mended from the same button', () => {
  engineRoom(); hit('Lifeboat hoist', 'Design it'); type('// what should happen now?', 'if (pressed) lifting = true;\n    if (top) lifting = false;\n    gpio_put(HOIST, lifting);'); type('  while (true) {', '  bool lifting = false;\n  while (true) {'); hit('Load');
  expect(title()).toBe('Now break something'); hit('Break the top switch'); expect(says()[0]).toBe('Switch: cut'); expect(message()).toContain('wire is cut'); expect(focused()).toBe('Mend the top switch');
  hit('Button'); wait(7); expect(says()[4]).toBe('Boat: rope snapped'); hit('Jam the boat'); expect(says()[0]).toBe('Switch: open'); expect(find('Free the boat')).toBeDefined(); expect(find('Break the top switch')).toBeDefined(); // only one at a time
  hit('Free the boat'); expect(message()).toBe('Good as new.'); hit('Reset'); expect(title()).toBe('A hoist you can trust');
});

test('the line under the program says how often the watchdog has stepped in', () => {
  engineRoom(); repair('pump'); wait(9); expect(status()).toBe('Running. The watchdog has restarted it once.'); expect(message()).toBe('The watchdog ran out, and started the chip again from the top.');
  type('(1000, true)', '(50, true)'); hit('Load'); wait(1); expect(status()).toMatch(/^Running\. The watchdog has restarted it \d+ times\.$/);
});

const SIGNALS: Record<Signal, string> = { radio: "Ship's radio", chart: 'Chart recorder', link: 'Buoy link', logbook: 'Logbook' };
const radioRoom = () => { engineRoom(); hit('Up to the radio room'); }, tune = (id: Signal) => { hit(SIGNALS[id], 'Open it'); for (const swap of RADIO_ROOM[id]!) type(...swap); hit('Load'); };
test('all of the radio room can be mended, and the lighthouse runs it', () => {
  radioRoom(); expect(title()).toBe('The radio room is full of noise'); expect(find('Up to the watch room')).toBeDefined(); expect(room).toMatchObject({ floor: 'radio room', next: 'radio' });
  for (const id of ['logbook', 'link', 'chart', 'radio'] as const) { tune(id); expect(room.awake, id).toContain(id); hit('Back to the lighthouse'); }
  expect(title()).toBe('Four machines are awake'); expect($('body').textContent).toContain('a pair of buoys'); expect(room.next).toBe('buoys');
  wait(3); expect(room.worlds.radio!.printer!.text(room.chips.radio!.now)).toMatch(/^GANNET: .*\nPUFFIN: .*\nTERN: /); expect(room.worlds.chart!.chart!.total).toBeGreaterThan(2000); expect(room.chips.link!.level(15)).toBeCloseTo(room.worlds.link!.place!, 1);
  hit('Logbook', 'Press its button'); wait(1); hit('Press its button'); wait(1); expect(LAMPS.map(room.chips.logbook!.level)).toEqual([0, 0, 1, 0]);
});

test('a second buoy runs whatever is loaded, in the lighthouse as well', () => {
  radioRoom(); hit('Pair of buoys', 'Design it', 'Run'); expect(says()[0]).toBe('The other: not there yet'); wait(3); expect(says()[0]).toMatch(/^The other: (on|off)$/); expect($('strip').textContent).toContain("The other buoy's lamp");
  type('  while (true) {', '  int next = 0;\n  while (true) {'); type('// how will the two agree?', 'if (now >= next) { tell(now); next = now + 500; }\n    int theirs = hear();\n    if (theirs > now && theirs < now + 1000) ahead += theirs - now;'); hit('Load'); expect(title()).toBe('Pass between them');
  hit('Cut the connection'); expect(message()).toContain('neither can hear the other'); expect(find('Join it up again')).toBeDefined(); hit('Back to the lighthouse'); wait(4); expect(room.worlds.buoys!.other!.now).toBeGreaterThan(3e6);
});

test('letters that are waiting are drawn, with a mark where each number points', () => {
  hit('Open the door lantern'); for (const id of ['letters', 'chart', 'messages', 'flash']) expect($(id).hidden, id).toBe(true); hit('Back to the lighthouse'); radioRoom();
  hit("Ship's radio", 'Open it', 'Run'); wait(1.5); expect($('letters').getAttribute('aria-label')).toBe('letter has room for just one letter.'); expect($('cells').textContent).toBe('\u21b5'); expect($('printed').textContent).toContain('IME FOR TEA');
  for (const swap of RADIO_ROOM.radio!) type(...swap); hit('Load'); wait(0.75); expect($('letters-say').textContent).toMatch(/^ring has room for 64 letters\. in is at \d+\. out is at \d+\.$/); expect($('cells').children).toHaveLength(64); expect($('cells').textContent).toContain('PUFFIN'); expect(document.querySelectorAll('#cells .marked').length).toBeGreaterThan(0);
  expect([letterOf(65), letterOf(10), letterOf(7)]).toEqual(['A', '\u21b5', '\u00b7']);
});

test('the chart, the messages and the flash are drawn, and say what they show', () => {
  radioRoom(); hit('Chart recorder', 'Open it'); expect($('chart').getAttribute('aria-label')).toContain('Nothing has been drawn yet'); hit('Run'); wait(1); expect($('chart').querySelector('path')!.getAttribute('d')!.length).toBeGreaterThan(2000); expect($('counter').hidden).toBe(true); expect($('strip').children).toHaveLength(1);
  hit('Back to the lighthouse', 'Buoy link', 'Open it'); expect($('message-list').textContent).toBe('Nothing has been heard yet.'); hit('Run'); wait(1.35); expect($('message-list').lastElementChild!.textContent).toMatch(/^0x7E0x020x4[01]0x..0x..It adds up to 0x.., and the check says 0x..\.$/);
  hit('Back to the lighthouse', 'Logbook', 'Open it'); expect($('flash-list').textContent).toBe('Nothing has been saved yet.'); hit('Run', 'Sign in'); wait(0.5); expect($('flash-list').textContent).toMatch(/^BOOK0x010x000x5B0x..Rubbed out once\.$/);
  hit('Pull the plug'); wait(0.2); expect(status()).toBe('There is no power.'); expect(boxes()).toEqual({}); expect(message()).toContain('The plug is out'); hit('Plug it back in'); wait(0.2); expect(status()).toBe('Running.'); expect(says()).toContain('Visitors: 1');
});

test('messages are cut up at each ~, and added up', () => {
  const heard = [1, 0x7e, 2, 1, 44, 47, 0x7e, 2, 0].map((byte, i) => ({ at: i * 1000, byte, lost: false }));
  expect(messagesIn({ heard, now: 9000 })).toEqual([{ bytes: [1], over: true }, { bytes: [0x7e, 2, 1, 44, 47], over: true }, { bytes: [0x7e, 2, 0], over: false }]); expect(messagesIn({ heard, now: 20_000 }).at(-1)!.over).toBe(true);
  expect(verdict([0x7e, 2, 1, 44, 47])).toBe('It adds up to 0x2F, and the check says 0x2F.'); expect(verdict([0x7e, 2])).toBe('Most of it is missing.');
});

test('labels and the strip can say something in between', () => {
  upstairs(); mend('reading'); hit('Button'); wait(0.4); expect(says()).toEqual(['Button: up', 'pin 14: 1', 'Light: 25%', 'pin 15: 25%']); expect($('strip').textContent).toContain('Pin 15 light reads 25%');
  hit('Back to the lighthouse'); mend('thermometer'); wait(1); expect(says()[0]).toBe('Sensor: in the air'); expect(says()[1]).toBe('pin 26: 0.68 V'); expect(says()[2]).toMatch(/^Needle: 18\.[2-6] \u00b0C$/);
  expect($('strip').children).toHaveLength(1); // a voltage has no line on the strip
  hit('Back to the lighthouse', 'Wind gauge', 'Open it', 'Run'); wait(0.5); expect(says()[2]).toBe('Needle: 0.0 knots');
});

test('the counter, the bus and the paper are there when a program uses them, and say what they show', () => {
  hit('Open the door lantern'); for (const id of ['counter', 'bus', 'printout', 'stop']) expect($(id).hidden, id).toBe(true);
  hit('Back to the lighthouse'); upstairs(); hit('Reading light', 'Open it'); expect($('counter').hidden).toBe(false); expect($('bus').hidden).toBe(true);
  hit('Run', 'Button'); wait(0.4); expect($('counter-says').textContent).toBe('It counts from 0 to 4, and the level is 25. So pin 15 is on all of the time.'); expect($('counter').classList.contains('over')).toBe(true);
  hit('Back to the lighthouse', 'Wind gauge', 'Open it'); expect($('bus-quiet').textContent).toBe('Nothing has been said yet.'); hit('Run'); wait(0.3);
  expect($('bus').getAttribute('aria-label')).toBe('The bus. 0x10, write, nobody answered. 0x10, read, nobody answered.');
  type(...FIX.wind); hit('Load'); wait(0.3); expect($('bus').getAttribute('aria-label')).toBe('The bus. 0x48, write, answered, 0x01. 0x48, read, answered, 0x00, 0x7D.');
  hit('Back to the lighthouse', 'Weather log', 'Open it'); expect($('printed').textContent).toBe('Nothing on it yet.'); type(...FIX.log); hit('Load', 'Rain bucket'); wait(3.3); expect($('printed').textContent).toBe('Hour 1: 1 mm, total 1\n');
});

test('the program can be stopped at a line, by its number or from the keyboard', () => {
  upstairs(); hit('Wind gauge', 'Open it');
  const at = (line: number) => { const i = code().value.split('\n').slice(0, line - 1).join('\n').length + 1; code().setSelectionRange(i, i); };
  at(34); hit('Stop here'); expect(message()).toBe('It will stop when it gets to line 34.'); expect([...$('ink').children].findIndex(l => l.classList.contains('stop')) + 1).toBe(34);
  hit('Run'); wait(0.4); expect(find('Run')).toBeDefined(); expect(message()).toBe('It has stopped at line 34, as you asked.'); expect(marked()).toBe(34);
  at(31); hit('Stop here'); expect(message()).toBe('Nothing runs on line 31. It will stop when it gets to line 32.');
  type('0x90', '0x48'); expect(document.querySelector('.stop')).toBeNull(); hit('Stop here'); expect(message()).toContain('Load the sheet first');
});

test('the drawings are true to what they draw', () => {
  expect(counterLines({ wrap: 99, level: 50 }).pin).toBe('M0 98H50V118H100V98H150V118H200V98H250V118H300'); // half on, half off, three times
  expect(counterLines({ wrap: 4, level: 25 })).toMatchObject({ level: 'M0 14H300', pin: 'M0 98H300' }); expect(counterLines({ wrap: 99, level: 0 }).pin).toBe('M0 118H300');
  const m = { at: 0, lasts: 1, address: 0x48, reads: true, answered: true, bytes: [1, 0x2c] };
  expect(piecesOf(m)).toEqual(['0x48', 'read', 'answered', '0x01', '0x2C']); expect(busLines(m).scl.match(/V4/g)!.length).toBe(30); // a start, 27 bits, and a stop
  const steps = { now: 1e6, level: () => 0.75, edges: [{ at: 250_000, pin: 15, level: 0.25 }, { at: 500_000, pin: 15, level: 0.75 }] }; expect(trace(steps, 15, 1)).toBe('M0 34H150V27H300V13H600'); // off, then a quarter, then three quarters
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

const WATCHES: Record<Watch, string> = { desk: 'Watch desk', ships: 'Ship counter', harbour: 'Harbour alarm', beacon: 'Storm beacon' };
const watchRoom = () => { radioRoom(); hit('Up to the watch room'); }, keepWatch = (id: Watch) => { hit(WATCHES[id], 'Open it'); for (const swap of WATCH_ROOM[id]!) type(...swap); hit('Load'); };
const lanes = () => [...$('job-list').children].map(li => [li.children[0]!.textContent, li.children[1]!.textContent]);
test('all of the watch room can be mended, and the lighthouse runs it', () => {
  watchRoom(); expect(title()).toBe("The watch room can't keep up"); expect(find('Up to the lamp room')).toBeDefined(); expect(room).toMatchObject({ floor: 'watch room', next: 'desk' });
  for (const id of ['beacon', 'harbour', 'ships', 'desk'] as const) { keepWatch(id); expect(room.awake, id).toContain(id); hit('Back to the lighthouse'); }
  expect(title()).toBe('Four machines are awake'); expect($('body').textContent).toContain('a winter buoy'); expect(room.next).toBe('winter');
  wait(3); expect(room.worlds.ships!.printer!.text(room.chips.ships!.now)).toMatch(/^8 \+ 8 = 16\n/); expect(room.worlds.beacon!.days).toBeGreaterThan(30); heard = [];
  hit('Watch desk', 'Press its button'); wait(0.1); expect(room.chips.desk!.level(15)).toBe(1); hit('Harbour alarm', 'Press its button'); wait(2.5); expect(heard.filter(e => e === 'horn').length).toBeGreaterThan(2);
});

test('the timeline shows who has the chip, and who is waiting for whom', () => {
  hit('Open the door lantern'); expect($('jobs').hidden).toBe(true); hit('Back to the lighthouse'); watchRoom();
  hit('Watch desk', 'Open it', 'Run'); wait(1); expect($('jobs').hidden).toBe(false); expect($('jobs-say').textContent).toContain('one thing at a time'); expect(lanes()).toEqual([]);
  for (const swap of WATCH_ROOM.desk!) type(...swap); hit('Load'); wait(4); expect($('jobs-say').textContent).toBe('Who has had the chip, and when'); const [quick, slow] = lanes(); expect(quick![0]).toBe('button'); expect(quick![1]).toMatch(/^running for (under 1|[1-3])% of the time$/); expect(slow![1]).toMatch(/^running for [23]\d% of the time$/);
  expect(document.querySelectorAll('#job-list path')[0]!.getAttribute('d')!.length).toBeGreaterThan(3000); hit('Back to the lighthouse', 'Harbour alarm', 'Open it', 'Run'); wait(2.05); hit('Alarm'); wait(2);
  expect(lanes()).toEqual([['fog', 'has horn, waiting for lamp'], ['ship', 'has lamp, waiting for horn']]); expect(document.querySelectorAll('#job-list .stuck')).toHaveLength(2);
  hit('Pause', 'One line'); expect(message()).toBe('Nobody can go on. fog is waiting for lamp, and ship has it. ship is waiting for horn, and fog has it.'); expect(title()).toBe('After you. No, after you.');
});

test('the columns of the timeline are as tall as the time that a job had', () => {
  const turns = [{ at: 0, core: 0 as const, name: 'a' }, { at: 1.5e6, core: 0 as const, name: 'b' }, { at: 2e6, core: 1 as const, name: 'c' }, { at: 2.505e6, core: 0 as const, name: null }];
  const { bars, share } = turnsOf({ turns, now: 3e6 }, 'b', 0, 3); expect(share).toBeCloseTo(0.335, 3); expect(bars.match(/M/g)).toHaveLength(101); expect(bars).toMatch(/^M150 26V2h1V26z/); expect(bars).toMatch(/M250 26V14h1V26z$/); // the last one had it for half of that moment
  expect(turnsOf({ turns, now: 3e6 }, 'c', 1, 3).share).toBeCloseTo(1 / 3, 3); expect(turnsOf({ turns: [], now: 0 }, 'a', 0, 3)).toEqual({ bars: '', share: 0 });
  for (let now = 4e6; now < 4.2e6; now += 3333.3) expect(turnsOf({ turns: [{ at: 0, core: 0, name: 'a' }, { at: 2.1e6, core: 0, name: 'a' }], now }, 'a', 0, 4).bars.match(/V2h/g)).toHaveLength(300); // awkward moments leave no gaps
});

test('a battery has a line of its own, and says how long it would last', () => {
  watchRoom(); hit('Storm beacon', 'Open it', 'Run'); wait(6); expect(says()[2]).toBe('Battery: 7 days'); expect(says()[3]).toBe('VSYS: 20.0 mA'); expect($('strip').textContent).toContain('Current 20 mA'); expect($('strip').textContent).not.toContain('undefined');
  for (const swap of WATCH_ROOM.beacon!) type(...swap); hit('Load'); wait(8); expect(says()[2]).toMatch(/^Battery: \d weeks$/); expect(says()[3]).toBe('VSYS: 1.3 mA'); expect($('strip').textContent).toContain('Current 1.3 mA');
});

const KEEPS: Record<Keeps, string> = { controller: 'Lens controller', remote: 'Remote switch', fog: 'Fog detector', great: 'Great lamp' };
const lampRoom = () => { watchRoom(); hit('Up to the lamp room'); }, keep = (id: Keeps) => { hit(KEEPS[id], 'Open it'); for (const swap of LAMP_ROOM[id]!) type(...swap); hit('Load'); }, lit = () => room.chips.great!.level(15);
test('all of the lamp room can be mended, and the great lamp shines in the lighthouse', () => {
  lampRoom(); expect(title()).toBe('The top of the lighthouse'); expect(find('Up to')).toBeUndefined(); expect(nameOf(find('Great lamp')!)).toBe('Great lamp, broken'); expect(nameOf(find('New machine')!)).toBe('New machine, not made yet');
  for (const id of ['great', 'fog', 'remote', 'controller'] as const) { keep(id); expect(room.awake, id).toContain(id); hit('Back to the lighthouse'); }
  expect(title()).toBe('Four machines are awake'); expect(room.next).toBe('own'); wait(1); expect(lit()).toBe(1); wait(15); expect(lit()).toBe(1); // it's always evening here
  const { place } = room.worlds.great!; wait(4); expect(Math.abs(room.worlds.great!.place! - place!)).toBeCloseTo(0.5, 1); expect(room.chips.controller!.handed).toMatchObject({ version: 1 });
  hit('Remote switch', 'Press the remote'); wait(0.4); expect(room.chips.remote!.level(15)).toBe(1); wait(12); expect(room.chips.remote!.level(15)).toBe(1); // whatever the stranger says
});

test('what is in the flash is told as programs, and as a message is told by its number and its seal', () => {
  lampRoom(); hit('Lens controller', 'Open it', 'Run'); wait(1); const flash = () => [...$('flash-list').children].map(l => l.textContent); expect(flash()).toEqual(['0x0This program. It always goes first.', 'APPVersion 1, all of it.']);
  expect(status()).toBe('The chip is running version 1 now. This program is over.'); expect(says()[4]).toBe('Lens: turning'); hit('One line'); expect(message()).toContain('This program is over'); hit('Run', 'Update'); wait(0.7); expect(flash()[1]).toBe('APPPart of a program.'); wait(1.5); expect(flash()[1]).toBe('APPVersion 2, all of it.');
  hit('Back to the lighthouse', 'Remote switch', 'Open it', 'Run'); wait(0.2); hit('Remote'); wait(0.5); expect(says().slice(0, 3)).toEqual(['Remote: up', '', 'Radio: the keeper']); expect($('message-list').textContent).toMatch(/Number 254 says on\. Its seal is [\dA-F]{2}( [\dA-F]{2}){3}\.$/);
  expect([...document.querySelectorAll<HTMLElement>('#tags .pin')].map(t => t.hidden)).toEqual([true, false, false]); // nothing joins the remote to the board
});

test('one part of the great lamp can be tried, and the sheet says that it is waiting', () => {
  lampRoom(); hit('Great lamp', 'Open it'); type('(slice, 99)', '(slice, 999)'); const mine = code().value; hit('Only the lamp'); expect(code().value).toBe(mine); expect(title()).toBe('Nothing wrong here'); expect(status()).toBe('The chip is trying one part alone. Your sheet is just as you left it.');
  wait(0.5); expect(says()[4]).toBe('Great lamp: on'); expect(saved().machines.great!.sheet).toBe(mine); hit('Load'); expect(code().value).toBe(mine); expect(status()).toBe('Running.');
});

test('a machine of your own can be taken away and built', () => {
  lampRoom(); hit('New machine', 'Design it'); expect(checks()).toHaveLength(3); type('// what should it do?', 'gpio_put(LAMP, is_pressed());'); hit('Load'); expect(title()).toBe('Nobody has ever made this before');
  hit('Build it for real'); expect(($('board') as HTMLDialogElement).open).toBe(true); expect($('board-also').hidden).toBe(true); expect($('board-kit').textContent).toBe('target_link_libraries(your_project pico_stdlib hardware_adc)'); hit('Close'); expect(($('board') as HTMLDialogElement).open).toBe(false); expect(title()).toBe('Nobody has ever made this before');
  expect(kitFor('#include <stdio.h>\n#include "pico/stdlib.h"\n#include "hardware/pwm.h"\n  #include "hardware/adc.h"\n#include "pico/multicore.h"\n#include "hardware/pwm.h"')).toEqual(['pico_stdlib', 'hardware_adc', 'hardware_pwm', 'pico_multicore']);
  const needs = (...headers: string[]) => headers.map(h => `#include "${h}"`).join('\n'); expect(kitFor(needs('pico/stdlib.h', 'pico/mutex.h', 'pico/sleep.h', 'mbedtls/md.h', 'FreeRTOS.h', 'task.h', 'semphr.h', 'handover.h', 'hardware/structs/sio.h'))).toEqual(['pico_stdlib', 'FreeRTOS-Kernel-Heap4', 'hardware_sleep', 'pico_mbedtls', 'pico_sync']);
  expect(alsoNeeds(needs('pico/stdlib.h', 'hardware/adc.h', 'pico/mutex.h'))).toEqual([]); expect(alsoNeeds(needs('FreeRTOS.h', 'pico/sleep.h', 'handover.h')).map(n => n.split(' ')[0])).toEqual(['start_program', 'Tasks', 'pico/sleep.h']);
  expect(buildFile(needs('pico/sleep.h'))).toMatch(/sdk_import\.cmake\)\ninclude\(pico_extras_import\.cmake\)\n\nproject/); expect(buildFile(needs('FreeRTOS.h'))).toMatch(/pico_sdk_init\(\)\ninclude\(FreeRTOS_Kernel_import\.cmake\)\n\nadd_executable/);
  type('#include "hardware/adc.h"', '#include "hardware/adc.h"\n#include "pico/sleep.h"'); hit('Load'); hit('Build it for real'); expect($('board-also').hidden).toBe(false); expect($('board-also').textContent).toContain('pico-extras'); expect($('board-kit').textContent).toContain('hardware_adc hardware_sleep'); hit('Close');
  expect(buildFile('#include "pico/stdlib.h"')).toMatch(/pico_sdk_init\(\)\n\nadd_executable\(my_machine main\.c\)\ntarget_link_libraries\(my_machine pico_stdlib\)\npico_add_extra_outputs\(my_machine\)\n$/);
});

// for a screen reader, and for somebody who can't use a mouse
const told = () => $('told').textContent, where = () => $('where').textContent;
test('what a screen reader hears after each line: what the line did, and then the words of the next one', async () => {
  hit('Open the door lantern'); expect(told()).toBe('Next is line 6: gpio_init(LANTERN);');
  const order: string[] = []; for (const id of ['message', 'told']) new MutationObserver(() => order.push(id)).observe($(id), { childList: true, characterData: true, subtree: true });
  hit('One line'); await new Promise(r => setTimeout(r)); expect(order).toEqual(['message', 'told']); expect(message()).toBe('Line 6 ran, and nothing changed.'); expect(told()).toBe('Next is line 7: gpio_set_dir(LANTERN, GPIO_OUT);');
  hit('Run'); expect(told()).toBe(''); wait(1.2); hit('Pause'); expect(told()).toMatch(/^Next is line \d+: \S/);
  type('500', '400'); expect(told()).toBe(status()); expect(told()).toContain('The chip still has the old program');
});
test("a choice that's only a line number says what is on that line", () => {
  hit('Open the door lantern', 'Run'); wait(2.5); hit(...Array(6).fill('One line')); expect(title()).toBe('Which line is wrong?');
  expect(nameOf(find('Line 12')!)).toBe('Line 12: gpio_put(LANTERN, 1);  // off'); expect(find('Line 12')!.textContent).toBe('Line 12'); expect($('announce').textContent).toMatch(/^Which line is wrong\? /);
});
test('the sheet opens at its first line, and says which line the cursor is on whenever that changes', () => {
  hit('Open the door lantern'); expect(code().selectionStart).toBe(0);
  const go = (line: number, by: string) => { const at = code().value.split('\n').slice(0, line - 1).join('\n').length + +(line > 1); code().setSelectionRange(at, at); code().dispatchEvent(new Event(by)); };
  go(1, 'focus'); expect(where()).toBe('Line 1'); go(9, 'keyup'); expect(where()).toBe('Line 9');
  code().dispatchEvent(new Event('blur')); expect(where()).toBe(''); go(9, 'focus'); expect(where()).toBe('Line 9');
});
test('holding Enter on the button keeps it down, as holding Space does', () => {
  hit('Doorbell', 'Open it', 'Run'); const press = find('Button')!, key = (kind: string, repeat = false) => !press.dispatchEvent(new KeyboardEvent(kind, { key: 'Enter', repeat, cancelable: true })), down = () => press.getAttribute('aria-pressed');
  expect(key('keydown')).toBe(false); press.click(); expect(down()).toBe('true');
  for (let i = 0; i < 5; i++) { if (!key('keydown', true)) press.click(); wait(0.05); expect(down()).toBe('true'); } // a browser clicks again for each repeat, unless it's told not to
  key('keyup'); wait(0.3); expect(down()).toBe('false');
});
test('the long pages open at their beginning', () => {
  for (const id of ['about-title', 'board-title']) { expect($(id).hasAttribute('autofocus'), id).toBe(true); expect($(id).getAttribute('tabindex'), id).toBe('-1'); }
});
test("the chart's words say whether there are steps in it", () => {
  const says = () => $('chart').getAttribute('aria-label');
  radioRoom(); hit('Chart recorder', 'Open it', 'Run'); wait(3); expect(says()).toMatch(/^The chart\. Waves, with \d+ sudden steps in them\.$/);
  hit('Back to the lighthouse'); tune('chart'); wait(3); expect(says()).toBe('The chart. Smooth waves, with no steps in them.');
});

/** Mends the slipway light and the clock, which is when the relief keeper gets to the first of them. */
const relief = () => { mend('slipway'); hit('Back to the lighthouse', 'Up to the clock room'); mend('clock'); hit('Back to the lighthouse'); };
const tapped = () => { hit('Press its button'); wait(0.2); const during = room.chips.slipway!.level(15); wait(1); return [during, room.chips.slipway!.level(15)]; };

test('an old machine goes wrong again, says so quietly, and can be mended', () => {
  relief(); expect(title()).toBe('One machine is awake'); expect($('body').textContent).toContain('the slipway light has gone wrong again'); expect(find('Open the tide board')!.classList.contains('main')).toBe(true);
  const mark = () => [...$('things').children].filter(t => t.classList.contains('again')).map(nameOf);
  hit('See the slipway light'); expect(room.floor).toBe('boathouse'); expect(title()).toBe('The slipway light has gone wrong again'); expect(focused()).toBe('The slipway light has gone wrong again'); expect($('note').textContent).toContain('lean on the button');
  expect(mark()).toEqual(['Slipway light, mended, but it has gone wrong again']); expect(room.awake).toContain('slipway');
  expect(tapped()).toEqual([1, 0]); // it only follows the button now
  hit('Open it'); expect(at).toBe('mat'); expect(title()).toBe('What have they changed?'); expect(code().value).toContain('pressed != was');
  type('pressed != was', 'pressed && was'); hit('Load'); expect(title()).toBe('Not quite'); hit('Back to the lighthouse', 'Slipway light', 'Open it'); expect(code().value).toContain('pressed && was');
  hit('Reset'); expect(code().value).toContain('pressed != was'); type('pressed != was', 'pressed && !was /* mine */'); hit('Load'); expect(heard).toContain('lit'); expect(title()).toBe('The slipway light works again');
  hit('Back to the lighthouse'); expect($('body').textContent).not.toContain('relief'); expect(mark()).toEqual([]); expect(saved().machines.slipway!.mended).toContain('/* mine */');
  hit('Slipway light'); expect(tapped()).toEqual([1, 1]); hit("Open the relief keeper's version"); expect(title()).toBe('The slipway light works again');
});

test('or the old program can be put back with one press, and nothing is lost', () => {
  relief(); const mine = saved().machines.slipway!; hit('See the slipway light', 'Put my program back');
  expect(title()).toBe('The slipway light works'); expect(tapped()).toEqual([1, 1]); expect(saved().machines.slipway).toEqual(mine);
  hit("Open the relief keeper's version"); expect(code().value).toContain('pressed != was'); hit('Run', 'Back to the lighthouse', 'Slipway light'); expect(title()).toBe('The slipway light works'); // looking doesn't break it again
  load(); hit('Slipway light', 'Open it again'); expect(code().value).toBe(mine.sheet);
});

test('a machine that was switched off stays off when the relief keeper has been', () => {
  hit('Up to the clock room'); for (const id of ['tide', 'reading'] as const) { if (id === 'reading') hit('Up to the weather room'); mend(id); hit('Back to the lighthouse'); }
  hit('See the tide board', 'Press its button'); expect(room.chips.tide).toBeDefined(); expect(title()).toBe('The tide board has gone wrong again');
  stored = JSON.stringify({ ...saved(), machines: { ...saved().machines, tide: { ...saved().machines.tide!, on: false } } }); load(); expect(room.chips.tide).toBeUndefined();
});

test('"Start over" in another tab takes a returning machine off the mat too', () => {
  relief(); hit('See the slipway light', 'Open it'); stored = JSON.stringify({ ...emptySave, run: 99 }); type('!= was', '== was');
  expect(message()).toContain('started over in another tab'); expect(code().value).toContain('pressed && !was'); expect(title()).toBe('Once for on, again for off');
  type('pressed && !was', 'pressed'); expect(Object.keys(saved().machines)).toEqual(['slipway']);
});
