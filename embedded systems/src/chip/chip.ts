// The pretend chip: runs a program, looks after the pins, and keeps its own time. It knows nothing about lanterns or lessons.
import type { Fn, Name, Op, Pico, Program, Register, Sum, Type } from './compile';

export type Level = 0 | 1;
export interface Edge { at: number; pin: number; level: Level }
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
  level(pin: number): Level;
  /** How many times a pin has gone from 0 to 1. */
  rises(pin: number): number;
  /** When it first did, in microseconds, or null if it never has. */
  began(pin: number): number | null;
  /** What every output has been told, one bit for each pin: the register gpio_out. */
  readonly outs: number;
  /** A button that joins the pin to ground while it's down. One that chatters bounces a few times before it settles. */
  hold(pin: number, down: boolean, chatters?: boolean): void;
  /** The variables that can be seen from here. */
  memory(): { name: string; value: number; type: Type }[];
  run(micros: number): void;
  /** Runs one line, jumping over any wait. Something on a pin can cut a wait short, and then the next step goes into the interrupt. */
  step(): void;
}

// shortcut: every line takes this long, far slower than a real Pico, so a loop that never waits is cheap to run. Revisit if a machine ever needs to count cycles.
export const LINE_MICROS = 20;
const PINS = 29, DEEPEST = 64; // calls inside calls
const FINISHED = 'The program has finished. Nothing is telling the chip what to do next.';

const FALL = 4, RISE = 8; // as GPIO_IRQ_EDGE_FALL and GPIO_IRQ_EDGE_RISE
/** When a switch that chatters changes its mind, in microseconds: three falls as it goes down, and two more as it comes up. */
const CHATTER = { down: [0, 400, 900, 1500, 2100], up: [0, 500, 1100, 1600, 2300] };
const PATIENCE = 2_000_000; // microseconds that one step will go round a loop that does nothing

/** `asks` is which changes should interrupt the program, and `news` is which have happened since it last did. */
interface Pin { ready: boolean; out: boolean; value: Level; pull: Level; held: boolean; rises: number; began: number | null; asks: number; news: number }
/** One shape for every instruction, which the browser runs a good deal faster than many. */
interface Order { op: Op['op']; n: number; does: string; global: boolean; copies: [number, number][] }
const NONE: [number, number][] = [];
const order = (o: Op): Order => ({
  op: o.op, does: 'does' in o ? o.does : '', global: 'global' in o && o.global, copies: 'copies' in o ? o.copies : NONE,
  n: 'takes' in o ? o.takes : 'n' in o ? o.n : 'v' in o ? o.v : 'at' in o ? o.at : 'to' in o ? o.to : 'fn' in o ? o.fn : 0,
});
interface Frame { fn: Fn; back: number; slots: number[]; broke?: number } // broke: the line that an interrupt broke into

