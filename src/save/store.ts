// Keeps the record in this browser. It may be refused, full, or shared with another open tab.
import { emptySave, merge, parse, type Save } from './record';

const KEY = 'living-house';

export function openStore(storage: Storage | null): { load(): Save | 'newer'; write(save: Save): Save | 'failed' } {
  const load = () => {
    try { return parse(storage?.getItem(KEY) ?? null); } catch { return emptySave; }
  };
  return {
    load,
    /** Combines this copy with what's stored, so another tab's work survives, and returns the result. */
    write(save) {
      const stored = load();
      if (!storage || stored === 'newer') return 'failed'; // a newer version's record isn't ours to change
      const both = merge(stored, save);
      try { storage.setItem(KEY, JSON.stringify(both)); } catch { return 'failed'; }
      return both;
    },
  };
}
