// The parts of the chip that work while the program is busy with something else: serial ports that listen, an ADC that runs by itself, DMA, and flash.
import { expect, test } from 'vitest';
import { createChip, type Chip } from './chip';
import { compile } from './compile';
import { createPort, wavesFor } from './port';
import type { World } from './world';

const MS = 1000, HEADERS = ['pico/stdlib', 'hardware/irq', 'hardware/adc', 'hardware/dma', 'hardware/flash', 'hardware/sync', 'hardware/watchdog'].map(h => `#include "${h}.h"`).join('\n');
function chipFor(body: string, above = '', world?: World): Chip {
  const got = compile(`${HEADERS}\n${above}\nint main() {\n${body}\n}`); // the body starts on line 10
  if ('mistake' in got) throw new Error(`line ${got.mistake.line}: ${got.mistake.says}`);
  return createChip(got.program, world);
}
const says = (source: string) => { const got = compile(`${HEADERS}\n${source}`); return 'mistake' in got ? got.mistake.says : 'fine'; };
const box = (c: Chip, name: string) => c.memory().find(m => m.name === name)?.value, shows = (c: Chip, name: string) => c.memory().find(m => m.name === name)?.shows;
/** Something on pin 9 that says some words, each at its own moment (in milliseconds). */
const talker = (baud: number, ...words: [ms: number, text: string][]): World => {
  let first = true;
  return { move(pins) {
    if (!first) return;
    first = false;
    pins.drive(9, 1);
    for (const [ms, text] of words) for (const { after, level } of wavesFor([...text].map(c => c.charCodeAt(0)), 1e6 / baud)) pins.later(ms * MS + after, 9, level);
  } };
};
const UART = 'uart_init(uart1, 9600); gpio_set_function(9, GPIO_FUNC_UART);';

test('a serial port hears what is said on its pin, and waits for it', () => {
  const c = chipFor(`${UART}\nint a = uart_getc(uart1);\nint b = uart_getc(uart1);\nsleep_ms(500);`, '', talker(9600, [20, 'Hi']));
  c.run(19 * MS); expect(c.line).toBe(11); expect(box(c, 'a')).toBeUndefined();
  c.run(2.2 * MS); expect(box(c, 'a')).toBe(72); expect(c.line).toBe(12); c.run(2 * MS); expect(box(c, 'b')).toBe(105); expect(c.heard.map(h => String.fromCharCode(h.byte)).join('')).toBe('Hi');
});

test('at the wrong speed it hears something else, and at none it waits for ever', () => {
  const c = chipFor(`${UART.replace('9600', '19200')}\nint a = uart_getc(uart1);\nsleep_ms(500);`, '', talker(9600, [5, 'H'])); c.run(20 * MS); expect(box(c, 'a')).not.toBe(72); expect(c.heard.length).toBeGreaterThan(0);
  const never = chipFor('int a = uart_getc(uart1);'); never.run(MS); expect(never.stopped!.says).toBe('Line 10 is still waiting for uart1. uart_init has never switched it on. So a real Pico would wait here for ever, and so will this one.');
});

test('it holds 32 letters while the program is busy, or one with its queue off, and loses the rest', () => {
  const text = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ', body = (off: string) => `${UART} ${off}\nsleep_ms(100);\nint n = 0; int last = 0;\nwhile (uart_is_readable(uart1)) { last = uart_getc(uart1); n++; }\nsleep_ms(500);`;
  const many = chipFor(body(''), '', talker(9600, [2, text])); many.run(110 * MS); expect(box(many, 'n')).toBe(32); expect(box(many, 'last')).toBe('F'.charCodeAt(0)); expect(many.heard.filter(h => h.lost)).toHaveLength(20);
  const one = chipFor(body('uart_set_fifo_enabled(uart1, false);'), '', talker(9600, [2, text])); one.run(110 * MS); expect(box(one, 'n')).toBe(1); expect(box(one, 'last')).toBe(97);
});

