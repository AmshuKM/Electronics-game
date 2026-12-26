// What the radio room's trials make of a program: the fault, several repairs, and near misses.
import { expect, test } from 'vitest';
import type { Machine } from '../game/game';
import { buoys } from './buoys';
import { chart } from './chart';
import { link } from './link';
import { logbook } from './logbook';
import { radio } from './radio';
import { change, RADIO_ROOM } from './testing';

type Swap = [from: string, to: string];
const RING = RADIO_ROOM.radio!, HALVES = RADIO_ROOM.chart![0]!, CHECKED = RADIO_ROOM.link!, COPIES = RADIO_ROOM.logbook!;

test('every word a trial can give has something for the card to say', () => {
  const words: [Machine, string[]][] = [
    [radio, ['drops', 'overruns', 'silent', 'gibberish', 'muddled', 'dark']], [chart, ['steps', 'torn', 'blank', 'flat', 'few', 'crashes']], [link, ['believes', 'overruns', 'swallows', 'gives up', 'deaf', 'wrong']],
    [logbook, ['loses', 'old news', 'forgets', 'muddled', 'miscounts', 'starts wrong', 'crashes']], [buoys, ['apart', 'dark', 'crashes', 'drifts', 'leaps', 'fooled', 'waits', 'lost']],
  ];
  for (const [m, all] of words) for (const word of all) expect(m.instead(word), `${m.id}: ${word}`).toMatch(/^[A-Z].*\.$/);
});

test("ship's radio: a ring works, and so does never sleeping", () => {
  expect(change(radio, ...RING)).toBe('works');
  expect(change(radio, ...RING.map(([a, b]): Swap => [a, b.replaceAll('64', '40')]))).toBe('works'); // any size with room enough
  expect(change(radio, ['      sleep_ms(60);\n      gpio_put(LAMP, 0);\n    }', '      off = time_us_32() + 60000;\n    }'], ['    while (!fresh) { }', '    while (!fresh) {\n      if (time_us_32() > off) gpio_put(LAMP, 0);\n    }'], ['  while (true) {', '  uint32_t off = 0;\n  while (true) {'])).toBe('works');
  // nothing but the port's own queue, which holds 32: just enough for 60 ms
  expect(change(radio, ['  uart_set_fifo_enabled(uart1, false);\n', ''], ['  uart_set_irq_enables(\n    uart1, true, false);\n', ''], ['    while (!fresh) { }\n    fresh = false;\n    uint8_t c = letter;', '    uint8_t c = uart_getc(uart1);'])).toBe('works');
});

test("ship's radio: near misses are told apart", () => {
  expect(change(radio, ...RING.map(([a, b]): Swap => [a, b.replaceAll('64', '16')]))).toBe('drops');
  expect(change(radio, RING[0]!, ['  letter = uart_getc(uart1);\n  fresh = true;', '  ring[in] = uart_getc(uart1);\n  in++;'], RING[2]!)).toBe('overruns');
  expect(change(radio, RING[0]!, RING[1]!, ['    while (!fresh) { }\n    fresh = false;\n    uint8_t c = letter;', '    while (out == in) { }\n    uint8_t c = ring[in];\n    out = (out + 1) % 64;'])).not.toBe('works');
  expect(change(radio, ...RING, ["      gpio_put(LAMP, 1);\n      sleep_ms(60);\n", ''])).toBe('dark'); expect(change(radio, ['UART1_IRQ, true', 'UART1_IRQ, false'])).toBe('silent'); expect(change(radio, ...RING, ['uart_init(uart1, 4800)', 'uart_init(uart1, 9600)'])).toBe('gibberish');
});

