// Reads a program written in C, and turns it into simple instructions for the chip. If it can't, it says why in plain words.

export interface Mistake { line: number; says: string }
export type Type = 'int' | 'bool' | 'uint' | 'byte' | 'half' | 'settings' | 'handle' | 'lock'; // what C calls uint32_t, uint8_t, uint16_t, dma_channel_config, SemaphoreHandle_t and its friends, and mutex_t
/** Things that a program only passes on. There's nothing in them for anybody to look at. */
export const isOpaque = (type: Type) => type === 'settings' || type === 'handle' || type === 'lock';
export type Sum = '+' | '-' | '*' | '/' | '%' | '<<' | '>>' | '&' | '|' | '^' | '<' | '>' | '<=' | '>=' | '==' | '!=' | Big;
/** The sums that come out differently for numbers with no minus. */
type Big = 'u/' | 'u%' | 'u>>' | 'u<' | 'u>' | 'u<=' | 'u>=';
/** The chip works things out on a stack: values go on top, and each instruction uses what's there. */
export type Op =
  | { op: 'line'; n: number } // a new line of the program starts here
  | { op: 'push'; v: number } | { op: 'pop' | 'dup' | 'bool' | 'not' | 'flip' | 'minus' | 'return' }
  | { op: 'get' | 'set'; at: number; global: boolean }
  | { op: 'sum'; does: Sum }
  | { op: 'jump' | 'unless'; to: number }
  | { op: 'call'; fn: number } | { op: 'pico'; does: Pico; takes: number }
  | { op: 'look' | 'poke'; does: Register }
  | { op: 'item' | 'place'; at: number; global: boolean; size: number; does: string } // one thing in a list, by its number. `does` is the list's name
  | { op: 'fill'; at: number; global: boolean; size: number; v: number }
  | { op: 'aim'; at: number; size: number; does: string } // where one thing in a list is. `at` is which buffer the list is
  | { op: 'peek'; wide: 1 | 4 } // reads the flash, through a window onto it
  | { op: 'print'; does: string; takes: number }
  | { op: 'keep'; copies: [from: number, to: number][] }; // globals that a loop reads once, before it starts
/** A variable, and the stretch of instructions where it can be seen. "shared" is what C calls volatile. A register is one too. */
export interface Name { name: string; type: Type; fixed: boolean; shared: boolean; at: number; global: boolean; from: number; to: number; register?: Register; size?: number; window?: 1 | 4 } // size: how many things are in a list. window: how many bytes wide, for a view of the flash
export interface Fn { name: string; start: number; takes: Type[]; gives: Type | 'void'; slots: number; names: Name[] }
export interface Program { code: Op[]; start: number; globals: Name[]; functions: Fn[]; notes: Mistake[]; buffers: Name[]; texts: string[] } // buffers: variables that the Pico's functions were told to read from, or write to

/** What each of the Pico's own functions wants in its brackets. */
const PICO = {
  gpio_init: ['a pin'], gpio_set_dir: ['a pin', 'GPIO_OUT or GPIO_IN'], gpio_put: ['a pin', 'a value'], gpio_get: ['a pin'],
  gpio_pull_up: ['a pin'], gpio_pull_down: ['a pin'], sleep_ms: ['a number of milliseconds'], sleep_us: ['a number of microseconds'],
  time_us_32: [], gpio_set_irq_enabled: ['a pin', 'which edges', 'true or false'], gpio_set_irq_enabled_with_callback: ['a pin', 'which edges', 'true or false', 'the function to run'],
  gpio_set_function: ['a pin', 'a function'], pwm_gpio_to_slice_num: ['a pin'], pwm_set_wrap: ['a slice', 'a number to count to'], pwm_set_gpio_level: ['a pin', 'a level'], pwm_set_enabled: ['a slice', 'true or false'],
  adc_init: [], adc_gpio_init: ['a pin'], adc_select_input: ['an input from 0 to 3'], adc_read: [],
  stdio_uart_init_full: ['uart0 or uart1', 'a speed', 'the pin to send on', 'the pin to listen on'],
  i2c_init: ['i2c0 or i2c1', 'a speed'], i2c_write_blocking: ['i2c0 or i2c1', 'an address', 'the bytes to send', 'how many', 'true or false'], i2c_read_blocking: ['i2c0 or i2c1', 'an address', 'somewhere to put the bytes', 'how many', 'true or false'],
  watchdog_enable: ['a number of milliseconds', 'true or false'], watchdog_update: [], watchdog_caused_reboot: [],
  uart_init: ['uart0 or uart1', 'a speed'], uart_set_fifo_enabled: ['uart0 or uart1', 'true or false'], uart_set_irq_enables: ['uart0 or uart1', 'true or false', 'true or false'], uart_set_irqs_enabled: ['uart0 or uart1', 'true or false', 'true or false'],
  uart_is_readable: ['uart0 or uart1'], uart_is_readable_within_us: ['uart0 or uart1', 'a number of microseconds'], uart_getc: ['uart0 or uart1'], uart_putc: ['uart0 or uart1', 'a letter'], uart_putc_raw: ['uart0 or uart1', 'a letter'],
  uart_write_blocking: ['uart0 or uart1', 'the bytes to send', 'how many'], uart_read_blocking: ['uart0 or uart1', 'somewhere to put the bytes', 'how many'],
  irq_set_exclusive_handler: ['UART0_IRQ or UART1_IRQ', 'the function to run'], irq_set_enabled: ['UART0_IRQ or UART1_IRQ', 'true or false'],
  adc_fifo_setup: ['true or false', 'true or false', 'a number', 'true or false', 'true or false'], adc_set_clkdiv: ['a number to divide by'], adc_run: ['true or false'],
  dma_claim_unused_channel: ['true or false'], dma_channel_get_default_config: ['a channel'], channel_config_set_transfer_data_size: ['& and its settings', 'a size'], channel_config_set_read_increment: ['& and its settings', 'true or false'],
  channel_config_set_write_increment: ['& and its settings', 'true or false'], channel_config_set_dreq: ['& and its settings', 'what sets the pace'],
  dma_channel_configure: ['a channel', '& and its settings', 'the list to fill', '&adc_hw->fifo', 'how many', 'true or false'], dma_channel_set_write_addr: ['a channel', 'the list to fill', 'true or false'],
  dma_channel_start: ['a channel'], dma_channel_is_busy: ['a channel'], dma_channel_wait_for_finish_blocking: ['a channel'],
  flash_range_erase: ['a place', 'how many bytes'], flash_range_program: ['a place', 'the bytes to write', 'how many'], save_and_disable_interrupts: [], restore_interrupts: ['what save_and_disable_interrupts gave'],
  uart_default_tx_wait_blocking: [],
  xTaskCreate: ['the function to run', 'a name in quotes', 'how much stack', 'NULL', 'a priority', 'NULL'], vTaskStartScheduler: [], vTaskDelay: ['a number of ticks'], pdMS_TO_TICKS: ['a number of milliseconds'],
  xSemaphoreCreateMutex: [], xSemaphoreTake: ['a lock', 'how long to wait'], xSemaphoreGive: ['a lock'],
  xQueueCreate: ['how many', 'the size of one'], xQueueSend: ['a queue', '& and a variable', 'how long to wait'], xQueueReceive: ['a queue', '& and a variable', 'how long to wait'],
  multicore_launch_core1: ['the function to run'], multicore_fifo_push_blocking: ['a number'], multicore_fifo_pop_blocking: [], multicore_fifo_rvalid: [],
  mutex_init: ['& and a lock'], mutex_enter_blocking: ['& and a lock'], mutex_exit: ['& and a lock'],
  sleep_run_from_xosc: [], sleep_goto_sleep_for: ['a number of milliseconds', 'the function to run'], sleep_goto_dormant_until_pin: ['a pin', 'true or false', 'true or false'], sleep_power_up: [],
  hardware_alarm_set_callback: ['an alarm', 'NULL'], hardware_alarm_unclaim: ['an alarm'],
  start_program: ['a place in the flash'],
  mbedtls_md_info_from_type: ['a kind of seal'], mbedtls_md_hmac: ['the kind of seal', 'the list with the key', 'how many', 'the bytes to seal', 'how many', 'the list to fill'],
} as const;
const GIVES: Partial<Record<Pico, Type>> = { gpio_get: 'bool', time_us_32: 'uint', pwm_gpio_to_slice_num: 'uint', adc_read: 'half', i2c_init: 'uint', i2c_write_blocking: 'int', i2c_read_blocking: 'int', watchdog_caused_reboot: 'bool',
  uart_init: 'uint', uart_is_readable: 'bool', uart_is_readable_within_us: 'bool', uart_getc: 'byte', dma_claim_unused_channel: 'int', dma_channel_get_default_config: 'settings', dma_channel_is_busy: 'bool', save_and_disable_interrupts: 'uint',
  xTaskCreate: 'int', pdMS_TO_TICKS: 'uint', xSemaphoreCreateMutex: 'handle', xSemaphoreTake: 'int', xSemaphoreGive: 'int', xQueueCreate: 'handle', xQueueSend: 'int', xQueueReceive: 'int',
  multicore_fifo_pop_blocking: 'uint', multicore_fifo_rvalid: 'bool', sleep_goto_sleep_for: 'bool',
  mbedtls_md_info_from_type: 'handle', mbedtls_md_hmac: 'int',
};
/** Which file each function comes from, if it isn't pico/stdlib.h. */
const HEADERS: [starts: RegExp, header: string][] = [
  [/^[vx]Task/, 'task.h'], [/^pdMS/, 'FreeRTOS.h'], [/^xSemaphore/, 'semphr.h'], [/^xQueue/, 'queue.h'], [/^multicore/, 'pico/multicore.h'], [/^mutex/, 'pico/mutex.h'], [/^sleep_(run|goto|power)/, 'pico/sleep.h'], [/^hardware_alarm/, 'hardware/timer.h'], [/^mbedtls/, 'mbedtls/md.h'], [/^start_program/, 'handover.h'],
];
const headerOf = (name: string) => {
  const of = HEADERS.find(([starts]) => starts.test(name));
  if (of) return of[1];
  const [part = ''] = /^(pwm|adc|i2c|watchdog|irq|dma|flash)(?=_)/.exec(name) ?? [];
  return name === 'printf' ? 'stdio.h' : /_interrupts$/.test(name) ? 'hardware/sync.h' : name.startsWith('channel_config') ? 'hardware/dma.h' : part ? `hardware/${part}.h` : 'pico/stdlib.h';
};
const quoted = (header: string) => (header === 'stdio.h' ? `<${header}>` : `"${header}"`);
/** The compiler can see inside these. Anything else might run code it knows nothing about, so it has to look at every variable again afterwards. */
const SEEN_INTO: Pico[] = ['gpio_put', 'gpio_get', 'gpio_set_dir', 'time_us_32', 'pwm_gpio_to_slice_num', 'pwm_set_wrap', 'pwm_set_gpio_level', 'pwm_set_enabled', 'adc_select_input', 'adc_read',
  'uart_is_readable', 'uart_getc', 'uart_putc', 'uart_putc_raw', 'uart_write_blocking', 'uart_read_blocking', 'dma_channel_is_busy', 'dma_channel_start', 'dma_channel_set_write_addr'];