const IRQ = 'irq_set_exclusive_handler(UART1_IRQ, heard); irq_set_enabled(UART1_IRQ, true); uart_set_irq_enables(uart1, true, false);';
test('each letter can interrupt, or every few when there is a queue', () => {
  const above = 'volatile int calls = 0; volatile int letters = 0; void heard() { calls++; while (uart_is_readable(uart1)) { uart_getc(uart1); letters++; } }', run = (off: string) => { const c = chipFor(`${UART} ${off} ${IRQ}\nwhile (true) { sleep_ms(1000); }`, above, talker(9600, [3, 'abcdefghij'])); c.run(60 * MS); return [box(c, 'calls'), box(c, 'letters')]; };
  expect(run('uart_set_fifo_enabled(uart1, false);')).toEqual([10, 10]); expect(run('')).toEqual([3, 10]); // four, four, then two once it has gone quiet
});

test('an interrupt waits while they are off, and one that nobody deals with is a crash', () => {
  const above = 'volatile int n = 0; void heard() { uart_getc(uart1); n++; }', c = chipFor(`${UART} uart_set_fifo_enabled(uart1, false); ${IRQ}\nuint32_t was = save_and_disable_interrupts();\nsleep_ms(20);\nint then = n;\nrestore_interrupts(was);\nsleep_ms(100);`, above, talker(9600, [3, 'x'])); c.run(50 * MS);
  expect(box(c, 'then')).toBe(0); expect(box(c, 'n')).toBe(1);
  const d = chipFor(`${UART} irq_set_enabled(UART1_IRQ, true); uart_set_irq_enables(uart1, true, false);\nwhile (true) { }`, '', talker(9600, [3, 'x'])); d.run(50 * MS); expect(d.stopped!.says).toContain('uart1 interrupted, and nothing has been set to deal with it');
  const e = chipFor(`${UART} ${IRQ}\nwhile (true) { }`, 'void heard() { }', talker(9600, [3, 'xxxx'])); const began = performance.now(); e.run(1000 * MS); expect(performance.now() - began).toBeLessThan(1500); // it never reads its letter, so it's called for ever
});

test('it can wait for a letter for only so long, or for several at once', () => {
  const body = `${UART}\nbool soon = uart_is_readable_within_us(uart1, 5000);\nuint32_t t = time_us_32();\nbool later = uart_is_readable_within_us(uart1, 50000);\nuint8_t data[4];\nuart_read_blocking(uart1, &data[1], 3);\nsleep_ms(500);`;
  const c = chipFor(body, '', talker(9600, [20, 'abc'])); c.run(6 * MS); expect(box(c, 'soon')).toBe(0); expect(box(c, 't')).toBeGreaterThanOrEqual(5000); expect(box(c, 't')).toBeLessThan(5200);
  c.run(15.5 * MS); expect(box(c, 'later')).toBe(1); c.run(5 * MS); expect(shows(c, 'data')).toMatch(/, 97, 98, 99$/);
  const over = chipFor(`${UART}\nuint8_t data[4];\nuart_read_blocking(uart1, data, 5);`); over.run(MS); expect(over.stopped!.says).toContain('uses 5 bytes of data, which only has room for 4');
});

test('letters go out of a port as well, and the program only waits for the queue', () => {
  const heard: string[] = [], port = createPort(); port.start(9600);
  const world: World = { feel(pin, level, _, at) { if (pin === 8) port.hear(at, level); } }, c = chipFor('uart_init(uart1, 9600); gpio_set_function(8, GPIO_FUNC_UART);\nuint8_t m[3] = {79, 75, 33};\nuart_write_blocking(uart1, m, 3);\nuart_putc(uart1, \'?\');\nuint32_t t = time_us_32();\nsleep_ms(100);', '', world);
  for (let i = 0; i < 500; i++) { c.run(20); if (port.due <= c.now) heard.push(String.fromCharCode(port.take().byte)); }
  expect(heard.join('')).toBe('OK?'.replace('?', '!?')); expect(box(c, 't')).toBeLessThan(200);
});

