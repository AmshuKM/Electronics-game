// What a tap means, given what's in hand. Labels and the 3D mat both go through here.
import { ONE_PACK, tooMany, type Action, type Game } from '../game/game';
import { canPlace, chipAt, type Part, type PostId } from '../mat/board';

export interface Hands { holding: Part | null; first: PostId | null; selected: string | null; lead?: true } // lead: the blue one is in hand
export interface Tap { hands: Hands; action: Action | null; say: string | null }

export const emptyHands: Hands = { holding: null, first: null, selected: null };
export const pickUp = (_: Hands, part: Part): Hands => ({ ...emptyHands, holding: part });

const only = (hands: Hands, say: string | null = null): Tap => ({ hands, action: null, say });
const act = (action: Action): Tap => ({ hands: emptyHands, action, say: null });

export function tapPost(game: Game, hands: Hands, at: PostId): Tap {
  const { holding, first } = hands;
  if (hands.lead) return act({ type: 'blue', post: at });
  if (!holding) return act({ type: 'measure', post: at });
  if (tooMany(game, holding)) return only({ ...hands, first: null }, ONE_PACK);
  if (holding.kind === 'chip') { // one tap does it, since it only goes in one way round
    const a = chipAt(at), b = a && a.replace(/^r\d/, r => `r${Number(r[1]) - 1}`);
    if (!a || !b) return only(hands, 'It lies across the two middle rows. Tap one of the two lit posts, and leg 1 goes there.');
    return canPlace(game.board, holding, a, b) === 'ok' ? act({ type: 'place', part: holding, a, b }) : only(hands, "There's already something in its way. Lift that off first.");
  }
  if (first === null) return only({ ...hands, first: at });
  switch (canPlace(game.board, holding, first, at)) {
    case 'ok': return act({ type: 'place', part: holding, a: first, b: at });
    case 'same-post': return only({ ...hands, first: null });
    case 'too-far': return only({ ...hands, first: null }, 'That part only reaches the next post along. A wire can go further.');
    case 'no-room': return only({ ...hands, first: null }, "There's no room for all its legs that way. They go in a straight line, and the middle one can't sit on a rail or at the end of a row.");
    case 'taken': {
      const same = game.board.placed.some(p => p.part.kind === holding.kind && [p.a, p.b].includes(first) && [p.a, p.b].includes(at));
      if (holding.kind === 'transistor' && !same) return only({ ...hands, first: null }, 'One of its legs would land where another part is. Lift that off first, or put it somewhere else.');
      return only({ ...hands, first: null }, same ? "There's already one between those posts. Tap it to swap them." : "There's already a part between those posts. Lift it off first.");
    }
  }
}

/** Whether what's in hand can take the place of a part of this kind. On a mat with rails every wire is a good one, so swapping them would only get in the way of the posts. */
export const swaps = (game: Game, holding: Part, kind: Part['kind'] | undefined): boolean => holding.kind === kind && !(kind === 'wire' && !!game.gadget.rails);
export function tapPart(game: Game, hands: Hands, id: string): Tap {
  const kind = game.board.placed.find(p => p.part.id === id)?.part.kind;
  if (hands.lead) return only(hands, 'Tap a post for the blue lead.');
  if (hands.holding) {
    if (swaps(game, hands.holding, kind)) return act({ type: 'swap', id, part: hands.holding });
    return only(hands, kind === 'wire' && hands.holding.kind === 'wire' ? 'Pick two posts for this wire.' : 'Pick two posts for this, or tap a part of the same kind to swap them.');
  }
  if (kind === 'switch' || kind === 'door' || (kind === 'pack' && game.gadget.rails)) return act({ type: 'press', id });
  return only({ ...emptyHands, selected: hands.selected === id ? null : id });
}

const EMPTIES: Action['type'][] = ['place', 'swap', 'turn', 'undo', 'again', 'blue'];
/** What's in hand after an action. A lifted part stays there. Asking for help or answering a question shouldn't take a part away. */
export function handsAfter(hands: Hands, action: Action, game: Game): Hands {
  if (action.type === 'lift') {
    const lifted = game.before?.board.placed.find(p => p.part.id === action.id)?.part;
    return lifted ? pickUp(hands, lifted) : emptyHands;
  }
  const turning = ['set', 'sense', 'measure', 'hold'].includes(action.type) && game.board.placed.some(p => p.part.id === hands.selected && (p.part.kind === 'trimmer' || p.part.kind === 'sensor')); // its slider stays open, so the leads can go on meanwhile
  const backOnMat = game.board.placed.some(p => p.part.id === hands.holding?.id);
  return EMPTIES.includes(action.type) || backOnMat ? emptyHands : { ...hands, selected: turning ? hands.selected : null };
}
