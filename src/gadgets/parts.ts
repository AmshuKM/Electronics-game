// Words about the parts that only go on a mat with rails. Each is only used when it's true of the mat as it is.
import { BLEW, DIED, fusePopped, showOhms, showVolts, type Action, type Game } from '../game/game';
import { joined, legsOf, MINUS, mostOf, PLUS, type Board, type Part, type Placed, type PostId } from '../mat/board';
import { ohmsOf } from '../mat/rails';
import { broke } from '../bench/trial';
import type { Happening } from '../sim/live';
import { aboutTest, deadMat, lower } from './shared';

export const EMPTIED = "The capacitor was still holding a charge, so you emptied it as you lifted it off. It's a safe habit with real ones too.";
const BURST = "The capacitor was in backwards, so it warmed up and burst. A real one can burst as well, so always look for its plus side.";
const OVERVOLTS = "The transistor died, and it's stuck on. For a moment there were more than 45 V across it, which is all it can take. Only a coil can kick that hard here: when its current is cut off, it shoves until something gives. A real one dies like that as well.";
const OVERHEATED = "The transistor got too hot and died, and it's stuck on. It had to hold back a push and carry a current at the same time, and that turns into heat. A real one can die like that as well.";

/** What has just given out, and why. board is how things are now. */
export function aboutFailure(what: readonly Happening[], board: Board): string {
  const kind = (h: Happening) => board.placed.find(p => p.part.id === h.id)?.part.kind, blew = what.filter(h => h.what === 'blew'), leds = blew.filter(h => kind(h) === 'led').length;
  return [
    what.some(h => h.what === 'burst') && BURST, what.some(h => h.what === 'overvolts') && OVERVOLTS, what.some(h => h.what === 'overheated') && OVERHEATED,
    blew.some(h => kind(h) === 'bulb') && BLEW, leds && DIED(leds), blew.some(h => kind(h) === 'pack') && fusePopped(board),
  ].filter(Boolean).join(' ');
}

/** What broke in an imagined copy, as in "the fuse has popped" or "the bulb has blown". whole: how the mat was laid out before. */
export function gaveOut(whole: Placed[], news: readonly Happening[]): string | null {
  const gone = whole.filter(p => news.some(h => broke(h) && h.id === p.part.id)).map(p => p.part), [first] = gone;
  if (!first) return null;
  if (gone.some(p => p.kind === 'pack')) return 'the fuse has popped';
  return gone.length > 1 ? `${gone.length} parts have given out` : `${/^LED \d/.test(first.name) ? first.name : `the ${lower(first.name)}`} has ${first.kind === 'bulb' ? 'blown' : first.kind === 'capacitor' ? 'burst' : 'died'}`;
}

