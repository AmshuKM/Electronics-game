// The pretend chip: runs a program, looks after the pins, and keeps its own time. It knows nothing about lanterns or lessons.
import { isOpaque, SIZES, type Fn, type Name, type Op, type Pico, type Program, type Register, type Sum, type Type } from './compile';
import { readImage, type Image } from './image';
import { createFlash, ERASES, FLASH, OURS, PAGE, SECTOR, WINDOW, WRITES, type Sector } from './flash';
import { createJobs, FOREVER, type Job as Doing, type Lock, type Queue, type Thread, type Turn } from './jobs';
import { createPort, wavesFor, type Heard } from './port';
import { hmac } from './seal';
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
  /** The places for bytes that every function can see, with all that's in them: lists, and single ones. */
  bytes(): { name: string; values: number[] }[];
  /** Each function that hasn't finished yet, from main inwards: the line it has got to, and how many bytes of the stack it's holding. */
  calls(): { name: string; line: number; bytes: number }[];
  /** How many times the watchdog has started the chip again. */
  readonly restarts: number;
  /** Whether the watchdog is watching, so that a crash won't be the end of it. */
  readonly guarded: boolean;
  /** Stops everything where it is, as a jolt of electricity might. Its pins stay as they are. */
  freeze(): void;
  /** Every letter that its serial ports have heard lately, oldest first. */
  readonly heard: Heard[];
  /** The parts of its flash that have been used. */
  flash(): Sector[];
  /** Takes its power away, until it's given back. "erase" or "write" waits for the next one of those, goes out before it's over, and gives the power back a second later. */
  cut(during?: 'erase' | 'write'): void;
  power(): void;
  readonly powered: boolean;
  /** How many times the power has gone. */
  readonly outages: number;
  /** The other program that this one has handed the chip over to, and where it is. There's no way back but to start again. */
  readonly handed: (Image & { place: number }) | null;
  /** Everything that's being done at once, if there's more than one thing: tasks, and the other core. */
  jobs(): Doing[];
  /** Who has been running, and since when, oldest first. */
  readonly turns: Turn[];
  /** Who holds each lock, by the number that a job is waiting `on`. Queues are in here too, held by nobody. */
  holder(id: number): { name: string; owner: string | null };
  /** How much charge it has used, in milliamps times microseconds. */
  readonly used: number;
  /** Whether it's asleep, or so deeply asleep that only a pin can wake it. */
  readonly asleep: 'no' | 'lightly' | 'deeply';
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
const PORT_IRQ = 20; // the number of the first serial port's interrupt
const READINGS = 4; // that the ADC's own queue can hold
const SLOWEST = 65535, CLOCK = 48; // the most its clock can be divided by, and how many times that ticks in a microsecond
const QUICKEST = 20; // shortcut: microseconds between readings, so an ADC that's let run flat out can't swamp the browser. Revisit if a machine samples sound.
/** Milliamps: wide awake, with the program waiting in sleep_ms, asleep until an alarm, and as deeply asleep as it goes. Round numbers, for the whole board. */
const TAKES = [20, 15, 1.3, 0.8] as const;
const MBEDTLS_MD_SHA256 = 9, SEALS = 400; // what the kit calls that kind of seal, and about how many microseconds it takes to work one out
const ALARMS = 3; // the chip has four, and the kit keeps one for itself
const LINE_PART = 10, STEP = 1.5; // microseconds, with several jobs going: what a line takes to begin, and then each step of it, so that another job can get in between
const TICK = 1000; // microseconds between one turn and the next
const HEAP = 128 * 1024; // bytes set aside for tasks
const END = -1; // where a job goes when its function is over
const BLACKOUT = 1_000_000; // microseconds without power, after a storm
/** Somewhere in the chip's memory that one of the Pico's functions was given. */
interface Spot { memory: number[]; at: number; room: number; type: Type; name: string }
/** A line that can't go on until something has come. `busy` is whether it's inside an interrupt, and `put` is where its answer goes on the stack. */
interface Blocked { on: 'letter' | 'any letter' | 'letters' | 'copy' | 'alarm' | 'pin'; edge?: boolean; high?: boolean; which: number; busy: boolean; put: number; until: number; to?: Spot; left: number }
const NOISE = 12; // how far a measurement can be out, in 4096ths
/** One shape for every instruction, which the browser runs a good deal faster than many. */
interface Order { is: Is; about: About; stirs: boolean; n: number; does: string; global: boolean; copies: [number, number][]; size: number }
/** The instructions as numbers, which can be told apart far faster than words. */
const enum Is { line, push, pop, dup, bool, not, flip, minus, get, set, sum, jump, unless, pico, look, poke, item, place, aim, peek, fill, print, keep, call, return }
const NUMBERS: Record<Op['op'], Is> = { line: Is.line, push: Is.push, pop: Is.pop, dup: Is.dup, bool: Is.bool, not: Is.not, flip: Is.flip, minus: Is.minus, get: Is.get, set: Is.set, sum: Is.sum, jump: Is.jump, unless: Is.unless, pico: Is.pico, look: Is.look, poke: Is.poke, item: Is.item, place: Is.place, aim: Is.aim, peek: Is.peek, fill: Is.fill, print: Is.print, keep: Is.keep, call: Is.call, return: Is.return };
/** Which part of the chip one of the Pico's functions is about. Worked out once, because pins are asked for far more often than anything else. */
const enum About { Pins, Ports, Rest }
const NONE: [number, number][] = [], NOTHING: number[] = [];
const CALM = ['gpio_get', 'time_us_32']; // functions that can't change which job should be running, or when anything outside will happen
const order = (o: Op): Order => ({
  stirs: o.op === 'print' || o.op === 'poke' || (o.op === 'pico' && !CALM.includes(o.does)),
  is: NUMBERS[o.op], about: o.op !== 'pico' || o.does.includes('gpio') ? About.Pins : o.does.startsWith('uart_') && o.does !== 'uart_init' ? About.Ports : About.Rest, does: 'does' in o ? o.does : '', global: 'global' in o && o.global, copies: 'copies' in o ? o.copies : NONE,
  size: 'size' in o ? o.size : 'takes' in o ? o.takes : 0,
  n: 'wide' in o ? o.wide : 'v' in o && 'at' in o ? o.at : 'takes' in o ? o.takes : 'n' in o ? o.n : 'v' in o ? o.v : 'at' in o ? o.at : 'to' in o ? o.to : 'fn' in o ? o.fn : 0,
});
interface Frame { fn: Fn; back: number; slots: number[]; bytes: number; from: number; broke?: true } // from: the line that called it, or that an interrupt broke into

