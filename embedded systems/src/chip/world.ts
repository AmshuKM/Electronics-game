import type { Chip } from './chip';

// What's outside the chip: things that listen to its pins, answer on its bus, or give it a voltage to measure. The chip knows only this much about them.

export interface World {
  /** What's in the chip's flash before it starts. */
  saved?: { at: number; bytes: number[] }[];
  /** The voltage on a pin that measures, in thousandths of a volt. */
  millivolts?(pin: number): number;
  /** Something that listens to one pin, and prints what it hears. */
  printer?: Printer;
  /** Another chip, on the two wires of the first I2C bus. Its wires go to these pins. */
  sensor?: { sda: number; scl: number; address: number; register(n: number): number };
  /** How warm it is, and how hard it's blowing, for whoever is drawing it. */
  degrees?: number;
  knots?: number;
  /** Things that move: how far along they are from 0 to 1, how fast they're going, how many times they've done their job, and how badly it's going, from 0 to 1. */
  place?: number;
  speed?: number;
  done?: number;
  trouble?: number;
  /** Whether somebody is sending. */
  onAir?: boolean;
  /** Who it is, if that can be known. */
  from?: string;
  /** What a recorder has drawn lately, from 0 to 255 each, and how many there have been altogether. */
  chart?: { drawn: number[]; total: number };
  /** How many ships have gone by, on each side. */
  passed?: number[];
  /** The current it's all taking now, in milliamps, and how many days the battery would last at the rate so far. */
  mA?: number;
  days?: number;
  /** How dark it is, from 0 to 1. */
  dark?: number;
  /** Set where it's always evening, and never day. */
  evening?: boolean;
  /** Another chip out there, running the same program. */
  other?: Chip | null;
  /** Where `speed` or `place` has been, for a graph. */
  past?: { at: number; value: number }[];
  /** Whether a gauge has just missed its cue, and whether there's foam in its way. */
  lost?: boolean;
  foam?: boolean;
  /** How hard the wind is leaning on something, from 0 to 1. */
  wind?: number;
  /** Whether a rope has snapped. */
  snapped?: boolean;
  /** A part that somebody has broken on purpose. */
  broken?: string | null;
  /** A thousandth of a second going by for things that move. The pins push them, and they push back. */
  move?(pins: Pins, now: number): void;
  /** A pin has just changed. `later` changes one from outside, so many microseconds from now. */
  feel?(pin: number, level: number, later: (micros: number, pin: number, to: Held) => void, at: number): void;
  /** Time going by out there. `held` is whether somebody is pressing, warming or blowing on something. */
  tick?(held: boolean, micros: number): void;
}

/** What something outside is holding a pin at, or null if it has let go. */
export type Held = 0 | 1 | null;
export interface Pins {
  level(pin: number): number;
  drive(pin: number, to: Held): void;
  /** How much charge the chip has used by now, in milliamps times microseconds. */
  used(): number;
  /** The same, so many microseconds from now. */
  later(micros: number, pin: number, to: Held): void;
}

/** One message on the bus, as a logic analyser would show it. */
export interface Message { at: number; lasts: number; address: number; reads: boolean; answered: boolean; bytes: number[] }

export interface Printer {
  readonly pin: number;
  /** The pin has just changed. */
  hear(at: number, level: number): void;
  /** Everything it has printed by now. */
  text(now: number): string;
}

const LONGEST = 4000; // characters of paper it remembers

