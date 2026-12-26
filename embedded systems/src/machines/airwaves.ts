// What reaches the radio room: ships that talk, the sea going up and down, a buoy with a bad connection, and a whole second chip.
import { createChip, type Chip } from '../chip/chip';
import type { Program } from '../chip/compile';
import { wavesFor } from '../chip/port';
import { createEar, type Held, type Pins, type World } from '../chip/world';

export const HEARS = 9, TALKS = 8, LAMP = 15; // the second serial port's two pins, and the usual one for a lamp
const MS = 1000;
/** Sends some bytes down a pin, starting so many microseconds from now. */
export const speak = (pins: Pins, bytes: number[], baud: number, after = 0) => { for (const w of wavesFor(bytes, 1e6 / baud)) pins.later(after + w.after, HEARS, w.level); };
const bytesOf = (text: string) => [...text].map(c => c.charCodeAt(0));

export const SHIPS = 4800; // bits a second
const CALLS = [
  ['GANNET: SIX CRATES OF EGGS, GO GENTLY', 'PUFFIN: ALL WELL, HOME IN TIME FOR TEA', 'TERN: HAS ANYBODY SEEN OUR ANCHOR'],
  ['CURLEW: FOG AT THE POINT, GOING SLOWLY', 'GANNET: FOUR CRATES OF EGGS, SORRY', 'TERN: FOUND IT, IT WAS UNDER US'],
  ['PUFFIN: WHO TOOK THE GOOD BISCUITS', 'CURLEW: NOTHING TO REPORT FROM HERE', 'PUFFIN: CURLEW, WE CAN HEAR YOU CHEWING'],
];
/** Ships' messages on the radio, three at a time with no gap between them, and then a rest. */
export function ships(calls = CALLS, rest = 2500): World & { onAir: boolean } {
  let next = 600 * MS, nth = -1, until = 0;
  return {
    onAir: false,
    move(pins, now) {
      if (nth < 0) { pins.drive(HEARS, 1); nth = 0; }
      this.onAir = now < until;
      if (now < next) return;
      const words = bytesOf(calls[nth++ % calls.length]!.map(line => `${line}\n`).join(''));
      speak(pins, words, SHIPS);
      until = now + (words.length * 10 * 1e6) / SHIPS;
      next = until + rest * MS;
    },
  };
}

const PEN = 9600, SWELL = 0.4, KEPT = 640; // bits a second, seconds from one wave to the next, and readings on the paper
/** The sea on pin 26, and a recorder that draws every byte it's sent as a dot further along. */
export function recorder(pen: number): World & { chart: NonNullable<World['chart']> } {
  const chart = { drawn: [] as number[], total: 0 }, ear = createEar(PEN, byte => {
    chart.drawn.push(byte);
    chart.total++;
    if (chart.drawn.length > KEPT) chart.drawn.splice(0, chart.drawn.length - KEPT);
  });
  let now = 0;
  return {
    chart, place: 0.5,
    millivolts(pin) { return pin === 26 ? 1650 + 1150 * Math.sin((now / 1e6 / SWELL) * Math.PI * 2) * (0.82 + 0.18 * Math.sin(now / 1e6 * 1.3)) : 0; },
    move(_, at) { now = at; ear.listen(at); this.place = this.millivolts!(26) / 3300; },
    feel(pin, level, _, at) { if (pin === pen) ear.hear(at, level); },
  };
}

/** Which byte of a message the noise hits, and what it does to it: a number to flip some of its bits by. */
export type Hit = 'length' | 'high' | 'low' | 'check' | 'sly' | 'lost';
const NOISE: [Hit, number][] = [['high', 0x40], ['low', 0x80], ['high', 0x02], ['length', 0x80], ['check', 0x11], ['high', 0x20], ['lost', 0], ['length', 0x08]];
/** A buoy that sends the height of the waves, in centimetres, again and again: a ~, how many bytes there are, the bytes, and what it all adds up to. The noise hits one in three. */
export function farBuoy(every = 400, hits: (nth: number) => [Hit, number] | null = nth => (nth % 3 === 2 ? NOISE[((nth - 2) / 3) % NOISE.length]! : null)): World & { place: number } {
  let nth = -1;
  return {
    place: 0, broken: null,
    move(pins, now) {
      if (nth < 0) { pins.drive(HEARS, 1); nth = 0; }
      if (now % (every * MS) >= MS || now < every * MS) return;
      const cm = Math.round(130 + 80 * Math.sin(now / (every * 7500))), hit = hits(nth++), bytes = [0x7e, 2, cm >> 8, cm & 0xff];
      bytes.push((bytes[1]! + bytes[2]! + bytes[3]!) & 0xff);
      this.place = cm / 1000;
      if (hit) {
        const [where, how] = this.broken === 'sly' ? ['sly', 0] as const : hit;
        if (where === 'sly') { bytes[2]!++; bytes[3]!--; } // it still adds up
        else if (where === 'lost') bytes.splice(3, 1);
        else bytes[{ length: 1, high: 2, low: 3, check: 4 }[where]]! ^= how;
      }
      speak(pins, bytes, 9600);
    },
  };
}

