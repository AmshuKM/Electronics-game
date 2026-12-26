// The lens controller: it rubs out the only program it has before the new one has come.
import { createChip, type Chip } from '../chip/chip';
import type { Program } from '../chip/compile';
import { readImage } from '../chip/image';
import type { Choice, Machine } from '../game/game';
import { HEARS } from './airwaves';
import { BUTTON, MOTOR, workshop } from './gallery';
import { asFound, early, ending, mend, MS, PICK, whatIf } from './shared';

const program = `#include "pico/stdlib.h"
#include "hardware/flash.h"
#include "hardware/sync.h"
#include "handover.h"

#define SEND 8
#define HEAR 9
#define BUTTON 14
#define APP 0x100000    // the program
#define SPARE 0x140000  // nothing yet
#define SIZE 1024       // of a program

uint8_t page[256];

void set_up() {
  gpio_init(BUTTON);
  gpio_pull_up(BUTTON);
  uart_init(uart1, 9600);
  gpio_set_function(
    SEND, GPIO_FUNC_UART);
  gpio_set_function(
    HEAR, GPIO_FUNC_UART);
}

// fetches a program, page by page
void receive(uint32_t place) {
  flash_range_erase(place, 4096);
  for (int n = 0; n < SIZE / 256; n++) {
    uart_putc(uart1, n);  // page n
    uart_read_blocking(
      uart1, page, 256);
    flash_range_program(
      place + n * 256, page, 256);
  }
}

// whether all of a program is there
bool is_whole(uint32_t place) {
  const uint8_t *code =
    (const uint8_t *)(XIP_BASE + place);
  uint8_t sum = 0;
  for (int i = 0; i < SIZE - 1; i++) {
    sum += code[i];
  }
  return code[SIZE - 1] == sum;
}

int main() {
  save_and_disable_interrupts();
  set_up();
  // held down: there's a new program
  if (!gpio_get(BUTTON)) {
    receive(APP);
  }
  start_program(APP);
}`;
const ERASES = 27; // the line that rubs out
export const TWO_PLACES: [string, string][] = [['    receive(APP);', '    receive(SPARE);'], ['  start_program(APP);', '  if (is_whole(SPARE)) {\n    start_program(SPARE);\n  }\n  start_program(APP);']];
/** The same, but a new program has two seconds to show that it works. */
export const ON_TRIAL: [string, string][] = [
  ['#include "handover.h"', '#include "handover.h"\n#include "hardware/watchdog.h"'], TWO_PLACES[0]!,
  ['  start_program(APP);', '  bool failed = watchdog_caused_reboot();\n  if (is_whole(SPARE) && !failed) {\n    watchdog_enable(2000, true);\n    start_program(SPARE);\n  }\n  start_program(APP);'],
];

const UPDATES = 1700; // milliseconds: more than enough for a whole program to come
/** Which program the chip is running, or 0 for none. */
const runs = (chip: Pick<Chip, 'handed' | 'stopped'>) => (chip.stopped ? 0 : chip.handed?.version ?? 0);
/** Turns the lens, then sends a new program. The power goes out so many milliseconds into it, if at all, and comes back. */
function send(chip: Chip, cut: number | null) {
  chip.hold(BUTTON, true);
  chip.run(Math.min(cut ?? UPDATES, 150) * MS);
  chip.hold(BUTTON, false);
  if (cut === null) return chip.run((UPDATES - 150) * MS);
  chip.run(Math.max(0, cut - 150) * MS);
  chip.cut();
  chip.run(100 * MS);
  chip.power();
  chip.run(400 * MS);
}
const fresh = (program: Program, garbled = false) => { const chip = createChip(program, workshop(garbled)); chip.run(400 * MS); return chip; };

const PLUG: Choice = { label: 'Pull the plug', breaks: { part: 'plug', says: "The plug is out. What's in the flash is all that's left.", mend: 'Plug it back in' } };
const STORM: Choice = { label: 'Wait for a storm', breaks: { part: 'storm', says: 'A storm is coming. The power will go out as soon as the next update starts.', mend: '' } };
const BAD: Choice = { label: 'Send a bad one next', breaks: { part: 'bad', says: "The next program they send will be whole. It just won't do anything.", mend: 'Send good ones again' } };

