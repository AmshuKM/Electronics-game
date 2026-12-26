// What a tap means, given what's in hand. Labels and the 3D mat both go through here.
import { ONE_PACK, tooMany, type Action, type Game } from '../game/game';
import { canPlace, type Part, type PostId } from '../mat/board';

export interface Hands { holding: Part | null; first: PostId | null; selected: string | null }
export interface Tap { hands: Hands; action: Action | null; say: string | null }

export const emptyHands: Hands = { holding: null, first: null, selected: null };
export const pickUp = (_: Hands, part: Part): Hands => ({ ...emptyHands, holding: part });

const only = (hands: Hands, say: string | null = null): Tap => ({ hands, action: null, say });
const act = (action: Action): Tap => ({ hands: emptyHands, action, say: null });

export function tapPost(game: Game, hands: Hands, at: PostId): Tap {
  const { holding, first } = hands;
  if (!holding) return act({ type: 'measure', post: at });
  if (tooMany(game, holding)) return only({ ...hands, first: null }, ONE_PACK);
  if (first === null) return only({ ...hands, first: at });
  switch (canPlace(game.board, holding, first, at)) {
    case 'ok': return act({ type: 'place', part: holding, a: first, b: at });
    case 'same-post': return only({ ...hands, first: null });
    case 'too-far': return only({ ...hands, first: null }, 'That part only reaches the next post along. A wire can go further.');
    case 'no-room': return only({ ...hands, first: null }, "There's no room for all its legs that way. They go in a straight line, and the middle one can't sit on a rail or at the end of a row.");
    case 'taken': {
      const same = game.board.placed.some(p => p.part.kind === holding.kind && [p.a, p.b].includes(first) && [p.a, p.b].includes(at));
      return only({ ...hands, first: null }, same ? "There's already one between those posts. Tap it to swap them." : "There's already a part between those posts. Lift it off first.");
    }
  }
}

export function tapPart(game: Game, hands: Hands, id: string): Tap {
  const kind = game.board.placed.find(p => p.part.id === id)?.part.kind;
  if (hands.holding) {
    if (hands.holding.kind === kind) return act({ type: 'swap', id, part: hands.holding });
    return only(hands, 'Pick two posts for this, or tap a part of the same kind to swap them.');
  }
  if (kind === 'switch') return act({ type: 'press', id });
  return only({ ...emptyHands, selected: hands.selected === id ? null : id });
}

const EMPTIES: Action['type'][] = ['place', 'swap', 'turn', 'undo', 'again'];
/** What's in hand after an action. A lifted part stays there. Asking for help or answering a question shouldn't take a part away. */
export function handsAfter(hands: Hands, action: Action, game: Game): Hands {
  if (action.type === 'lift') {
    const lifted = game.before?.board.placed.find(p => p.part.id === action.id)?.part;
    return lifted ? pickUp(hands, lifted) : emptyHands;
  }
  const turning = ['set', 'measure'].includes(action.type) && game.board.placed.some(p => p.part.id === hands.selected && p.part.kind === 'trimmer'); // its slider stays open, so the leads can go on meanwhile
  const backOnMat = game.board.placed.some(p => p.part.id === hands.holding?.id);
  return EMPTIES.includes(action.type) || backOnMat ? emptyHands : { ...hands, selected: turning ? hands.selected : null };
}