const REGISTERS = { gpio_in: 'read', gpio_out: 'both', gpio_set: 'write', gpio_clr: 'write', gpio_togl: 'write' } as const;
export type Register = keyof typeof REGISTERS;
const isRegister = (name: string): name is Register => Object.hasOwn(REGISTERS, name);
export type Pico = keyof typeof PICO;
const isPico = (name: string): name is Pico => Object.hasOwn(PICO, name);

const KINDS: Record<string, Type> = { int: 'int', bool: 'bool', uint: 'uint', uint32_t: 'uint', uint8_t: 'byte', uint16_t: 'half', dma_channel_config: 'settings', SemaphoreHandle_t: 'handle', QueueHandle_t: 'handle', TaskHandle_t: 'handle', mutex_t: 'lock' };
const isKind = (word: string) => Object.hasOwn(KINDS, word);
const WORDS = [...Object.keys(KINDS), 'void', 'const', 'volatile', 'if', 'else', 'while', 'for', 'break', 'continue', 'return', 'true', 'false'];
const VALUES: Record<string, number> = { true: 1, false: 0, GPIO_OUT: 1, GPIO_IN: 0, GPIO_IRQ_EDGE_FALL: 4, GPIO_IRQ_EDGE_RISE: 8, GPIO_FUNC_UART: 2, GPIO_FUNC_I2C: 3, GPIO_FUNC_PWM: 4, GPIO_FUNC_SIO: 5, uart0: 0, uart1: 1, i2c0: 0, i2c1: 1, PICO_ERROR_GENERIC: -1,
  UART0_IRQ: 20, UART1_IRQ: 21, DREQ_ADC: 36, DREQ_FORCE: 63, DMA_SIZE_8: 0, DMA_SIZE_16: 1, DMA_SIZE_32: 2, XIP_BASE: 0x10000000, FLASH_SECTOR_SIZE: 4096, FLASH_PAGE_SIZE: 256, PICO_FLASH_SIZE_BYTES: 2097152,
  NULL: 0, pdTRUE: 1, pdFALSE: 0, pdPASS: 1, pdFAIL: 0, portMAX_DELAY: -1, MBEDTLS_MD_SHA256: 9,
};
/** How many bytes one of each takes. */
export const SIZES: Record<Type, number> = { int: 4, uint: 4, half: 2, byte: 1, bool: 1, settings: 4, handle: 4, lock: 4 };
const INT = 'Use int instead.', UINT = 'Use uint32_t instead.', NOTHING = '';
const LATER: Record<string, string> = {
  switch: 'Use if and else instead.', case: 'Use if and else instead.', default: 'Use if and else instead.', do: 'Use while instead.', goto: 'Use a loop instead.',
  float: 'Use int instead, for whole numbers.', double: 'Use int instead, for whole numbers.', char: INT, long: INT, short: INT, unsigned: UINT, signed: INT,
  uint64_t: UINT, int8_t: INT, int16_t: INT, int32_t: INT, int64_t: INT, size_t: UINT,
  struct: NOTHING, enum: NOTHING, union: NOTHING, typedef: NOTHING, static: 'Put the variable above main instead.', extern: NOTHING, inline: NOTHING,
  xTaskCreatePinnedToCore: 'Use xTaskCreate instead.', xTaskDelayUntil: 'Use vTaskDelay instead.', vTaskDelete: 'Let the task go round for ever.', xSemaphoreCreateBinary: 'Use xSemaphoreCreateMutex, or a queue.', xSemaphoreCreateCounting: 'Use a queue instead.',
  xSemaphoreGiveFromISR: 'Set a volatile variable, and let a task look at it.', xQueueSendFromISR: 'Set a volatile variable, and let a task look at it.', TickType_t: UINT, taskENTER_CRITICAL: 'Use a lock instead.', critical_section_t: 'Use mutex_t instead.',
  mutex_try_enter: 'Use mutex_enter_blocking instead.', sleep_goto_sleep_until: 'Use sleep_goto_sleep_for instead.', sleep_goto_dormant_until_edge_high: 'Use sleep_goto_dormant_until_pin instead.', __wfi: 'Use sleep_ms, or pico/sleep.h.',
  sprintf: 'Use printf instead.', snprintf: 'Use printf instead.', uart_puts: 'Use printf, or uart_putc for one letter at a time.', puts: 'Use printf instead.', stdio_init_all: 'Use stdio_uart_init_full instead.', stdio_uart_init: 'Use stdio_uart_init_full instead.',
  pwm_set_clkdiv: 'Use pwm_set_wrap on its own.', pwm_set_chan_level: 'Use pwm_set_gpio_level instead.', pwm_init: 'Use pwm_set_wrap and pwm_set_enabled instead.', pwm_config: 'Use pwm_set_wrap and pwm_set_enabled instead.', time_us_64: 'Use time_us_32 instead.', absolute_time_t: 'Use time_us_32 instead.', add_repeating_timer_ms: 'Use time_us_32 instead.',
  mbedtls_md_setup: 'Use mbedtls_md_hmac instead, which does it all in one go.', mbedtls_sha256: 'Use mbedtls_md_hmac instead. Anybody can work out a SHA-256, but only somebody with the key can work out that.', memcmp: 'Compare them in a loop.', memcpy: 'Copy them in a loop.',
  watchdog_reboot: 'Use watchdog_enable instead.', watchdog_disable: NOTHING, watchdog_enable_caused_reboot: 'Use watchdog_caused_reboot instead.', watchdog_hw: NOTHING,
  uart_tx_wait_blocking: 'Use uart_default_tx_wait_blocking, for uart0.', irq_set_priority: NOTHING, dma_channel_set_read_addr: NOTHING, dma_channel_set_trans_count: NOTHING, dma_channel_set_irq0_enabled: 'Use dma_channel_is_busy instead.', dma_channel_transfer_to_buffer_now: 'Use dma_channel_set_write_addr instead.',
  gpio_put_masked: 'Use gpio_put, or a register.', gpio_set_mask: 'Use the register gpio_set.', gpio_clr_mask: 'Use the register gpio_clr.', gpio_xor_mask: 'Use the register gpio_togl.',
  GPIO_IRQ_LEVEL_LOW: 'Use GPIO_IRQ_EDGE_FALL instead.', GPIO_IRQ_LEVEL_HIGH: 'Use GPIO_IRQ_EDGE_RISE instead.',
};
const LEFT_IN_MEMORY = 537001712; // what a variable holds before anything is put in it: whatever was there last