export function createChip({ code: ops, start, globals, functions }: Program): Chip {
  const code = ops.map(order);
  // a pin starts as an input with a weak pull towards 0, as on the real chip
  const pins = Array.from({ length: PINS }, (): Pin => ({ ready: false, out: false, value: 0, pull: 0, held: false, rises: 0, began: null, asks: 0, news: 0 }));
  const stack: number[] = [], frames: Frame[] = [], store: number[] = [], edges: Edge[] = [];
  let slots: number[] = store; // the variables of the function it's in
  let pc = start, now = 0, wakes = 0, lines = 0, current = 0, stopped: Chip['stopped'] = null;
  let moves: { at: number; pin: number; held: boolean }[] = []; // what a chattering switch is about to do
  let runs = -1, news = false, busy = false; // the function for interrupts, whether one is waiting, and whether it's inside one

  const level = (n: number): Level => { const p = pins[n]; return !p || p.held ? 0 : p.ready && p.out ? p.value : p.pull; };
  function set(n: number, change: Partial<Pin>, at = now) {
    const p = pins[n]!, was = level(n);
    Object.assign(p, change);
    const is = level(n), event = is ? RISE : FALL;
    if (is === was) return;
    edges.push({ at, pin: n, level: is });
    if (is) { p.rises++; p.began ??= at; }
    if (p.asks & event) { p.news |= event; news = true; }
  }
  /** Moves the clock on, stopping early if a chattering switch moves first. */
  function pass(to: number) {
    now = moves[0] && moves[0].at < to ? moves[0].at : to;
    settle();
  }
  function settle() {
    while (moves[0] && moves[0].at <= now) { const { at, pin, held } = moves.shift()!; set(pin, { held }, at); }
  }
  const bits = (of: (p: Pin, n: number) => number) => pins.reduce((all, p, n) => all | (of(p, n) << n), 0);
  const read = (from: Register) => (from === 'gpio_in' ? bits((_, n) => level(n)) : bits(p => p.value));
  function write(to: Register, v: number) {
    const was = read('gpio_out'), is = to === 'gpio_set' ? was | v : to === 'gpio_clr' ? was & ~v : to === 'gpio_togl' ? was ^ v : v;
    pins.forEach((p, n) => { const value = ((is >>> n) & 1) as Level; if (value !== p.value) set(n, { value }); });
  }
  const crash = (says: string) => { stopped = { says, crashed: true }; };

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
    const fourth = takes > 3 ? stack.pop()! : 0, third = takes > 2 ? stack.pop()! : 0, second = takes > 1 ? stack.pop()! : 0, first = takes ? stack.pop()! : 0;
    let answer = 0;
    if (does === 'time_us_32') answer = now | 0;
    else if (does === 'sleep_ms' || does === 'sleep_us') {
      if (busy) crash(`Line ${current} tries to sleep inside an interrupt. Everything else has to wait until an interrupt is over, so a real Pico stops dead here. This one has too.`);
      else wakes = now + (first >>> 0) * (does === 'sleep_ms' ? 1000 : 1);
    } else if (!pins[first]) crash(`Line ${current} asks for pin ${first}. This chip's pins go from 0 to ${PINS - 1}, so it has crashed.`);
    else switch (does) {
      case 'gpio_get': answer = level(first); break;
      case 'gpio_put': set(first, { value: second ? 1 : 0 }); break;
      case 'gpio_init': set(first, { ready: true, out: false, value: 0 }); break;
      case 'gpio_set_dir': set(first, { out: second !== 0 }); break;
      case 'gpio_pull_up': set(first, { pull: 1 }); break;
      case 'gpio_pull_down': set(first, { pull: 0 }); break;
      default: { // asking for an interrupt forgets anything that happened before
        const p = pins[first];
        p.news &= ~second;
        p.asks = third ? p.asks | second : p.asks & ~second;
        if (does === 'gpio_set_irq_enabled_with_callback') runs = fourth;
      }
    }
    stack.push(answer);
  }

  function carryOut(op: Order) {
    switch (op.op) {
      case 'line': current = op.n; lines++; now += LINE_MICROS; if (moves.length) settle(); break;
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
      case 'pico': pico(op.does as Pico, op.n); break;
      case 'look': stack.push(read(op.does as Register)); break;
      case 'poke': write(op.does as Register, stack.pop()!); break;
      case 'keep': for (const [from, to] of op.copies) slots[to] = store[from]!; break;
      case 'call': {
        const fn = functions[op.n]!;
        if (frames.length >= DEEPEST) { crash(`${fn.name} keeps calling itself, and the chip has run out of memory, so it has crashed.`); break; }
        slots = fn.takes.length ? stack.splice(-fn.takes.length) : [];
        frames.push({ fn, back: pc, slots });
        pc = fn.start;
        break;
      }
      case 'return': { // its answer is left on the stack
        const { back, broke } = frames.pop()!;
        pc = back;
        slots = frames.at(-1)?.slots ?? store;
        if (broke === undefined) break;
        stack.pop(); // nobody asked an interrupt for an answer
        current = broke;
        busy = false;
        break;
      }
    }
  }

  /** Leaves whatever the program was doing, and goes into the function for interrupts. */
  function interrupt() {
    const pin = pins.findIndex(p => p.news), events = pins[pin]!.news, fn = functions[runs];
    pins[pin]!.news = 0;
    news = pins.some(p => p.news);
    if (!fn) return;
    slots = [pin, events];
    frames.push({ fn, back: pc, slots, broke: current });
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

  const seen = (n: Name) => !n.fixed && pc >= n.from && pc < n.to;
  return {
    get now() { return now; },
    get line() {
      if (stopped) return stopped.crashed ? current : null;
      const op = code[pc];
      return now < wakes && !busy ? current : op?.op === 'line' ? op.n : current;
    },
    get lines() { return lines; },
    get inside() { return frames.at(-1)?.fn.name ?? ''; },
    get stopped() { return stopped; },
    edges, level,
    rises: pin => pins[pin]?.rises ?? 0,
    began: pin => pins[pin]?.began ?? null,
    get outs() { return read('gpio_out'); },
    hold(pin, down, chatters = false) {
      moves = moves.filter(m => m.pin !== pin);
      const times = chatters && pins[pin]!.held !== down ? CHATTER[down ? 'down' : 'up'] : [0];
      moves = [...moves, ...times.map((after, i) => ({ at: now + after, pin, held: i % 2 ? !down : down }))].sort((a, b) => a.at - b.at);
      settle();
    },
    memory() {
      const f = frames.at(-1), boxes = new Map<string, { name: string; value: number; type: Type }>();
      for (const n of globals) if (!n.fixed) boxes.set(n.name, { name: n.name, value: store[n.at] ?? 0, type: n.type });
      for (const n of f?.fn.names ?? []) if (seen(n) && f!.slots[n.at] !== undefined) boxes.set(n.name, { name: n.name, value: f!.slots[n.at]!, type: n.type });
      return [...boxes.values()];
    },
    run(micros) {
      const until = now + micros;
      while (now < until) {
        if (stopped) pass(until);
        else if (news && !busy) interrupt();
        else if (now < wakes && !busy) {
          pass(Math.min(until, wakes));
          if (now === wakes) finishLine();
        } else startLine();
      }
    },
    step() {
      if (stopped) return;
      if (news && !busy) return interrupt();
      const from = pc, began = now;
      if (now >= wakes || busy) startLine();
      while (!stopped && !(news && !busy)) {
        if (now < wakes && !busy) {
          pass(wakes);
          if (now === wakes) finishLine();
        } else if (pc === from && now - began < PATIENCE) startLine(); // a loop that only goes round itself is a wait too
        else break;
      }
    },
  };
}

/** What share of the last little while a pin was on for. An eye, or a lamp, only sees this. */
export function share({ edges, now, level }: Pick<Chip, 'edges' | 'now' | 'level'>, pin: number, micros: number): number {
  const from = Math.max(0, now - micros);
  let on = 0, until = now, is = level(pin);
  for (let i = edges.length - 1; i >= 0 && edges[i]!.at > from; i--) {
    const e = edges[i]!;
    if (e.pin !== pin) continue;
    if (e.level) on += until - e.at;
    until = e.at;
    is = e.level ? 0 : 1; // what it was before this
  }
  if (is) on += until - from;
  return now > from ? on / (now - from) : level(pin);
}
