// What the watch room keeps an eye on: ships going by on two sides, and a battery running down, by day and by night.
import type { Pins, World } from '../chip/world';

const MS = 1000;
export const NORTH = 9, SOUTH = 10, LAMP = 15, LIGHT = 26;
const PASSES = 20, APART = 100, BUSY = 8; // milliseconds that a ship takes to go by, and from one to the next. How many there are in each second, before a short rest
/** Two channels with a sensor each. Ships go by in a hurry, and often on both sides at the same moment. After `until` seconds there are no more. */
export function channels(until = Infinity): World & { passed: number[] } {
  return {
    passed: [0, 0],
    move(pins, now) {
      const ms = Math.round(now / MS), second = Math.floor(ms / 1000), at = (ms % 1000) - 50, nth = Math.floor(at / APART);
      const goes = (late: number) => at >= 0 && nth < BUSY && second < until && at % APART >= late && at % APART < late + PASSES;
      // on the south side, one in four comes a little later
      for (const [i, pin, late] of [[0, NORTH, 0], [1, SOUTH, (second + nth) % 4 === 3 ? 37 : 0]] as const) {
        const here = goes(late);
        if (here && at % APART === late) this.passed[i]!++;
        pins.drive(pin, here ? 0 : null);
      }
    },
  };
}

export const FULL = 40; // milliamps at the top of the meter
const GLOWS = 15; // milliamps that a lamp takes
/** A battery with a meter on it. `holds` is in milliamp hours, and `sends` is what a radio takes while there's anything on its pin. */
export function battery(holds: number, sends?: { pin: number; mA: number }): World & { mA: number; days: number; spent: number; past: { at: number; value: number }[] } {
  let was = 0, sum = 0, many = 0, sending = 0;
  return {
    mA: 0, days: 0, spent: 0, past: [],
    feel(pin, _, __, at) { if (sends?.pin === pin) sending = at + 2 * MS; }, // it stays on air for a moment after each change
    move(pins: Pins, now) {
      const used = pins.used(), mA = (used - was) / MS + pins.level(LAMP) * GLOWS + (now < sending ? sends!.mA : 0);
      was = used;
      this.spent += mA * MS;
      sum += mA;
      if (++many < 20) return;
      this.mA = sum / many;
      sum = many = 0;
      this.days = holds / (this.spent / now) / 24;
      this.past.push({ at: now, value: this.mA });
      if (this.past.length > 1200) this.past.splice(0, 400);
    },
  };
}

export const DAY = 20; // seconds in a day here, half of it night
/** The daylight, on a sensor that gives more volts the lighter it is. It begins in the afternoon. */
export function seasons(holds: number, sends: { pin: number; mA: number }) {
  const power = battery(holds, sends), move = power.move!;
  return Object.assign(power, {
    dark: 0,
    millivolts(pin: number) { return pin === LIGHT ? 2600 - 2300 * this.dark : 0; },
    move(this: ReturnType<typeof battery> & { dark: number }, pins: Pins, now: number) {
      const at = (now / 1e6 / DAY + 0.35) % 1; // 0 is sunrise, and a half is sunset
      this.dark = Math.min(1, Math.max(0, 0.5 - 6 * Math.sin(at * Math.PI * 2)));
      move.call(this, pins, now);
    },
  });
}
/** Whether it's properly dark, or properly light. In between, nobody can complain either way. */
export const isNight = (w: World) => (w.dark ?? 0) > 0.95, isDay = (w: World) => (w.dark ?? 0) < 0.05;
