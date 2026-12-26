// Words about the parts that only go on a mat with rails. Each is only used when it's true of the mat as it is.
import { BLEW, DIED, fusePopped } from '../game/game';
import type { Board } from '../mat/board';
import type { Happening } from '../sim/live';

export const EMPTIED = "The capacitor was still holding a charge, so you emptied it as you lifted it off. It's a safe habit with real ones too.";
const BURST = "The capacitor was in backwards, so it warmed up and burst. A real one can burst as well, so always look for its plus side.";
const OVERVOLTS = "The transistor died, and it's stuck on. For a moment there were more than 45 V across it, which is all it can take. Only a coil can kick that hard here: when its current is cut off, it shoves until something gives.";
const OVERHEATED = "The transistor got too hot and died, and it's stuck on. It had to hold back a push and carry a current at the same time, and that turns into heat.";

/** What has just given out, and why. board is how things are now. */
export function aboutFailure(what: readonly Happening[], board: Board): string {
  const kind = (h: Happening) => board.placed.find(p => p.part.id === h.id)?.part.kind, blew = what.filter(h => h.what === 'blew'), leds = blew.filter(h => kind(h) === 'led').length;
  return [
    what.some(h => h.what === 'burst') && BURST, what.some(h => h.what === 'overvolts') && OVERVOLTS, what.some(h => h.what === 'overheated') && OVERHEATED,
    blew.some(h => kind(h) === 'bulb') && BLEW, leds && DIED(leds), blew.some(h => kind(h) === 'pack') && fusePopped(board),
  ].filter(Boolean).join(' ');
}