export function createChip({ code: ops, start, globals, functions, buffers, texts }: Program, world: World = {}): Chip {
  const code = ops.map(order), fills = ops.map(o => (o.op === 'fill' ? o.v : 0));
  // a pin starts as an input with a weak pull towards 0, as on the real chip
  const pins = Array.from({ length: PINS }, (): Pin => ({ ...FRESH, held: false, fed: null, rises: 0, began: null }));
  const slices = Array.from({ length: 8 }, () => ({ wrap: 0xffff, on: false, levels: [0, 0] as [number, number] })), messages: Message[] = [], buses = [0, 0]; // buses: how fast each one goes
  let adc = { on: false, input: 0, seed: 20_251_225 }, stdio = -1, said = { times: 0, text: '' }; // stdio: the serial port that printf uses
  const ports = [createPort(), createPort()], sending = [0, 0], heard: Heard[] = [], asks = [0, 1].map(() => ({ wants: false, on: false, runs: -1 })); // sending: when the last letter will have gone. asks: whether a letter should interrupt, and what that runs
  const flash = createFlash(), readings: number[] = [], itself = { shift: false, every: QUICKEST, next: Infinity, latest: 0 }; // the ADC, when it runs by itself
  const channels = Array.from({ length: 12 }, () => ({ taken: false, settings: 0, to: null as Spot | null, count: 0, left: 0 }));
  let active = false, due = Infinity, ringing = -1, blocked: Blocked | null = null; // active: something may arrive by itself. due: when. ringing: the port whose interrupt is waiting. masked: interrupts are off
  let storm: 'erase' | 'write' | null = null, dies = Infinity, revives = Infinity, powered = true, outages = 0;
  let handed: Chip['handed'] = null, armed = false, again = false; // armed: its button has been let go, so the next press counts. again: the other program wants the chip to start again
  const store: number[] = [], edges: Edge[] = [];
  let stack: number[] = [], frames: Frame[] = []; // these, and all that's about where the program has got to, belong to whichever job is running
  const jobs = createJobs(), pipes: Queue[] = [], masks = [false, false], alarms = new Set<number>(); // pipes: from one core to the other. masks: whether each core has its interrupts off. alarms: the ones in use
  let me = firstJob(), room = STACK, many = false, sharing = false, tick = 0; // many: there's more than one job. sharing: tasks take turns
  let nap = false, saved = 0, since = 0, woken: { fn: number; alarm: number } | null = null; // nap: it's only waiting in sleep_ms. saved: charge that it would have used wide awake. since: when it went into the deepest sleep. woken: the alarm that has just gone off
  let slots: number[] = store; // the variables of the function it's in
  let pc = start, now = 0, wakes = 0, lines = 0, current = 0, stopped: Chip['stopped'] = null;
  let moves: { at: number; pin: number; change: Partial<Pin> }[] = []; // what a chattering switch, or a pin with a job, is about to do
  let past = -1; // a line to stop at that has already been stopped at
  let turns = world.move ? 0 : Infinity; // when the things outside move next
  let bites = Infinity, patience = 0, restarts = 0, bitten = false, born = 0; // the watchdog: when it runs out, and how long it waits. born: when the chip last started
  let used = 0; // bytes of the stack
  const sizes = new Map(functions.map(f => [f, bytesOf(f)]));
  for (const { at, bytes } of world.saved ?? []) flash.write(at, bytes);
  let runs = -1, news = false, busy = false; // the function for interrupts, whether one is waiting, and whether it's inside one

  const counterOf = (n: number) => { const slice = slices[(n >> 1) & 7]!; return { wrap: slice.wrap, on: slice.on, level: slice.levels[n & 1]! }; };
  function level(n: number): number {
    const p = pins[n];
    if (!p || p.held) return 0;
    const rests = p.fed ?? p.pull;
    switch (p.job) {
      case Job.Plain: return p.out ? p.value : rests;
      case Job.Serial: return n % 4 ? rests : p.wire; // every fourth pin can send, and the one after it listens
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
    if (p.job === Job.Serial && n % 4 === 1) ports[+!SENDS[0]!.includes(n - 1)]!.hear(at, is);
    world.feel?.(n, is, (micros, pin, to) => plan([{ at: at + micros, pin, change: { fed: to } }]), at);
    if (is && !was) { p.rises++; p.began ??= at; }
    if (p.asks & event) { p.news |= event; news = true; }
  }
  const outside: Pins = { level, drive(pin, to) { if (pins[pin]!.fed !== to) set(pin, { fed: to }); }, used: () => TAKES[0] * now - saved, later(micros, pin, to) { plan([{ at: now + micros, pin, change: { fed: to } }]); } };
  /** Moves the clock on, stopping early if something outside moves first, or the watchdog runs out. */
  function pass(to: number) {
    const was = now;
    now = Math.min(to, moves[0]?.at ?? to, turns, bites, due, dies, revives);
    saved += (now - was) * (TAKES[0] - (!powered ? 0 : blocked?.on === 'pin' ? TAKES[3] : blocked?.on === 'alarm' ? TAKES[2] : nap ? TAKES[1] : TAKES[0]));
    settle();
  }
  function settle() {
    for (;;) { // whatever comes first
      const move = moves[0]?.at ?? Infinity, letter = active ? Math.min(ports[0]!.due, ports[1]!.due) : Infinity, next = Math.min(move, letter, itself.next);
      if (next > now) break;
      if (next === letter) hear();
      else if (next === move) { const { at, pin, change } = moves.shift()!; set(pin, change, at); }
      else reading();
    }
    for (; turns <= now; turns += MOVE) world.move!(outside, turns);
    if (active || blocked) look();
    if (handed && pins[handed.button]) { if (!pins[handed.button]!.held) armed = true; else if (armed) again = true; }
  }

  // -- things that arrive by themselves

  function hear() {
    for (const port of ports) if (port.due <= now) heard.push(port.take());
    if (heard.length > 400) heard.splice(0, 200);
  }
  function measure(): number {
    adc.seed = (adc.seed * 16807) % 2147483647; // the same noise every time, so a trial always comes out the same
    const noise = (adc.seed / 2147483647) * 2 * NOISE - NOISE;
    return Math.min(4095, Math.max(0, Math.round(((world.millivolts?.(26 + adc.input) ?? 0) / 3300) * 4096 + noise)));
  }
  /** The ADC has taken a reading by itself. If its queue is full, that one is lost. */
  function reading() {
    itself.next += itself.every;
    itself.latest = measure();
    if (readings.length < READINGS) readings.push(itself.latest);
    copy();
  }
  /** Moves readings from the ADC's queue to wherever the DMA has been told to put them. */
  function copy() {
    for (const c of channels) {
      if (!c.left) continue;
      const paced = ((c.settings >> 8) & 63) === 36;
      while (c.left && (!paced || readings.length)) {
        const { memory, at, room, type, name } = c.to!, wide = 1 << ((c.settings >> 4) & 3), nth = (c.settings >> 7) & 1 ? c.count - c.left : 0, v = paced ? readings.shift()! : itself.latest;
        if ((nth + 1) * wide > room * SIZES[type]) { c.left = 0; crash(`The DMA was told to copy ${c.count} pieces of ${wide} byte${wide > 1 ? 's' : ''}, and ${name} hasn't room for them. A real chip wouldn't stop you: the DMA would carry on over whatever comes next in its memory.`); return; }
        memory[at + nth] = (itself.shift ? v >> 4 : v) & (type === 'byte' ? 0xff : 0xffff);
        c.left--;
      }
    }
  }
  /** Sees whether anything wants to interrupt, or is what a line has been waiting for, and when to look again. */
  function look() {
    ringing = asks.findIndex((a, i) => a.wants && a.on && ports[i]!.wants <= now);
    if (many) {
      const was = me;
      for (const t of jobs.threads) { load(t); serve(); }
      load(was);
      keep();
    } else serve();
    due = Math.min(ports[0]!.due, ports[1]!.due, itself.next, ...asks.map((a, i) => (a.wants && a.on && ringing < 0 ? ports[i]!.wants : Infinity)), blocked?.until ?? Infinity);
    if (many) for (const t of jobs.threads) due = Math.min(due, (t.blocked as Blocked | null)?.until ?? Infinity);
  }
  /** Gives a line what it has been waiting for, if it has come. */
  function serve() {
    if (!blocked) return;
    if (blocked.on === 'alarm') {
      if (now < blocked.until) return;
      woken = { fn: blocked.which, alarm: blocked.left };
      blocked = null;
      return;
    }
    if (blocked.on === 'pin') {
      const is = level(blocked.which), was = blocked.left; // left: what the pin was the last time anybody looked
      blocked.left = is;
      if (!!is !== blocked.high || (blocked.edge && !!was === blocked.high)) return;
      born += now - since; // the clock was stopped as well
      blocked = null;
      return;
    }
    const { on, which, put, until, to } = blocked, held = ports[which & 1]!.held;
    if (on === 'letter' && held.length) stack[put] = held.shift()!;
    else if (on === 'any letter' && (held.length || now >= until)) stack[put] = +(held.length > 0);
    else if (on === 'letters') { while (held.length && blocked.left) { to!.memory[to!.at++] = held.shift()!; blocked.left--; } if (blocked.left) return; }
    else if (on !== 'copy' || channels[which]!.left) return;
    blocked = null;
  }
  function block(on: Blocked['on'], which: number, more: Partial<Blocked> = {}): number {
    blocked = { on, which, busy, put: stack.length, until: Infinity, left: 0, ...more };
    look();
    return stack[stack.length] ?? 0;
  }
  /** Whether the line it's on has to wait. */
  const waits = () => (blocked ? blocked.busy === busy : now < wakes && !busy);
  const called = () => (news || ringing >= 0 || woken !== null) && !busy && !masks[0];

  // -- one job among several

  function firstJob(): Thread { return { name: 'main', core: 0, is: 'main', priority: 1, own: 1, room: STACK, waits: null, ended: false, stack, frames, slots: store, pc: start, wakes: 0, current: 0, used: 0, busy: false, blocked: null }; }
  /** Writes down where the job that's running has got to. */
  function keep() { me.stack = stack; me.frames = frames; me.slots = slots; me.pc = pc; me.wakes = wakes; me.current = current; me.used = used; me.busy = busy; me.blocked = blocked; }
  function load(t: Thread) {
    if (t === me) return;
    keep();
    me = t;
    ({ stack, slots, pc, wakes, current, used, busy, room } = t);
    frames = t.frames as Frame[];
    blocked = t.blocked as Blocked | null;
  }
  /** Adds a job that begins with a function of its own. */
  function add(name: string, fn: Fn, args: number[], more: Partial<Thread>) {
    const bytes = sizes.get(fn)!, own = { ...firstJob(), stack: [] as number[], slots: args, pc: fn.start, wakes: now, used: bytes, name, ...more };
    own.frames = [{ fn, back: END, slots: args, bytes, from: current } satisfies Frame];
    if (!many) { keep(); jobs.threads.push(me); jobs.running[0] = me; jobs.turns.push({ at: now, core: 0, name: me.name }); many = true; tick = (Math.floor(now / TICK) + 1) * TICK; }
    if (own.is === 'task' && !sharing) own.waits = { until: Infinity, on: null, put: -1 }; // until the scheduler starts
    jobs.threads.push(own);
    if (bytes > own.room) crash(`${fn.name} needs ${bytes} bytes for its variables, and ${name} was only given ${own.room}. It has run out of memory, so it has crashed.`);
  }
  const pipe = (to: number) => pipes[to] ?? (pipes[to] = jobs.queue(8));
  /** Something that can be taken, or waited at, by the number that the program knows it by. */
  function thing<K extends 'lock' | 'queue'>(kind: K, id: number): Extract<Lock | Queue, { kind: K }> | null {
    const it = jobs.find(id);
    if (it?.kind === kind) return it as Extract<Lock | Queue, { kind: K }>;
    crash(`Line ${current} uses a ${kind} that hasn't been made yet. ${kind === 'queue' ? 'xQueueCreate' : 'xSemaphoreCreateMutex, or mutex_init,'} does that.`);
    return null;
  }
  /** Whether this may be done here: not inside an interrupt, which can't wait for anybody. */
  function mayWait(what: string): boolean {
    if (busy) crash(`Line ${current} uses ${what} inside an interrupt. Everything else has to wait until an interrupt is over, so it can't wait for them.`);
    return !busy;
  }

  /**
   * Runs the job on each core, whichever is ready first, a step at a time. It goes on until a certain moment, or until a step that could change who should be running.
   * Gives back true if it has come to a line to stop at.
   */
  function dash(first: Thread | null, second: Thread | null, until: number, once: boolean, stops?: ReadonlySet<number>): boolean {
    for (;;) {
      if (first === me) first.wakes = wakes; else if (second === me) second.wakes = wakes;
      const t = (!second || (first && first.wakes <= second.wakes) ? first : second)!;
      if (t !== me) load(t);
      if (wakes > now) {
        if (wakes >= until) break;
        now = wakes;
      }
      const op = code[pc];
      if (stops?.size && op?.is === Is.line && stops.has(op.n) && pc !== past) { past = pc; keep(); return true; }
      if (pc === past) past = -1;
      if (!op) { finish(); break; }
      pc++;
      if (op.is === Is.line) {
        current = op.n;
        lines++;
        if (t.core === 0) begun++;
        jitter = (jitter * 16807) % 2147483647;
        wakes = now + LINE_PART + (jitter % 5); // two cores share the way to memory, so they never keep exactly in step
      } else {
        carryOut(op);
        if (wakes <= now) wakes = now + STEP;
      }
      if (op.stirs || once || stopped) break;
    }
    keep();
    return false;
  }
  /** A job's function is over. */
  function finish() {
    if (me.is === 'task') return crash(`${me.name} has come to its end. A task has to go round for ever, or the scheduler has nowhere to go back to, so the chip has crashed.`);
    me.ended = true;
    if (me.is === 'interrupt') jobs.threads.splice(jobs.threads.indexOf(me), 1);
    else if (jobs.threads.every(x => x.ended || (x.is === 'task' && !sharing))) stopped = { says: FINISHED, crashed: false };
  }
  let begun = 0, jitter = 26_122_026; // begun: lines that the first core has begun
  /** Lets every job have its turns. Gives back true if one of them has come to a line to stop at, and stops early when `enough` says so. */
  function share(until: number, stops?: ReadonlySet<number>, enough?: () => boolean): boolean {
    while (now < until && !stopped) {
      if (now >= bites || now >= dies || now >= revives) return false;
      if ((news || ringing >= 0) && !masks[0] && jobs.threads.every(t => t.is !== 'interrupt')) interruptJob();
      jobs.expire(now);
      if (now >= tick) { tick = (Math.floor(now / TICK) + 1) * TICK; if (sharing) jobs.tick(); }
      const first = jobs.pick(0, now, masks[0]!), second = jobs.pick(1, now, masks[1]!), one = first && !first.blocked ? first : null, two = second && !second.blocked ? second : null;
      if (enough?.()) return false;
      const ready = Math.min(one?.wakes ?? Infinity, two?.wakes ?? Infinity), change = Math.min(until, jobs.soonest(), sharing ? tick : Infinity);
      if (ready > now) {
        nap = !first && !second;
        pass(Math.min(ready, change));
        nap = false;
      } else if (dash(one, two, Math.min(change, moves[0]?.at ?? Infinity, turns, bites, due, dies, revives), !!enough, stops)) return true;
    }
    return false;
  }
  /** Something has interrupted while there are several jobs. The function for it runs before any of them. */
  function interruptJob() {
    const letter = !news, pin = letter ? ringing : pins.findIndex(p => p.news), events = letter ? 0 : pins[pin]!.news, fn = functions[letter ? asks[pin]!.runs : runs];
    if (letter) ringing = -1;
    else { pins[pin]!.news = 0; news = pins.some(p => p.news); }
    if (fn) add('interrupt', fn, letter ? [] : [pin, events], { is: 'interrupt', priority: 1000, own: 1000, busy: true });
  }
  /** Shows the job that the first core is doing, or the last one it did. */
  const show = () => { const t = jobs.running[0]; if (t && !t.ended) load(t); };

  // -- starting again

  /** Everything the chip forgets when it starts. Its flash is all that's left. */
  function forget() {
    bites = dies = revives = due = itself.next = Infinity;
    born = wakes = now;
    stopped = blocked = handed = null;
    armed = again = false;
    news = busy = active = many = sharing = nap = masks[0] = masks[1] = false;
    woken = null;
    jobs.clear();
    pipes.length = 0;
    alarms.clear();
    runs = ringing = stdio = -1;
    sending[0] = sending[1] = used = current = 0;
    adc.on = itself.shift = false;
    itself.every = QUICKEST;
    adc.input = buses[0] = buses[1] = 0;
    readings.length = store.length = 0;
    stack = [];
    frames = [];
    slots = store;
    room = STACK;
    me = firstJob();
    moves = moves.filter(m => !('wire' in m.change)); // what was being sent is cut off
    for (const port of ports) port.stop();
    for (const a of asks) Object.assign(a, { wants: false, on: false, runs: -1 });
    for (const c of channels) Object.assign(c, { taken: false, left: 0, to: null });
    pins.forEach((_, n) => set(n, FRESH));
    for (const s of slices) Object.assign(s, { wrap: 0xffff, on: false, levels: [0, 0] });
  }
  function begin() {
    pc = start;
    finishLine();
  }
  function lose() {
    const comesBack = storm !== null;
    forget();
    powered = false;
    outages++;
    storm = null;
    stopped = { says: "The power is off. The chip isn't doing anything, and all its variables have gone.", crashed: true };
    if (comesBack) revives = now + BLACKOUT;
  }
  function power() {
    if (powered) return;
    forget();
    powered = true;
    bitten = false; // it wasn't the watchdog this time
    begin();
  }
  /** What the watchdog does when it runs out: every pin lets go, every variable is lost, and the program begins again. */
  function restart() {
    forget();
    restarts++;
    bitten = true;
    begin();
  }
  /** Leaves this program for good, and goes to another that's in the flash, or to whatever is there instead. */
  function handOver(place: number) {
    const got = readImage(n => flash.read(place + n)), where = `0x${place.toString(16)}`;
    if (place < OURS || place >= FLASH) return crash(`Line ${current} hands the chip over to ${where}, and that's no place for another program.`);
    if (many) return crash(`Line ${current} hands over the whole chip, and it has other jobs to do. This chip can only do that when it has one job.`);
    if (typeof got === 'string') return crash(`${got === 'none' ? `There's no program at ${where}` : got === 'half' ? `Part of the program at ${where} is missing` : `The program at ${where} is damaged`}. The chip was handed over to it all the same, ran whatever it found there, and crashed.`);
    stack = [];
    frames = [];
    used = 0;
    handed = { ...got, place };
    armed = !pins[got.button]?.held;
    bites = got.button < PINS ? Infinity : bites; // a program that works looks after the watchdog by itself
    set(got.pin, { job: Job.Counter, out: true });
    count(got.pin >> 1, s => { s.wrap = 99; s.on = true; s.levels[got.pin & 1] = got.percent; });
  }
  const bits = (of: (p: Pin, n: number) => number) => pins.reduce((all, p, n) => all | (of(p, n) << n), 0);
  const read = (from: Register) => (from === 'gpio_in' ? bits((_, n) => glance(n)) : bits(p => p.value));
  function write(to: Register, v: number) {
    const was = read('gpio_out'), is = to === 'gpio_set' ? was | v : to === 'gpio_clr' ? was & ~v : to === 'gpio_togl' ? was ^ v : v;
    pins.forEach((p, n) => { const value = ((is >>> n) & 1) as Level; if (value !== p.value) set(n, { value }); });
  }
  const crash = (says: string) => { stopped = { says, crashed: true }; };
  const forever = (what: string, why: string) => crash(`Line ${current} is still waiting for ${what}. ${why} So a real Pico would wait here for ever, and so will this one.`);

  function plan(more: typeof moves) {
    if (more.length === 1 && (moves.at(-1)?.at ?? 0) <= more[0]!.at) moves.push(more[0]!); // nearly always, and there can be thousands
    else moves = [...moves, ...more].sort((a, b) => a.at - b.at);
  }

  /** Sends letters out of a serial port, one bit after another. The program only waits if the queue is full. */
  function transmit(which: number, bytes: number[]) {
    const { bit, size } = ports[which]!, pin = pins.findIndex((p, n) => p.job === Job.Serial && SENDS[which]!.includes(n)), from = Math.max(now, sending[which]!);
    if (pin >= 0) plan(wavesFor(bytes, bit).map(({ after, level: wire }) => ({ at: from + after, pin, change: { wire } })));
    sending[which] = from + bytes.length * 10 * bit;
    if (!busy) { wakes = Math.max(wakes, sending[which]! - size * 10 * bit); nap = false; }
  }
  function send(text: string) {
    said = { times: said.times + 1, text };
    if (stdio >= 0) transmit(stdio, [...text.replace(/\n/g, '\r\n')].map(c => c.charCodeAt(0) & 0xff));
  }
  /** The place that `&list[3]`, or just the name of a list, stands for. */
  function spotOf(v: number): Spot {
    const { global, at, size = 1, type, name } = buffers[v >>> 16]!, along = v & 0xffff;
    return { memory: global ? store : slots, at: at + along, room: size - along, type, name };
  }
  function tooMany(many: number, { name, room }: Spot): boolean {
    if (many > room) crash(`Line ${current} uses ${many} bytes of ${name}, which only has room for ${room}. A real chip wouldn't stop you: it would carry on into whatever comes next in its memory.`);
    return many > room;
  }

  /** Says something on the bus, and gives back how many bytes went, or -1 if nobody answered. */
  function talk(bus: number, address: number, buffer: number, many: number, reads: boolean): number {
    const what = reads ? 'something to read' : 'its message to go', on = (k: number) => pins.findIndex((p, n) => p.job === Job.Bus && (n >> 1) % 2 === bus && n % 2 === k), sda = on(0), scl = on(1), place = spotOf(buffer);
    if (!buses[bus]) { forever(what, 'i2c_init has never switched this bus on.'); return -1; }
    if (sda < 0 || scl < 0) { forever(what, "This bus hasn't been given both of its pins, with gpio_set_function and GPIO_FUNC_I2C."); return -1; }
    if (!pins[sda]!.pull || !pins[scl]!.pull) { forever(what, "Both wires of a bus have to be held up at 1 when nobody's talking, and nothing is doing that. It needs gpio_pull_up for each."); return -1; }
    const { sensor } = world, to = address & 0x7f, answered = sensor?.address === to && sensor.sda === sda && sensor.scl === scl, bytes: number[] = [];
    if (tooMany(many, place)) return -1;
    if (answered) {
      const { memory } = place;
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
      case '<': return +(a < b);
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

  function pico({ does: name, about, size: takes }: Order) {
    const does = name as Pico, more = takes > 2 ? stack.splice(2 - takes) : NOTHING, second = takes > 1 ? stack.pop()! : 0, first = takes ? stack.pop()! : 0, put = stack.length;
    stack[put] = about === About.Pins ? askPin(does, first, second, more) : about === About.Ports ? askPort(does, first, second, more[0]!) : ask(does, first, second, more);
  }
  function ask(does: Pico, first: number, second: number, [third = 0, fourth = 0, fifth = 0, sixth = 0]: number[]): number {
    switch (does) {
      case 'time_us_32': return (now - born) | 0;
      case 'watchdog_enable': patience = Math.min(first >>> 0, LONGEST_WAIT) * 1000; bites = now + patience; return 0;
      case 'watchdog_update': if (bites < Infinity) bites = now + patience; return 0;
      case 'watchdog_caused_reboot': return +bitten;
      case 'sleep_ms': case 'sleep_us':
        if (busy) crash(`Line ${current} tries to sleep inside an interrupt. Everything else has to wait until an interrupt is over, so a real Pico stops dead here. This one has too.`);
        else if (sharing) jobs.delay(me, now + (first >>> 0) * (does === 'sleep_ms' ? 1000 : 1)); // the scheduler lets somebody else have a turn
        else nap = !many, wakes = now + (first >>> 0) * (does === 'sleep_ms' ? 1000 : 1);
        return 0;
      case 'adc_init': adc.on = true; return 0;
      case 'adc_select_input': adc.input = first & 3; return 0;
      case 'adc_read': {
        if (!adc.on) { forever('a measurement', 'adc_init has never switched the ADC on.'); return 0; }
        return measure();
      }
      case 'adc_fifo_setup': itself.shift = fifth !== 0; return 0;
      case 'adc_set_clkdiv':
        if (first > SLOWEST || first < 0) crash(`Line ${current} divides the ADC's clock by ${first >>> 0}. The most it can be divided by is ${SLOWEST}, which is about 732 readings a second.`);
        itself.every = Math.max(QUICKEST, (1 + Math.max(95, first)) / CLOCK);
        return 0;
      case 'adc_run':
        if (first && !adc.on) { forever('a measurement', 'adc_init has never switched the ADC on.'); return 0; }
        itself.next = first ? now + itself.every : Infinity;
        active = true;
        look();
        return 0;
      case 'dma_claim_unused_channel': { const n = channels.findIndex(c => !c.taken); if (n >= 0) channels[n]!.taken = true; return n; }
      case 'dma_channel_get_default_config': return (first & 15) | (2 << 4) | (1 << 6) | (63 << 8); // four bytes at a time, reading along but always writing to the same place, as fast as it can
      case 'channel_config_set_transfer_data_size': case 'channel_config_set_read_increment': case 'channel_config_set_write_increment': case 'channel_config_set_dreq': {
        const [low, all] = ({ channel_config_set_transfer_data_size: [4, 3], channel_config_set_read_increment: [6, 1], channel_config_set_write_increment: [7, 1], channel_config_set_dreq: [8, 63] } as const)[does], { memory, at } = spotOf(first), v = all === 1 ? +(second !== 0) : second & all;
        memory[at] = (memory[at]! & ~(all << low)) | (v << low);
        return 0;
      }
      case 'dma_channel_configure': case 'dma_channel_set_write_addr': case 'dma_channel_start': {
        const c = channels[first];
        if (!c) { crash(`Line ${current} asks for DMA channel ${first}. This chip's go from 0 to ${channels.length - 1}, so it has crashed.`); return 0; }
        if (does === 'dma_channel_configure') { const { memory, at } = spotOf(second); Object.assign(c, { settings: memory[at], to: spotOf(third), count: fifth, left: 0 }); }
        if (does === 'dma_channel_set_write_addr') c.to = spotOf(second);
        if (does === 'dma_channel_start' || (does === 'dma_channel_configure' ? sixth : third)) { c.left = c.to ? c.count : 0; copy(); }
        return 0;
      }
      case 'dma_channel_is_busy': return +((channels[first]?.left ?? 0) > 0);
      case 'dma_channel_wait_for_finish_blocking': return channels[first]?.left ? block('copy', first) : 0;
      case 'flash_range_erase': case 'flash_range_program': {
        const erases = does === 'flash_range_erase', many = erases ? second : third, whole = erases ? SECTOR : PAGE, from = first >>> 0;
        if (from % whole || many % whole || many <= 0) { crash(`Line ${current} ${erases ? 'rubs out' : 'writes'} ${many} bytes at ${from}. The flash can only do that ${whole} at a time, starting from a multiple of ${whole}.`); return 0; }
        if (from < OURS || from + many > FLASH) { crash(from < OURS ? `Line ${current} ${erases ? 'rubs out' : 'writes over'} the part of the flash where the program itself is kept. It has crashed, and it won't start again.` : `Line ${current} goes past the end of the flash.`); return 0; }
        const takes = (many / whole) * (erases ? ERASES : WRITES);
        if (erases) for (let at = from; at < from + many; at += SECTOR) flash.erase(at);
        else {
          const spot = spotOf(second);
          if (tooMany(many, spot)) return 0;
          flash.write(from, spot.memory.slice(spot.at, spot.at + (storm === 'write' ? 1 : many))); // the first byte is all it gets time for
        }
        if (storm === (erases ? 'erase' : 'write')) dies = now + takes / 2;
        wakes = Math.max(wakes, now + takes);
        return 0;
      }
      case 'start_program': handOver(first >>> 0); return 0;
      case 'mbedtls_md_info_from_type': return first;
      case 'mbedtls_md_hmac': {
        const key = spotOf(second), message = spotOf(fourth), to = spotOf(sixth), take = ({ memory, at }: Spot, many: number) => memory.slice(at, at + many);
        if (first !== MBEDTLS_MD_SHA256) { crash(`Line ${current} asks for a kind of seal that this chip doesn't know. It knows mbedtls_md_info_from_type(MBEDTLS_MD_SHA256).`); return 0; }
        if (tooMany(third, key) || tooMany(fifth, message) || tooMany(32, to)) return 0;
        hmac(take(key, third), take(message, fifth)).forEach((b, i) => { to.memory[to.at + i] = b; });
        wakes = Math.max(wakes, now + SEALS);
        return 0;
      }
      case 'save_and_disable_interrupts': { const was = +masks[me.core]!; masks[me.core] = true; return was; }
      case 'restore_interrupts': masks[me.core] = (first & 1) === 1; return 0;
      case 'uart_default_tx_wait_blocking': wakes = Math.max(wakes, sending[0]!); return 0;

      // tasks, and what they share
      case 'xTaskCreate': {
        const bytes = (third >>> 0) * 4;
        if (jobs.threads.reduce((n, t) => n + (t.is === 'task' ? t.room : 0), 0) + bytes > HEAP) return 0;
        add(texts[second]!, functions[first]!, [fourth], { is: 'task', room: bytes, priority: fifth, own: fifth });
        return 1;
      }
      case 'vTaskStartScheduler':
        if (!many) { forever('a task', "xTaskCreate hasn't made any."); return 0; }
        sharing = true;
        for (const t of jobs.threads) if (t.is === 'task') t.waits = null;
        me.ended = true; // main never gets past here
        return 0;
      case 'pdMS_TO_TICKS': return first;
      case 'vTaskDelay':
        if (!sharing) crash(`Line ${current} uses vTaskDelay, and nobody is sharing out the turns yet. vTaskStartScheduler does that. A real chip would crash here too.`);
        else if (mayWait('vTaskDelay')) jobs.delay(me, (Math.floor(now / TICK) + (first >>> 0)) * TICK);
        return 0;
      case 'xSemaphoreCreateMutex': return jobs.lock().id;
      case 'xQueueCreate': return jobs.queue(Math.max(1, first)).id;
      case 'xSemaphoreTake': { const it = mayWait('a lock') && thing('lock', first); return it ? jobs.take(me, it, now, second, stack.length) ?? 0 : 0; }
      case 'xSemaphoreGive': { const it = mayWait('a lock') && thing('lock', first); return it ? jobs.give(me, it) : 0; }
      case 'xQueueSend': { const it = mayWait('a queue') && thing('queue', first), from = spotOf(second); return it ? jobs.send(me, it, from.memory[from.at]!, now, third, stack.length) ?? 0 : 0; }
      case 'xQueueReceive': { const it = mayWait('a queue') && thing('queue', first), to = spotOf(second); return it ? jobs.receive(me, it, v => { to.memory[to.at] = v; }, now, third, stack.length) ?? 0 : 0; }

      // the second core
      case 'multicore_launch_core1':
        if (jobs.threads.some(t => t.core === 1)) crash(`Line ${current} starts the second core again, and it's already busy.`);
        else add('core 1', functions[first]!, [], { core: 1 });
        return 0;
      case 'mutex_init': { const { memory, at } = spotOf(first); memory[at] = jobs.lock().id; return 0; }
      case 'mutex_enter_blocking': case 'mutex_exit': {
        const { memory, at } = spotOf(first), it = mayWait('a lock') && thing('lock', memory[at]!);
        if (it && does === 'mutex_exit') jobs.give(me, it);
        else if (it) jobs.take(me, it, now, FOREVER, -1);
        return 0;
      }
      case 'multicore_fifo_rvalid': return +(pipe(me.core).items.length > 0);
      case 'multicore_fifo_push_blocking': if (mayWait('the queue between the cores')) jobs.send(me, pipe(1 - me.core), first, now, FOREVER, -1); return 0;
      case 'multicore_fifo_pop_blocking': {
        let got = 0;
        const mine = stack, put = stack.length;
        if (mayWait('the queue between the cores')) jobs.receive(me, pipe(me.core), v => { got = v; mine[put] = v; }, now, FOREVER, -1);
        return got;
      }

      // sleep
      case 'sleep_run_from_xosc': case 'sleep_power_up': case 'hardware_alarm_set_callback': return 0;
      case 'hardware_alarm_unclaim': alarms.delete(first); return 0;
      case 'sleep_goto_sleep_for': case 'sleep_goto_dormant_until_pin': {
        if (many) { crash(`Line ${current} puts the whole chip to sleep, and it has other jobs to do. This chip can only do that when it has one job.`); return 0; }
        if (!mayWait('sleep')) return 0;
        if (does === 'sleep_goto_dormant_until_pin') { since = now; return block('pin', first, { edge: second !== 0, high: third !== 0, left: level(first) }); }
        const alarm = [0, 1, 2, 3].find(n => !alarms.has(n))!;
        if (alarm >= ALARMS) { crash(`Line ${current} needs an alarm to wake it, and they're all in use. The chip only has a few, so each one has to be given back when it has gone off: hardware_alarm_unclaim(alarm);`); return 0; }
        alarms.add(alarm);
        block('alarm', second, { until: now + (first >>> 0) * 1000, left: alarm });
        return 1;
      }
      case 'irq_set_exclusive_handler': case 'irq_set_enabled': {
        const a = asks[first - PORT_IRQ];
        if (!a) { crash(`Line ${current} asks for interrupt ${first}. This chip only knows UART0_IRQ and UART1_IRQ, so it has crashed.`); return 0; }
        if (does === 'irq_set_enabled') a.on = second !== 0; else a.runs = second;
        look();
        return 0;
      }
      case 'pwm_set_wrap': count(first, s => { s.wrap = second & 0xffff; }); return 0;
      case 'pwm_set_enabled': count(first, s => { s.on = second !== 0; }); return 0;
      case 'i2c_init': buses[first & 1] = Math.max(1, second >>> 0); return second;
      case 'i2c_write_blocking': return talk(first & 1, second, third, fourth, false);
      case 'i2c_read_blocking': return talk(first & 1, second, third, fourth, true);
      case 'stdio_uart_init_full': {
        const can = SENDS[first & 1]!.includes(third) && second > 0;
        ports[first & 1]!.start(second);
        stdio = can ? first & 1 : -1;
        if (pins[third]) set(third, { job: can ? Job.Serial : Job.None, wire: 1 });
        if (SENDS[first & 1]!.includes(fourth - 1)) set(fourth, { job: Job.Serial });
        active = true;
        return 0;
      }
      case 'uart_init': ports[first & 1]!.start(second >>> 0); active = true; return second;
    }
    return 0;
  }
  function askPort(does: Pico, first: number, second: number, many: number): number {
    const which = first & 1, port = ports[which]!;
    if (does === 'uart_set_irq_enables' || does === 'uart_set_irqs_enabled') { asks[which]!.wants = second !== 0; look(); return 0; }
    if (!port.bit) { forever(`uart${which}`, 'uart_init has never switched it on.'); return 0; }
    switch (does) {
      case 'uart_set_fifo_enabled': port.setQueue(second !== 0); break;
      case 'uart_is_readable': return +(port.held.length > 0);
      case 'uart_is_readable_within_us': return port.held.length ? 1 : block('any letter', which, { until: now + (second >>> 0) });
      case 'uart_getc': { const c = port.held.shift(); if (c === undefined) return block('letter', which); look(); return c; }
      case 'uart_putc': case 'uart_putc_raw': transmit(which, [second & 0xff]); break;
      case 'uart_write_blocking': { const spot = spotOf(second); if (!tooMany(many, spot)) transmit(which, spot.memory.slice(spot.at, spot.at + many)); break; }
      case 'uart_read_blocking': { const to = spotOf(second); return tooMany(many, to) || many <= 0 ? 0 : block('letters', which, { to, left: many }); }
    }
    return 0;
  }
  function askPin(does: Pico, first: number, second: number, more: number[]): number {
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
        p.asks = more[0] ? p.asks | second : p.asks & ~second;
        if (does === 'gpio_set_irq_enabled_with_callback') runs = more[1]!;
      }
    }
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
    switch (op.is) {
      case Is.line: current = op.n; lines++; now += LINE_MICROS; if (moves.length || turns <= now || due <= now) settle(); break;
      case Is.get: stack.push((op.global ? store : slots)[op.n]!); break;
      case Is.push: stack.push(op.n); break;
      case Is.sum: { const b = stack.pop()!, a = stack.pop()!; stack.push(sum(op.does as Sum, a, b)); break; }
      case Is.unless: if (!stack.pop()) pc = op.n; break;
      case Is.set: (op.global ? store : slots)[op.n] = stack.pop()!; break;
      case Is.pop: stack.pop(); break;
      case Is.pico: pico(op); break;
      case Is.jump: pc = op.n; break;
      case Is.dup: stack.push(stack[stack.length - 1]!); break;
      case Is.bool: stack.push(+(stack.pop() !== 0)); break;
      case Is.not: stack.push(+(stack.pop() === 0)); break;
      case Is.flip: stack.push(~stack.pop()!); break;
      case Is.minus: stack.push(-stack.pop()! | 0); break;
      case Is.look: stack.push(read(op.does as Register)); break;
      case Is.poke: write(op.does as Register, stack.pop()!); break;
      case Is.item: stack.push(spot(op)[op.n + place(op)]!); break;
      case Is.place: { const v = stack.pop()!, i = place(op); if (!stopped) spot(op)[op.n + i] = v; stack.push(v); break; }
      case Is.aim: { const i = place(op); stack.push((op.n << 16) + i); break; }
      case Is.peek: {
        const wide = op.n, at = (stack.pop()! * wide + stack.pop()!) - WINDOW;
        if (at < 0 || at + wide > FLASH) { crash(`Line ${current} looks for the flash somewhere it isn't. It begins at XIP_BASE, and it's ${FLASH} bytes long.`); stack.push(0); break; }
        let v = 0;
        for (let i = 0; i < wide; i++) v |= flash.read(at + i) << (8 * i);
        stack.push(v);
        break;
      }
      case Is.fill: for (let i = 0; i < op.size; i++) spot(op)[op.n + i] = fills[pc - 1]!; break;
      case Is.print: { const text = fill(op.does, op.size ? stack.splice(-op.size) : NOTHING); send(text); stack.push(text.length); break; }
      case Is.keep: for (const [from, to] of op.copies) slots[to] = store[from]!; break;
      case Is.call: {
        const fn = functions[op.n]!, bytes = sizes.get(fn)!;
        if (used + bytes > room) { full(fn, bytes); break; }
        slots = fn.takes.length ? stack.splice(-fn.takes.length) : [];
        frames.push({ fn, back: pc, slots, bytes, from: current });
        used += bytes;
        pc = fn.start;
        break;
      }
      case Is.return: { // its answer is left on the stack
        const { back, broke, bytes, from } = frames.pop()!;
        pc = back;
        used -= bytes;
        slots = frames.at(-1)?.slots ?? store;
        if (!broke) break;
        stack.pop(); // nobody asked an interrupt for an answer
        current = from;
        busy = false;
        if (active) look();
        break;
      }
    }
  }

  /** There's no room on the stack for another call. */
  function full(fn: Fn, bytes: number) {
    const already = frames.filter(f => f.fn === fn).length;
    crash(already ? `Line ${current} calls ${fn.name} again, but ${already === 1 ? "one of them hasn't" : `${already} of them haven't`} finished yet. Each one is still holding its variables, and the chip has run out of memory for them, so it has crashed.`
      : `${fn.name} needs ${bytes} bytes for its variables, and there are only ${room - used} left. The chip has run out of memory for them, so it has crashed.`);
  }

  /** Leaves whatever the program was doing, and goes into the function for interrupts. */
  function interrupt() {
    const alarm = woken, letter = !alarm && !news, pin = alarm ? 0 : letter ? ringing : pins.findIndex(p => p.news), events = alarm || letter ? 0 : pins[pin]!.news, fn = functions[alarm ? alarm.fn : letter ? asks[pin]!.runs : runs];
    woken = null;
    if (alarm) now += LINE_MICROS;
    else if (letter) { ringing = -1; now += LINE_MICROS; } // so that one which never reads its letter still takes time
    else {
      pins[pin]!.news = 0;
      news = pins.some(p => p.news);
    }
    if (!fn) { if (letter) crash(`uart${pin} interrupted, and nothing has been set to deal with it. irq_set_exclusive_handler does that.`); return; }
    const bytes = BROKEN_INTO + sizes.get(fn)!;
    if (used + bytes > room) return full(fn, bytes);
    slots = alarm ? [alarm.alarm] : letter ? [] : [pin, events];
    frames.push({ fn, back: pc, slots, bytes, from: current, broke: true });
    used += bytes;
    pc = fn.start;
    busy = true;
    finishLine();
  }

  /** Works through instructions until the next line, or a wait. */
  function finishLine() {
    while (!stopped && !handed && !waits()) {
      const op = code[pc];
      if (!op) { stopped = { says: FINISHED, crashed: false }; break; } // main has returned
      if (op.is === Is.line) break;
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
    if (handed) return null;
    if (many && (me.waits || me.ended)) return current;
    const op = code[pc];
    return waits() ? current : op?.is === Is.line ? op.n : current;
  };
  const seen = (n: Name) => !n.fixed && !n.window && !isOpaque(n.type) && pc >= n.from && pc < n.to;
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
    heard,
    flash: flash.used,
    cut(during) { if (during) storm = during; else if (powered) lose(); },
    power,
    get powered() { return powered; },
    get outages() { return outages; },
    get handed() { return handed; },
    jobs() {
      if (!many) return [];
      keep();
      return jobs.threads.filter(t => !t.ended && t.is !== 'interrupt').map(t => {
        const op = code[t.pc], runs = jobs.running[t.core] === t && !t.waits;
        return { name: t.core === 0 && t.is === 'main' ? 'core 0' : t.name, core: t.core, line: !t.waits && op?.is === Is.line ? op.n : t.current, is: runs ? 'running' : t.waits ? (t.waits.on ? 'waiting' : 'asleep') : 'ready', on: t.waits?.on?.id ?? null, until: t.waits?.until ?? 0 } satisfies Doing;
      });
    },
    turns: jobs.turns,
    holder(id) {
      const it = jobs.find(id), called = globals.find(n => isOpaque(n.type) && store[n.at] === id)?.name;
      return { name: called ?? (pipes.includes(it as Queue) ? 'the other core' : 'something'), owner: it?.kind === 'lock' ? it.owner?.name ?? null : null };
    },
    get used() { return TAKES[0] * now - saved; },
    get asleep() { return blocked?.on === 'alarm' ? 'lightly' : blocked?.on === 'pin' ? 'deeply' : 'no'; },
    bytes: () => (powered ? globals.filter(n => n.type === 'byte' && !n.fixed && !n.window).map(({ name, at, size = 1 }) => ({ name, values: store.slice(at, at + size) })) : []),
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
      if (!powered || handed) return [];
      const f = frames.at(-1), boxes = new Map<string, Box>();
      for (const n of globals) if (!n.fixed && !n.window && !isOpaque(n.type)) boxes.set(n.name, box(n, store));
      for (const n of f?.fn.names ?? []) if (seen(n) && f!.slots[n.at] !== undefined) boxes.set(n.name, box(n, f!.slots));
      return [...boxes.values()];
    },
    run(micros, stops) {
      const until = now + micros;
      while (now < until) {
        if (now >= bites || now >= dies || now >= revives) { if (now >= dies) lose(); else if (now >= bites) restart(); else power(); continue; }
        if (again) { forget(); bitten = false; begin(); continue; }
        if (handed) { pass(until); continue; }
        if (many && !stopped) {
          const stop = share(until, stops);
          if (!stop) show();
          if (stop) return true;
          continue;
        }
        if (stops?.size && !stopped && !waits() && pc !== past) {
          const op = code[pc];
          if (op?.is === Is.line && stops.has(op.n)) { past = pc; return true; }
        }
        past = -1;
        if (stopped) pass(until);
        else if (called()) interrupt();
        else if (waits()) {
          pass(blocked ? until : Math.min(until, wakes));
          if (!waits()) finishLine();
        } else startLine();
      }
      return false;
    },
    step(through = false) {
      if (stopped) { // only the watchdog can do anything now
        while (now < bites && bites < Infinity) pass(bites);
        if (now >= bites) restart();
        while (!powered && revives < Infinity) { if (now >= revives) power(); else pass(revives); } // or the power coming back
        return;
      }
      if (handed) { this.run(100_000); return; }
      if (many) {
        const was = begun, most = now + PATIENCE;
        share(most, undefined, () => { const t = jobs.running[0]; return begun > was && !!t && !t.waits && !t.blocked && t.wakes <= now && code[t.pc]?.is === Is.line; });
        show();
        if (now >= bites) restart(); else if (now >= dies) lose();
        return;
      }
      if (called() && !through) return interrupt();
      const from = pc, began = now;
      if (!waits()) startLine();
      while (!stopped && !handed) {
        if (now >= bites) return restart();
        if (now >= dies) return lose();
        if (called()) {
          if (!through) return;
          interrupt();
          while (busy && !stopped && now < bites && !waits()) startLine();
        } else if (waits()) {
          if (blocked && blocked.on !== 'alarm' && now - began >= PATIENCE) return; // it may never come
          pass(!blocked ? wakes : blocked.on === 'alarm' ? blocked.until : began + PATIENCE);
          if (!waits()) finishLine();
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