export const controller: Machine = {
  id: 'controller',
  name: 'lens controller',
  note: "They sent it a better program, by radio, from the mainland. Halfway through, the storm took the power out. The power came back. The lens didn't.",
  program,
  parts: [
    { kind: 'radio', name: 'Radio', pins: [HEARS], tells: (_, { onAir }) => [`Radio: ${onAir ? 'a program' : 'quiet'}`, !!onAir] },
    { kind: 'button', name: 'Update', pins: [BUTTON] },
    { kind: 'motor', name: 'Lens', pins: [MOTOR], tells: (_, { speed = 0 }) => [`Lens: ${speed < 0.05 ? 'still' : speed < 0.55 ? 'turning' : 'turning well'}`, speed > 0.05] },
  ],
  world: () => workshop(),
  canStop: true,
  shows: 'flash',
  sector(bytes) {
    const got = readImage(n => bytes[n]!);
    return got === 'none' ? 'Blank.' : got === 'half' ? 'Part of a program.' : got === 'damaged' ? "A program, but something in it isn't right." : `Version ${got.version}, all of it.`;
  },
  seconds: 5,
  whatIf: [],
  trial(got) {
    const chip = fresh(got);
    if (runs(chip) !== 1) return 'never starts';
    send(chip, null);
    if (runs(chip) !== 2) return runs(chip) ? 'old' : 'dies';
    chip.cut();
    chip.run(100 * MS);
    chip.power();
    chip.run(400 * MS);
    if (runs(chip) !== 2) return runs(chip) ? 'forgets' : 'dies';
    for (const cut of [20, 60, 250, 420, 700, 1000, 1130]) {
      const once = fresh(got);
      send(once, cut);
      if (!runs(once)) return 'dies';
      send(once, null); // and then all goes well
      if (runs(once) !== 2) return runs(once) ? 'gives up' : 'dies';
      send(once, cut);
      if (!runs(once)) return 'dies';
    }
    const garbled = fresh(got, true);
    send(garbled, null);
    if (!runs(garbled)) return 'swallows';
    garbled.cut();
    garbled.power();
    garbled.run(400 * MS);
    return runs(garbled) ? 'works' : 'swallows';
  },
  instead: trial => ({
    dies: "There's still a moment when it has no whole program to run. If the power goes then, it's dead.",
    'never starts': 'Now the lens never gets a program to run at all.',
    old: 'Now a new program arrives, and the old one goes on running.',
    forgets: 'Nearly. The new program runs, but only once. The next time the chip starts, the old one is back.',
    'gives up': "It's safe from storms now. But after one of them, it never takes a new program again.",
    swallows: 'Storms can do it no harm now. But if one byte of a program goes wrong on the way, it believes it, and crashes.',
  })[trial] ?? '',
  notice: g => (g.chip.handed?.version === 3 ? [`bad ${g.chip.outages}`] : g.loaded !== g.machine.program ? [] : [ // and how often the power had gone by then
    ...(g.chip.powered && g.chip.outages > 0 && g.chip.stopped?.crashed ? ['watched'] : []), ...(asFound(g) && g.trail.includes(ERASES) ? ['found'] : [])]),
  manual: {
    about: "This program is a bootloader: a small one that always runs first, and starts another. Both are in the flash. A program is only bytes, and these say where each one is kept.",
    entries: [
      ['0x000000', 'This program. It never changes itself.'],
      ['APP, 0x100000', 'The program that turns the lens.'],
      ['SPARE, 0x140000', 'Room for another. Nobody is using it.'],
      ['receive(place)', 'Rubs that place out. Then it asks for the new program and writes it there, 256 bytes at a time. It takes about a second.'],
      ['is_whole(place)', "Adds up everything that's there, and compares it with the sum that was sent along at the end. A blank place isn't whole, and nor is half a program."],
      ['start_program(place)', "Hands the chip over, for good. If there's no whole program there, it crashes. This name is made up: on a real Pico it's a few lines of the chip's own machine code."],
      ['The other program', 'Turns the lens. If its button is pressed, it starts the chip again, and that brings this one back.'],
    ],
  },
  steps: [
    {
      id: 'watch',
      title: 'The power came back. The lens didn\'t.',
      body: "Press Run. The program on this sheet starts another one, and that's what turns the lens. The Update button fetches a new version by radio. Try it once. Then press Reset, wait for a storm, and try it again.",
      hints: ["The button on this card brings the storm. It strikes as soon as an update starts.", 'Press Run, then Wait for a storm. Then press the Update label, and give it three seconds.'],
      choices: [STORM, PLUG],
      done: g => g.did.has('watched') || g.did.has('found'),
    },
    {
      id: 'find',
      title: 'What has it got left?',
      body: "What's in the flash is drawn under the program. Before the storm, there was a whole program there. Do an update again, a line at a time, and watch it. How long is the chip without a program?",
      hints: ['Receiving has two parts. Which of them comes first?', `Press Restart. Put the cursor on line ${ERASES} and press Stop here. Press the Update label. When it stops, press One line, and look at the flash.`],
      choices: [STORM, PLUG],
      done: g => g.did.has('found'),
    },
    mend(
      'It burned its only bridge',
      "It rubs out the old program first, and then asks for the new one. For a whole second there's nothing to run, and a second is plenty for a storm. The logbook had the same trouble, but this is worse: a lost number is a pity, and a chip with no program can't even ask for help. There's room for another program at `SPARE`. And there's a function on this sheet that nobody uses.",
      "Put the new one somewhere else, and leave the old one alone. Then, every time the chip starts, it has to choose between them.",
      'Make line 53 say receive(SPARE); Then, before start_program(APP); write if (is_whole(SPARE)) { start_program(SPARE); } and press Load.',
      {
        dies: ['Is there always one whole program somewhere? And does it check, before it starts one?', 'Receive into SPARE. Then: if (is_whole(SPARE)) { start_program(SPARE); } start_program(APP);'],
        forgets: ['It should choose every time it starts, and not only when the button is down.', 'Put if (is_whole(SPARE)) { start_program(SPARE); } outside the if that looks at the button, just before start_program(APP);'],
        old: ['Which place did the new program go to? And which one does it start?', 'Before start_program(APP); write if (is_whole(SPARE)) { start_program(SPARE); }'],
        swallows: ['How can it know that what came is what was sent?', 'Ask is_whole(SPARE) before starting it. If the answer is no, start APP.'],
        'gives up': ['After a storm, what does it do when the button is held?', 'if (!gpio_get(BUTTON)) { receive(SPARE); } should come first, every time.'],
      },
    ),
    {
      id: 'works',
      title: 'Let them send what they like',
      body: "The first program is never touched, so there's always something to go back to. And the new one is only started if every byte of it adds up. Nearly everything that updates itself keeps two places like this, from phones to cars. The small program that chooses is called a **bootloader**.",
      hints: ['Try an update in a storm, and then another without one.', PICK],
      choices: [STORM, PLUG, { label: "What if it's whole, but wrong?", did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf({
      body: "Say somebody on the mainland makes a mistake. The new program arrives whole, every byte of it. But it doesn't turn the lens, and it doesn't look at the button. You pull the plug, and put it back. What happens?",
      hint: 'Which program will the bootloader choose, and why?',
      right: 'The lens stays still', wrong: ['The old program comes back', 'The chip crashes'],
      how: 'Send it a bad one: use the button on this card, then press Update. When it has come, pull the plug, and put it back.',
      howHints: ['An update takes about a second.', 'Press Send a bad one next, then the Update label. Wait two seconds. Press Pull the plug, then Plug it back in.'],
      sheet: TWO_PLACES.reduce((s, [a, b]) => s.replace(a, b), program),
      choices: [BAD, PLUG],
      seen: g => g.chip.handed?.version === 3 && [...g.did].some(d => d.startsWith('bad ') && Number(d.slice(4)) < g.chip.outages),
      answer: 'It stays still',
      because: "Nothing is damaged. It's exactly what they sent, and they were wrong. So careful designs put a new program **on trial**. The bootloader starts a watchdog first. If the new program doesn't keep it happy, the chip starts again, and the old one gets its place back. You could write that here: you met watchdogs at the oil pump. The Pico's newer sibling does it by itself. That leaves one program that nothing can rescue, and it's this one. Get a bootloader right, and then leave it alone.",
    }),
    ending('It always has something to run', 'You found it by asking what would be left if the power went right now, and then asking again after every line.'),
  ],
  early: early("Whatever the storm does, there's a program to come back to"),
};
