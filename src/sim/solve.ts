// Works out steady circuits: parts in, voltages and currents out. It knows nothing about gadgets or drawing.

export type PostId = string;
export type SimPart = { id: string; a: PostId; b: PostId } & (
  | { kind: 'pack'; volts: number } // a is the plus side
  | { kind: 'resistance'; ohms: number }
  | { kind: 'led' } // current can only go a to b
  | { kind: 'open' });

export interface Reading {
  /** The push at one post, measured from another. With only one, from the first pack's minus side. Posts with no path between them read 0, as on a real meter. */
  volts(post: PostId, from?: PostId): number;
  /** From a to b through the part. For a pack, out of its plus side. */
  amps(id: string): number;
}

export const PACK_OHMS = 0.1, WIRE_OHMS = 0.01, LED_VOLTS = 2.9, LED_OHMS = 10;
const LEAK = 1e-9; // a trickle from every post to ground, so a loose post reads 0 V
const MAX_PASSES = 50;

/** Returns null if the circuit could not be solved. */
export function solve(parts: SimPart[]): Reading | null {
  const ground = parts.find(p => p.kind === 'pack')?.b;
  if (ground === undefined) return { volts: () => 0, amps: () => 0 };

  const posts = [...new Set(parts.flatMap(p => [p.a, p.b]))].filter(p => p !== ground);
  const row = new Map(posts.map((p, i) => [p, i]));
  let conducting = new Set(parts.filter(p => p.kind === 'led').map(p => p.id));

  for (let pass = 0; pass < MAX_PASSES; pass++) {
    const answer = eliminate(equations(parts, row, conducting));
    if (!answer) return null;
    const volts = (p: PostId) => answer[row.get(p) ?? -1] ?? 0;
    const now = new Set(parts.filter(p => p.kind === 'led' && volts(p.a) - volts(p.b) > LED_VOLTS).map(p => p.id));
    if (now.size === conducting.size && [...now].every(id => conducting.has(id))) {
      const amps = new Map(parts.map(p => [p.id, current(p, volts(p.a) - volts(p.b), now.has(p.id))]));
      const joins = parts.filter(p => p.kind !== 'open' && (p.kind !== 'led' || now.has(p.id)));
      return { volts: (p, from = ground) => (joinedTo(from, joins).has(p) ? volts(p) - volts(from) : 0), amps: id => amps.get(id) ?? 0 };
    }
    conducting = now;
  }
  return null;
}

/** Every post that can be reached from this one through parts that conduct. */
function joinedTo(from: PostId, parts: SimPart[]): Set<PostId> {
  const found = new Set([from]);
  for (let before = 0; before !== found.size;) {
    before = found.size;
    for (const p of parts) if (found.has(p.a) || found.has(p.b)) found.add(p.a).add(p.b);
  }
  return found;
}

function current(p: SimPart, across: number, conducting: boolean): number {
  switch (p.kind) {
    case 'pack': return (p.volts - across) / PACK_OHMS;
    case 'resistance': return across / p.ohms;
    case 'led': return conducting ? (across - LED_VOLTS) / LED_OHMS : 0;
    case 'open': return 0;
  }
}

/** One row per post: the currents leaving it add up to zero. The last column is what is pushed in. */
function equations(parts: SimPart[], row: Map<PostId, number>, conducting: Set<string>): number[][] {
  const n = row.size;
  const m = Array.from({ length: n }, (_, i) => Array.from({ length: n + 1 }, (_, j) => (i === j ? LEAK : 0)));
  const add = (r: number | undefined, c: number | undefined, x: number) => { if (r !== undefined && c !== undefined) m[r]![c]! += x; };
  // a voltage behind a resistance, joining a to b
  const join = (p: SimPart, ohms: number, volts = 0) => {
    const a = row.get(p.a), b = row.get(p.b), g = 1 / ohms;
    add(a, a, g); add(b, b, g); add(a, b, -g); add(b, a, -g);
    add(a, n, volts * g); add(b, n, -volts * g);
  };
  for (const p of parts) {
    if (p.kind === 'pack') join(p, PACK_OHMS, p.volts);
    else if (p.kind === 'resistance') join(p, p.ohms);
    else if (p.kind === 'led' && conducting.has(p.id)) join(p, LED_OHMS, LED_VOLTS);
  }
  return m;
}

/** Gaussian elimination, always dividing by the largest value available. */
function eliminate(m: number[][]): number[] | null {
  const n = m.length;
  for (let i = 0; i < n; i++) {
    let best = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(m[r]![i]!) > Math.abs(m[best]![i]!)) best = r;
    [m[i], m[best]] = [m[best]!, m[i]!];
    const pivot = m[i]!;
    if (pivot[i] === 0) return null;
    for (let r = 0; r < n; r++) {
      if (r === i) continue;
      const f = m[r]![i]! / pivot[i]!;
      if (f !== 0) for (let c = i; c <= n; c++) m[r]![c]! -= f * pivot[c]!;
    }
  }
  const answer = m.map((r, i) => r[n]! / r[i]!);
  return answer.every(Number.isFinite) ? answer : null;
}
