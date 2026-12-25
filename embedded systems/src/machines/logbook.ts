// The logbook: it rubs out its only copy before it writes the new one, and that's when the power goes.
import { createChip, type Chip } from '../chip/chip';
import type { Program } from '../chip/compile';
import type { Choice, Machine } from '../game/game';
import { early, ending, asFound, BUTTON, LAMPS, mend, MS, numberOn, PICK, settledOn, whatIf } from './shared';

const program = `#include "pico/stdlib.h"
#include "hardware/flash.h"
#include "hardware/sync.h"

#define FIRST 10  // lamps on 10 to 13
#define BUTTON 14
#define BOOK 0x100000   // in the flash
#define SPARE 0x101000  // the next part

void show(int n) {
  for (int i = 0; i < 4; i++) {
    gpio_put(FIRST + i, (n >> i) & 1);
  }
}

void set_up() {
  for (int i = 0; i < 4; i++) {
    gpio_init(FIRST + i);
    gpio_set_dir(FIRST + i, GPIO_OUT);
  }
  gpio_init(BUTTON);
  gpio_pull_up(BUTTON);
}

// a count and its check, for the flash
void save(int place, int count) {
  uint8_t page[FLASH_PAGE_SIZE];
  page[0] = count;
  page[1] = count >> 8;
  page[2] = page[0] ^ page[1] ^ 0x5A;
  uint32_t was =
    save_and_disable_interrupts();
  flash_range_erase(place, 4096);
  flash_range_program(place, page, 256);
  restore_interrupts(was);
}

// the count that was saved, or -1
int load(int place) {
  const uint8_t *saved =
    (const uint8_t *)(XIP_BASE + place);
  int sum = saved[0] ^ saved[1] ^ 0x5A;
  if (saved[2] != sum) return -1;
  return saved[0] | saved[1] << 8;
}

int main() {
  set_up();
  int count = load(BOOK);
  if (count < 0) count = 0;  // blank
  show(count);
  while (true) {
    while (gpio_get(BUTTON)) { }
    count++;
    save(BOOK, count);
    show(count);
    while (!gpio_get(BUTTON)) { }
    sleep_ms(20);
  }
}`;
const ERASES = 33; // the line that rubs out
const twoCopies = (s: string) => s
  .replace('  if (count < 0) count = 0;  // blank', '  int other = load(SPARE);\n  if (other > count) count = other;\n  if (count < 0) count = 0;  // blank')
  .replace('    save(BOOK, count);', '    if (count % 2) save(SPARE, count);\n    else save(BOOK, count);');

const press = (chip: Chip) => { chip.hold(BUTTON, true); chip.run(150 * MS); chip.hold(BUTTON, false); chip.run(150 * MS); };
/** Signs so many people in, with the power going out during the last one, and says what the book remembers. */
function storm(program: Program, people: number, during: 'erase' | 'write' | null): number {
  const chip = createChip(program);
  chip.run(300 * MS);
  for (let i = 1; i < people; i++) press(chip);
  if (during) chip.cut(during);
  press(chip);
  if (!during) { chip.run(100 * MS); chip.cut(); chip.run(200 * MS); chip.power(); }
  chip.run(1500 * MS);
  return chip.stopped?.crashed ? -1 : settledOn(chip);
}

const PLUG: Choice = { label: 'Pull the plug', breaks: { part: 'plug', says: 'The plug is out. Everything the chip was only thinking about has gone.', mend: 'Plug it back in' } };
const STORM: Choice = { label: 'Wait for a storm', breaks: { part: 'storm', says: 'A storm is coming. The power will go out the next time somebody signs in.', mend: '' } };

