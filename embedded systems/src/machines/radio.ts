// The ship's radio: every letter goes into the same one place, and the next lands on top of it.
import { createChip } from '../chip/chip';
import { createPrinter } from '../chip/world';
import type { Machine } from '../game/game';
import { HEARS, LAMP, ships } from './airwaves';
import { isReadable, PRINTER, SPEED } from './log';
import { asFound, early, ending, mend, MS, PICK, ran, stretches, whatIf } from './shared';

const program = `#include <stdio.h>
#include "pico/stdlib.h"
#include "hardware/irq.h"

#define RADIO 9
#define PRINTER 12
#define LAMP 15

volatile uint8_t letter;
volatile bool fresh = false;

// runs each time a letter comes in
void heard() {
  letter = uart_getc(uart1);
  fresh = true;
}

void set_up() {
  stdio_uart_init_full(
    uart0, 9600, PRINTER, -1);
  gpio_init(LAMP);
  gpio_set_dir(LAMP, GPIO_OUT);

  uart_init(uart1, 4800);
  uart_set_fifo_enabled(uart1, false);
  gpio_set_function(
    RADIO, GPIO_FUNC_UART);
  irq_set_exclusive_handler(
    UART1_IRQ, heard);
  irq_set_enabled(UART1_IRQ, true);
  uart_set_irq_enables(
    uart1, true, false);
}

int main() {
  set_up();
  while (true) {
    while (!fresh) { }
    fresh = false;
    uint8_t c = letter;
    printf("%c", c);

    // flash at the end of a message
    if (c == '\\n') {
      gpio_put(LAMP, 1);
      sleep_ms(60);
      gpio_put(LAMP, 0);
    }
  }
}`;
const FLASHES = 46; // the line that sleeps while the lamp is lit
const ringed = (size: number) => program
  .replace('volatile uint8_t letter;\nvolatile bool fresh = false;', `volatile uint8_t ring[${size}];\nvolatile int in = 0;  // next to fill\nint out = 0;  // next to use`)
  .replace('  letter = uart_getc(uart1);\n  fresh = true;', `  ring[in] = uart_getc(uart1);\n  in = (in + 1) % ${size};`)
  .replace('    while (!fresh) { }\n    fresh = false;\n    uint8_t c = letter;', `    while (out == in) { }\n    uint8_t c = ring[out];\n    out = (out + 1) % ${size};`);

const SAID = [['AUK: ONE TWO THREE FOUR FIVE SIX SEVEN', 'SKUA: EIGHT NINE TEN ELEVEN TWELVE', 'ROOK: THIRTEEN FOURTEEN FIFTEEN SIXTEEN'], ['TEAL: AND NOW THE SAME AGAIN BACKWARDS', 'AUK: SIXTEEN FIFTEEN FOURTEEN THIRTEEN', 'SKUA: THAT IS QUITE ENOUGH OF THAT']];
/** Whether some text is the other with a few letters left out. */
function isPartOf(part: string, whole: string): boolean {
  let at = 0;
  for (const c of part) { at = whole.indexOf(c, at) + 1; if (!at) return false; }
  return true;
}