const LOOP = HALVES[0], halves = (body: string): Swap => [LOOP, body];
test('chart recorder: two halves work, however they are swapped', () => {
  expect(change(chart, HALVES)).toBe('works');
  expect(change(chart, halves('  fill(0);\n  while (true) {\n    wait_until_full();\n    fill(1);\n    draw(0);\n    wait_until_full();\n    fill(0);\n    draw(1);'))).toBe('works');
  // no list at all: each reading goes straight to the pen, by the clock
  expect(change(chart, ['  adc_run(true);\n', ''], halves('  uint32_t next = time_us_32();\n  while (true) {\n    while (time_us_32() - next > 0x7fffffff) { }\n    next += 1250;\n    uart_putc(uart0, adc_read() >> 4);'))).toBe('works');
});

test('chart recorder: near misses are told apart', () => {
  expect(change(chart, halves('  int half = 0;\n  fill(half);\n  while (true) {\n    wait_until_full();\n    draw(half);\n    fill(1 - half);\n    half = 1 - half;'))).toBe('steps'); // draws first
  expect(change(chart, halves('  int half = 0;\n  while (true) {\n    fill(half);\n    draw(half);\n    half = 1 - half;'))).toBe('torn'); // it never waits for a half to be full
  expect(change(chart, halves('  int half = 0;\n  while (true) {\n    wait_until_full();\n    fill(1 - half);'))).toBe('blank'); expect(change(chart, ['&c, true);\n  channel', '&c, false);\n  channel'])).not.toBe('works');
  expect(change(chart, HALVES, ['DMA_SIZE_8', 'DMA_SIZE_32'])).toBe('crashes'); expect(change(chart, HALVES, ['#define SEA 26', '#define SEA 27'], ['adc_init();', 'adc_init(); adc_select_input(1);'])).toBe('flat');
});

test('buoy link: a check and a careful length work', () => {
  expect(change(link, ...CHECKED)).toBe('works');
  expect(change(link, ['int length = uart_getc(uart1);', 'uint8_t length = uart_getc(uart1);\n  if (length < 2 || length > 2) return -1;'], ['int check = uart_getc(uart1);', 'uint8_t check = uart_getc(uart1) - length - data[0] - data[1];\n  if (check) return -1;'], CHECKED[3]!)).toBe('works'); // the sum the other way round
});

test('buoy link: near misses are told apart', () => {
  const [length, sum, check, main] = CHECKED as [Swap, Swap, Swap, Swap], open: Swap = [length[0], 'int length = uart_getc(uart1);\n  int sum = length;'];
  expect(change(link, open, sum, check, main)).toBe('overruns'); expect(change(link, [length[0], 'int length = uart_getc(uart1);\n  if (length != 2) return -1;'], main)).toBe('believes');
  expect(change(link, length, sum, check)).toBe('believes'); // -1 goes to the needle
  expect(change(link, [length[0], `${open[1]}\n  if (length == 0) return -1;`], [sum[0], 'int d = uart_getc(uart1);\n    if (i < 8) data[i] = d;\n    sum += d;'], check, main)).toBe('swallows'); // safe, but it waits for all 130
  expect(change(link, length, sum, [check[0], 'int check = uart_getc(uart1);\n  while ((sum & 0xFF) != check) { }'], main)).toBe('gives up');
  expect(change(link, ['  uart_init(uart1, 9600);', '  uart_init(uart1, 4800);'])).toBe('deaf'); expect(change(link, ['data[0] << 8 | data[1]', 'data[1] << 8 | data[0]'])).toBe('wrong');
});

test('logbook: any way of never rubbing out the only copy works', () => {
  expect(change(logbook, ...COPIES)).toBe('works');
  // one after another in the same part: it's only rubbed out when it's full, which nobody here gets to
  expect(change(logbook, ['  flash_range_erase(place, 4096);\n', ''], ['int count = load(BOOK);', 'int count = 0, at = BOOK;\n  while (load(at) >= 0) { count = load(at); at += 256; }'], ['save(BOOK, count);', 'save(at, count); at += 256;'], ['uint32_t was =', 'const uint8_t *there = (const uint8_t *)(XIP_BASE + place);\n  uint32_t was ='])).not.toBe('muddled');
});