const ADC = 'adc_init(); adc_gpio_init(26); adc_select_input(0); adc_fifo_setup(true, true, 1, false, true); adc_set_clkdiv(59999); adc_run(true);';
const DMA = 'int ch = dma_claim_unused_channel(true); dma_channel_config c = dma_channel_get_default_config(ch); channel_config_set_transfer_data_size(&c, DMA_SIZE_8); channel_config_set_read_increment(&c, false); channel_config_set_write_increment(&c, true); channel_config_set_dreq(&c, DREQ_ADC);';
/** A voltage that climbs steadily: ten of the ADC's 256 steps for each reading. */
const ramp = (): World => { let n = 0; return { millivolts: () => ((10 * n++ + 5) * 3300) / 256 }; };
test('the DMA fills a list while the program does something else', () => {
  const c = chipFor(`${ADC} ${DMA}\ndma_channel_configure(ch, &c, list, &adc_hw->fifo, 8, true);\nsleep_ms(5);\nbool busy = dma_channel_is_busy(ch);\ndma_channel_wait_for_finish_blocking(ch);\nuint32_t t = time_us_32();\nsleep_ms(100);`, 'uint8_t list[8];', ramp());
  c.run(5.5 * MS); expect(box(c, 'busy')).toBe(1); expect(shows(c, 'list')).toMatch(/^\d+, \d+, \d+, \d+, 0, 0, 0, 0$/); c.run(6 * MS);
  const got = shows(c, 'list')!.split(', ').map(Number); got.forEach((v, i) => expect(Math.abs(v - got[0]! - 10 * i)).toBeLessThanOrEqual(2)); expect(box(c, 't')).toBeGreaterThan(10_000); expect(box(c, 't')).toBeLessThan(10_500); // eight at 800 a second
  expect(c.memory().map(m => m.name)).not.toContain('c'); // its settings are no use to look at
});

test('readings that nobody fetches are lost, all but the first four', () => {
  const c = chipFor(`${ADC} ${DMA}\nsleep_ms(50);\ndma_channel_configure(ch, &c, &list[4], &adc_hw->fifo, 8, true);\ndma_channel_wait_for_finish_blocking(ch);\nsleep_ms(100);`, 'uint8_t list[12];', ramp()); c.run(70 * MS); // at 800 a second, 40 go by
  const got = c.flash().length; expect(got).toBe(0); const v = shows(c, 'list')!.split(', ').slice(4).map(Number); expect(v.slice(0, 4).every((n, i) => Math.abs(n - v[0]! - 10 * i) <= 2)).toBe(true);
});

test('DMA settings that would run off the end of a list, or an ADC asked to go too slowly, are explained', () => {
  const c = chipFor(`${ADC} ${DMA.replace('DMA_SIZE_8', 'DMA_SIZE_32')}\ndma_channel_configure(ch, &c, list, &adc_hw->fifo, 8, true);\nwhile (true) { }`, 'uint8_t list[8];', ramp()); c.run(20 * MS); expect(c.stopped!.says).toContain("8 pieces of 4 bytes, and list hasn't room for them");
  const slow = chipFor('adc_init(); adc_set_clkdiv(70000);'); slow.run(MS); expect(slow.stopped!.says).toContain('The most it can be divided by is 65535');
});

const BOOK = '#define PLACE 0x100000\nuint8_t page[256];', KEEP = (n: string, erase = 'flash_range_erase(PLACE, 4096);') => `page[0] = ${n}; ${erase} flash_range_program(PLACE, page, 256);`, READ = 'const uint8_t *saved = (const uint8_t *)(XIP_BASE + PLACE); int got = saved[0];';
const book = (body: string) => { const got = compile(`${HEADERS}\n${BOOK}\nint main() {\n${body}\n}`); if ('mistake' in got) throw new Error(got.mistake.says); return createChip(got.program); };
test('flash starts as all 1s, keeps what is written, and can only be turned back to 1s a sector at a time', () => {
  const c = book(`${READ}\n${KEEP('6')}\nint second = saved[0]; uint32_t t = time_us_32();\n${KEEP('3', '')}\nint third = saved[0];\nsleep_ms(500);`); c.run(100 * MS);
  expect(box(c, 'got')).toBe(255); expect(box(c, 'second')).toBe(6); expect(box(c, 'third')).toBe(2); // 6 and 3 only have one 1 in common
  expect(box(c, 't')).toBeGreaterThan(45 * MS); expect(c.flash()).toMatchObject([{ at: 0x100000, erased: 1 }]); expect(c.memory().map(m => m.name)).not.toContain('saved');
  const wide = book('uint8_t p[256]; p[0] = 1; p[1] = 2; p[2] = 0; p[3] = 0;\nflash_range_erase(PLACE, 4096); flash_range_program(PLACE, p, 256);\nconst int *w = (const int *)(XIP_BASE + PLACE); int n = w[0];\nsleep_ms(9);'); wide.run(50 * MS); expect(box(wide, 'n')).toBe(513);
});

