// The weather outside: what the sensors in the weather room have to measure, and what holding one of them does to it.
import type { World } from '../chip/world';

/** Moves something towards where it's going, a little at a time. */
export const drift = (now: number, to: number, micros: number, seconds: number) => to + (now - to) * Math.exp(-micros / 1e6 / seconds);

const ROOM = 18.4, HAND = 30.5; // degrees
/** A TMP36 on pin 26: half a volt at freezing, and a hundredth of a volt more for each degree. */
export function air(): World & { degrees: number } {
  return {
    degrees: ROOM,
    millivolts(pin) { return pin === 26 ? 500 + this.degrees * 10 : 0; },
    tick(held, micros) { this.degrees = drift(this.degrees, held ? HAND : ROOM, micros, held ? 2 : 4); },
  };
}

export const WIND_ADDRESS = 0x48;
/** A wind sensor on the bus. Its registers hold who it is, then the wind in tenths of a knot, the big half first. */
export function breeze(calm = 12.5, blown = 38): World & { knots: number } {
  return {
    knots: calm,
    get sensor() {
      const tenths = Math.round(this.knots * 10);
      return { sda: 4, scl: 5, address: WIND_ADDRESS, register: (n: number) => [0x57, tenths >> 8, tenths & 0xff][n] ?? 0xff };
    },
    tick(held, micros) { this.knots = drift(this.knots, held ? blown : calm, micros, held ? 0.35 : 0.6); },
  };
}