/** Something that listens to a serial pin: it waits for the pin to fall, then looks at it eight times, at the speed it's set to. If that isn't the speed it's sent at, it hears whatever that makes. */
export function createEar(baud: number, got: (byte: number) => void) {
  const bit = 1e6 / baud;
  let changes: { at: number; level: number }[] = [], level = 1, began: number | null = null, bits = 0, byte = 0;
  function take(until: number) { // the changes up to a moment
    let i = 0;
    while (i < changes.length && changes[i]!.at <= until) level = changes[i++]!.level;
    if (i) changes = changes.slice(i);
  }
  function listen(now: number) {
    for (;;) {
      if (began === null) {
        const i = changes.findIndex((c, k) => c.level === 0 && (k ? changes[k - 1]!.level : level) !== 0);
        if (i < 0 || changes[i]!.at > now) return;
        began = changes[i]!.at;
        bits = byte = 0;
        take(began);
      }
      const look = began + (bits + 1.5) * bit; // the middle of each bit
      if (look > now) return;
      take(look);
      if (bits < 8) byte |= (level ? 1 : 0) << bits++;
      else {
        got(byte);
        began = null;
      }
    }
  }
  return { hear(at: number, to: number) { listen(at); changes.push({ at, level: to }); }, listen };
}
/** A serial printer. If what it hears isn't letters, it prints it anyway. */
export function createPrinter(pin: number, baud: number): Printer {
  let text = '';
  const ear = createEar(baud, byte => { text = (text + letter(byte)).slice(-LONGEST); });
  return { pin, hear: ear.hear, text(now) { ear.listen(now); return text; } };
}
// Old printers had a picture for every byte, and most of them aren't letters. These are the ones that came with the first PCs.
const LOW = ' \u263a\u263b\u2665\u2666\u2663\u2660\u2022\u25d8\u25cb\u25d9\u2642\u2640\u266a\u266b\u263c\u25ba\u25c4\u2195\u203c\u00b6\u00a7\u25ac\u21a8\u2191\u2193\u2192\u2190\u221f\u2194\u25b2\u25bc';
const HIGH = '\u2302\u00c7\u00fc\u00e9\u00e2\u00e4\u00e0\u00e5\u00e7\u00ea\u00eb\u00e8\u00ef\u00ee\u00ec\u00c4\u00c5\u00c9\u00e6\u00c6\u00f4\u00f6\u00f2\u00fb\u00f9\u00ff\u00d6\u00dc\u00a2\u00a3\u00a5\u20a7\u0192\u00e1\u00ed\u00f3\u00fa\u00f1\u00d1\u00aa\u00ba\u00bf\u2310\u00ac\u00bd\u00bc\u00a1\u00ab\u00bb\u2591\u2592\u2593\u2502\u2524\u2561\u2562\u2556\u2555\u2563\u2551\u2557\u255d\u255c\u255b\u2510\u2514\u2534\u252c\u251c\u2500\u253c\u255e\u255f\u255a\u2554\u2569\u2566\u2560\u2550\u256c\u2567\u2568\u2564\u2565\u2559\u2558\u2552\u2553\u256b\u256a\u2518\u250c\u2588\u2584\u258c\u2590\u2580\u03b1\u00df\u0393\u03c0\u03a3\u03c3\u00b5\u03c4\u03a6\u0398\u03a9\u03b4\u221e\u03c6\u03b5\u2229\u2261\u00b1\u2265\u2264\u2320\u2321\u00f7\u2248\u00b0\u2219\u00b7\u221a\u207f\u00b2\u25a0 ';
const letter = (byte: number) => (byte === 13 || byte === 0 ? '' : byte === 10 ? '\n' : byte < 32 ? LOW[byte]! : byte < 127 ? String.fromCharCode(byte) : HIGH[byte - 127]!);

/** Where the two wires of the bus are, step by step, while a message goes by: a start, bytes of eight bits and an answer, and a stop. */
export function wavesOf({ address, reads, answered, bytes }: Pick<Message, 'address' | 'reads' | 'answered' | 'bytes'>): { sda: 0 | 1; scl: 0 | 1 }[] {
  const steps: { sda: 0 | 1; scl: 0 | 1 }[] = [{ sda: 1, scl: 1 }, { sda: 0, scl: 1 }], bit = (sda: 0 | 1) => steps.push({ sda, scl: 0 }, { sda, scl: 1 });
  const send = (byte: number, ack: 0 | 1) => { for (let i = 7; i >= 0; i--) bit(((byte >> i) & 1) as 0 | 1); bit(ack); };
  send((address << 1) | +reads, answered ? 0 : 1); // whoever is spoken to answers by holding the wire at 0
  bytes.forEach((b, i) => send(b, reads && i === bytes.length - 1 ? 1 : 0));
  steps.push({ sda: 0, scl: 0 }, { sda: 0, scl: 1 }, { sda: 1, scl: 1 });
  return steps;
}
