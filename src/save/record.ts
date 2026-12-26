// The saved record: what it holds, how stored text is checked, and how two copies are combined. Nothing here touches the browser.
import type { Game } from '../game/game';
import { canPlace, COLS, place, post, ROWS, TRIMMER_MOST, type Board, type Part, type Placed, type PostId } from '../mat/board';

export interface SavedGadget {
  changed: number; // when it last changed, so the newer of two copies wins
  fixed: boolean; // mended at least once, which nothing undoes
  on: boolean; // switched on in the room
  placed: Placed[]; fuse: 'ok' | 'popped'; aside: Part[]; did: string[]; step: string;
}
/** Version 2 added resistors and LEDs, version 3 the train's parts, and version 4 how much a pack holds. The number goes up so that an older game, which would throw those away, leaves the record alone. */
export interface Save { version: 4; run: number; sound: boolean; gadgets: Record<string, SavedGadget> } // run: when "Start over" was last pressed

export const emptySave: Save = { version: 4, run: 0, sound: true, gadgets: {} };

/** Reads stored text, which could hold anything. Never throws: a gadget with anything wrong is left out, and the rest are kept. */
export function parse(text: string | null): Save | 'newer' {
  let raw: unknown;
  try { raw = JSON.parse(text ?? ''); } catch { return emptySave; }
  if (!isRecord(raw)) return emptySave;
  if (typeof raw.version === 'number' && raw.version > 4) return 'newer';
  if (![1, 2, 3, 4].includes(raw.version as number)) return emptySave;
  const gadgets = Object.entries(isRecord(raw.gadgets) ? raw.gadgets : {}).flatMap(([id, g]) => { const read = readGadget(g); return read ? [[id, read] as const] : []; });
  return { version: 4, run: isCount(raw.run) ? inTime(raw.run) : 0, sound: raw.sound !== false, gadgets: Object.fromEntries(gadgets) };
}

/** Starting over beats anything from before it. Otherwise mended anywhere is mended, and each mat comes from whichever changed last. */
export function merge(a: Save, b: Save): Save {
  if (a.run !== b.run) return a.run > b.run ? a : b;
  const gadgets = { ...a.gadgets };
  for (const [id, theirs] of Object.entries(b.gadgets)) {
    const ours = gadgets[id];
    if (!ours) { gadgets[id] = theirs; continue; }
    const [older, newer] = ours.changed > theirs.changed ? [theirs, ours] : [ours, theirs];
    gadgets[id] = { ...newer, fixed: newer.fixed || older.fixed, on: newer.fixed ? newer.on : older.on };
  }
  return { ...b, gadgets };
}

/** What to keep of a game. It becomes mended, and comes on in the room, the first time it lights as it should. */
export function pack({ gadget, board, aside, did, stepId }: Game, now: number, was?: SavedGadget): SavedGadget {
  const works = gadget.lit(board) && gadget.fixed(board);
  return {
    changed: Math.max(now, (was?.changed ?? 0) + 1), // a clock can go back
    fixed: works || !!was?.fixed, on: was?.fixed ? was.on : works,
    placed: board.placed, fuse: board.fuse, aside, did: [...did], step: stepId,
  };
}

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isCount = (x: unknown): x is number => Number.isSafeInteger(x) && (x as number) >= 0;
const inTime = (t: number) => (t <= 8.64e15 ? t : 0); // past the last date there is, adding 1 would overflow and spoil the next save
const isWords = (x: unknown): x is string => typeof x === 'string' && x.length > 0 && x.length <= 60;
const isAmount = (x: unknown): x is number => typeof x === 'number' && x > 0 && x <= 1e7;
const isTurned = (x: unknown): x is number => typeof x === 'number' && x >= 0 && x <= TRIMMER_MOST;
const POSTS: unknown[] = Array.from({ length: ROWS * COLS }, (_, i) => post(Math.floor(i / COLS), i % COLS));
const isPost = (x: unknown): x is PostId => POSTS.includes(x);

function readGadget(raw: unknown): SavedGadget | null {
  if (!isRecord(raw)) return null;
  const { changed, fixed, on, fuse, did, step } = raw;
  if (!isCount(changed) || typeof fixed !== 'boolean' || typeof on !== 'boolean' || !isWords(step)) return null;
  if ((fuse !== 'ok' && fuse !== 'popped') || !Array.isArray(did) || !did.every(isWords)) return null;
  if (!Array.isArray(raw.placed) || !Array.isArray(raw.aside)) return null;

  const ids = new Set<string>();
  const readNew = (x: unknown) => { const part = readPart(x); return part && ids.size < ids.add(part.id).size ? part : null; }; // null if it's already somewhere
  let board: Board = { placed: [], fuse };
  for (const p of raw.placed as unknown[]) {
    const part = isRecord(p) ? readNew(p.part) : null;
    if (!isRecord(p) || !part || !isPost(p.a) || !isPost(p.b) || canPlace(board, part, p.a, p.b) !== 'ok') return null;
    board = place(board, part, p.a, p.b);
  }
  const aside = raw.aside.map(readNew);
  return aside.every(p => p !== null) ? { changed: inTime(changed), fixed, on, placed: board.placed, fuse, aside, did, step } : null;
}

function readPart(raw: unknown): Part | null {
  if (!isRecord(raw) || !isWords(raw.id) || !/^[\w+-]+$/.test(raw.id) || !isWords(raw.name)) return null;
  const fault: Part['fault'] = raw.fault === 'open' ? 'open' : raw.fault === 'bridged' && raw.kind === 'resistor' ? 'bridged' : undefined;
  if (raw.fault !== fault) return null;
  const base = { id: raw.id, name: raw.name, ...(fault && { fault }) };
  switch (raw.kind) {
    case 'pack': {
      const { volts, mah } = raw; // only the book light's packs say how much they hold
      return isAmount(volts) && (mah === undefined || isAmount(mah)) ? { ...base, kind: 'pack', volts, ...(mah !== undefined && { mah }) } : null;
    }
    case 'wire': return { ...base, kind: 'wire' };
    case 'switch': return typeof raw.on === 'boolean' ? { ...base, kind: 'switch', on: raw.on } : null;
    case 'bulb': return isAmount(raw.ohms) && isAmount(raw.volts) ? { ...base, kind: 'bulb', ohms: raw.ohms, volts: raw.volts } : null;
    case 'resistor': return isAmount(raw.ohms) ? { ...base, kind: 'resistor', ohms: raw.ohms } : null;
    case 'led': return { ...base, kind: 'led' };
    case 'motor': return isAmount(raw.ohms) ? { ...base, kind: 'motor', ohms: raw.ohms } : null;
    case 'trimmer': return isTurned(raw.ohms) ? { ...base, kind: 'trimmer', ohms: raw.ohms } : null;
    case 'gauge': return { ...base, kind: 'gauge' };
    default: return null;
  }
}
