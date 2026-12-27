// What a factory makes of a drawing, and the rules it asks for. It knows nothing about lessons.
import { circuitOf, type Circuit, type Made, type Pad } from './circuit';
import { at, BLUE, GREEN, JOINT, read, RED, YELLOW, type Spot } from './drawing';

/** A chip that gets made. The well is how many rows deep it is, from the top. The slot is how many squares its strips may take up. */
export interface Factory { well?: number; slot?: number }
/** The rules: things too close, red that ends too soon, strips at the well's edge or on the wrong side of it, and switches far from a tap. */
export type Rule = 'close' | 'flush' | 'edge' | 'side' | 'far';
export interface Inspection { made: Circuit; broken: Map<Rule, Spot[]>; wide: number; tied: { well: boolean; tile: boolean } }

export const REACH = 8; // how many squares away a tap still holds the silicon still
const STRIP = GREEN | YELLOW, FLOORS = [STRIP, RED, BLUE];

export function inspect(text: string, pads: Pad[], { well }: Factory): Inspection {
  const squares = read(text)!, paper = circuitOf(text, pads), broken = new Map<Rule, Spot[]>(), made: Made = { bridges: [], short: [], well };
  const flag = (rule: Rule, ...spots: Spot[]) => {
    const all = broken.get(rule) ?? [];
    for (const s of spots) if (!all.some(t => t[0] === s[0] && t[1] === s[1])) all.push(s);
    broken.set(rule, all);
  };
  /** Whether a strip is a tap: the colour that joins the silicon it lies in, and not the colour for switches. */
  const isTap = (s: number, y: number) => well !== undefined && (s & STRIP) === (y < well ? GREEN : YELLOW);

  const columns: number[] = [];
  squares.forEach((row, y) => row.forEach((s, x) => {
    const here: Spot = [x, y];
    FLOORS.forEach((layers, floor) => {
      const mine = s & layers;
      if (!mine) return;
      for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1]] as const) {
        const there: Spot = [x + dx, y + dy], theirs = at(squares, there) & layers, isCorner = dx !== 0 && dy !== 0;
        // the same thing beside itself is one piece, and so is a corner that's filled in
        if (!theirs || (theirs === mine && (!isCorner || (at(squares, [x + dx, y]) & layers) === mine || (at(squares, [x, y + dy]) & layers) === mine))) continue;
        flag('close', here, there);
        made.bridges.push([here, there, floor]);
      }
    });
    if (!(s & STRIP)) return;
    if (!isTap(s, y)) columns.push(x);
    if (s & RED && [[1, 0], [0, 1], [-1, 0], [0, -1]].some(([dx, dy]) => !(at(squares, [x + dx!, y + dy!]) & (STRIP | RED)))) { flag('flush', here); made.short.push(here); }
    if (well !== undefined && (y === well - 1 || y === well)) flag('edge', here);
    if (s & RED && isTap(s, y)) flag('side', here);
  }));

  const tied = { well: false, tile: false };
  if (well !== undefined) {
    const rail = (is: Pad['is']) => paper.pads.find(p => p.pad.is === is)?.net ?? -1;
    /** The taps on one side of the well's edge that really lead to their rail. */
    const taps = (green: boolean) => squares.flatMap((row, y) => row.flatMap((s, x): Spot[] => (s & JOINT && isTap(s, y) && !(s & RED) && y < well === green && paper.net([x, y], BLUE) === rail(green ? 'power' : 'ground') ? [[x, y]] : [])));
    const ties = { yellow: taps(true), green: taps(false) }; // a yellow switch lies in the well, which a green tap holds
    tied.well = ties.yellow.length > 0;
    tied.tile = ties.green.length > 0;
    for (const { kind, spots } of paper.switches) for (const s of spots) if (!ties[kind].some(t => Math.max(Math.abs(t[0] - s[0]), Math.abs(t[1] - s[1])) <= REACH)) flag('far', s);
  }
  return { made: circuitOf(text, pads, made), broken, wide: columns.length ? Math.max(...columns) - Math.min(...columns) + 1 : 0, tied };
}

/** The roads from the output to a rail through one colour of switch, as the names of the inputs that open them. */
export function roads({ pads, switches }: Circuit, kind: 'green' | 'yellow'): string[] {
  const netOf = (is: Pad['is']) => pads.find(p => p.pad.is === is)?.net ?? -1, goal = netOf(kind === 'green' ? 'ground' : 'power'), found = new Set<string>();
  let steps = 5000; // shortcut: a tile crammed with switches has more roads than anybody could count, so it stops looking. Raise it if a real plan ever needs more
  const nameOf = (gate: number) => pads.find(p => p.pad.is === 'input' && p.net === gate)?.pad.name ?? 'something else';
  function walk(net: number, been: number[], through: string[]) {
    if (steps-- <= 0) return;
    if (net === goal) { found.add([...new Set(through)].sort().join(' + ')); return; }
    for (const { kind: k, gate, ends } of switches) {
      if (k !== kind || !ends.includes(net)) continue;
      const next = ends[0] === net ? ends[1] : ends[0];
      if (!been.includes(next)) walk(next, [...been, next], [...through, nameOf(gate)]);
    }
  }
  const from = netOf('output');
  if (from !== goal) walk(from, [from], []);
  return [...found].sort();
}
