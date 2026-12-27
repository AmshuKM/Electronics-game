// A slice through a wafer, and what each step of a recipe does to it. It knows nothing about lessons.

export type Stuff = 'glass' | 'red' | 'resist' | 'lit' | 'blue';
export type Dope = 'green' | 'yellow';
export interface Layer { stuff: Stuff; tall: number }
export interface Column { dope: Dope | null; well: boolean; on: Layer[] } // from the silicon up
export type Slice = Column[];

/** Where a mask lets light through, as columns from and to, both included. */
export type Mask = [from: number, to: number][];
export type Masks = Partial<Record<Do, Mask>>;

/** Every step there is. One that prints through a mask stands for resist, light, developing, etching and washing off. */
export const STEPS = {
  glass: { name: 'Grow glass', says: 'thick glass grows on bare silicon' },
  resist: { name: 'Spread resist', says: 'resist covers everything' },
  light: { name: 'Shine light', says: 'light goes through the clear parts of the mask', times: 3 },
  develop: { name: 'Develop', says: 'lit resist washes away' },
  etch: { name: 'Etch', says: 'acid eats any glass that nothing covers' },
  strip: { name: 'Wash off', says: 'the rest of the resist comes off' },
  islands: { name: 'Print islands', says: 'thick glass is cleared where switches will go', mask: true },
  well: { name: 'Print the well', says: 'one side becomes a well, whatever lies on it', mask: true },
  thin: { name: 'Thin glass', says: 'a hair of glass grows on bare silicon' },
  red: { name: 'Lay red', says: 'red covers everything' },
  gates: { name: 'Print red', says: 'red is etched away, except under the mask', mask: true },
  dope: { name: 'Dope green', says: 'bare silicon turns green' },
  masked: { name: 'Dope, masked', says: 'silicon turns green where the mask is clear', mask: true },
  yellow: { name: 'Yellow, masked', says: 'silicon turns yellow where the mask is clear', mask: true },
  insulate: { name: 'Insulate', says: 'glass covers everything, bumps and all' },
  polish: { name: 'Polish', says: 'the top is ground down flat', times: 3 },
  holes: { name: 'Print holes', says: 'holes are etched down through the glass', mask: true },
  blue: { name: 'Lay blue', says: 'blue covers everything, and fills the holes' },
  wires: { name: 'Print blue', says: 'blue is etched away, except under the mask', mask: true },
} as const satisfies Record<string, { name: string; says: string; times?: number; mask?: true }>;
export type Do = keyof typeof STEPS;
export interface Card { does: Do; time: number }

const LONGEST = 30;
export const timesOf = (does: Do): number => (STEPS[does] as { times?: number }).times ?? 0;
export const hasMask = (does: Do) => 'mask' in STEPS[does];
/** A recipe from its text, such as "resist light:3 develop", or null if it isn't one. */
export function parse(text: string): Card[] | null {
  const cards = text === '' ? [] : text.split(' ').map((word): Card | null => {
    const [does, time, more] = word.split(':'), most = Object.hasOwn(STEPS, does!) ? timesOf(does as Do) : -1, n = time === undefined ? 2 : /^\d$/.test(time) ? Number(time) : 0;
    return most < 0 || more !== undefined || (time !== undefined && (n < 1 || n > most)) ? null : { does: does as Do, time: n };
  });
  return cards.length <= LONGEST && cards.every(c => c !== null) ? cards : null;
}
export const write = (cards: readonly Card[]) => cards.map(c => (timesOf(c.does) && c.time !== 2 ? `${c.does}:${c.time}` : c.does)).join(' ');

export const THIN = 1, THICK = 4, RED = 4, BLUE = 3, COVER = 10; // how tall each is laid
const POLISHED = [1, 7, 11], HOLE = 3; // how much a short, a right and a long polish takes off, and the widest hole that blue fills
export const topOf = (c: Column) => c.on.reduce((sum, l) => sum + l.tall, 0);
const last = (c: Column) => c.on.at(-1);
const isIn = (mask: Mask, x: number, by = 0) => mask.some(([from, to]) => x >= from + by && x <= to + by);
const lay = (c: Column, stuff: Stuff, tall: number): Column => {
  if (tall <= 0) return c;
  const top = last(c);
  return { ...c, on: top?.stuff === stuff ? [...c.on.slice(0, -1), { stuff, tall: top.tall + tall }] : [...c.on, { stuff, tall }] };
};
const take = (c: Column, ...stuffs: Stuff[]): Column => { const on = [...c.on]; while (on.length && stuffs.includes(on.at(-1)!.stuff)) on.pop(); return { ...c, on }; };
const doped = (c: Column, dope: Dope): Column => (c.on.some(l => l.stuff !== 'glass' || l.tall > THIN) || c.dope === 'yellow' ? c : { ...c, dope });

