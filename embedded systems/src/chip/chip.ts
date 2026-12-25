// The pretend chip: runs a program, looks after the pins, and keeps its own time. It knows nothing about lanterns or lessons.
import type { Fn, Name, Op, Pico, Program, Register, Sum, Type } from './compile';
import { wavesOf, type Held, type Message, type Pins, type World } from './world';

export type Level = 0 | 1;
/** A pin that's switched very fast by the chip's own counter is worth something in between: how much of the time it's on. */
export interface Edge { at: number; pin: number; level: number }
/** A variable, with what to write in its box. */
export interface Box { name: string; shows: string; value: number; type: Type }
export interface Chip {
  /** Microseconds since it started. */
  readonly now: number;
  /** The line it's about to run, or is waiting on. */
  readonly line: number | null;
  /** How many lines it has run. */
  readonly lines: number;
  /** The function it's in. */
  readonly inside: string;
  readonly stopped: { says: string; crashed: boolean } | null;
  /** Every change on a pin, oldest first. */
  readonly edges: Edge[];
  level(pin: number): number;
  /** How many times a pin has gone from 0 to 1. */
  rises(pin: number): number;
  /** When it first did, in microseconds, or null if it never has. */
  began(pin: number): number | null;
  /** The counter that switches a pin fast: how far it counts, and the level the pin is on below. Null if the pin isn't given to one. */
  counter(pin: number): { wrap: number; level: number; on: boolean } | null;
  /** How many times it has printed something, and what it was last time. */
  readonly said: { times: number; text: string };
  /** Everything said on the bus, oldest first. */
  readonly messages: Message[];
  /** What every output has been told, one bit for each pin: the register gpio_out. */
  readonly outs: number;
  /** A button that joins the pin to ground while it's down. One that chatters bounces a few times before it settles. */
  hold(pin: number, down: boolean, chatters?: boolean): void;
  /** The variables that can be seen from here. */
  memory(): Box[];
  /** Each function that hasn't finished yet, from main inwards: the line it has got to, and how many bytes of the stack it's holding. */
  calls(): { name: string; line: number; bytes: number }[];
  /** How many times the watchdog has started the chip again. */
  readonly restarts: number;
  /** Whether the watchdog is watching, so that a crash won't be the end of it. */
  readonly guarded: boolean;
  /** Stops everything where it is, as a jolt of electricity might. Its pins stay as they are. */
  freeze(): void;
  /** Says whether it stopped early, because it was about to run one of these lines. The next run carries on from there. */
  run(micros: number, stops?: ReadonlySet<number>): boolean;
  /** Lets the next run go past the line it's on, even if that's one to stop at. */
  carryOn(): void;
  /** Runs one line, jumping over any wait. Something on a pin can cut a wait short, and then the next step goes into the interrupt. */
  /** `through` runs any interrupts to their end on the way, for when they come thick and fast. */
  step(through?: boolean): void;
}

// shortcut: every line takes this long, far slower than a real Pico, so a loop that never waits is cheap to run. Revisit if a machine ever needs to count cycles.
export const LINE_MICROS = 20;
const PINS = 29;
/** Bytes set aside for the variables of functions that haven't finished, as the Pico's software kit does unless it's told otherwise. */
export const STACK = 2048;
const EACH = 8, BROKEN_INTO = 32; // bytes: what a call has to remember to find its way back, and what an interrupt does
const SIZES: Record<Type, number> = { int: 4, uint: 4, half: 2, byte: 1, bool: 1 };
/** About how much of the stack a function takes. Real ones round it up to a multiple of 8. */
function bytesOf({ names }: Fn): number {
  const slots: number[] = []; // two variables that are never there together can share a place
  for (const { at, type, size = 1 } of names) for (let i = at; i < at + size; i++) slots[i] = Math.max(slots[i] ?? 0, SIZES[type]);
  return EACH + Math.ceil(slots.reduce((sum, n) => sum + (n ?? 0), 0) / 8) * 8;
}
const MOVE = 1000; // microseconds between one small movement of the things outside and the next
const LONGEST_WAIT = 8388; // milliseconds: the most a watchdog can be asked to wait
const FINISHED = 'The program has finished. Nothing is telling the chip what to do next.';