// ---- chips
const chipOn = (board: Board): Placed | undefined => board.placed.find(p => p.part.kind === 'chip');
/** Which posts are the same place, going only by wires that nothing can open. */
export const wired = (board: Board) => joined(board, part => part.kind === 'wire' && !part.fault);
/** The volts a timer's leg 6 waits for, if nothing but the battery decides them: its power comes straight from the rails, and leg 5 is left alone. */
function level({ board, reading }: Game, chip: Placed): number | null {
  const legs = legsOf(chip), at = wired(board), same = (a: PostId, b: PostId) => at(a) === at(b), pack = board.placed.find(p => p.part.kind === 'pack');
  const alone = !board.placed.some(p => p !== chip && legsOf(p).includes(legs[4]!));
  if (!reading || !alone || !same(legs[7]!, PLUS) || !same(legs[0]!, MINUS) || same(PLUS, MINUS) || board.fuse === 'popped' || (pack?.part.kind === 'pack' && pack.part.off)) return null;
  return reading.volts(legs[4]!, legs[0]!) || null;
}
const FEET = {
  comparator: ['the first output. It can only pull down, so something else has to pull it up', 'the first minus input', 'the first plus input. Leg 1 pulls down while this is lower than leg 2', "the chip's minus side", 'the second plus input. Leg 7 pulls down while this is lower than leg 6', 'the second minus input', 'the second output. It can only pull down', "the chip's plus side"],
  'op-amp': ['the first output', 'the first minus input', 'the first plus input', "the chip's minus side", 'the second plus input', 'the second minus input', 'the second output', "the chip's plus side"],
};
/** What the chip's leg on this post does, or null if there isn't one. */
export function aboutLeg(g: Game, post: PostId): string | null {
  const chip = chipOn(g.board), leg = chip ? legsOf(chip).indexOf(post) + 1 : 0;
  if (!chip || chip.part.kind !== 'chip' || !leg) return null;
  if (chip.part.type !== 'timer') return `Leg ${leg}: ${FEET[chip.part.type][leg - 1]}.`;
  const pack = g.board.placed.find(p => p.part.kind === 'pack')?.part, top = pack?.kind === 'pack' && level(g, chip) ? (pack.volts * 2) / 3 : null; // the battery's own, not this instant's, since the words stay on show
  return `Leg ${leg}: ${[
    "the chip's minus side", top ? `switches leg 3 on when it drops below ${showVolts(top / 2)} V` : 'switches leg 3 on when it drops below half of what leg 5 reads', 'the output, which is either on or off', 'holds leg 3 off whenever this is below 1 V',
    'sets the level that leg 6 waits for. Most circuits leave it alone', `waits for ${top ? `${showVolts(top)} V` : 'the level on leg 5'}, then switches leg 3 off if leg 2 isn't low`, 'joined to the minus side while leg 3 is off, and to nothing while it\'s on', "the chip's plus side",
  ][leg - 1]}.`;
}
/** The levels that the leg on the paper is waiting for. */
export function waitingFor(g: Game): { volts: number; says: string }[] {
  const { red, black } = g.leads, chip = chipOn(g.board), top = chip?.part.kind === 'chip' && chip.part.type === 'timer' ? level(g, chip) : null;
  if (!red || !black || !chip || !top) return [];
  const legs = legsOf(chip), at = wired(g.board), on = (leg: number) => at(legs[leg - 1]!) === at(red);
  return at(black) !== at(legs[0]!) ? [] : [...(on(6) ? [{ volts: top, says: 'leg 6 waits for this' }] : []), ...(on(2) ? [{ volts: top / 2, says: 'leg 2 waits for this' }] : [])];
}

/** What to say of a tap or a test. known: what's certain about a reading of these two posts, if anything is. */
export function remarks(g: Game, action: Action, known: (g: Game) => string | null = () => null): string | null {
  if (action.type === 'test') return liftedSays(action.part);
  const { red, black } = g.leads, pack = g.board.placed.find(p => p.part.kind === 'pack')?.part, off = pack?.kind === 'pack' && pack.off;
  if (action.type === 'sense') return red && black ? known(g) : null;
  if (action.type !== 'measure') return null;
  return [aboutLeg(g, action.post), red && !black ? 'Red lead on. Now tap where the black lead goes.' : '', red && black ? deadMat(g) ?? (off ? 'Nothing anywhere: the battery box is switched off.' : known(g)) : ''].filter(Boolean).join(' ') || null;
}

// ---- parts off the mat
/** "0.22 µF" */
export const showFarads = (farads: number): string => `${Number((farads * 1e6).toPrecision(3)).toLocaleString('en')} \u00b5F`;
/** What the meter says of a part in hand. */
export function liftedText(part: Part): string {
  if (part.fault === 'open') return 'no path';
  switch (part.kind) {
    case 'capacitor': return part.fault ? '0 ohms' : `${showFarads(part.holds ?? part.farads)}${part.leak ? ', leaks' : ''}`;
    case 'transistor': return part.fault ? 'stuck on' : 'switches';
    case 'diode': case 'led': return 'one way';
    case 'chip': return '--';
    case 'button': return 'no path';
    case 'switch': return part.on ? '0 ohms' : 'no path';
    case 'door': return part.open ? 'no path' : '0 ohms';
    case 'sensor': return `${showOhms(Math.round(ohmsOf(part)))} ohms`;
    case 'gauge': return '1 million ohms';
    default: return `${showOhms('ohms' in part && !part.fault ? part.ohms : 0)} ohms`;
  }
}
/** And what that means. */
export function liftedSays(part: Part): string {
  const text = liftedText(part);
  switch (part.kind) {
    case 'capacitor':
      if (part.fault) return part.fault === 'bridged' ? '0 ohms. Current goes straight through, so it can\'t hold anything. It has shorted inside.' : 'No path. It has burst, so it can\'t hold anything now.';
      if (part.holds !== undefined && part.holds !== part.farads) return `${text}, but it says ${showFarads(part.farads)}. It has dried out inside, so it can't hold what it used to.`;
      return part.leak ? `${showFarads(part.farads)}, as it says, but it leaks. It loses charge all the time it's holding any.` : `${text}, just as it says.`;
    case 'transistor': return part.fault === 'bridged' ? 'Stuck on. Current goes straight through, whatever its middle leg is told.' : part.fault ? "No path. It's broken inside." : 'It passes current when its middle leg is pushed, and not when it isn\'t. That\'s just what a transistor should do.';
    case 'diode': return part.fault ? "No path, either way round. It's broken inside." : 'It lets current through one way only, which is just what a diode should do.';
    case 'chip': return "A meter can't test a chip off the mat. Put it in, and see what its legs do.";
    case 'button': return part.fault ? "No path, even when it's pressed. It's broken inside." : "No path, because nobody's pressing it. That's how a button should be.";
    case 'door': return part.fault ? "No path, even with its door shut. It's broken inside." : part.open ? 'No path, because its door is open.' : '0 ohms, because its door is shut.';
    case 'sensor': return part.fault ? "No path. It's broken inside." : `${text}, with ${{ light: 'the light', warmth: 'the warmth', weight: 'the weight' }[part.of]} it has now.`;
    case 'trimmer': return part.fault ? aboutTest(part, text) : `${text}, the way it's turned now. It goes from 0 to ${showOhms(mostOf(part))}, so this one's fine.`;
    case 'sounder': return part.fault ? "No path. It's broken inside." : `${text}. Current can get through, so this one's fine.`;
    default: return aboutTest(part, text);
  }
}