class Stop extends Error { constructor(readonly mistake: Mistake) { super(mistake.says); } }
const stop = (line: number, says: string): never => { throw new Stop({ line, says }); };

export function compile(source: string): { program: Program } | { mistake: Mistake } {
  try {
    return { program: parse(read(source)) };
  } catch (e) {
    if (e instanceof Stop) return { mistake: e.mistake };
    if (e instanceof RangeError) return { mistake: { line: 1, says: 'There are too many brackets inside brackets in this program.' } };
    throw e;
  }
}

// ---- from text to words and signs

interface Token { kind: 'name' | 'number' | 'sign' | 'text' | 'end'; text: string; line: number; value: number }
interface Words { tokens: Token[]; included: Set<string>; defined: string[] }

const PIECE = /[ \t\r\f\v]+|\n|\/\/[^\n]*|\/\*[^]*?\*\/|#[^\n]*|"(?:[^"\\\n]|\\[^\n])*"|'(?:[^'\\\n]|\\[^\n])'|[A-Za-z_]\w*|\d[\w.]*|<<=|>>=|->|\+\+|--|&&|\|\||<<|>>|[-+*/%&|^<>=!]=|[-+*/%&|^<>=!~?:;,(){}[\].]/y;

function read(source: string): Words {
  const tokens: Token[] = [], defines = new Map<string, Token[]>();
  const included = new Set<string>();
  let line = 1;

  /** Cuts one stretch of text into tokens. `into` is the program, or what a #define stands for. */
  function cut(text: string, into: Token[]) {
    PIECE.lastIndex = 0;
    while (PIECE.lastIndex < text.length) {
      const at = PIECE.lastIndex, piece = PIECE.exec(text)?.[0];
      if (piece === undefined) {
        if (text.startsWith('/*', at)) stop(line, 'This /* comment never ends. It needs a */ to close it.');
        const c = String.fromCodePoint(text.codePointAt(at)!);
        stop(line, c === '"' ? 'This text never ends. It needs another " to close it, on the same line.' : c === "'" ? "Single quotes hold just one letter, as in 'a'. For more, use double quotes." : `C doesn't use this character: ${c}`);
        return;
      }
      if (piece[0] === '#') {
        const next = PIECE.lastIndex;
        directive(piece);
        PIECE.lastIndex = next;
      } else if (piece[0] === '"') into.push({ kind: 'text', text: piece, line, value: 0 });
      else if (piece[0] === "'") into.push({ kind: 'number', text: piece, line, value: letters(piece, line).charCodeAt(0) });
      else if (/^\d/.test(piece)) into.push({ kind: 'number', text: piece, line, value: number(piece) });
      else if (/^[A-Za-z_]/.test(piece)) name(piece, into, []);
      else if (/^\S/.test(piece) && !/^\/[/*]/.test(piece)) into.push({ kind: 'sign', text: piece, line, value: 0 });
      line += piece.split('\n').length - 1;
    }
  }

  function name(text: string, into: Token[], inside: string[]) {
    const stands = inside.includes(text) ? undefined : defines.get(text);
    if (stands) {
      for (const t of stands) if (t.kind === 'name') name(t.text, into, [...inside, text]); else into.push({ ...t, line });
      return;
    }
    if (Object.hasOwn(LATER, text)) stop(line, `${text} is real C, but this chip hasn't learned it yet. ${LATER[text]}`.trim());
    into.push({ kind: 'name', text, line, value: 0 });
  }

  function number(text: string): number {
    const plain = text.replace(/[uUlL]+$/, '');
    if (plain.includes('.')) stop(line, `This chip only does whole numbers, so it can't use ${text}.`);
    const value = /^0[0-7]+$/.test(plain) ? parseInt(plain, 8) : /^(0[xX][\da-fA-F]+|0[bB][01]+|0|[1-9]\d*)$/.test(plain) ? Number(plain) : NaN;
    if (Number.isNaN(value)) stop(line, `${text} isn't a number the chip can read.`);
    if (value > 0xffffffff) stop(line, `${text} is too big. The most an int can hold is 2147483647.`);
    return value | 0;
  }

  function directive(text: string) {
    const [, word = '', rest = ''] = /^#\s*(\w*)\s*(.*?)\s*(?:\/[/*].*)?$/.exec(text.trimEnd()) ?? [];
    if (word === 'include') {
      const [, , name = ''] = /^([<"])((?:std(?:io|int|bool|lib)|FreeRTOS|task|semphr|queue|handover|mbedtls\/md|pico\/(?:stdlib|stdio_uart|multicore|mutex|sync|sleep)|hardware\/(?:gpio|irq|timer|pwm|adc|i2c|uart|watchdog|dma|flash|sync|structs\/sio))\.h)[>"]$/.exec(rest) ?? [];
      if (!name) stop(line, `This chip can't find ${rest || 'a file with no name'}. It knows "pico/stdlib.h", <stdio.h>, and "hardware/" files for pwm, adc, i2c, watchdog, irq, dma, flash and sync.`);
      if (/^(task|semphr|queue)\.h$/.test(name) && !included.has('FreeRTOS.h')) stop(line, `"FreeRTOS.h" has to be included before "${name}".`);
      included.add(name);
      return;
    }
    if (word !== 'define') stop(line, `This chip only knows #include and #define, not ${text.split(/\s/)[0]}.`);
    const [, called = '', stands = ''] = /^([A-Za-z_]\w*)(.*)$/.exec(rest) ?? [];
    if (!called) stop(line, 'A #define needs a name, then a value.');
    if (/^\(/.test(stands)) stop(line, "This chip hasn't learned a #define with brackets yet. Write a function instead.");
    if (/^\s*=[^=]|;\s*$/.test(stands)) stop(line, 'A #define is just a name and a value, with no = or ; in it.');
    const body: Token[] = [];
    defines.delete(called);
    cut(stands, body);
    defines.set(called, body);
  }

  cut(source, tokens);
  tokens.push({ kind: 'end', text: 'the end', line, value: 0 });
  return { tokens, included, defined: [...defines.keys()] };
}

// ---- from words and signs to instructions

/** What a piece of a sum turned out to be. */
interface Got { type: Type | 'void'; variable?: Name; item?: boolean; does?: boolean; puts?: boolean; from?: string }

const BIG = ['/', '%', '>>', '<', '>', '<=', '>='];
const LEVELS: Sum[][] = [['|'], ['^'], ['&'], ['==', '!='], ['<', '>', '<=', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '%']];
const CHANGES = ['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>='];

/** The gaps in some printf text, such as %d. */
const GAP = /%([-0]?[\d.]*)([a-zA-Z%]?)/g;

function parse({ tokens, included, defined }: Words): Program {
  let code: Op[] = [], at = 0, slots = 0, spots = 0, fn: Fn | null = null;
  const boot: Op[] = [], globals: Name[] = [], functions: Fn[] = [], notes: Mistake[] = [], buffers: Name[] = [], texts: string[] = [];
  const promised = new Map<Fn, number>(); // functions named but not written yet, and where
  const scopes: Map<string, Name>[] = [new Map()];
  const loops: { breaks: number[]; continues: number[] }[] = [];
  const rounds: { keep: number; from: number; to: number; fn: Fn }[] = []; // each loop's instructions, for the compiler to save work in
  const ends = new Map<Fn, number>();

  const next = () => tokens[at]!, last = () => tokens[at - 1] ?? tokens[0]!;
  const is = (text: string) => next().text === text && next().kind !== 'end';
  const take = () => tokens[at < tokens.length - 1 ? at++ : at]!;
  const maybe = (text: string) => is(text) && !!take();
  const emit = (op: Op) => code.push(op) - 1;
  const land = (jumps: number[], to = code.length) => { for (const j of jumps) (code[j] as { to: number }).to = to; };

  function need(sign: string) {
    if (maybe(sign)) return;
    const { line } = last(), t = next();
    if (sign === ';' && (t.line > line || t.kind === 'end')) stop(line, 'There should be a ; at the end of this line.');
    stop(line, t.kind === 'end' ? `There should be a ${sign} here, but the program ends.` : `There should be a ${sign} before ${t.text}.`);
  }
  function newName(what: string): Token {
    const t = next();
    if (t.text === '*') stop(t.line, "This chip hasn't learned about pointers yet, so there can't be a * here.");
    if (t.kind !== 'name' || WORDS.includes(t.text)) stop(t.line, t.kind === 'number' ? `${what} needs a name here. If ${t.text} came from a #define, that name is taken.` : `${what} needs a name before ${t.text}.`);
    return take();
  }

  // -- names

  const find = (name: string) => [...scopes].reverse().find(s => s.has(name))?.get(name); // the nearest one
  function unknown({ text, line }: Token): never {
    const later = tokens.some((t, i) => i > at && t.text === text && tokens[i + 1]?.text === '(' && ['void', ...Object.keys(KINDS)].includes(tokens[i - 1]?.text ?? ''));
    if (later) stop(line, `${text} is used here before the program says what it does. Move ${text} above this.`);
    const known = [...scopes.flatMap(s => [...s.keys()]), ...functions.map(f => f.name), ...defined, 'sio_hw', 'printf', ...Object.keys(PICO), ...Object.keys(VALUES), ...WORDS, 'sizeof'];
    return stop(line, `Nothing here is called ${text}.${guess(text, known)}`);
  }
  function guess(text: string, known: string[]): string {
    const best = known.map(k => ({ k, d: distance(k.toLowerCase(), text.toLowerCase()) })).reduce((a, b) => (b.d < a.d ? b : a));
    return best.d <= Math.min(2, text.length / 2 - 0.5) ? ` Did you mean ${best.k}?` : '';
  }
  function declare({ text: name, line }: Token, type: Type, fixed: boolean, shared = false, size?: number): Name {
    const scope = scopes.at(-1)!;
    if (scope.has(name) || (!fn && functions.some(f => f.name === name))) stop(line, `There's already something called ${name} here. Give this one another name.`);
    const made: Name = { name, type, fixed, shared, at: fn ? slots : spots, global: !fn, from: code.length, to: Infinity, ...(size !== undefined && { size }) };
    if (fn) slots += size ?? 1; else spots += size ?? 1;
    scope.set(name, made);
    (fn ? fn.names : globals).push(made);
    if (fn) fn.slots = Math.max(fn.slots, slots);
    return made;
  }
  function inScope(work: () => void) {
    const was = slots;
    scopes.push(new Map());
    work();
    for (const n of scopes.pop()!.values()) n.to = code.length;
    slots = was;
  }

  // -- sums. Each of these leaves exactly one value on the stack.

  function value(): Got {
    const got = change();
    if (got.type === 'void') stop(last().line, `${got.from} doesn't give anything back, so it can't be used as a value.`);
    return got;
  }
  function into(type: Type) {
    if (type === 'bool') emit({ op: 'bool' });
    if (type === 'byte' || type === 'half') { emit({ op: 'push', v: type === 'byte' ? 0xff : 0xffff }); emit({ op: 'sum', does: '&' }); }
  }
  function mayChange(v: Name, line: number) {
    if (v.register === 'gpio_in') stop(line, "The manual says gpio_in is read only. It shows what the pins read, and a program can't change it.");
    if (v.fixed) stop(line, `${v.name} is marked const, so it can't change.`);
  }
  /** Gets ready to change something that's just been read: for a thing in a list, its number is needed twice. */
  function again(item?: boolean) {
    if (!item) return;
    const read = code.pop()!;
    emit({ op: 'dup' });
    code.push(read);
  }
  function store(v: Name, item?: boolean) {
    mayChange(v, last().line);
    into(v.type);
    if (item) return void emit({ op: 'place', at: v.at, global: v.global, size: v.size!, does: v.name });
    emit({ op: 'dup' });
    emit(v.register ? { op: 'poke', does: v.register } : { op: 'set', at: v.at, global: v.global });
  }
  /** Two whole numbers make one with no minus if either of them is. */
  const both = (a: Got, b: Got): Type => (a.type === 'uint' || b.type === 'uint' ? 'uint' : 'int');
  /** Adds the instruction for a sum, and says what kind of number comes out. */
  function work(sign: Sum, a: Got, b: Got): Type {
    const type = sign === '<<' || sign === '>>' ? both(a, a) : both(a, b);
    emit({ op: 'sum', does: type === 'uint' && BIG.includes(sign) ? `u${sign}` as Big : sign });
    return type;
  }

  function change(): Got {
    const left = choice(), sign = next();
    if (sign.kind !== 'sign' || !CHANGES.includes(sign.text)) return left;
    const v = left.variable;
    if (!v) return stop(sign.line, `Only a variable can go on the left of ${sign.text}.`);
    take();
    mayChange(v, sign.line);
    if (sign.text === '=') code.pop(); // its old value isn't needed
    else again(left.item);
    const right = value();
    if (sign.text !== '=') work(sign.text.slice(0, -1) as Sum, left, right);
    store(v, left.item);
    return { type: v.type, does: true, puts: sign.text === '=' };
  }

  function choice(): Got {
    const got = either();
    if (!maybe('?')) return got;
    const no = emit({ op: 'unless', to: 0 }), a = value();
    need(':');
    const done = emit({ op: 'jump', to: 0 });
    land([no]);
    const b = choice();
    land([done]);
    return { type: a.type === 'bool' && b.type === 'bool' ? 'bool' : both(a, b) };
  }
  const either = () => shortcut('||', () => shortcut('&&', () => sum(0)));
  /** && and || only work out their second half if the first hasn't settled it. */
  function shortcut(sign: '&&' | '||', part: () => Got): Got {
    let got = part();
    const settled: number[] = [];
    while (is(sign)) {
      take();
      emit({ op: 'bool' });
      emit({ op: 'dup' });
      if (sign === '||') emit({ op: 'not' });
      settled.push(emit({ op: 'unless', to: 0 }));
      emit({ op: 'pop' });
      part();
      emit({ op: 'bool' });
      got = { type: 'bool' };
    }
    land(settled);
    return got;
  }
  function sum(level: number): Got {
    const signs = LEVELS[level];
    if (!signs) return single();
    let got = sum(level + 1);
    while (next().kind === 'sign' && signs.includes(next().text as Sum)) {
      const does = take().text as Sum;
      const type = work(does, got, sum(level + 1));
      got = { type: level >= 3 && level <= 4 ? 'bool' : type };
    }
    return got;
  }

  function single(): Got {
    const t = next();
    if (t.kind === 'sign') {
      if (t.text === '!' || t.text === '~' || t.text === '-' || t.text === '+') {
        take();
        const got = single();
        if (t.text !== '+') emit({ op: ({ '!': 'not', '~': 'flip', '-': 'minus' } as const)[t.text] });
        return { type: t.text === '!' ? 'bool' : both(got, got) };
      }
      if (t.text === '++' || t.text === '--') {
        take();
        const got = single(), v = got.variable ?? stop(t.line, `${t.text} needs a variable after it.`);
        again(got.item);
        emit({ op: 'push', v: 1 });
        emit({ op: 'sum', does: t.text === '++' ? '+' : '-' });
        store(v, got.item);
        return { type: v.type, does: true };
      }
      if (t.text === '&' || t.text === '*') stop(t.line, `This chip hasn't learned about pointers yet, so ${t.text} can't go here.`);
    }
    return after(basic());
  }
  function after(got: Got): Got {
    const t = next();
    if (is('[')) stop(t.line, got.item ? "This chip hasn't learned about lists of lists yet." : `${got.variable?.name ?? 'This'} isn't a list, so it can't have [ ] after it.`);
    if (is('->')) stop(t.line, "This chip hasn't learned about pointers yet, so -> only goes after sio_hw.");
    if (!is('++') && !is('--')) return got;
    const v = got.variable ?? stop(t.line, `${t.text} needs a variable in front of it.`);
    take();
    const [on, off] = t.text === '++' ? ['+', '-'] as const : ['-', '+'] as const;
    if (got.item) { // change it, then work back to the value from before
      again(true);
      for (const does of [on, off]) { emit({ op: 'push', v: 1 }); emit({ op: 'sum', does }); if (does === on) store(v, true); }
      into(v.type);
      return { type: v.type, does: true };
    }
    emit({ op: 'dup' }); // the answer is the value from before
    emit({ op: 'push', v: 1 });
    emit({ op: 'sum', does: on });
    store(v);
    emit({ op: 'pop' });
    return { type: v.type, does: true };
  }
  function basic(): Got {
    const t = take();
    if (t.kind === 'number') { emit({ op: 'push', v: t.value }); return { type: t.value < 0 || /u[lL]*$/i.test(t.text) ? 'uint' : 'int' }; } // too big for an int, or marked u
    if (t.text === '(' && t.kind === 'sign') {
      const got = change();
      need(')');
      return { ...got, puts: false }; // extra brackets say they meant it
    }
    if (t.kind === 'text') stop(t.line, 'This chip can only use text in printf.');
    if (t.kind !== 'name' || (WORDS.includes(t.text) && !(t.text in VALUES))) {
      return stop(t.kind === 'end' ? last().line : t.line, t.kind === 'end' ? 'The program stops in the middle of something here.' : `${t.text} doesn't fit here.`);
    }
    if (Object.hasOwn(VALUES, t.text)) { emit({ op: 'push', v: VALUES[t.text]! }); return { type: t.text === 'true' || t.text === 'false' ? 'bool' : 'int' }; }
    if (t.text === 'sio_hw') return register(t);
    if (t.text === 'sizeof') {
      need('(');
      const of = take(), type = KINDS[of.text], v = type ? undefined : find(of.text) ?? unknown(of);
      need(')');
      emit({ op: 'push', v: v ? SIZES[v.type] * (v.size ?? 1) : SIZES[type!] });
      return { type: 'uint' };
    }
    const v = find(t.text);
    if (v?.window) {
      if (!maybe('[')) stop(t.line, `${t.text} is a view of the flash, so it needs [ ] after it to say which piece you mean.`);
      emit({ op: 'get', at: v.at, global: v.global });
      value();
      need(']');
      emit({ op: 'peek', wide: v.window });
      return { type: v.window === 1 ? 'byte' : 'int' };
    }
    if (v?.size) {
      if (!maybe('[')) stop(t.line, `${t.text} is a list, so it needs [ ] after it to say which one you mean.`);
      value();
      need(']');
      emit({ op: 'item', at: v.at, global: v.global, size: v.size, does: v.name });
      return { type: v.type, variable: v, item: true };
    }
    if (v) {
      emit({ op: 'get', at: v.at, global: v.global });
      return { type: v.type, variable: v };
    }
    return call(t);
  }
  function register({ line }: Token): Got {
    if (!included.has('pico/stdlib.h')) stop(line, 'sio_hw comes from pico/stdlib.h. Put #include "pico/stdlib.h" back at the top.');
    if (!maybe('->')) stop(line, 'sio_hw needs -> after it, then the name of a register.');
    const { text } = take();
    if (!isRegister(text)) return stop(line, `The manual has no register called ${text}.${guess(text, Object.keys(REGISTERS))}`);
    if (REGISTERS[text] === 'write' && !is('=')) stop(line, `The manual says ${text} is write only, so there's nothing to read back from it. Use a plain =.`);
    emit({ op: 'look', does: text });
    return { type: 'uint', variable: { name: text, type: 'uint', fixed: false, shared: true, at: 0, global: true, from: 0, to: 0, register: text } };
  }
  /** The function an interrupt should run, named in the brackets of the order that asks for it. */
  function handler(asks: string) {
    const [wants, looks] = asks.startsWith('gpio') ? ['uint,uint', 'uint pin, uint32_t events'] : asks === 'xTaskCreate' ? ['handle', 'void *unused'] : asks === 'sleep_goto_sleep_for' ? ['uint', 'uint alarm'] : ['', ''];
    maybe('&');
    const t = take(), f = functions.findIndex(g => g.name === t.text);
    if (t.kind !== 'name' || WORDS.includes(t.text)) stop(t.line, `${asks} needs the name of a function here, with a & in front, not ${t.text}.`);
    if (f < 0) unknown(t);
    const { gives, takes } = functions[f]!;
    if (gives !== 'void' || takes.join() !== wants) stop(t.line, `${t.text} has to start void ${t.text}(${looks}), or the chip can't run it.`);
    emit({ op: 'push', v: f });
  }
  /** A list of bytes, or the & of a single one, for a function that sends or receives them. */
  function buffer(asks: string, fills = /read_blocking$|^dma/.test(asks)) {
    const single = maybe('&'), t = take(), v = t.kind === 'name' ? find(t.text) : undefined;
    if (!v) return t.kind === 'name' && !WORDS.includes(t.text) ? unknown(t) : stop(t.line, `${asks} needs a list here, or a variable with a & in front, not ${t.text}.`);
    const part = !!v.size && maybe('[');
    if (part) {
      if (!single) stop(t.line, `${v.name}[ ] is what's in that place. To say where it is, put a & in front.`);
      value();
      need(']');
    } else if (v.size ? single : !single) stop(t.line, v.size ? `${v.name} is a list, so it doesn't need a & here.` : `${v.name} needs a & in front here, to say where it is and not what's in it.`);
    if (v.window || (v.type !== 'byte' && !(asks.startsWith('dma') && v.type === 'half'))) stop(t.line, `${asks} works in bytes, so ${v.name} has to be uint8_t.`);
    if (fills) mayChange(v, t.line);
    if (!part) emit({ op: 'push', v: 0 });
    emit({ op: 'aim', at: buffers.push(v) - 1, size: v.size ?? 1, does: v.name });
  }
  /** The & of something, for a function that changes it or uses it: some DMA settings, a lock, or any variable at all. */
  function address(asks: string, what: 'settings' | 'lock' | null) {
    const has = maybe('&'), t = take(), v = t.kind === 'name' ? find(t.text) : undefined;
    if (!v) return t.kind === 'name' && !WORDS.includes(t.text) ? unknown(t) : stop(t.line, `${asks} needs a & here, then the name of ${what === 'settings' ? 'some settings' : what === 'lock' ? 'a lock' : 'a variable'}, not ${t.text}.`);
    if (what === 'settings' && v.type !== what) stop(t.line, `${v.name} isn't a set of DMA settings. Those start as dma_channel_config.`);
    if (what === 'lock' && v.type !== what) stop(t.line, `${v.name} isn't a lock. One of those starts as mutex_t.`);
    if (!what && (v.size || v.window)) stop(t.line, `${asks} needs a single variable here, and ${v.name} isn't one.`);
    if (!has) stop(t.line, `${v.name} needs a & in front here, to say where it is and not what's in it.`);
    emit({ op: 'push', v: 0 });
    emit({ op: 'aim', at: buffers.push(v) - 1, size: 1, does: v.name });
  }
  function adcQueue() {
    const { line } = next();
    for (const word of ['&', 'adc_hw', '->', 'fifo']) if (!maybe(word)) stop(line, "This chip's DMA can only copy from the ADC so far, so this has to be &adc_hw->fifo.");
    emit({ op: 'push', v: 0 });
  }
  function print(t: Token): Got {
    let text = '', has = 0;
    if (!maybe('(')) stop(t.line, 'printf needs brackets after it.');
    if (!fn) stop(t.line, 'printf can only be used inside a function.');
    if (next().kind !== 'text') stop(t.line, 'printf needs some text in quotes first, such as printf("hello\\n");');
    while (next().kind === 'text') text += letters(take().text, t.line); // two pieces side by side make one
    const gaps = [...text.matchAll(GAP)].filter(m => m[2] !== '%');
    for (const [, how = '', c = ''] of gaps) {
      if (c && 'fFeEgG'.includes(c)) stop(t.line, `This chip only does whole numbers, so printf can't use %${c}. Use %d.`);
      if (c === 's') stop(t.line, "This chip can't fill a gap with text yet, so printf can't use %s. Put the words in the text itself.");
      if (!c || !'diuxXc'.includes(c) || how.includes('.')) stop(t.line, `printf doesn't know what to put in %${how}${c}. Use %d for a number${c ? '' : ', or %% for a percent sign'}.`);
    }
    while (maybe(',')) { value(); has++; }
    need(')');
    if (has !== gaps.length) stop(t.line, `This text has ${gaps.length || 'no'} gap${gaps.length === 1 ? '' : 's'} to fill, and there ${has === 1 ? 'is' : 'are'} ${has || 'no'} number${has === 1 ? '' : 's'} after it.`);
    emit({ op: 'print', does: text, takes: has });
    return { type: 'int', does: true, from: 'printf' };
  }
  function call(t: Token): Got {
    const f = functions.find(g => g.name === t.text), pico = isPico(t.text) ? t.text : null;
    const prints = !f && t.text === 'printf', header = headerOf(t.text);
    if (!f && !pico && !prints) return unknown(t);
    if (!f && !included.has(header)) stop(t.line, `${t.text} comes from ${header}. Put #include ${quoted(header)} ${header === 'pico/stdlib.h' ? 'back ' : ''}at the top.`);
    if (prints) return print(t);
    if (!maybe('(')) stop(t.line, `${t.text} needs brackets after it.`);
    if (!fn) stop(t.line, `${t.text} can only be used inside a function.`);
    const wants: readonly string[] = f ? f.takes : PICO[pico!];
    let has = 0;
    while (!is(')') && next().kind !== 'end') {
      if (has) need(',');
      if (pico && wants[has] === 'the function to run') handler(pico);
      else if (pico && /the bytes|the list/.test(wants[has] ?? '')) buffer(pico, wants[has] === 'the list to fill' || undefined);
      else if (pico && wants[has] === '& and its settings') address(pico, 'settings');
      else if (pico && wants[has] === '& and a lock') address(pico, 'lock');
      else if (pico && wants[has] === '& and a variable') address(pico, null);
      else if (pico && wants[has] === 'a name in quotes') {
        const name = take();
        if (name.kind !== 'text') stop(name.line, `${pico} needs a name in quotes here, such as "bell".`);
        emit({ op: 'push', v: texts.push(letters(name.text, name.line)) - 1 });
      }
      else if (pico && wants[has] === '&adc_hw->fifo') adcQueue();
      else value();
      if (f?.takes[has]) into(f.takes[has]!);
      has++;
      if (!is(',') && !is(')')) need(')');
    }
    need(')');
    if (has !== wants.length) {
      const list = f ? '' : `: ${wants.join(' and ')}`;
      stop(t.line, `${t.text} needs ${wants.length || 'no'} thing${wants.length === 1 ? '' : 's'} in its brackets${list}. This has ${has}.`);
    }
    if (f) emit({ op: 'call', fn: functions.indexOf(f) });
    else emit({ op: 'pico', does: pico!, takes: wants.length });
    return { type: f ? f.gives : GIVES[pico!] ?? 'void', does: true, from: t.text };
  }

  // -- statements

  function test() {
    const { line } = next(), got = value();
    if (got.puts) notes.push({ line, says: 'One = puts a value in. To compare two things, use ==.' });
  }
  /** Points out a ; that cuts a loop or an if off from its { }. */
  function cutOff(word: string) {
    if (is(';') && tokens[at + 1]?.text === '{') notes.push({ line: next().line, says: `This ; ends the ${word} here, so what's in the { } ${word === 'if' ? 'always runs' : "isn't part of it"}.` });
  }
  function block() {
    const open = last();
    while (!maybe('}')) {
      if (next().kind === 'end') stop(open.line, 'This { is still open when the program ends. A } is missing somewhere below it.');
      statement();
    }
  }
  const keep = () => emit({ op: 'keep', copies: [] });
  function loop(kept: number, body: () => { again: number }) {
    const mine = { breaks: [], continues: [] }, from = code.length;
    loops.push(mine);
    const { again } = body();
    loops.pop();
    rounds.push({ keep: kept, from, to: code.length, fn: fn! });
    land(mine.breaks);
    land(mine.continues, again);
  }

  function statement() {
    const t = next(), { line } = t;
    if (maybe('{')) return inScope(block);
    if (maybe(';')) return;
    if (is('}')) stop(line, 'There is one } too many by here.');
    if (isKind(t.text) || is('const') || is('volatile') || is('void')) return variables();
    const kept = is('while') ? keep() : -1;
    emit({ op: 'line', n: line });
    if (maybe('if')) {
      need('(');
      test();
      need(')');
      cutOff('if');
      const no = emit({ op: 'unless', to: 0 });
      inScope(statement);
      if (!maybe('else')) return land([no]);
      const done = emit({ op: 'jump', to: 0 });
      land([no]);
      inScope(statement);
      return land([done]);
    }
    if (is('else')) stop(line, 'This else has no if in front of it.');
    if (maybe('while')) {
      return loop(kept, () => {
        const again = code.length - 1; // back to this line, so each time round shows up
        need('(');
        test();
        need(')');
        cutOff('while');
        const out = emit({ op: 'unless', to: 0 });
        inScope(statement);
        emit({ op: 'jump', to: again });
        land([out]);
        return { again };
      });
    }
    if (maybe('for')) return inScope(() => forLoop(line));
    if (is('break') || is('continue')) {
      const word = take().text as 'break' | 'continue', mine = loops.at(-1);
      if (!mine) stop(line, `${word} only makes sense inside a loop.`);
      mine![`${word}s`].push(emit({ op: 'jump', to: 0 }));
      return need(';');
    }
    if (maybe('return')) {
      const { name, gives } = fn!;
      if (is(';')) {
        if (gives !== 'void') stop(line, `${name} is marked ${gives}, so return needs a value after it.`);
        emit({ op: 'push', v: 0 });
      } else {
        if (gives === 'void') stop(line, `${name} is marked void, so it has nothing to give back.`);
        value();
        into(gives as Type);
      }
      need(';');
      emit({ op: 'return' });
      return;
    }
    const got = change();
    need(';');
    if (!got.does) notes.push({ line, says: 'This line works something out, then does nothing with it. To put a value in, use a single =.' });
    emit({ op: 'pop' });
  }

  function forLoop(line: number) {
    need('(');
    if (isKind(next().text) || is('const') || is('volatile')) variables(true);
    else if (!maybe(';')) { change(); emit({ op: 'pop' }); need(';'); }
    loop(keep(), () => {
      const check = code.length;
      let out: number[] = [];
      if (!is(';')) { test(); out = [emit({ op: 'unless', to: 0 })]; }
      need(';');
      // the step is written before the body but happens after it, so its instructions are set aside
      const main = code, step: Op[] = [];
      code = step;
      if (!is(')')) { change(); emit({ op: 'pop' }); }
      code = main;
      need(')');
      cutOff('for');
      inScope(statement);
      const again = emit({ op: 'line', n: line }), moved = code.length;
      code.push(...step.map(o => ('to' in o ? { ...o, to: o.to + moved } : o)));
      emit({ op: 'jump', to: check });
      land(out);
      return { again };
    });
  }

  /** const and volatile, in either order, and the word after them. */
  function kind() {
    let fixed = false, shared = false, after = '';
    while (is('const') || is('volatile')) { after = take().text; if (after === 'const') fixed = true; else shared = true; }
    const word = take();
    if (after && !isKind(word.text)) stop(word.line, `${after} needs a kind after it, such as int or bool, not ${word.text}.`);
    return { word, fixed, shared };
  }
  function variables(started = false) {
    const { line } = next(), { word, fixed, shared } = kind(), type = KINDS[word.text] ?? stop(line, 'A variable needs a kind, such as int or bool. void means nothing at all.');
    if (!started) emit({ op: 'line', n: line });
    do { if (is('*')) view(type, fixed); else variable(newName(word.text), type, fixed, shared); } while (maybe(','));
    need(';');
  }
  function variable(called: Token, type: Type, fixed: boolean, shared: boolean) {
    if (is('[')) return list(called, type, fixed, shared);
    const has = maybe('=');
    if (has) value();
    else emit({ op: 'push', v: !fn ? 0 : type === 'bool' ? 1 : LEFT_IN_MEMORY });
    into(type);
    const v = declare(called, type, fixed, shared);
    emit({ op: 'set', at: v.at, global: v.global });
  }
  /** A window onto the flash: const uint8_t *name = (const uint8_t *)(XIP_BASE + somewhere); */
  function view(type: Type, fixed: boolean) {
    const { line } = take(), says = () => stop(line, "This chip hasn't learned about pointers yet, apart from one onto the flash: const uint8_t *saved = (const uint8_t *)(XIP_BASE + place);");
    if (!fixed || (type !== 'byte' && type !== 'int')) says();
    const called = newName('*');
    if (!maybe('=') || !maybe('(')) says();
    maybe('const');
    if (KINDS[take().text] !== type || !maybe('*') || !maybe(')')) says();
    single();
    const v = declare(called, 'uint', false, false);
    v.window = type === 'byte' ? 1 : 4;
    emit({ op: 'set', at: v.at, global: v.global });
  }
  /** A number that the compiler can work out for itself, for the size of a list. */
  function fixedNumber(level = 0): number | null {
    if (level === 2) {
      if (maybe('(')) { const n = fixedNumber(); return n !== null && maybe(')') ? n : null; }
      const t = next(), n = t.kind === 'number' ? t.value : Object.hasOwn(VALUES, t.text) ? VALUES[t.text]! : null;
      if (n !== null) take();
      return n;
    }
    let n = fixedNumber(level + 1);
    while (n !== null && (level ? is('*') || is('/') : is('+') || is('-'))) {
      const sign = take().text, by = fixedNumber(level + 1);
      n = by === null ? null : sign === '*' ? n * by : sign === '/' ? (by ? Math.trunc(n / by) : null) : sign === '+' ? n + by : n - by;
    }
    return n;
  }
  function list(called: Token, type: Type, fixed: boolean, shared: boolean) {
    const { text: name, line } = called;
    take();
    const given = is(']') ? null : fixedNumber();
    if (!is(']')) stop(line, `The size of ${name} has to be a plain number.`);
    take();
    if (is('[')) stop(line, "This chip hasn't learned about lists of lists yet.");
    const has = maybe('='), begins = at;
    let count = 0, depth = 0;
    if (has) {
      need('{');
      for (let k = at; tokens[k]!.kind !== 'end' && !(depth === 0 && tokens[k]!.text === '}'); k++) { // how many, for a list that doesn't say
        if (count === 0) count = 1;
        if (tokens[k]!.text === '(') depth++;
        if (tokens[k]!.text === ')') depth--;
        if (depth === 0 && tokens[k]!.text === ',' && tokens[k + 1]!.text !== '}') count++;
      }
    }
    const size = given ?? count;
    if (size < 1 || (given === null && !has)) stop(line, `${name} needs a size, such as ${name}[8].`);
    if (size > 10_000) stop(line, `${name} is too big. This chip hasn't the memory for ${size} of them.`);
    if (count > size) stop(line, `${name} has room for ${size}, and there are ${count} here.`);
    const v = declare(called, type, fixed, shared, size), junk = type === 'bool' ? 1 : type === 'byte' ? LEFT_IN_MEMORY & 0xff : type === 'half' ? LEFT_IN_MEMORY & 0xffff : LEFT_IN_MEMORY;
    emit({ op: 'fill', at: v.at, global: v.global, size, v: has || !fn ? 0 : junk });
    if (begins === at) return;
    for (let i = 0; i < count; i++) {
      if (i) need(',');
      emit({ op: 'push', v: i });
      value();
      into(type);
      emit({ op: 'place', at: v.at, global: v.global, size, does: name });
      emit({ op: 'pop' });
    }
    maybe(',');
    need('}');
  }

  // -- the program as a whole

  function outside() {
    const { line } = next(), { word, fixed, shared } = kind();
    if (word.text === '}') stop(line, 'There is one } too many by here.');
    if (!isKind(word.text) && word.text !== 'void') {
      if (word.kind === 'name' && !WORDS.includes(word.text) && !isPico(word.text)) unknown(word);
      stop(line, `${word.text} can only be used inside a function.`);
    }
    const called = newName(word.text);
    if (maybe('(')) return written(called, KINDS[word.text] ?? 'void');
    if (word.text === 'void') stop(line, 'A variable needs a kind, such as int or bool. void means nothing at all.');
    const main = code, type = KINDS[word.text]!;
    code = boot; // globals are filled in before main starts
    variable(called, type, fixed, shared);
    while (maybe(',')) variable(newName(word.text), type, fixed, shared);
    code = main;
    need(';');
  }

  function written(called: Token, gives: Type | 'void') {
    const { text: name, line } = called, takes: { type: Type; called: Token | null }[] = [];
    if (is('void') && tokens[at + 1]?.text === ')') take();
    while (!is(')')) {
      if (takes.length) need(',');
      if (is('void') && tokens[at + 1]?.text === '*') { // whatever a task was given. None of these use it
        take();
        const star = take();
        takes.push({ type: 'handle', called: is(',') || is(')') ? { ...star, text: 'unused' } : newName('void') });
        continue;
      }
      const { word } = kind(), type = KINDS[word.text] ?? stop(word.line, `${name} needs a kind, such as int or bool, before each thing in its brackets.`);
      takes.push({ type, called: is(',') || is(')') ? null : newName(word.text) });
      if (!is(',') && !is(')')) need(')');
    }
    need(')');
    if (name === 'main' && takes.length) stop(line, 'main has nothing in its brackets on this chip.');

    const before = functions.find(f => f.name === name);
    if (globals.some(g => g.name === name) || (before && !promised.has(before))) stop(line, `There's already something called ${name} here. Give this one another name.`);
    const f: Fn = before ?? { name, start: 0, takes: takes.map(p => p.type), gives, slots: 0, names: [] };
    if (before && (before.gives !== gives || before.takes.join() !== takes.map(p => p.type).join())) stop(line, `This doesn't match the ${name} promised earlier.`);
    if (!before) functions.push(f);
    if (maybe(';')) { promised.set(f, line); return; }
    promised.delete(f);

    need('{');
    f.start = code.length;
    fn = f;
    slots = 0;
    inScope(() => {
      for (const p of takes) declare(p.called ?? stop(line, `Each thing in ${name}'s brackets needs a name.`), p.type, false);
      block();
      emit({ op: 'push', v: 0 });
      emit({ op: 'return' });
    });
    ends.set(f, code.length);
    fn = null;
  }

  /** Whether these instructions could change a global, or run something the compiler can't see into. */
  function touches(at: number, from: number, to: number, been: Fn[] = []): boolean {
    return code.slice(from, to).some(o => {
      if (o.op === 'set') return o.global && o.at === at;
      if (o.op === 'pico') return !SEEN_INTO.includes(o.does);
      const f = o.op === 'call' ? functions[o.fn]! : null;
      return !!f && !been.includes(f) && touches(at, f.start, ends.get(f)!, [...been, f]);
    });
  }
  /**
   * Real compilers save work. If nothing in a loop could change a variable, they read it once, before the loop starts.
   * That's only a mistake when something else changes it, such as an interrupt. volatile tells them not to.
   */
  function saveWork() {
    for (const { keep: kept, from, to, fn: f } of rounds.sort((a, b) => a.from - b.from)) { // outside loops first
      for (const g of globals) {
        const { at } = g, reads = g.fixed || g.shared || g.size ? [] : code.flatMap((o, i) => (i >= from && i < to && o.op === 'get' && o.global && o.at === at ? [i] : []));
        if (!reads.length || touches(at, from, to)) continue;
        const spare = f.slots++;
        (code[kept] as { copies: [number, number][] }).copies.push([at, spare]);
        for (const i of reads) code[i] = { op: 'get', at: spare, global: false };
      }
    }
  }

  while (next().kind !== 'end') outside();
  for (const [f, line] of promised) stop(line, `${f.name} is promised here, but never written.`);
  const main = functions.findIndex(f => f.name === 'main');
  if (main < 0) stop(1, "Every program needs a main. That's where the chip starts.");
  saveWork();
  const start = code.length;
  code.push(...boot.map(o => ('to' in o ? { ...o, to: o.to + start } : o)));
  emit({ op: 'call', fn: main });
  for (const g of globals) { g.from = 0; }
  return { code, start, globals, functions, notes, buffers, texts };
}

const STANDS: Record<string, string> = { n: '\n', t: '\t', r: '\r', '0': '\0', '"': '"', "'": "'", '\\': '\\' };
/** What's inside some quotes, with \n and its friends turned into what they stand for. */
const letters = (piece: string, line: number) => piece.slice(1, -1).replace(/\\(.)/g, (all: string, c: string) => STANDS[c] ?? stop(line, `${all} doesn't stand for anything. For a new line, use \\n.`));

/** How many letters would have to change to turn one word into the other. Two swapped neighbours count as one. */
function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i ? (j ? 0 : i) : j)));
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + +(a[i - 1] !== b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i]![j] = Math.min(d[i]![j]!, d[i - 2]![j - 2]! + 1);
    }
  }
  return d[a.length]![b.length]!;
}