const FALL = 4, RISE = 8; // as GPIO_IRQ_EDGE_FALL and GPIO_IRQ_EDGE_RISE
/** When a switch that chatters changes its mind, in microseconds: three falls as it goes down, and two more as it comes up. */
const CHATTER = { down: [0, 400, 900, 1500, 2100], up: [0, 500, 1100, 1600, 2300] };
const PATIENCE = 2_000_000; // microseconds that one step will go round a loop that does nothing

/** `asks` is which changes should interrupt the program, and `news` is which have happened since it last did. */
interface Pin { out: boolean; value: Level; pull: Level; held: boolean; fed: Held; rises: number; began: number | null; asks: number; news: number; job: Job; wire: Level }
/** How the chip leaves each pin when it starts. */
const FRESH = { out: false, value: 0, pull: 0, asks: 0, news: 0, job: 0, wire: 1 } as const satisfies Partial<Pin>;
const enum Job { None = 0, Serial = 2, Bus = 3, Counter = 4, Plain = 5 } // numbered as in the chip's manual
const COUNTS = 125; // how many times a counter counts in a microsecond
const SENDS = [[0, 12, 16, 28], [4, 8, 20, 24]]; // the pins that each serial port can send on
const QUEUE = 32; // letters the serial port holds before a program has to wait
const NOISE = 12; // how far a measurement can be out, in 4096ths
/** One shape for every instruction, which the browser runs a good deal faster than many. */
interface Order { op: Op['op']; n: number; does: string; global: boolean; copies: [number, number][]; size: number }
const NONE: [number, number][] = [], NOTHING: number[] = [];
const order = (o: Op): Order => ({
  op: o.op, does: 'does' in o ? o.does : '', global: 'global' in o && o.global, copies: 'copies' in o ? o.copies : NONE,
  size: 'size' in o ? o.size : 'takes' in o ? o.takes : 0,
  n: 'v' in o && 'at' in o ? o.at : 'takes' in o ? o.takes : 'n' in o ? o.n : 'v' in o ? o.v : 'at' in o ? o.at : 'to' in o ? o.to : 'fn' in o ? o.fn : 0,
});
interface Frame { fn: Fn; back: number; slots: number[]; bytes: number; from: number; broke?: true } // from: the line that called it, or that an interrupt broke into

