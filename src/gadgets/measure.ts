// How a book light measures up to the note. The bars, the cards and the printed page all read these numbers.
import { isBlown, settle, TRICKLE, unharmed, withSwitches, type Board, type Placed, type Reading } from '../mat/board';

export const LIGHT = 40, NIGHTS = 30, HOT = 30, NIGHT = 0.75; // mA, nights, mA, and the hours in one night's reading
const GLOWS = 40; // mA. Under this a lamp bulb is too dim to see by, as in the reading lamp's own story

export interface Measured {
  flows: boolean; // whether anything leaves the pack
  light: number; led: number; bulb: number; // mA. light is led, plus a tenth of bulb, which mostly makes heat
  out: number; hours: number; nights: number; // what leaves the pack, and how long that lasts. All 0 while nothing flows
  hottest: number; // the most any one LED gets, in mA
  dead: number; would: number; // how many LEDs have died, and the most a new one in their place would get
  leak: number; switches: number; // mA leaving the pack with every switch off
}

/** Reads a mat that has already settled. */
export function measure(board: Board, reading: Reading | null): Measured {
  const of = (kind: string) => board.placed.filter(p => p.part.kind === kind), total = (all: number[]) => all.reduce((a, b) => a + b, 0);
  const through = (p: Placed, now = reading) => Math.abs(now?.amps(p.part.id) ?? 0) * 1000;
  const [pack] = of('pack'), leds = of('led').map(p => through(p)), dead = of('led').filter(p => isBlown(p.part)), whole = dead.length ? unharmed(board) : null;
  const out = pack ? through(pack) : 0, flows = out >= TRICKLE * 1000, holds = pack?.part.kind === 'pack' ? pack.part.mah ?? 0 : 0;
  const led = total(leds), bulb = total(of('bulb').map(p => through(p)).filter(mA => mA >= GLOWS)), hours = flows ? holds / out : 0;
  return {
    flows, light: led + bulb / 10, led, bulb, out, hours, nights: hours / NIGHT, hottest: Math.max(0, ...leds),
    dead: dead.length, would: Math.max(0, ...dead.map(p => through(p, whole))),
    leak: pack ? through(pack, settle(withSwitches(board, false)).reading) : 0, switches: of('switch').length,
  };
}
export const now = (board: Board): Measured => { const settled = settle(board); return measure(settled.board, settled.reading); };

/** Everything the note asks for: enough light, for long enough, with nothing overworked, and a switch that stops it. */
export const meets = (m: Measured): boolean => m.light >= LIGHT && m.nights >= NIGHTS && !m.dead && m.hottest <= HOT && stops(m);
export const stops = (m: Measured): boolean => m.switches > 0 && m.leak < TRICKLE * 1000;

/** Nights that pass are rounded down, so nobody is promised one that isn't there. */
export const showNights = (nights: number): string => (nights >= NIGHTS ? String(Math.floor(nights)) : shown(nights, NIGHTS));
/** A whole number, or one decimal place where rounding would carry it over the line. */
export function shown(value: number, limit: number, kind: 'least' | 'most' = 'least'): string {
  const whole = Math.round(value), fails = kind === 'least' ? value < limit : value > limit, looksFine = kind === 'least' ? whole >= limit : whole <= limit;
  return fails && looksFine ? ((kind === 'least' ? Math.floor : Math.ceil)(value * 10) / 10).toFixed(1) : String(whole);
}
