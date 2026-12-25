// What the engine room's chips push against: a boat on a rope, a lens in the wind, a tank of oil, and a hook with crates to lift.
import type { World } from '../chip/world';
import { drift } from './weather';

export const TOP = 9, MOTOR = 15; // the switch at the end of a rope's travel, and whatever does the moving
const STEP = 0.001; // seconds between one push and the next
const ON = 0.05; // less than this and a motor doesn't stir

const REST = 2, DOWN = 1, JAM = 0.6; // seconds a boat stays at the top before the crew floats it off, and takes to go down. How far up it is when it jams
/** A boat on a rope, hauled up to a switch that joins its pin to ground. Pull against the end for too long, if there's a limit, and the rope snaps. */
export function haul(takes: number, limit = Infinity): World & { place: number; trouble: number; snapped: boolean } {
  let strain = 0, rested = 0, going = false; // going: back down to the sea
  return {
    place: 0, trouble: 0, snapped: false, broken: null,
    move(pins) {
      const pull = pins.level(MOTOR), stuck = this.place >= 1 || (this.broken === 'rope' && this.place >= JAM);
      if (pull > ON && !this.snapped) {
        rested = 0;
        going = false;
        if (!stuck) this.place = Math.min(1, this.place + (pull * STEP) / takes);
        strain = stuck ? strain + pull * STEP : 0;
        if (strain >= limit) this.snapped = going = true;
      } else {
        strain = 0;
        if (this.place >= 1 && (rested += STEP) >= REST) going = true;
        if (going) this.place = Math.max(0, this.place - STEP / DOWN);
      }
      this.trouble = Math.min(1, strain / Math.min(limit, 1.5));
      pins.drive(TOP, this.place >= 1 && this.broken !== 'switch' ? 0 : null);
    },
  };
}

export const TICKS = 13, WANTED = 200; // ticks a second
const FASTEST = 400, DRAG = 80, HEAVY = 0.4; // ticks a second: flat out, and what a gale takes off. Seconds that the lens takes to change its speed
const KEPT = 8e6; // microseconds of its past that a graph can go back over
/** A lens on a turntable. A slotted wheel under it opens and shuts a switch, 400 times for each turn. The wind leans on it. */
export function turntable(): World & { speed: number; wind: number; past: { at: number; value: number }[] } {
  let ticks = 0;
  return {
    speed: 0, wind: 0, place: 0, past: [],
    tick(held, micros) { this.wind = drift(this.wind, +held, micros, 0.3); },
    move(pins, now) {
      const goal = Math.max(0, pins.level(MOTOR) * FASTEST - this.wind * DRAG);
      this.speed += ((goal - this.speed) * STEP) / HEAVY;
      ticks += this.speed * STEP;
      this.place = (ticks / 400) % 1;
      pins.drive(TICKS, ticks % 1 < 0.5 ? null : 0);
      remember(this.past, now, this.speed / WANTED);
    },
  };
}
function remember(past: { at: number; value: number }[], now: number, value: number) {
  if (now % 40_000 >= 1000) return;
  past.push({ at: now, value });
  if (past.length > 400) past.splice(0, past.findIndex(p => p.at >= now - KEPT));
}

export const ASK = 12, ECHO = 13;
const FILLS = 0.15, DRAINS = 0.05; // of a tank, in a second
const DEEP = 50, GAP = 5; // centimetres: the tank, and from the gauge down to its brim
const WAITS = 450, PER_CM = 58; // microseconds: before an echo comes back, and how long it lasts for each centimetre
const QUIET = 0.7; // how full the tank is when the gauge misses its cue
/** A tank with a pump, and a gauge over it that pings the oil and times the echo. `misses` is which fills of the tank it goes quiet in, for just one ping. */
export function tank(misses: (fill: number) => boolean = () => false, full = 0.6): World & { place: number; trouble: number; lost: boolean; foam: boolean; past: { at: number; value: number }[] } {
  let fills = 0, was = full, owed = false;
  return {
    place: full, trouble: 0, lost: false, foam: false, past: [],
    tick(held) { this.foam = held; },
    move(pins, now) {
      const pumping = pins.level(MOTOR) > ON;
      this.place = Math.max(0, this.place + STEP * ((pumping ? FILLS : 0) - (this.place > 0 ? DRAINS : 0)));
      if (this.place > 1) { this.trouble = Math.min(1, this.trouble + (this.place - 1) * 8); this.place = 1; } // the rest is on the floor
      if (pumping && was < QUIET && this.place >= QUIET && misses(++fills)) owed = true;
      was = this.place;
      remember(this.past, now, this.place);
    },
    feel(pin, level, later) {
      if (pin !== ASK || level) return;
      this.lost = owed || this.foam;
      owed = false;
      if (this.lost) return;
      later(WAITS, ECHO, 1);
      later(WAITS + (GAP + DEEP * (1 - this.place)) * PER_CM, ECHO, 0);
    },
  };
}

const UP = 0.24, LOWER = 0.3; // seconds the hook takes, flat out, and to come back down
/** A crane's hook. A crate comes off whenever it gets to the top. */
export function hook(): World & { place: number; done: number } {
  let loaded = true;
  return {
    place: 0, done: 0,
    move(pins) {
      const pull = pins.level(MOTOR);
      this.place = Math.min(1, Math.max(0, this.place + (pull > ON ? (pull * STEP) / UP : -STEP / LOWER)));
      if (this.place >= 1 && loaded) { this.done++; loaded = false; }
      if (this.place <= 0) loaded = true;
    },
  };
}