export const logbook: Machine = {
  id: 'logbook',
  name: 'logbook',
  note: "It counts everybody who has ever signed in. It got through three power cuts without a scratch. Then came the storm, and it says nobody has ever been here.",
  program,
  parts: [{ kind: 'button', name: 'Sign in', pins: [BUTTON] }, { kind: 'board', name: 'Visitors', pins: LAMPS }],
  canStop: true,
  shows: 'flash',
  seconds: 5,
  whatIf: ['muddled'],
  trial(got) {
    const chip = createChip(got);
    chip.run(300 * MS);
    if (chip.stopped?.crashed) return 'crashes';
    if (settledOn(chip)) return 'starts wrong';
    for (let n = 1; n <= 5; n++) { press(chip); if (settledOn(chip) !== n) return chip.stopped?.crashed ? 'crashes' : 'miscounts'; }
    const calm = [2, 3, 5].map(n => storm(got, n, null));
    if (calm.every(n => n <= 0)) return 'forgets';
    if (calm.join() !== '2,3,5') return 'muddled';
    for (const during of ['erase', 'write'] as const) {
      for (const people of [3, 4, 5]) {
        const left = storm(got, people, during);
        if (left !== people && left !== people - 1) return left <= 0 ? 'loses' : left < people ? 'old news' : 'muddled';
      }
    }
    return 'works';
  },
  instead: trial => ({
    loses: 'It still loses everything if the power goes at the wrong moment.',
    'old news': "Nearly. After a storm it does remember something, but it's an old number, and newer ones had been saved.",
    forgets: "Now it forgets everything, every time the power goes.",
    muddled: 'Now the number that comes back after a power cut is wrong.',
    miscounts: "Now it doesn't count one for each person who signs in.",
    'starts wrong': "Now a new book doesn't start from nothing.",
    crashes: 'Now the chip crashes.',
  })[trial] ?? '',
  notice: g => (asFound(g) && g.chip.powered ? [...(g.did.has('counted') && g.chip.outages > 0 && g.chip.memory().find(m => m.name === 'count')?.value === 0 ? ['watched'] : []), ...(numberOn(g.chip) >= 2 ? ['counted'] : []), ...(g.trail.includes(ERASES) ? ['found'] : [])] : []),
  manual: {
    about: "Flash is memory that lasts when the power goes. It's slow to change, and it wears out in the end.",
    entries: [
      ['flash_range_erase(place, 4096)', "Rubs out one part of the flash. Every bit in it turns to 1, so every byte is 0xFF. It can't be done to less than 4096 bytes at a time, and it takes a few hundredths of a second."],
      ['flash_range_program(place, page, 256)', "Writes a page of 256 bytes. It can turn a 1 into a 0, but never a 0 into a 1. That's why it has to be rubbed out first. It takes less than a thousandth of a second."],
      ['load(place)', "Gives back the number that was saved there. If the check doesn't add up, because the place is blank or was only half written, it gives back -1."],
      ['BOOK and SPARE', "Two parts of the flash, well away from where the program is kept. Only BOOK is being used."],
      ['How long it lasts', 'Each part can be rubbed out about 100,000 times.'],
      ['save_and_disable_interrupts()', "Nothing may interrupt while the flash is being changed, because that's where the program is read from."],
    ],
  },
  steps: [
    {
      id: 'watch',
      title: 'Nobody has ever been here',
      body: "Everyone who signs in is one more on the lamps, which count in binary. The number is kept in the chip's flash, so it should last without power. Press Run, and sign a few people in. Pull the plug, and put it back. Then wait for a storm, and sign in one more.",
      hints: ["The buttons on this card do the plug and the storm. When the storm is on its way, the next person to sign in is the one it catches.", 'Press Run. Press the Sign in label three times. Press Wait for a storm, then press Sign in again, and give it two seconds.'],
      choices: [PLUG, STORM],
      done: g => g.did.has('watched') || g.did.has('found'),
    },
    {
      id: 'find',
      title: 'When is it not written down?',
      body: 'Pulling the plug did no harm. The storm lost everything, and all it did was pick its moment. The flash is drawn under the program. Sign somebody in one line at a time, and watch it. Is there a moment when the number is nowhere at all?',
      hints: ['Saving takes two steps. What is in the flash after the first one?', `Put the cursor on line ${ERASES} and press Stop here. Press Run, and sign somebody in. When it stops, press One line, and look at the flash.`],
      choices: [PLUG, STORM],
      done: g => g.did.has('found'),
    },
    mend(
      'It rubs out before it writes',
      "It has to: writing can only turn 1s into 0s, so the old number must be rubbed out first. But that takes 45 ms, and all that time the number isn't in the flash at all. If the power goes then, it's gone. So never rub out your only copy. There's a second place, `SPARE`, that nobody is using. Save to one, then the other, turn and turn about. Whatever happens to one, the other still has the number from last time.",
      "When it starts, it should look in both places and take the newer one. The count only ever goes up, so that's the bigger one.",
      'After line 49, write int other = load(SPARE); if (other > count) count = other; Then in place of line 55, write if (count % 2) save(SPARE, count); else save(BOOK, count); and press Load.',
      {
        loses: ['Is it still rubbing out the only good copy? Which place did the last save go to?', 'Take turns: if (count % 2) save(SPARE, count); else save(BOOK, count);'],
        'old news': ['When it starts, how does it choose between the two?', 'Look in both, and keep the bigger number: int other = load(SPARE); if (other > count) count = other;'],
        muddled: ["Has the place always been rubbed out before it's written to?", 'save has to do both, in this order: flash_range_erase(place, 4096); then flash_range_program(place, page, 256);'],
        forgets: ['Is the number ever saved? And is it read back when the program starts?', 'main should begin with int count = load(BOOK); and call save each time the count goes up.'],
      },
    ),
    {
      id: 'works',
      title: 'Let it storm',
      body: "At every moment, one of the two places has a good number in it. The check is what tells you which: a half-written page doesn't add up. Plenty of things that can lose their power at any moment, from cars to cameras, save in ways like this. And taking turns has another use. Flash wears out, after about 100,000 goes, and this way each place gets only half of them.",
      hints: ['Try the storm again, a few times. The most it can cost is the last visitor.', PICK],
      choices: [PLUG, STORM, { label: "What if it doesn't rub out first?", did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf({
      body: "Rubbing out is slow, and it's what wears the flash away. Say `save` just writes the new number on top of the old one. What will be there after the next power cut?",
      hint: 'Writing can turn a 1 into a 0, but not a 0 into a 1. What do 2 and 4 have in common?',
      right: "A number that's wrong", wrong: ['The new number, much sooner', 'The old number'],
      how: "Take out the line that rubs out, and press Load. Sign in four people or more. Then pull the plug, and put it back.",
      howHints: ["It's the line with flash_range_erase.", 'Press Write it for me, then Load. Press Sign in four times. Then press Pull the plug, and Plug it back in.'],
      sheet: twoCopies(program.replace('  flash_range_erase(place, 4096);\n', '')),
      choices: [PLUG],
      seen: g => g.trial === 'muddled' && g.presses >= 3 && g.chip.powered && g.chip.outages > 0,
      answer: "It's wrong",
      because: "The new number was written over the old one, and only the bits that were 1 in both are left. Here, the check caught it, so the book went back to an older number or to nothing, and didn't show you nonsense. That check has now saved you twice. If you really want to rub out less often, there's a neat way: write each new number in the next page along, and rub out only when all sixteen are full.",
    }),
    ending('The book remembers'),
  ],
  early: early('The storm can do its worst'),
};
