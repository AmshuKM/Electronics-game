// The chart recorder: it stops reading the sea while it draws, so every so often the wave jumps.
import { createChip } from '../chip/chip';
import type { Machine } from '../game/game';
import { recorder } from './airwaves';
import { asFound, early, ending, mend, MS, PICK, ran, whatIf } from './shared';

const PEN = 12;

const program = `#include "pico/stdlib.h"
#include "hardware/adc.h"
#include "hardware/dma.h"

#define PEN 12
#define SEA 26
#define HALF 64  // half of the list

uint8_t chart[2 * HALF];
int channel;

void set_up() {
  uart_init(uart0, 9600);
  gpio_set_function(
    PEN, GPIO_FUNC_UART);

  // the ADC runs itself, 800 a second
  adc_init();
  adc_gpio_init(SEA);
  adc_fifo_setup(
    true, true, 1, false, true);
  adc_set_clkdiv(59999);
  adc_run(true);

  // the DMA puts its readings in a list
  channel = dma_claim_unused_channel(
    true);
  dma_channel_config c =
    dma_channel_get_default_config(
      channel);
  channel_config_set_transfer_data_size(
    &c, DMA_SIZE_8);
  channel_config_set_read_increment(
    &c, false);
  channel_config_set_write_increment(
    &c, true);
  channel_config_set_dreq(&c, DREQ_ADC);
  dma_channel_configure(
    channel, &c, chart, &adc_hw->fifo,
    HALF, false);
}

// fills half the list, all by itself
void fill(int half) {
  dma_channel_set_write_addr(channel,
    &chart[half * HALF], true);
}

void wait_until_full() {
  dma_channel_wait_for_finish_blocking(
    channel);
}

// sends half the list to the pen
void draw(int half) {
  uart_write_blocking(uart0,
    &chart[half * HALF], HALF);
}

int main() {
  set_up();
  while (true) {
    fill(0);
    wait_until_full();
    draw(0);
  }
}`;
const DRAWS = 56; // the line that waits for the pen
const MAIN = `  while (true) {
    fill(0);
    wait_until_full();
    draw(0);
  }`;
const both = (more = '') => program.replace(MAIN, `  int half = 0;
  fill(half);
  while (true) {
    wait_until_full();
    fill(1 - half);
    draw(half);
    half = 1 - half;${more}
  }`);

const LEAP = 7; // more than the sea can move between one reading and the next
export const stepsIn = (dots: number[]) => dots.filter((d, i) => i && Math.abs(d - dots[i - 1]!) > LEAP).length;