test('flash outlives the power and the watchdog, and variables do not', () => {
  const c = book(`${READ}\nif (got == 255) got = 0;\ngot++;\n${KEEP('got')}\nsleep_ms(500);`); c.run(100 * MS); expect(box(c, 'got')).toBe(1);
  c.cut(); expect(c.powered).toBe(false); c.run(100 * MS); expect(c.memory()).toEqual([]); expect(c.stopped!.says).toContain('The power is off'); expect(c.restarts).toBe(0);
  c.power(); c.run(100 * MS); expect(c.powered).toBe(true); expect(box(c, 'got')).toBe(2);
});

test('the power can go out in the middle of a save, and comes back by itself', () => {
  const body = `${READ}\nif (got == 255) got = 100;\ngot++;\nsleep_ms(10);\n${KEEP('got')}\nsleep_ms(9000);`, early = book(body); early.run(100 * MS); expect(early.flash()[0]!.bytes[0]).toBe(101);
  early.cut(); early.power(); early.cut('erase'); early.run(40 * MS); expect(early.powered).toBe(false); expect(early.flash()[0]!.bytes[0]).toBe(255); early.run(1100 * MS); expect(early.powered).toBe(true); expect(early.flash()[0]!.bytes[0]).toBe(101); // it began again from nothing
  const late = book(body.replace('page[0] = got;', 'page[0] = got; page[1] = 7;')); late.cut('write'); late.run(200 * MS); expect([...late.flash()[0]!.bytes.slice(0, 2)]).toEqual([101, 255]); // only the first byte got there
});

test('mistakes with flash are explained', () => {
  const crash = (body: string) => { const c = book(body); c.run(50 * MS); return c.stopped!.says; };
  expect(crash('flash_range_erase(PLACE, 256);')).toContain('can only do that 4096 at a time'); expect(crash('flash_range_program(PLACE + 3, page, 256);')).toContain('starting from a multiple of 256');
  expect(crash('flash_range_erase(0, 4096);')).toContain('where the program itself is kept'); expect(crash('const uint8_t *s = (const uint8_t *)(PLACE); int n = s[0];')).toContain('It begins at XIP_BASE');
  expect(says('int main() { int n = 0; int *p = &n; }')).toContain('pointers'); expect(says('int main() { const uint8_t *s = (const uint8_t *)(XIP_BASE); s[0] = 1; }')).toContain('Only a variable can go on the left');
});

test('the new words are checked like the old ones', () => {
  expect(compile('#include "pico/stdlib.h"\nint main() { dma_channel_start(0); }')).toMatchObject({ mistake: { says: 'dma_channel_start comes from hardware/dma.h. Put #include "hardware/dma.h" at the top.' } });
  expect(compile('#include "pico/stdlib.h"\nint main() { save_and_disable_interrupts(); }')).toMatchObject({ mistake: { says: expect.stringContaining('hardware/sync.h') } });
  expect(says('void heard(int n) { }\nint main() { irq_set_exclusive_handler(UART1_IRQ, heard); }')).toContain('has to start void heard()');
  expect(says('uint8_t a[4];\nint main() { uart_write_blocking(uart0, a[1], 2); }')).toContain('put a & in front'); expect(says('int main() { int c = 0; channel_config_set_dreq(&c, DREQ_ADC); }')).toContain("isn't a set of DMA settings");
  expect(says('uint8_t a[4];\nint main() { dma_channel_configure(0, &a, a, a, 4, true); }')).toContain("isn't a set of DMA settings"); expect(says('#define HALF 64\nuint8_t a[2 * HALF + FLASH_PAGE_SIZE / 4];\nint main() { a[191] = 1; }')).toBe('fine');
  expect(says('int main() { int n = 4; int a[n]; }')).toContain('has to be a plain number');
});
