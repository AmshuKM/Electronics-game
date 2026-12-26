// The saved record: what it holds, how stored text is checked, and how two copies are combined. Nothing here touches the browser.
import { compile } from '../chip/compile';
import { isMended, type Game } from '../game/game';

export interface SavedMachine {
  changed: number; // when it last changed, so the newer of two copies wins
  mended?: string; // the latest program that worked, which the lighthouse runs. Nothing takes it away
  on: boolean; // switched on in the lighthouse
  sheet: string; loaded: string; did: string[]; step: string;
}
export interface Save { version: 1; run: number; sound: boolean; machines: Record<string, SavedMachine> } // run: when "Start over" was last pressed. A machine that has come back is kept beside the first, as "slipway again"

export const emptySave: Save = { version: 1, run: 0, sound: true, machines: {} };
export const LONGEST = 20_000; // characters on a sheet

/** Reads stored text, which could hold anything. Never throws: a machine with anything wrong is left out, and the rest are kept. */
export function parse(text: string | null): Save | 'newer' {
  let raw: unknown;
  try { raw = JSON.parse(text ?? ''); } catch { return emptySave; }
  if (!isRecord(raw)) return emptySave;
  if (typeof raw.version === 'number' && raw.version > 1) return 'newer';
  if (raw.version !== 1) return emptySave;
  const machines = Object.entries(isRecord(raw.machines) ? raw.machines : {}).flatMap(([id, m]) => { const read = readMachine(m); return read ? [[id, read] as const] : []; });
  return { version: 1, run: isTime(raw.run) ? raw.run : 0, sound: raw.sound !== false, machines: Object.fromEntries(machines) };
}

/** Starting over beats anything from before it. Otherwise mended anywhere is mended, and each sheet comes from whichever changed last. */
export function merge(a: Save, b: Save): Save {
  if (a.run !== b.run) return a.run > b.run ? a : b;
  const machines = { ...a.machines };
  for (const [id, theirs] of Object.entries(b.machines)) {
    const ours = machines[id];
    if (!ours) { machines[id] = theirs; continue; }
    const [older, newer] = ours.changed > theirs.changed ? [theirs, ours] : [ours, theirs], mended = newer.mended ?? older.mended;
    machines[id] = { ...newer, on: newer.mended !== undefined ? newer.on : older.on, ...(mended !== undefined && { mended }) };
  }
  return { ...b, machines };
}

/** What to keep of a game. It becomes mended, and wakes in the lighthouse, the first time its program works. */
export function pack(g: Game, now: number, was?: SavedMachine): SavedMachine {
  const mended = isMended(g) ? g.loaded : was?.mended;
  return {
    changed: Math.max(now, (was?.changed ?? 0) + 1), // a clock can go back
    on: was?.mended !== undefined ? was.on : mended !== undefined, sheet: g.sheet, loaded: g.loaded, did: [...g.did], step: g.stepId, ...(mended !== undefined && { mended }),
  };
}

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isTime = (x: unknown): x is number => Number.isSafeInteger(x) && (x as number) >= 0 && (x as number) <= 8.64e15; // the last date there is
const isWord = (x: unknown): x is string => typeof x === 'string' && x.length > 0 && x.length <= 60;
const isSheet = (x: unknown): x is string => typeof x === 'string' && x.length <= LONGEST;
const isProgram = (x: unknown): x is string => isSheet(x) && 'program' in compile(x);

function readMachine(raw: unknown): SavedMachine | null {
  if (!isRecord(raw)) return null;
  const { changed, mended, on, sheet, loaded, did, step } = raw;
  if (!isTime(changed) || typeof on !== 'boolean' || !isSheet(sheet) || !isProgram(loaded) || !isWord(step) || !Array.isArray(did) || !did.every(isWord)) return null;
  if (mended !== undefined && !isProgram(mended)) return null;
  return { changed, on, sheet, loaded, did, step, ...(mended !== undefined && { mended }) };
}