export function createChip({ code: ops, start, globals, functions, buffers }: Program, world: World = {}): Chip {
  const code = ops.map(order), fills = ops.map(o => (o.op === 'fill' ? o.v : 0));
  // a pin starts as an input with a weak pull towards 0, as on the real chip
  const pins = Array.from({ length: PINS }, (): Pin => ({ ...FRESH, held: false, fed: null, rises: 0, began: null }));
  const slices = Array.from({ length: 8 }, () => ({ wrap: 0xffff, on: false, levels: [0, 0] as [number, number] })), messages: Message[] = [], buses = [0, 0]; // buses: how fast each one goes
  let adc = { on: false, input: 0, seed: 20_251_225 }, serial: { pin: number; bit: number } | null = null, sending = 0, said = { times: 0, text: '' }; // sending: when the last letter will have gone
  const stack: number[] = [], frames: Frame[] = [], store: number[] = [], edges: Edge[] = [];
  let slots: number[] = store; // the variables of the function it's in
  let pc = start, now = 0, wakes = 0, lines = 0, current = 0, stopped: Chip['stopped'] = null;
  let moves: { at: number; pin: number; change: Partial<Pin> }[] = []; // what a chattering switch, or a pin with a job, is about to do
  let past = -1; // a line to stop at that has already been stopped at
  let turns = world.move ? 0 : Infinity; // when the things outside move next
  let bites = Infinity, patience = 0, restarts = 0, bitten = false, born = 0; // the watchdog: when it runs out, and how long it waits. born: when the chip last started
  let used = 0; // bytes of the stack
  const sizes = new Map(functions.map(f => [f, bytesOf(f)]));
  let runs = -1, news = false, busy = false; // the function for interrupts, whether one is waiting, and whether it's inside one

  const counterOf = (n: number) => { const slice = slices[(n >> 1) & 7]!; return { wrap: slice.wrap, on: slice.on, level: slice.levels[n & 1]! }; };
  function level(n: number): number {
    const p = pins[n];
    if (!p || p.held) return 0;
    const rests = p.fed ?? p.pull;
    switch (p.job) {
      case Job.Plain: return p.out ? p.value : rests;
      case Job.Serial: return p.wire;
      case Job.Bus: return p.wire && p.pull; // parts on a bus only ever pull it down
      case Job.Counter: { const c = counterOf(n); return c.on ? Math.min(1, c.level / (c.wrap + 1)) : 0; }
      default: return rests;
    }
  }
  /** What a program sees if it looks at the pin right now. */
  function glance(n: number): Level {
    const is = level(n);
    if (is === 0 || is === 1) return is;
    const c = counterOf(n);
    return (now * COUNTS) % (c.wrap + 1) < c.level ? 1 : 0;
  }
  function set(n: number, change: Partial<Pin>, at = now) {
    const was = level(n);
    Object.assign(pins[n]!, change);
    changed(n, was, at);
  }
  /** Changes a counter, and so any pins that are given to it. */
  function count(slice: number, change: (s: (typeof slices)[number]) => void) {
    const was = pins.map((_, n) => level(n));
    change(slices[slice & 7]!);
    was.forEach((w, n) => changed(n, w, now));
  }
  function changed(n: number, was: number, at: number) {
    const p = pins[n]!, is = level(n), event = is ? RISE : FALL;
    if (is === was) return;
    edges.push({ at, pin: n, level: is });
    if (world.printer?.pin === n) world.printer.hear(at, is);
    world.feel?.(n, is, (micros, pin, to) => plan([{ at: at + micros, pin, change: { fed: to } }]));
    if (is && !was) { p.rises++; p.began ??= at; }
    if (p.asks & event) { p.news |= event; news = true; }
  }
  const outside: Pins = { level, drive(pin, to) { if (pins[pin]!.fed !== to) set(pin, { fed: to }); } };
  /** Moves the clock on, stopping early if something outside moves first, or the watchdog runs out. */
  function pass(to: number) {
    now = Math.min(to, moves[0]?.at ?? to, turns, bites);
    settle();
  }
  function settle() {
    while (moves[0] && moves[0].at <= now) { const { at, pin, change } = moves.shift()!; set(pin, change, at); }
    for (; turns <= now; turns += MOVE) world.move!(outside, turns);
  }
  /** What the watchdog does when it runs out: every pin lets go, every variable is lost, and the program begins again. */
  function restart() {
    restarts++;
    bitten = true;
    bites = Infinity;
    born = wakes = now;
    stopped = null;
    news = busy = false;
    runs = -1;
    sending = used = 0;
    adc.on = false;
    adc.input = buses[0] = buses[1] = 0;
    serial = null;
    stack.length = frames.length = store.length = 0;
    slots = store;
    moves = moves.filter(m => !('wire' in m.change)); // what was being sent is cut off
    pins.forEach((_, n) => set(n, FRESH));
    for (const s of slices) Object.assign(s, { wrap: 0xffff, on: false, levels: [0, 0] });
    pc = start;
    finishLine();
  }
  const bits = (of: (p: Pin, n: number) => number) => pins.reduce((all, p, n) => all | (of(p, n) << n), 0);
  const read = (from: Register) => (from === 'gpio_in' ? bits((_, n) => glance(n)) : bits(p => p.value));
  function write(to: Register, v: number) {
    const was = read('gpio_out'), is = to === 'gpio_set' ? was | v : to === 'gpio_clr' ? was & ~v : to === 'gpio_togl' ? was ^ v : v;
    pins.forEach((p, n) => { const value = ((is >>> n) & 1) as Level; if (value !== p.value) set(n, { value }); });
  }
  const crash = (says: string) => { stopped = { says, crashed: true }; };
  const forever = (what: string, why: string) => crash(`Line ${current} is still waiting for ${what}. ${why} So a real Pico would wait here for ever, and so will this one.`);

  function plan(more: typeof moves) { moves = [...moves, ...more].sort((a, b) => a.at - b.at); }

  /** Sends letters out of the serial pin, one bit after another. The program only waits if the queue is full. */
  function send(text: string) {
    said = { times: said.times + 1, text };
    if (!serial) return;
    const { pin, bit } = serial, bytes = [...text.replace(/\n/g, '\r\n')].map(c => c.charCodeAt(0) & 0xff), from = Math.max(now, sending), changes: typeof moves = [];
    let was: Level = 1;
    bytes.forEach((byte, i) => {
      for (let b = 0; b < 10; b++) { // a 0 to begin, eight bits with the smallest first, and a 1 to end
        const is: Level = b === 0 ? 0 : b === 9 ? 1 : ((byte >> (b - 1)) & 1) as Level;
        if (is !== was) changes.push({ at: from + (i * 10 + b) * bit, pin, change: { wire: is } });
        was = is;
      }
    });
    plan(changes);
    sending = from + bytes.length * 10 * bit;
    if (!busy) wakes = Math.max(wakes, sending - QUEUE * 10 * bit);
  }

  /** Says something on the bus, and gives back how many bytes went, or -1 if nobody answered. */
  function talk(bus: number, address: number, buffer: number, many: number, reads: boolean): number {
    const what = reads ? 'something to read' : 'its message to go', on = (k: number) => pins.findIndex((p, n) => p.job === Job.Bus && (n >> 1) % 2 === bus && n % 2 === k), sda = on(0), scl = on(1), place = buffers[buffer]!;
    if (!buses[bus]) { forever(what, 'i2c_init has never switched this bus on.'); return -1; }
    if (sda < 0 || scl < 0) { forever(what, "This bus hasn't been given both of its pins, with gpio_set_function and GPIO_FUNC_I2C."); return -1; }
    if (!pins[sda]!.pull || !pins[scl]!.pull) { forever(what, "Both wires of a bus have to be held up at 1 when nobody's talking, and nothing is doing that. It needs gpio_pull_up for each."); return -1; }
    const { sensor } = world, to = address & 0x7f, answered = sensor?.address === to && sensor.sda === sda && sensor.scl === scl, room = place.size ?? 1, bytes: number[] = [];
    if (many > room) { crash(`Line ${current} uses ${many} bytes of ${place.name}, which only has room for ${room}. A real chip wouldn't stop you: it would carry on into whatever comes next in its memory.`); return -1; }
    if (answered) {
      const memory = place.global ? store : slots;
      for (let i = 0; i < many; i++) {
        if (reads) memory[place.at + i] = sensor.register(pointer++) & 0xff;
        bytes.push(memory[place.at + i]!);
      }
      if (!reads && many) pointer = bytes[0]!;
    }
    const half = 5e5 / buses[bus]!, steps = wavesOf({ address: to, reads, answered, bytes }), changes: typeof moves = [];
    let was = steps[0]!;
    steps.forEach((step, i) => {
      if (step.sda !== was.sda) changes.push({ at: now + i * half, pin: sda, change: { wire: step.sda } });
      if (step.scl !== was.scl) changes.push({ at: now + i * half, pin: scl, change: { wire: step.scl } });
      was = step;
    });
    plan(changes);
    messages.push({ at: now, lasts: steps.length * half, address: to, reads, answered, bytes });
    if (messages.length > 40) messages.splice(0, 20);
    if (!busy) wakes = Math.max(wakes, now + steps.length * half);
    return answered ? many : -1;
  }
  let pointer = 0; // which of its registers the sensor will give next

  /** Fills the gaps in some printf text. */
  function fill(text: string, values: number[]): string {
    let i = 0;
    return text.replace(/%([-0]?)(\d*)([a-zA-Z%])/g, (_, how: string, wide: string, kind: string) => {
      if (kind === '%') return '%';
      const v = values[i++]!, is = kind === 'c' ? String.fromCharCode(v & 0xff) : kind === 'u' ? String(v >>> 0) : kind === 'x' ? (v >>> 0).toString(16) : kind === 'X' ? (v >>> 0).toString(16).toUpperCase() : String(v);
      if (how === '0' && is[0] === '-') return `-${is.slice(1).padStart(Number(wide || 0) - 1, '0')}`;
      return how === '-' ? is.padEnd(Number(wide || 0)) : is.padStart(Number(wide || 0), how === '0' ? '0' : ' ');
    });
  }

  function sum(does: Sum, a: number, b: number): number {
    switch (does) {
      case '+': return (a + b) | 0;
      case '-': return (a - b) | 0;
      case '*': return Math.imul(a, b);
      case '/': case '%':
        if (b === 0) { crash(`Line ${current} divides by zero, which has no answer, so the chip has crashed.`); return 0; }
        return (does === '/' ? a / b : a % b) | 0;
      case '<<': return a << b;
      case '>>': return a >> b;
      case '&': return a & b;
      case '|': return a | b;
      case '^': return a ^ b;
      case '<': return +(a < b);
      case '>': return +(a > b);
      case '<=': return +(a <= b);
      case '>=': return +(a >= b);
      case '==': return +(a === b);
      case '!=': return +(a !== b);
      case 'u/': case 'u%': return sum(does === 'u/' ? '/' : '%', a >>> 0, b >>> 0);
      case 'u>>': return a >>> b;
      case 'u<': return +(a >>> 0 < b >>> 0);
      case 'u>': return +(a >>> 0 > b >>> 0);
      case 'u<=': return +(a >>> 0 <= b >>> 0);
      case 'u>=': return +(a >>> 0 >= b >>> 0);
    }
  }

  function pico(does: Pico, takes: number) {
    const more = takes > 2 ? stack.splice(2 - takes) : NOTHING, second = takes > 1 ? stack.pop()! : 0, first = takes ? stack.pop()! : 0, [third = 0, fourth = 0, fifth = 0] = more;
    stack.push(ask(does, first, second, third, fourth, fifth));
  }
  function ask(does: Pico, first: number, second: number, third: number, fourth: number, fifth: number): number {
    switch (does) {
      case 'time_us_32': return (now - born) | 0;
      case 'watchdog_enable': patience = Math.min(first >>> 0, LONGEST_WAIT) * 1000; bites = now + patience; return 0;
      case 'watchdog_update': if (bites < Infinity) bites = now + patience; return 0;
      case 'watchdog_caused_reboot': return +bitten;
      case 'sleep_ms': case 'sleep_us':
        if (busy) crash(`Line ${current} tries to sleep inside an interrupt. Everything else has to wait until an interrupt is over, so a real Pico stops dead here. This one has too.`);
        else wakes = now + (first >>> 0) * (does === 'sleep_ms' ? 1000 : 1);
        return 0;
      case 'adc_init': adc.on = true; return 0;
      case 'adc_select_input': adc.input = first & 3; return 0;
      case 'adc_read': {
        if (!adc.on) { forever('a measurement', 'adc_init has never switched the ADC on.'); return 0; }
        adc.seed = (adc.seed * 16807) % 2147483647; // the same noise every time, so a trial always comes out the same
        const noise = (adc.seed / 2147483647) * 2 * NOISE - NOISE;
        return Math.min(4095, Math.max(0, Math.round(((world.millivolts?.(26 + adc.input) ?? 0) / 3300) * 4096 + noise)));
      }
      case 'pwm_set_wrap': count(first, s => { s.wrap = second & 0xffff; }); return 0;
      case 'pwm_set_enabled': count(first, s => { s.on = second !== 0; }); return 0;
      case 'i2c_init': buses[first & 1] = Math.max(1, second >>> 0); return second;
      case 'i2c_write_blocking': return talk(first & 1, second, third, fourth, false);
      case 'i2c_read_blocking': return talk(first & 1, second, third, fourth, true);
      case 'stdio_uart_init_full': {
        serial = SENDS[first & 1]!.includes(third) && second > 0 ? { pin: third, bit: 1e6 / second } : null;
        if (pins[third]) set(third, { job: serial ? Job.Serial : Job.None, wire: 1 });
        return 0;
      }
    }
    if (!pins[first]) { crash(`Line ${current} asks for pin ${first}. This chip's pins go from 0 to ${PINS - 1}, so it has crashed.`); return 0; }
    switch (does) {
      case 'gpio_get': return glance(first);
      case 'gpio_put': set(first, { value: second ? 1 : 0 }); break;
      case 'gpio_init': set(first, { job: Job.Plain, out: false, value: 0 }); break;
      case 'gpio_set_dir': set(first, { out: second !== 0 }); break;
      case 'gpio_set_function': set(first, { job: second as Job, wire: 1 }); break;
      case 'gpio_pull_up': set(first, { pull: 1 }); break;
      case 'gpio_pull_down': set(first, { pull: 0 }); break;
      case 'adc_gpio_init': set(first, { job: Job.None, pull: 0 }); break;
      case 'pwm_gpio_to_slice_num': return (first >> 1) & 7;
      case 'pwm_set_gpio_level': count((first >> 1) & 7, s => { s.levels[first & 1] = second & 0xffff; }); break;
      default: { // asking for an interrupt forgets anything that happened before
        const p = pins[first]!;
        p.news &= ~second;
        p.asks = third ? p.asks | second : p.asks & ~second;
        if (does === 'gpio_set_irq_enabled_with_callback') runs = fourth;
      }
    }
    void fifth; // whether a message keeps hold of the bus: nothing here takes it away
    return 0;
  }

  const spot = (op: Order) => (op.global ? store : slots);
  /** Which thing in a list is wanted. A real chip would use whatever was there, even past the end. */
  function place(op: Order): number {
    const i = stack.pop()!;
    if (i >= 0 && i < op.size) return i;
    crash(`Line ${current} uses ${op.does}[${i}], but ${op.does} only goes from 0 to ${op.size - 1}. A real chip wouldn't stop you: it would use whatever happens to be next to the list, and go wrong later on.`);
    return 0;
  }
  function carryOut(op: Order) {
    switch (op.op) {
      case 'line': current = op.n; lines++; now += LINE_MICROS; if (moves.length || turns <= now) settle(); break;
      case 'push': stack.push(op.n); break;
      case 'pop': stack.pop(); break;
      case 'dup': stack.push(stack[stack.length - 1]!); break;
      case 'bool': stack.push(+(stack.pop() !== 0)); break;
      case 'not': stack.push(+(stack.pop() === 0)); break;
      case 'flip': stack.push(~stack.pop()!); break;
      case 'minus': stack.push(-stack.pop()! | 0); break;
      case 'get': stack.push((op.global ? store : slots)[op.n]!); break;
      case 'set': (op.global ? store : slots)[op.n] = stack.pop()!; break;
      case 'sum': { const b = stack.pop()!, a = stack.pop()!; stack.push(sum(op.does as Sum, a, b)); break; }
      case 'jump': pc = op.n; break;
      case 'unless': if (!stack.pop()) pc = op.n; break;
      case 'pico': pico(op.does as Pico, op.size); break;
      case 'look': stack.push(read(op.does as Register)); break;
      case 'poke': write(op.does as Register, stack.pop()!); break;
      case 'item': stack.push(spot(op)[op.n + place(op)]!); break;
      case 'place': { const v = stack.pop()!, i = place(op); if (!stopped) spot(op)[op.n + i] = v; stack.push(v); break; }
      case 'fill': for (let i = 0; i < op.size; i++) spot(op)[op.n + i] = fills[pc - 1]!; break;
      case 'print': { const text = fill(op.does, op.size ? stack.splice(-op.size) : NOTHING); send(text); stack.push(text.length); break; }
      case 'keep': for (const [from, to] of op.copies) slots[to] = store[from]!; break;
      case 'call': {
        const fn = functions[op.n]!, bytes = sizes.get(fn)!;
        if (used + bytes > STACK) { full(fn, bytes); break; }
        slots = fn.takes.length ? stack.splice(-fn.takes.length) : [];
        frames.push({ fn, back: pc, slots, bytes, from: current });
        used += bytes;
        pc = fn.start;
        break;
      }
      case 'return': { // its answer is left on the stack
        const { back, broke, bytes, from } = frames.pop()!;
        pc = back;
        used -= bytes;
        slots = frames.at(-1)?.slots ?? store;
        if (!broke) break;
        stack.pop(); // nobody asked an interrupt for an answer
        current = from;
        busy = false;
        break;
      }
    }
  }

  /** There's no room on the stack for another call. */
  function full(fn: Fn, bytes: number) {
    const already = frames.filter(f => f.fn === fn).length;
    crash(already ? `Line ${current} calls ${fn.name} again, but ${already === 1 ? "one of them hasn't" : `${already} of them haven't`} finished yet. Each one is still holding its variables, and the chip has run out of memory for them, so it has crashed.`
      : `${fn.name} needs ${bytes} bytes for its variables, and there are only ${STACK - used} left. The chip has run out of memory for them, so it has crashed.`);
  }

  /** Leaves whatever the program was doing, and goes into the function for interrupts. */
  function interrupt() {
    const pin = pins.findIndex(p => p.news), events = pins[pin]!.news, fn = functions[runs];
    pins[pin]!.news = 0;
    news = pins.some(p => p.news);
    if (!fn) return;
    const bytes = BROKEN_INTO + sizes.get(fn)!;
    if (used + bytes > STACK) return full(fn, bytes);
    slots = [pin, events];
    frames.push({ fn, back: pc, slots, bytes, from: current, broke: true });
    used += bytes;
    pc = fn.start;
    busy = true;
    finishLine();
  }

  /** Works through instructions until the next line, or a wait. */
  function finishLine() {
    while (!stopped && (now >= wakes || busy)) {
      const op = code[pc];
      if (!op) { stopped = { says: FINISHED, crashed: false }; break; } // main has returned
      if (op.op === 'line') break;
      pc++;
      carryOut(op);
    }
  }
  function startLine() {
    const op = code[pc++];
    if (op) carryOut(op);
    finishLine();
  }
  finishLine(); // fills in the globals, and goes to the first line of main

  function box({ name, type, at, size }: Name, from: number[]): Box {
    const show = (v: number) => (type === 'bool' ? String(v !== 0) : String(type === 'uint' ? v >>> 0 : v)), value = from[at] ?? 0;
    return { name, type, value, shows: size === undefined ? show(value) : `${from.slice(at, at + Math.min(size, 8)).map(show).join(', ')}${size > 8 ? ', \u2026' : ''}` };
  }
  const lineNow = () => {
    if (stopped) return stopped.crashed ? current : null;
    const op = code[pc];
    return now < wakes && !busy ? current : op?.op === 'line' ? op.n : current;
  };
  const seen = (n: Name) => !n.fixed && pc >= n.from && pc < n.to;
  return {
    get now() { return now; },
    get line() { return lineNow(); },
    get lines() { return lines; },
    get inside() { return frames.at(-1)?.fn.name ?? ''; },
    get stopped() { return stopped; },
    edges, level, messages,
    get said() { return said; },
    counter: pin => (pins[pin]?.job === Job.Counter ? counterOf(pin) : null),
    carryOn() { past = pc; },
    get restarts() { return restarts; },
    get guarded() { return bites < Infinity; },
    freeze() { crash("The chip has frozen. It isn't running anything, and its pins are stuck just as they were."); },
    calls: () => frames.map(({ fn, bytes }, i) => ({ name: fn.name, bytes, line: frames[i + 1]?.from ?? lineNow() ?? current })),
    rises: pin => pins[pin]?.rises ?? 0,
    began: pin => pins[pin]?.began ?? null,
    get outs() { return read('gpio_out'); },
    hold(pin, down, chatters = false) {
      moves = moves.filter(m => m.pin !== pin || !('held' in m.change));
      const times = chatters && pins[pin]!.held !== down ? CHATTER[down ? 'down' : 'up'] : [0];
      plan(times.map((after, i) => ({ at: now + after, pin, change: { held: i % 2 ? !down : down } })));
      settle();
    },
    memory() {
      const f = frames.at(-1), boxes = new Map<string, Box>();
      for (const n of globals) if (!n.fixed) boxes.set(n.name, box(n, store));
      for (const n of f?.fn.names ?? []) if (seen(n) && f!.slots[n.at] !== undefined) boxes.set(n.name, box(n, f!.slots));
      return [...boxes.values()];
    },
    run(micros, stops) {
      const until = now + micros;
      while (now < until) {
        if (now >= bites) { restart(); continue; }
        if (stops?.size && !stopped && (now >= wakes || busy) && pc !== past) {
          const op = code[pc];
          if (op?.op === 'line' && stops.has(op.n)) { past = pc; return true; }
        }
        past = -1;
        if (stopped) pass(until);
        else if (news && !busy) interrupt();
        else if (now < wakes && !busy) {
          pass(Math.min(until, wakes));
          if (now === wakes) finishLine();
        } else startLine();
      }
      return false;
    },
    step(through = false) {
      if (stopped) { // only the watchdog can do anything now
        while (now < bites && bites < Infinity) pass(bites);
        if (now >= bites) restart();
        return;
      }
      if (news && !busy && !through) return interrupt();
      const from = pc, began = now;
      if (now >= wakes || busy) startLine();
      while (!stopped) {
        if (now >= bites) return restart();
        if (news && !busy) {
          if (!through) return;
          interrupt();
          while (busy && !stopped && now < bites) startLine();
        } else if (now < wakes && !busy) {
          pass(wakes);
          if (now === wakes) finishLine();
        } else if (pc === from && now - began < PATIENCE) startLine(); // a loop that only goes round itself is a wait too
        else break;
      }
    },
  };
}

/** What a pin was at just before one of its changes. Going back past the first change we have, a plain pin was the opposite. */
export function before(edges: Edge[], i: number, pin: number): number {
  for (let k = i - 1; k >= 0; k--) if (edges[k]!.pin === pin) return edges[k]!.level;
  return edges[i]!.level ? 0 : 1;
}

/** What share of the last little while a pin was on for. An eye, or a lamp, only sees this. */
export function share({ edges, now, level }: Pick<Chip, 'edges' | 'now' | 'level'>, pin: number, micros: number): number {
  const from = Math.max(0, now - micros);
  let on = 0, until = now, is = level(pin);
  for (let i = edges.length - 1; i >= 0 && edges[i]!.at > from; i--) {
    const e = edges[i]!;
    if (e.pin !== pin) continue;
    on += (until - e.at) * e.level;
    until = e.at;
    is = before(edges, i, pin); // what it was before this
  }
  on += (until - from) * is;
  return now > from ? on / (now - from) : level(pin);
}
