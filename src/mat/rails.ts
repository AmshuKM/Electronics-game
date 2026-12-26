// A mat with rails, as parts for the simulator that runs through time. What each kind of part was given is all here.
import type { LivePart } from '../sim/live';
import { BLOWS_AT, FUSE_AMPS, GAUGE_OHMS, LED_LIMIT, legsOf, type Board, type Part, type Placed } from './board';
import { WIRE_OHMS } from '../sim/solve';

const MOTORS = {
  small: { henries: 0.01, push: 0.02, inertia: 4e-6, drag: [2e-4, 1e-6, 5.5e-8] },
  big: { henries: 0.006, push: 0.018, inertia: 5e-6, drag: [4e-4, 2e-6, 1.6e-7] },
} satisfies Record<string, { henries: number; push: number; inertia: number; drag: [number, number, number] }>;
const POLARISED = 1e-6; // farads. A capacitor over this mustn't go in backwards
export const hasPlus = (part: Part): boolean => part.kind === 'capacitor' && part.farads > POLARISED;

/** A sensor's resistance for what it's sensing: lux, degrees, or kilograms on the beam. */
export function ohmsOf({ of, level }: Pick<Part & { kind: 'sensor' }, 'of' | 'level'>): number {
  if (of === 'light') return Math.min(1e6, 10_000 * (10 / level) ** 0.7);
  return of === 'warmth' ? 10_000 * Math.exp(3950 * (1 / (level + 273.15) - 1 / 298.15)) : 350 * (1 + (0.004 * level) / 5);
}

const known = new WeakMap<Placed, LivePart>(); // boards share the parts that didn't change, so most are only worked out once
export function circuitOf(board: Board): LivePart[] {
  return board.placed.map((placed): LivePart => {
    let made = placed.part.kind === 'pack' ? undefined : known.get(placed);
    if (!made) known.set(placed, (made = liveOf(placed, board.fuse === 'ok')));
    return made;
  });
}
function liveOf(placed: Placed, fused: boolean): LivePart {
  const { part } = placed, at = { id: part.id, legs: legsOf(placed) }, joined = (is: boolean): LivePart => (is ? { ...at, kind: 'resistance', ohms: WIRE_OHMS } : { ...at, kind: 'open' });
  if (part.kind === 'transistor' && part.fault !== 'open') return { ...at, kind: 'transistor', ...(part.fault && { stuck: true }) };
  if (part.fault) return joined(part.fault === 'bridged');
  switch (part.kind) {
    case 'pack': return fused && !part.off ? { ...at, kind: 'pack', volts: part.volts, most: FUSE_AMPS } : joined(false);
    case 'wire': return joined(true);
    case 'switch': return part.on && part.corroded ? { ...at, kind: 'resistance', ohms: part.corroded } : joined(part.on);
    case 'button': return joined(part.down);
    case 'door': return joined(!part.open);
    case 'bulb': return { ...at, kind: 'resistance', ohms: part.ohms, most: (BLOWS_AT * part.volts) / part.ohms };
    case 'resistor': case 'sounder': return { ...at, kind: 'resistance', ohms: part.ohms };
    case 'trimmer': return { ...at, kind: 'resistance', ohms: Math.max(WIRE_OHMS, part.ohms) };
    case 'sensor': return { ...at, kind: 'resistance', ohms: ohmsOf(part) };
    case 'gauge': return { ...at, kind: 'resistance', ohms: GAUGE_OHMS };
    case 'led': return { ...at, kind: 'led', most: LED_LIMIT };
    case 'diode': return { ...at, kind: 'diode' };
    case 'capacitor': return { ...at, kind: 'capacitor', farads: part.holds ?? part.farads, ...(part.leak && { leak: part.leak }), ...(hasPlus(part) && { plus: true }) };
    case 'motor': return { ...at, kind: 'motor', ohms: part.ohms, ...MOTORS[part.size ?? 'small'] };
    case 'chip': return { ...at, kind: part.type };
    default: return joined(false);
  }
}