/** One step. The mask is where it's clear for holes and doping, and what stays for red and blue. It may land some columns to one side. */
export function step(slice: Slice, { does, time }: Card, masks: Masks, slip = 0): Slice {
  const mask = masks[does] ?? [], through = (act: (c: Column) => Column, inside = true) => slice.map((c, x) => (isIn(mask, x, slip) === inside ? act(c) : c));
  switch (does) {
    case 'glass': case 'thin': return slice.map(c => (c.on.length ? c : lay(c, 'glass', does === 'thin' ? THIN : THICK)));
    case 'resist': return slice.map(c => lay(c, 'resist', 3));
    case 'light': {
      const spread = time - 2; // columns further, or less far, than the mask is clear
      return slice.map((c, x) => (last(c)?.stuff === 'resist' && mask.some(([from, to]) => x >= from - spread && x <= to + spread) ? { ...c, on: [...c.on.slice(0, -1), { stuff: 'lit', tall: last(c)!.tall }] } : c));
    }
    case 'develop': return slice.map(c => take(c, 'lit'));
    case 'etch': return slice.map(c => take(c, 'glass'));
    case 'strip': return slice.map(c => take(c, 'resist', 'lit'));
    case 'islands': case 'holes': return through(c => take(c, 'glass'));
    case 'gates': return through(c => take(c, 'red'), false);
    case 'wires': return through(c => take(c, 'blue'), false);
    case 'well': return through(c => ({ ...c, well: true }));
    case 'red': return slice.map(c => lay(c, 'red', RED));
    case 'dope': return slice.map(c => doped(c, 'green'));
    case 'masked': return through(c => doped(c, 'green'));
    case 'yellow': return through(c => doped(c, 'yellow'));
    case 'insulate': return slice.map(c => lay(c, 'glass', COVER));
    case 'polish': {
      const level = Math.max(0, Math.max(...slice.map(topOf)) - POLISHED[time - 1]!);
      return slice.map(c => {
        let left = level;
        return { ...c, on: c.on.flatMap(l => { const tall = Math.min(l.tall, left); left -= tall; return tall > 0 ? [{ ...l, tall }] : []; }) };
      });
    }
    case 'blue': {
      const tops = slice.map(topOf), filled = [...slice];
      for (let from = 0; from < tops.length;) {
        let to = from;
        while (tops[to + 1] === tops[from]) to++;
        const rim = Math.min(tops[from - 1] ?? 0, tops[to + 1] ?? 0);
        if (to - from < HOLE && rim > tops[from]!) for (let x = from; x <= to; x++) filled[x] = lay(filled[x]!, 'blue', rim - tops[x]!);
        from = to + 1;
      }
      return filled.map(c => lay(c, 'blue', BLUE));
    }
  }
}

export const bare = (wide: number): Slice => Array.from({ length: wide }, () => ({ dope: null, well: false, on: [] }));
/** The wafer as it arrived, then after every step. */
export function run(from: Slice, cards: readonly Card[], masks: Masks, slips?: { does: Do; by: number }): Slice[] {
  const all = [from];
  for (const card of cards) all.push(step(all.at(-1)!, card, masks, slips?.does === card.does ? slips.by : 0));
  return all;
}
export const same = (a: Slice, b: Slice) => JSON.stringify(a) === JSON.stringify(b);

export interface Found { kind: Dope; inWell: boolean; ends: [number, number] } // a column in each end
export interface Reading {
  switches: Found[];
  /** Why something that has red between two ends isn't a switch. */
  flaws: Set<'gap' | 'touching' | 'solid'>;
  /** What the blue on top of a column is joined to, as a number. Two that are the same are joined. -1 if there's none. */
  blue(x: number): number;
  silicon(x: number): number;
  red(x: number): number;
  ground: number; power: number; // the silicon outside the well, and the well: both are tied down out of sight
}