test('logbook: near misses are told apart', () => {
  expect(change(logbook, ['    save(BOOK, count);\n', ''])).toBe('forgets'); expect(change(logbook, COPIES[1]!)).toBe('muddled');
  expect(change(logbook, ...COPIES, ['  flash_range_erase(place, 4096);\n', ''])).toBe('muddled');
  expect(change(logbook, ['    save(BOOK, count);', '    save(BOOK, count);\n    save(SPARE, count);'])).toBe('loses'); // both, but it never looks in the second
  expect(change(logbook, COPIES[0]!, ['    save(BOOK, count);', '    save(BOOK, count);\n    save(SPARE, count);'])).toBe('works'); // one, then the other
  expect(change(logbook, ['count++;', 'count += 2;'])).toBe('miscounts'); expect(change(logbook, ['count = 0;  // blank', 'count = 3;'])).toBe('starts wrong');
});

const ABOVE: Swap = ['  while (true) {', '  int next = 0;\n  while (true) {'], NOW = '    // how will the two agree?\n', TELL = '    if (now >= next) { tell(now); next = now + 500; }\n', HEAR = '    int theirs = hear();\n    if (theirs > now) ahead += theirs - now;\n';
const CHECK: Swap[] = [['  uart_putc(uart1, ms >> 16);\n', '  uart_putc(uart1, ms >> 16);\n  uart_putc(uart1, ms ^ ms >> 8 ^ ms >> 16 ^ 0x55);\n'], ['  return ms;', '  if (!uart_is_readable_within_us(uart1, 5000)) return -1;\n  int check = uart_getc(uart1);\n  if (check != ((ms ^ ms >> 8 ^ ms >> 16 ^ 0x55) & 0xFF)) return -1;\n  return ms;']];
const design = (body: string, ...more: Swap[]) => change(buoys, ABOVE, [NOW, body], ...more);
test('two buoys: how far a design has got is told apart', () => {
  expect(design(TELL)).toBe('apart'); expect(design('    if (!next && now > 1500) { tell(now); next = 1; }\n' + HEAR)).toBe('drifts'); expect(design(TELL + HEAR)).toBe('fooled');
  expect(design(TELL + '    int theirs = hear();\n    if (theirs > now) { ahead += theirs - now; last = now; }\n    if (now > 38000 && now - last > 3000) { while (!uart_is_readable(uart1)) { } }\n', ...CHECK, ['int next = 0;', 'int next = 0, last = 0;'])).toBe('waits');
  expect(design(TELL.replace('now >= next', 'now >= next && now < 39000') + HEAR, ...CHECK)).toBe('lost'); expect(design(TELL + HEAR, ['now % 2000 < 200', '0'])).toBe('dark');
});

test('two buoys: very different designs all pass', () => {
  expect(design(TELL + HEAR, ...CHECK)).toBe('works'); expect(design((TELL + HEAR).replace('500', '900'), ...CHECK)).toBe('works');
  expect(design(TELL + '    int theirs = hear();\n    if (theirs > now && theirs < now + 1000) ahead += theirs - now;\n')).toBe('works'); // it doesn't check, but it won't believe in a great leap
});

test('two buoys: the list only ticks what is true', () => {
  const ticks = (t: string) => buoys.brief!.checks(t).map(c => +c.done).join('');
  expect(['apart', 'dark', 'drifts', 'fooled', 'waits', 'lost', 'works'].map(ticks)).toEqual(['0000', '0000', '1000', '1100', '1110', '1110', '1111']);
});

test('every trial here is quick', () => {
  for (const [m, ...swaps] of [[radio, ...RING], [chart, HALVES], [link, ...CHECKED], [logbook, ...COPIES], [buoys, ABOVE, [NOW, TELL + HEAR], ...CHECK]] as [Machine, ...Swap[]][]) {
    const began = performance.now();
    change(m, ...swaps);
    expect(performance.now() - began, m.id).toBeLessThan(900);
  }
});