export const radio: Machine = {
  id: 'radio',
  name: "ship's radio",
  note: "It gets the first message right. Then it's all \"IME FOR TEA\" and \"ANCHOR\". Whose anchor? I need to know who's asking!",
  program,
  parts: [
    { kind: 'radio', name: 'Radio', pins: [HEARS], tells: (_, { onAir }) => [`Radio: ${onAir ? 'on' : 'quiet'}`, !!onAir] },
    { kind: 'printer', name: 'Printer', pins: [PRINTER] },
    { kind: 'lamp', name: 'Lamp', pins: [LAMP] },
  ],
  world: () => Object.assign(ships(), { printer: createPrinter(PRINTER, SPEED) }),
  canStop: true,
  through: true,
  shows: 'letters',
  seconds: 2,
  whatIf: ['drops'],
  trial(got) {
    const printer = createPrinter(PRINTER, SPEED), chip = createChip(got, Object.assign(ships(SAID, 400), { printer })), said = SAID.map(lines => lines.map(l => `${l}\n`).join('')).join('');
    chip.run(1900 * MS); // both lots, and time to finish printing them
    const text = printer.text(chip.now), whole = said.slice(0, text.length + 40);
    if (chip.stopped?.crashed) return 'overruns';
    if (!text) return 'silent';
    if (!isReadable(text)) return 'gibberish';
    if (!text.startsWith(said)) return isPartOf(text, said.repeat(2)) && text.length < whole.length ? 'drops' : 'muddled';
    return stretches(chip, LAMP).filter(s => s.level && s.lasts >= 40 * MS).length < SAID.flat().length - 1 ? 'dark' : 'works';
  },
  instead: trial => ({
    drops: 'It still loses letters when one message comes straight after another.',
    overruns: 'Now it runs off the end of its list, and crashes.',
    silent: 'Now nothing gets to the paper at all.',
    gibberish: "Now what's on the paper isn't what was said.",
    muddled: "Now letters turn up twice, or in the wrong order.",
    dark: "Nearly. Every letter gets there now, but the lamp doesn't flash for each message any more. Whoever's in the next room needs that.",
  })[trial] ?? '',
  notice: g => (asFound(g) ? [...(ran(g, 1200) && g.chip.heard.length > 100 ? ['watched'] : []), ...(g.trail.includes(FLASHES) ? ['found'] : [])] : []),
  manual: {
    about: 'Letters come in whether the program is ready or not. Each one interrupts, and the function set for that has to put it somewhere.',
    entries: [
      ['uart_getc(uart1)', 'Takes the letter that has just come in. The port only has room for one here, so take it before the next one comes: about two thousandths of a second.'],
      ['volatile uint8_t ring[64];', 'A list with room for 64 letters, that an interrupt can change.'],
      ['in = (in + 1) % 64;', 'Moves on to the next place in the list. After the last one, it goes back to the first.'],
      ['out == in', "There's nothing waiting. Everything that has been put in has been taken out."],
      ['4800 and 9600', 'The radio says 480 letters a second, and the printer can print 960.'],
    ],
  },
  steps: [
    {
      id: 'watch',
      title: "Whose anchor?",
      body: "Ships send their messages three at a time, one straight after another. The chip should print every letter, and flash the lamp at the end of each message. Press Run, and compare what it prints with what the ships would really say.",
      hints: ['The paper is drawn under the program, too. Every message should begin with the name of a ship.', 'Press Run, and wait about two seconds.'],
      done: g => g.did.has('watched') || g.did.has('found'),
    },
    {
      id: 'find',
      title: 'Where do they go?',
      body: "The first message is always whole, and the beginnings of the others are gone. Each letter interrupts the program, and that part works: not one goes unheard. So where do they go? Everything in `set_up` is right, by the way. There's just a lot of it.",
      hints: ["What is main doing while the lost letters come in? And how many letters can `letter` hold?", `Put the cursor on line ${FLASHES}, the one that sleeps, and press Stop here. Then press Run. When it stops, press One line.`],
      done: g => g.did.has('found'),
    },
    mend(
      'One place for every letter',
      "While the lamp is lit, `main` is asleep for 60 ms. The interrupt still runs for every letter, 29 of them, and puts each one in `letter`, on top of the one before. By the time `main` wakes up there's only the last. So give them somewhere to wait: a list. The interrupt fills it from one place, `main` empties it from another, and each goes back to the start when it gets to the end. It's called a **ring buffer**.",
      "Two numbers say where you've got to: in, for the next place to fill, and out, for the next to use. If they're the same, nothing is waiting.",
      'In place of lines 9 and 10, write volatile uint8_t ring[64]; volatile int in = 0; int out = 0; Inside heard, write ring[in] = uart_getc(uart1); in = (in + 1) % 64; In place of lines 38 to 40, write while (out == in) { } uint8_t c = ring[out]; out = (out + 1) % 64; Then press Load.',
      {
        drops: ['How many letters come in while the lamp is lit? Is there room for them all?', 'Give the ring 64 places, and make sure that both of the % signs have 64 after them.'],
        overruns: ['What happens to in when it gets to the end of the list?', 'Bring both numbers back to the start: in = (in + 1) % 64; and out = (out + 1) % 64;'],
        muddled: ['Does each of the two numbers move on by one, every time it has been used?', 'Only heard should change in, and only main should change out. Both go up by one, then % 64.'],
        dark: ['What should happen when c is the end of a message?', "Put the lamp back: if (c == '\\n') { gpio_put(LAMP, 1); sleep_ms(60); gpio_put(LAMP, 0); }"],
      },
    ),
    {
      id: 'works',
      title: g => (/\[/.test(g.loaded.replace(/\/\/.*/g, '')) ? "The Tern's. Of course" : 'Nobody is kept waiting'),
      body: g => `${/volatile[^;]*\[/.test(g.loaded) ? "`main` can be busy for a while now, and nothing is lost, as long as it catches up before the ring is full. It does, because the printer is twice as fast as the radio. A ring can't help with being too slow. It only helps with being busy now and then." : "Your program never stops listening for long enough to lose a letter. The other way is a **ring buffer**: a list that the interrupt fills from one end while `main` empties the other. It's in the manual."} There's one of these in nearly every keyboard, phone and network card.`,
      hints: ['Watch the drawing of the ring while a message comes in. How full does it get?', PICK],
      choices: [{ label: 'What if the ring is smaller?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf({
      body: 'Say memory is short, and the ring only has room for 16 letters. What will happen?',
      hint: '29 letters come in while the lamp is lit. What does the interrupt do when it has gone all the way round?',
      right: 'It loses letters again', wrong: ['Nothing, it just goes round more often', 'The program crashes'],
      how: 'Change every 64 to 16, and press Load.',
      howHints: ['There are three of them.', 'Press Write it for me, then Load. Give it two seconds.'],
      sheet: ringed(16),
      seen: g => g.trial === 'drops' && ran(g, 1300),
      answer: 'It loses letters again',
      because: "The interrupt catches up with `main` from behind, and starts writing over letters that nobody has read. It doesn't crash, and nothing complains. That's what makes this one hard to find. So people work out the longest that `main` could ever be busy, and make the ring bigger than that. Here, 60 ms is 29 letters, and 64 leaves plenty to spare.",
    }),
    ending('Not a letter out of place'),
  ],
  early: early('Every letter gets to the paper'),
};