/** Finds the switches in a finished slice, and what's joined to what. */
export function read(slice: Slice): Reading {
  const parent: number[] = [0, 1], root = (i: number): number => (parent[i] === i ? i : (parent[i] = root(parent[i]!))), join = (a: number, b: number) => { parent[root(a)] = root(b); }, node = () => parent.push(parent.length) - 1;
  const [ground, power] = [0, 1], bulk = (c: Column) => (c.well ? power : ground);
  const silicon = slice.map(c => (c.dope ? node() : bulk(c)));
  const wires = slice.map(c => { let at = 0; return c.on.flatMap(l => { const from = at; at += l.tall; return l.stuff === 'red' || l.stuff === 'blue' ? [{ stuff: l.stuff, from, to: at, id: node() }] : []; }); });
  slice.forEach((c, x) => {
    const next = slice[x + 1];
    wires[x]!.forEach((w, i) => {
      if (w.from === 0) join(w.id, silicon[x]!);
      const above = wires[x]![i + 1];
      if (above?.from === w.to) join(w.id, above.id);
      for (const n of wires[x + 1] ?? []) if (Math.min(w.to, n.to) > Math.max(w.from, n.from)) join(w.id, n.id); // they touch along their sides
    });
    if (c.dope && (c.dope === 'green') === c.well) join(silicon[x]!, bulk(c)); // the wrong colour joins the silicon it lies in
    if (next && c.dope && c.dope === next.dope) join(silicon[x]!, silicon[x + 1]!);
    for (const [a, b, ax] of [[c, next, x], [next, c, x + 1]] as const) if (a?.dope && b && a.well !== b.well && (a.dope === 'green') === b.well) join(silicon[ax]!, bulk(b)); // it reaches over the edge of the well
  });

  const switches: Found[] = [], flaws = new Set<'gap' | 'touching' | 'solid'>();
  const gated = (c: Column) => c.on[0]?.stuff === 'glass' && c.on[0].tall === THIN && c.on[1]?.stuff === 'red';
  for (let x = 1; x < slice.length; x++) {
    const from = slice[x - 1]!;
    if (!from.dope || slice[x]!.dope === from.dope) continue;
    let to = x;
    while (to < slice.length && !slice[to]!.dope) to++;
    if (slice[to]?.dope !== from.dope || to === x) continue;
    const between = slice.slice(x, to);
    if (between.every(c => gated(c) && c.well === from.well)) switches.push({ kind: from.dope, inWell: from.well, ends: [x - 1, to] });
    else if (between.some(c => c.on[0]?.stuff === 'red')) flaws.add('touching');
    else if (between.some(gated)) flaws.add('gap');
  }
  if (slice.some(c => c.dope && gated(c)) && !switches.length && !flaws.size) flaws.add('solid');
  const layer = (x: number, stuff: Stuff) => { const w = wires[x]!.filter(w => w.stuff === stuff).at(-1); return w ? root(w.id) : -1; };
  return { switches, flaws, blue: x => layer(x, 'blue'), red: x => layer(x, 'red'), silicon: x => root(silicon[x]!), ground: root(ground), power: root(power) };
}

const NAMES: Record<Stuff, string> = { glass: 'glass', red: 'red', resist: 'resist', lit: 'lit resist', blue: 'blue' };
export const nameOf = (stuff: Stuff) => NAMES[stuff];
/** One column in words, from the top down. */
export function describe(c: Column): string {
  const silicon = `${c.dope ? `${c.dope} silicon` : 'silicon'}${c.well ? ' in the well' : ''}`, on = [...c.on].reverse().map(l => (l.stuff === 'glass' && l.tall === THIN ? 'thin glass' : NAMES[l.stuff]));
  const all = on.length ? [...on, silicon] : [`bare ${silicon}`], text = all.join(', then ');
  return `${text[0]!.toUpperCase()}${text.slice(1)}.`;
}
/** The whole slice in words, for anybody who can't see it. */
export function describeAll(slice: Slice): string {
  const parts: { text: string; many: number }[] = [];
  for (const c of slice) { const text = describe(c); if (parts.at(-1)?.text === text) parts.at(-1)!.many++; else parts.push({ text, many: 1 }); }
  return parts.length === 1 ? `All the way across: ${parts[0]!.text}` : `From left to right, in ${parts.length} parts. ${parts.map((p, i) => `${i + 1}: ${p.text}`).join(' ')}`;
}
