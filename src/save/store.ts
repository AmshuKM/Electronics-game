// Keeps the record in this browser. It may be refused, full, or shared with another open tab.
import { emptySave, merge, parse, type Save } from './record';

/** What's being kept, and where. The lighthouse keeps a record of its own. */
export interface Kind<S> { key: string; empty: S; parse(text: string | null): S | 'newer'; merge(a: S, b: S): S }
export interface Store<S> { load(): S | 'newer'; write(save: S): S | 'failed' }
const HOUSE: Kind<Save> = { key: 'living-house', empty: emptySave, parse, merge };

export function openStore<S>(storage: Storage | null, kind: Kind<S>): Store<S>;
export function openStore(storage: Storage | null): Store<Save>;
export function openStore(storage: Storage | null, { key, empty, parse, merge }: Kind<Save> = HOUSE): Store<Save> {
  const load = () => {
    try { return parse(storage?.getItem(key) ?? null); } catch { return empty; }
  };
  return {
    load,
    /** Combines this copy with what's stored, so another tab's work survives, and returns the result. */
    write(save) {
      const stored = load();
      if (!storage || stored === 'newer') return 'failed'; // a newer version's record isn't ours to change
      const both = merge(stored, save);
      try { storage.setItem(key, JSON.stringify(both)); } catch { return 'failed'; }
      return both;
    },
  };
}