export const chart: Machine = {
  id: 'chart',
  name: 'chart recorder',
  note: "It draws the swell for me, all night long. But the sea doesn't have steps in it. I've looked.",
  program,
  parts: [
    { kind: 'swell', name: 'Sea', pins: [26], tells: (_, { place = 0.5 }) => [`Sea: ${place > 0.62 ? 'high' : place < 0.38 ? 'low' : 'in between'}`, false] },
    { kind: 'recorder', name: 'Recorder', pins: [PEN], tells: (_, world) => [`Recorder: ${world.chart?.total ? 'drawing' : 'nothing yet'}`, !!world.chart?.total] },
  ],
  world: () => recorder(PEN),
  canStop: true,
  shows: 'chart',
  seconds: 1,
  whatIf: ['steps'],
  trial(got) {
    const world = recorder(PEN), chip = createChip(got, world), dots: number[] = [], SECONDS = 4;
    for (let ms = 0; ms < SECONDS * 1000; ms += 200) {
      const was = world.chart.total;
      chip.run(200 * MS);
      const many = world.chart.total - was;
      if (many) dots.push(...world.chart.drawn.slice(-many));
    }
    if (chip.stopped?.crashed) return 'crashes';
    if (dots.length < 20) return 'blank';
    if (Math.max(...dots) - Math.min(...dots) < 60) return 'flat';
    const leaps = stepsIn(dots);
    if (leaps < 2) return dots.length < 300 * SECONDS ? 'few' : 'works';
    return dots.length > 750 * SECONDS ? 'torn' : 'steps';
  },
  instead: trial => ({
    steps: 'There are still steps in the waves, wherever it stopped reading for a while.',
    torn: "Now it reads all the time, but it draws the wrong half of the list: one that's still being filled, or that it has drawn already.",
    blank: 'Now the pen never moves.',
    flat: 'Now it draws a flat line, whatever the sea does.',
    few: 'Now the waves are smooth, but it hardly draws anything.',
    crashes: 'Now the chip crashes.',
  })[trial] ?? '',
  notice: g => (asFound(g) ? [...(ran(g, 900) ? ['watched'] : []), ...(g.trail.includes(DRAWS) ? ['found'] : [])] : []),
  manual: {
    about: "DMA is a part of the chip that copies things from one place to another while the program gets on with something else. Here it copies the ADC's readings into a list.",
    entries: [
      ['fill(half)', 'Tells the DMA to start filling one half of the list: 0 or 1. It carries on straight away, and the DMA does the rest.'],
      ['wait_until_full()', 'Waits until the DMA has finished.'],
      ['draw(half)', 'Sends one half to the pen. It waits until nearly all of it has gone.'],
      ['1 - half', 'The other half: 1 if half is 0, and 0 if it is 1.'],
      ['How long things take', 'Filling a half: 64 readings at 800 a second, so 80 ms. Drawing one: about 33 ms before the program can go on.'],
      ["The ADC's queue", 'Holds four readings that nobody has fetched yet. Any more are lost.'],
    ],
  },
  steps: [
    {
      id: 'watch',
      title: 'The sea has steps in it',
      body: 'This one draws the height of the sea. The chart is under the program as well. Press Run, and give it a second or two. Real waves are smooth. Are these?',
      hints: ['Look for places where the line jumps straight up or down.', 'Press Run, and wait a second.'],
      done: g => g.did.has('watched') || g.did.has('found'),
    },
    {
      id: 'find',
      title: 'What happens at each step?',
      body: "This program is mostly setting up, and all of that is right. The part to look at is `main`, with the three short functions above it. They're all in the manual. What is nobody doing when the line jumps?",
      hints: ['Three things happen in turn: fill, wait, draw. While the pen is busy, where do the new readings go?', `Press Pause, then press One line until you've been through draw. Line ${DRAWS} says how long it waited.`],
      done: g => g.did.has('found'),
    },
    mend(
      'Nobody was watching the sea',
      "The DMA fills the list by itself, and that's a great help. But then `draw` takes 33 ms, and only after that does `fill` start again. In between, 26 readings come and go. The list has two halves, and the program only ever uses one. So use both: fill one while you draw the other. It's called **double buffering**.",
      "As soon as one half is full, start filling the other. Then there's plenty of time to draw the first.",
      'Before the loop, write int half = 0; fill(half); Then make the loop wait_until_full(); fill(1 - half); draw(half); half = 1 - half; and press Load.',
      {
        torn: ['Which half is being filled when draw runs? They should never be the same one.', 'The order matters: wait_until_full(); fill(1 - half); draw(half); half = 1 - half;'],
        steps: ['When does the DMA get its next job? Is it before draw, or after it?', 'Start the next fill before you draw: wait_until_full(); fill(1 - half); draw(half); half = 1 - half;'],
        blank: ['Has the DMA been told to start, before the program first waits for it?', 'Before the loop, write int half = 0; fill(half);'],
      },
    ),
    {
      id: 'works',
      title: 'As smooth as the sea',
      body: "One half fills while the other is drawn, then they change places. The program has 80 ms to do 33 ms of work, so there's time to spare. Music players work just like this, and so do screens: they show you one picture while they draw the next.",
      hints: ["Press Pause and go one line at a time. fill hardly takes any time at all, because it only gives the order.", PICK],
      choices: [{ label: 'What if it has other work to do?', did: 'carry-on' }],
      done: g => g.did.has('carry-on'),
    },
    ...whatIf({
      body: 'The DMA works by itself, so the program should be free to do other things. Say it spends 100 ms on something else, each time round the loop. What will the chart look like?',
      hint: 'How long does one half take to fill? And who tells the DMA what to do next?',
      right: 'The steps come back', wrong: ['As smooth as ever', 'The same, but slower'],
      how: 'Add sleep_ms(100); at the end of the loop, and press Load.',
      howHints: ['It goes just after half = 1 - half;', 'Press Write it for me, then Load. Give it two seconds.'],
      sheet: both('\n    sleep_ms(100);'),
      seen: g => g.trial === 'steps' && ran(g, 1200),
      answer: 'The steps come back',
      because: "The DMA only does one job at a time, and then it waits to be given another. If the program isn't back within 80 ms, there's nobody to tell it. Two halves buy you exactly that long, and no more. A job that has to be done by a certain moment, every time, has a **deadline**, and there'll be more about those upstairs.",
    }),
    ending('The sea is smooth again'),
  ],
  early: early('The waves are smooth, with nothing missing'),
};
