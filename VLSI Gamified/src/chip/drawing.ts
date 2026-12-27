// A chip's drawing, kept as text with one character for each square. It knows nothing about what the strips do.

export type Spot = readonly [x: number, y: number];
export const GREEN = 1, YELLOW = 2, RED = 4, BLUE = 8, JOINT = 16;
export type Tool = 'green' | 'yellow' | 'red' | 'blue' | 'joint' | 'rub' | 'look';
export const LAYER: Partial<Record<Tool, number>> = { green: GREEN, yellow: YELLOW, red: RED, blue: BLUE, joint: JOINT };

// Capitals have a wire on top, x and z are switches, and the numbers are joints. No other mixture can be drawn.
const LETTERS: Record<string, number> = {
  '.': 0, g: GREEN, y: YELLOW, r: RED, b: BLUE, G: GREEN | BLUE, Y: YELLOW | BLUE, R: RED | BLUE,
  x: GREEN | RED, z: YELLOW | RED, X: GREEN | RED | BLUE, Z: YELLOW | RED | BLUE,
  1: GREEN | BLUE | JOINT, 2: YELLOW | BLUE | JOINT, 3: RED | BLUE | JOINT,
};
const LETTER = new Map(Object.entries(LETTERS).map(([letter, squares]) => [squares, letter]));

/** The squares, row by row, or null if this isn't a drawing. */
export function read(text: string): number[][] | null {
  const rows = text.split('\n').map(row => [...row].map(letter => (Object.hasOwn(LETTERS, letter) ? LETTERS[letter]! : -1)));
  return rows[0]!.length > 0 && rows.every(row => row.length === rows[0]!.length && !row.includes(-1)) ? rows : null;
}
export const at = (squares: number[][], [x, y]: Spot) => squares[y]?.[x] ?? 0;
const write = (squares: number[][]) => squares.map(row => row.map(s => LETTER.get(s)!).join('')).join('\n');

/** The layer that's on top, or 0 if the square is bare. */
export const topOf = (square: number) => [JOINT, BLUE, RED, YELLOW, GREEN].find(layer => square & layer) ?? 0;
const STRIP = GREEN | YELLOW;

/** What a square becomes when a layer is drawn on it, or why it can't be. */
function put(square: number, layer: number): number | string {
  if (layer === JOINT) {
    if (square & STRIP && square & RED) return "A joint can't sit on a switch. Put it beside one.";
    if (!(square & (STRIP | RED))) return "There's no strip here for a joint to reach down to.";
    return square | BLUE | JOINT;
  }
  if (square & JOINT && ((layer === RED && square & STRIP) || (layer & STRIP && square & RED))) return "There's a joint here, and it can't sit on a switch. Rub it out first.";
  return layer & STRIP ? (square & ~STRIP) | layer : square | layer;
}

function change(text: string, spots: readonly Spot[], fixed: (spot: Spot) => boolean, how: (square: number) => number): string {
  const squares = read(text)!;
  for (const spot of spots) {
    const [x, y] = spot;
    if (squares[y]?.[x] !== undefined && !fixed(spot)) squares[y]![x] = how(squares[y]![x]!);
  }
  return write(squares);
}

/** Draws one layer on some squares. Fixed ones stay as they are. */
export function draw(text: string, layer: number, spots: readonly Spot[], fixed: (spot: Spot) => boolean): { text: string; refused: string } {
  let refused = '';
  const next = change(text, spots, fixed, square => {
    const got = put(square, layer);
    if (typeof got === 'number') return got;
    refused = got;
    return square;
  });
  return { text: next, refused };
}

/** Takes one layer off some squares. A joint goes with whatever it was joining. */
export function rub(text: string, layer: number, spots: readonly Spot[], fixed: (spot: Spot) => boolean): string {
  return change(text, spots, fixed, square => (square & layer ? square & ~layer & ~JOINT : square));
}
