// What the lamp room's machines are up against: programs that arrive by radio, a stranger with a radio of their own, spray on the rocks, and a great lamp that gets hot.
import { imageOf } from '../chip/image';
import { hmac } from '../chip/seal';
import { createEar, type Pins, type World } from '../chip/world';
import { HEARS, speak, TALKS } from './airwaves';

const MS = 1000, STEP = 0.001; // microseconds, and seconds from one push to the next
export const BUTTON = 14, MOTOR = 15, APP = 0x100000;
const SPEED = 9600; // bits a second, by radio

/** The programs that the workshop sends out. The third is whole, and does nothing at all. */
const VERSIONS = [1, 2, 3].map(version => imageOf(version < 3 ? { version, pin: MOTOR, percent: version === 1 ? 35 : 75, button: BUTTON } : { version, pin: MOTOR, percent: 0 }));
/** A lens on a motor, and a workshop that sends its chip a new program, page by page, whenever it asks. `garbled` damages one byte on the way. */
export function workshop(garbled = false): World & { place: number; speed: number; onAir: boolean } {
  let asked: number[] = [], until = 0, near = false;
  const ear = createEar(SPEED, byte => asked.push(byte));
  return {
    saved: [{ at: APP, bytes: VERSIONS[0]! }], place: 0, speed: 0, onAir: false, broken: null,
    feel(pin, level, _, at) { if (pin === TALKS) ear.hear(at, level); },
    move(pins, now) {
      if (!near) pins.drive(HEARS, 1);
      near = true;
      ear.listen(now);
      for (const n of asked) {
        const page = VERSIONS[this.broken === 'bad' ? 2 : 1]!.slice(n * 256, n * 256 + 256);
        if (garbled && n === 2) page[40]! ^= 0x10;
        if (page.length) speak(pins, page, SPEED, 2 * MS);
        until = now + page.length * 10 * (1e6 / SPEED);
      }
      asked = [];
      this.onAir = now < until;
      this.speed += ((pins.level(MOTOR) - this.speed) * STEP) / 0.3;
      this.place = (this.place + this.speed * STEP * 0.5) % 1;
    },
  };
}

export const LIGHT = 15, KEY = [0x4b, 0x17, 0xe2, 0x90, 0x3c, 0xa8, 0x55, 0xd6, 0x1f, 0x73, 0xc4, 0x08, 0x9e, 0x62, 0xb1, 0x2d];
const ON = 0x31, OFF = 0x30; // the letters 1 and 0
/** Whoever is talking to the switch, and what they send: the keeper, a stranger who makes something up, one who has recorded the keeper, and a message from the keeper that never gets there. */
export type Caller = 'keeper' | 'forger' | 'recorder' | 'lost';
/** A light that's worked by radio. The keeper's messages are numbered and sealed. With `busy`, a stranger tries their luck every few seconds. */
export function doorstep(busy = true): World & { from: string; onAir: boolean; trouble: number; send(who: Caller, order?: number): void } {
  let count = 253, on = false, was = false, until = 0, tries = 0, next = Infinity, near = false, lie: { order: number; before: number; at: number } | null = null; // lie: what the stranger has just asked for
  const waiting: { who: Caller; bytes: number[] }[] = [], recorded = new Map<number, number[]>(); // recorded: the first message of each kind, that anybody could have heard
  const message = (n: number, order: number) => [0x7e, n >> 8, n & 0xff, order];
  return {
    from: '', onAir: false, trouble: 0, broken: null,
    send(who, order = ON) {
      let bytes = recorded.get(order);
      if (who === 'forger') { // the number is far ahead, and the first byte of the seal happens to be right
        const words = message(0x6100 + ++tries, order);
        bytes = [...words, hmac(KEY, words)[0]!, 0x11, 0x22, 0x33];
      } else if (who !== 'recorder') {
        on = !on;
        const words = message(++count, on ? ON : OFF);
        bytes = [...words, ...hmac(KEY, words).slice(0, 4)];
        if (who === 'keeper' && !recorded.has(words[3]!)) recorded.set(words[3]!, bytes);
      }
      if (bytes && who !== 'lost') waiting.push({ who, bytes });
    },
    tick(held) {
      if (held && !was) { this.send('keeper'); if (next === Infinity) next = 0; }
      was = held;
    },
    move(pins: Pins, now) {
      if (!near) pins.drive(HEARS, 1);
      near = true;
      this.onAir = now < until + 900 * MS; // the words are over in a moment, and the label should last long enough to read
      if (lie && now > lie.at + 30 * MS) { if (pins.level(LIGHT) !== lie.before) this.trouble = 1; lie = null; }
      if (!next) next = now + 2600 * MS; // the first time the keeper calls is when the stranger pricks up their ears
      if (busy && now >= next && !waiting.length) { // whatever the light is doing, the stranger wants the other thing
        const before = pins.level(LIGHT), order = before ? OFF : ON, copies = tries % 2 > 0 && recorded.has(order);
        this.send(copies ? 'recorder' : 'forger', order);
        if (copies) tries++;
        lie = { order, before, at: now + 10 * MS };
        next = now + 3000 * MS;
      }
      if (now < until + 4 * MS || !waiting.length) return;
      const { who, bytes } = waiting.shift()!;
      this.from = who === 'keeper' ? 'the keeper' : 'a stranger';
      speak(pins, bytes, SPEED);
      until = now + bytes.length * 10 * (1e6 / SPEED);
    },
  };
}