const SLOT = 24; // milliseconds: there's no more than one burst of noise in each
/** What noise is making of one of the two directions right now, if it's drowning it out. It looks random, and it's the same every time. */
function noise(way: number, ms: number): Held {
  const slot = Math.floor(ms / SLOT), chance = (k: number) => { const x = Math.sin((slot + 1) * 127.1 + way * 311.7 + k * 74.7) * 43758.5453; return x - Math.floor(x); };
  const from = chance(1) * (SLOT - 6), lasts = 3 + chance(2) * 3, at = ms % SLOT;
  return chance(0) < 0.8 && at >= from && at < from + lasts ? (chance(3 + at) < 0.5 ? 0 : 1) : null;
}
/** Another buoy with the same chip and the same program. It's switched on later, its clock runs a little fast, `weather` picks another pattern of noise, and the two can hear each other, more or less. */
export function twoBuoys(program: Program | undefined, weather = 0, late = 700, gains = 0.01): World & { other: Chip | null; clear: boolean; past: { at: number; value: number }[] } {
  let near: Pins | null = null, far: Pins | null = null, mine: { at: number; level: number }[] = [], theirs: typeof mine = [];
  const real: Held[] = [1, 1], given: Held[] = [1, 1], last = [-Infinity, -Infinity], began = [0, 0], many = [0, 0]; // for each direction: when the wire last changed, when the message began, and how many there have been
  const beyond: World = {
    move(pins) { if (!far) pins.drive(HEARS, 1); far = pins; },
    feel(pin, level, _, at) { if (pin === TALKS) theirs.push({ at, level }); },
  };
  return {
    other: null, broken: null, clear: false, past: [],
    feel(pin, level, _, at) { if (pin === TALKS) mine.push({ at, level }); },
    move(pins, now) {
      if (!near) pins.drive(HEARS, 1);
      near = pins;
      if (!program || now < late * MS) { mine = []; return; }
      const other = (this.other ??= createChip(program, beyond)), cut = this.broken === 'link';
      /** Passes on what one buoy said in the last millisecond, or what the noise made of it. */
      const carry = (way: 0 | 1, said: typeof mine, to: Pins | null, from: number) => {
        const hit = many[way]! % 3 === 1 && now - began[way]! === 3 * MS, drowned = this.clear ? null : hit ? 1 : noise(way + 2 * weather, now / MS), give = (after: number, level: Held) => { if (level !== given[way]) { given[way] = level; to?.later(Math.max(0, after), HEARS, level); } };
        give(0, cut ? 1 : drowned ?? real[way]!);
        for (const { at, level } of said) {
          if (now - last[way]! > 4 * MS) { began[way] = now; many[way]!++; }
          last[way] = now;
          real[way] = level as Held;
          if (!cut && drowned === null) give(at - from, level as Held);
        }
      };
      carry(0, mine, far, now - MS);
      mine = [];
      const then = other.now;
      other.run(MS * (1 + gains));
      carry(1, theirs, pins, then);
      theirs = [];
      if (other.edges.length > 2000) other.edges.splice(0, 1000);
      const lit = other.level(LAMP), was = this.past.at(-1); // for the strip: square corners, and a dot now and then in between
      if (was && was.value !== lit) this.past.push({ at: now - 1, value: was.value }, { at: now, value: lit });
      else if (!was || now - was.at >= 100 * MS) this.past.push({ at: now, value: lit });
      if (this.past.length > 600) this.past.splice(0, 200);
    },
  };
}
