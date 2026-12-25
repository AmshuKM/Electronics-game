// The pretend chip: runs a program, looks after the pins, and keeps its own time. It knows nothing about lanterns or lessons.
import type { Fn, Name, Op, Pico, Program, Sum, Type } from './compile';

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
  /** A button that joins the pin to ground while it's down. */
  hold(pin: number, down: boolean): void;
  /** The variables that can be seen from here. */
  memory(): { name: string; value: number; type: Type }[];
  run(micros: number): void;
  /** Runs one line, jumping over any wait. */
  step(): void;
}

// shortcut: every line takes this long, far slower than a real Pico, so a loop that never waits is cheap to run. Floor 2's timers will need real timings.
export const LINE_MICROS = 20;
const PINS = 29, DEEPEST = 64; // calls inside calls
const FINISHED = 'The program has finished. Nothing is telling the chip what to do next.';

interface Pin { ready: boolean; out: boolean; value: Level; pull: Level; held: boolean }
/** One shape for every instruction, which the browser runs a good deal faster than many. */
interface Order { op: Op['op']; n: number; does: string; global: boolean }
const order = (o: Op): Order => ({
  op: o.op, does: 'does' in o ? o.does : '', global: 'global' in o && o.global,
  n: 'n' in o ? o.n : 'v' in o ? o.v : 'at' in o ? o.at : 'to' in o ? o.to : 'fn' in o ? o.fn : 0,
});
interface Frame { fn: Fn; back: number; slots: number[] }

export function createChip({ code: ops, start, globals, functions }: Program): Chip {
  const code = ops.map(order);
  // a pin starts as an input with a weak pull towards 0, as on the real chip
  const pins = Array.from({ length: PINS }, (): Pin => ({ ready: false, out: false, value: 0, pull: 0, held: false }));
  const stack: number[] = [], frames: Frame[] = [], store: number[] = [], edges: Edge[] = [];
  let slots: number[] = store; // the variables of the function it's in
  let pc = start, now = 0, wakes = 0, lines = 0, current = 0, stopped: Chip['stopped'] = null;

  const level = (n: number): Level => { const p = pins[n]; return !p || p.held ? 0 : p.ready && p.out ? p.value : p.pull; };
  function set(n: number, change: Partial<Pin>) {
    const was = level(n);
    Object.assign(pins[n]!, change);
    const is = level(n);
    if (is !== was) edges.push({ at: now, pin: n, level: is });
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
    }
  }

  function pico(does: Pico) {
    const second = does === 'gpio_put' || does === 'gpio_set_dir' ? stack.pop()! : 0, first = stack.pop()!;
    let answer = 0;
    if (does === 'sleep_ms') wakes = now + (first >>> 0) * 1000;
    else if (does === 'sleep_us') wakes = now + (first >>> 0);
    else if (!pins[first]) crash(`Line ${current} asks for pin ${first}. This chip's pins go from 0 to ${PINS - 1}, so it has crashed.`);
    else if (does === 'gpio_get') answer = level(first);
    else {
      set(first, {
        gpio_init: { ready: true, out: false, value: 0 as Level }, gpio_set_dir: { out: second !== 0 }, gpio_put: { value: second ? 1 : 0 as Level },
        gpio_pull_up: { pull: 1 as Level }, gpio_pull_down: { pull: 0 as Level },
      }[does]);
    }
    stack.push(answer);
  }

  function carryOut(op: Order) {
    switch (op.op) {
      case 'line': current = op.n; lines++; now += LINE_MICROS; break;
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
      case 'pico': pico(op.does as Pico); break;
      case 'call': {
        const fn = functions[op.n]!;
        if (frames.length >= DEEPEST) { crash(`${fn.name} keeps calling itself, and the chip has run out of memory, so it has crashed.`); break; }
        slots = fn.takes.length ? stack.splice(-fn.takes.length) : [];
        frames.push({ fn, back: pc, slots });
        pc = fn.start;
        break;
      }
      case 'return': // its answer is left on the stack
        pc = frames.pop()!.back;
        slots = frames.at(-1)?.slots ?? store;
        break;
    }
  }

  /** Works through instructions until the next line, or a wait. */
  function finishLine() {
    while (!stopped && now >= wakes) {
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
      return now < wakes ? current : op?.op === 'line' ? op.n : current;
    },
    get lines() { return lines; },
    get inside() { return frames.at(-1)?.fn.name ?? ''; },
    get stopped() { return stopped; },
    edges, level,
    hold: (pin, down) => set(pin, { held: down }),
    memory() {
      const f = frames.at(-1), boxes = new Map<string, { name: string; value: number; type: Type }>();
      for (const n of globals) if (!n.fixed) boxes.set(n.name, { name: n.name, value: store[n.at] ?? 0, type: n.type });
      for (const n of f?.fn.names ?? []) if (seen(n) && f!.slots[n.at] !== undefined) boxes.set(n.name, { name: n.name, value: f!.slots[n.at]!, type: n.type });
      return [...boxes.values()];
    },
    run(micros) {
      const until = now + micros;
      while (now < until) {
        if (stopped) { now = until; break; }
        if (now < wakes) {
          now = Math.min(until, wakes);
          if (now === wakes) finishLine();
        } else startLine();
      }
    },
    step() {
      if (stopped) return;
      if (now >= wakes) startLine();
      if (now < wakes) { now = wakes; finishLine(); }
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