export const EYE = 26, CLEAR = 3000;
const SPRAY = [[900, 150], [2500, 340], [4700, 120], [6300, 350], [7500, 200], [17_600, 300]] as const, FOG = [10_000, 16_500] as const, ROUND = 20_000; // milliseconds into each round of the night, and how long each splash lasts
/** What the eye sees, out of 4095. On the desk it's always clear, unless somebody breathes on it. Out on the rocks there's spray, and now and then real fog. */
export function lookout(late = 0): World & { past: { at: number; value: number }[]; trouble: number; foggy: number | null } {
  let sight = CLEAR, breath = 0, at = 0, arrived: number | null = null, splashed = -Infinity; // arrived: when it was taken out there, which is when the night begins
  return {
    past: [], trouble: 0, broken: null, foggy: null,
    millivolts(pin) { return pin === EYE ? (sight * 3300) / 4096 : 0; },
    tick(held, micros) { breath += ((held ? 1 : 0) - breath) * (1 - Math.exp(-micros / 1e6 / 0.25)); },
    move(pins, now) {
      at = now / MS;
      const rocks = this.broken === 'rocks';
      if (rocks) arrived ??= at; else arrived = null;
      const ms = (at - (arrived ?? at) + late) % ROUND, splash = rocks && SPRAY.some(([from, lasts]) => ms >= from && ms < from + lasts), fog = rocks && ms >= FOG[0] && ms < FOG[1];
      if (fog) this.foggy ??= at; else this.foggy = null;
      const goal = splash ? 45 : fog ? 560 : CLEAR - breath * 2500;
      sight += (goal - sight) * (splash || sight < 300 ? 0.2 : fog || rocks ? 0.02 : 1); // spray comes and goes at once, and fog rolls in
      sight = Math.max(20, Math.min(4095, sight + Math.sin(at * 0.71) * 1.5 + Math.sin(at * 0.13) * 0.8));
      if (splash) splashed = at;
      if (at - splashed < 600 && !fog && breath < 0.2 && pins.level(15) > 0) this.trouble = 1; // it blew at spray
      if (at % 40 >= 1) return;
      this.past.push({ at: now, value: sight });
      if (this.past.length > 400) this.past.splice(0, 100);
    },
  };
}

export const TURNS = 14, SUN = 26, WARM = 27, DAY = 20; // the lens's motor, the two sensors, and seconds in a day here
const ROOM = 20, BURNS = 45, BAKES = 115; // degrees: the lamp room, what the lamp adds to that, and what it adds with the vent blocked
/** The lamp room: the daylight outside, how hot the lamp has got, and the lens going round. It begins just before sunset. */
export function lampRoom(starts = 0.44): World & { dark: number; degrees: number; place: number; speed: number; evening: boolean } {
  return {
    dark: 0, degrees: ROOM, place: 0, speed: 0, broken: null, evening: false,
    millivolts(pin) { return pin === SUN ? 2600 - 2300 * this.dark : pin === WARM ? 500 + this.degrees * 10 : 0; },
    move(pins, now) {
      const at = (now / 1e6 / DAY + starts) % 1; // 0 is sunrise, and a half is sunset
      this.dark = this.evening ? 1 : Math.min(1, Math.max(0, 0.5 - 6 * Math.sin(at * Math.PI * 2)));
      this.degrees += (ROOM + pins.level(LIGHT) * (this.broken === 'vent' ? BAKES : BURNS) - this.degrees) * (STEP / 1.5);
      this.speed += (pins.level(TURNS) - this.speed) * (STEP / 0.4);
      this.place = (this.place + (this.speed / 0.3) * (STEP / 8)) % 1; // at the speed it should go, once round takes eight seconds
    },
  };
}
