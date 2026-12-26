// The back of the mat: the same circuit, in the same places, in the symbols engineers use.
import { showOhms } from '../game/game';
import { COLS, FLOWING, isBlown, isRail, legsOf, mostOf, PLUS, post, rowCol, ROWS, TRICKLE, type Board, type Part, type Placed, type PostId, type Reading } from '../mat/board';

export type Point = [x: number, y: number];
/** Where a post is. A rail is a long line, so its end of a part is straight above or below the other end. The battery goes to the left of everything. */
const at = (p: PostId, other?: PostId): Point => { const [r, c] = rowCol(p), col = Number.isNaN(c) && other ? rowCol(other)[1] : c; return [Number.isNaN(col) ? -12 : 60 + 100 * col, 60 + 90 * r]; };
const line = (...points: Point[]) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${round(x)} ${round(y)}`).join('');
const round = (n: number) => Math.round(n * 10) / 10;
const path = (d: string, className = '') => `<path${className && ` class="${className}"`} d="${d}"/>`;
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

/** How parts that only go on a mat with rails are drawn and named. They come with those mats, so nobody downloads them for the old ones. */
export interface Symbols {
  /** For a tile in the tray, in a box 62 wide and 54 tall. ink is how lines are drawn. */
  icon(part: Part, ink: string): string;
  /** The same for the blue lead. */
  lead(ink: string): string;
  symbol(placed: Placed, pen: Pen): string;
  name(part: Part): string;
}
/** What a symbol is drawn with. to is a point this far along from the middle towards b, and this far off to one side. */
export interface Pen { at(p: PostId, other?: PostId): Point; to(along: number, off?: number): Point; line(...points: Point[]): string; path(d: string, className?: string): string; legs(reach: number): string; text(words: string, along: number, off: number): string; beside(off: number): number }

/** Built only from numbers, fixed words and part ids, which the saved record checks. id keeps two drawings on one page apart. */
export function schematic(board: Board, reading: Reading | null, id = 'schematic', more?: Symbols): string {
  const amps = (p: Placed) => Math.max(...legsOf(p).map((_, leg) => Math.abs(reading?.amps(p.part.id, leg) ?? 0))), live = (p: Placed) => amps(p) >= TRICKLE;
  const parts = board.placed.map(p => `<g data-id="${p.part.id}" class="${[live(p) && 'live', isBlown(p.part) && 'blown'].filter(Boolean).join(' ')}">${symbol(p, board, more)}</g>`);
  const dots = Array.from({ length: ROWS * COLS }, (_, i) => post(Math.floor(i / COLS), i % COLS))
    .filter(p => board.placed.filter(q => legsOf(q).includes(p)).length >= 3).map(p => { const [x, y] = at(p); return `<circle class="dot" cx="${x}" cy="${y}" r="6"/>`; });
  const railed = board.placed.some(p => isRail(p.a) || isRail(p.b)), ends = railed ? board.placed.flatMap(q => { const legs = legsOf(q); return legs.filter(isRail).map(l => at(l, legs.find(o => !isRail(o)))); }).map(([x, y]) => `<circle class="dot" cx="${x}" cy="${y}" r="6"/>`).join('') : '';
  const bars = railed ? path('M-12 -30H500', 'rail') + path('M-12 420H500', 'rail') + '<text x="520" y="-22">+</text><text x="520" y="428">\u2212</text>' : '';
  const words = board.placed.map(p => `${called(p, more)}, ${where(p)}, ${!live(p) ? 'no current' : amps(p) < FLOWING ? 'a trickle of current' : 'current flowing'}.`);
  const edge = board.placed.some(p => ['resistor', 'pack', 'trimmer'].includes(p.part.kind) && [p.a, p.b].every(at => rowCol(at)[1] === COLS - 1)); // what's written beside one of these would run off
  return `<svg viewBox="${railed ? '-95 -62 690 520' : edge ? '0 -22 580 435' : '0 0 520 390'}" role="img" aria-labelledby="${id}-title ${id}-words"><title id="${id}-title">The same circuit in symbols</title><desc id="${id}-words">${words.join(' ')}</desc>${bars}${parts.join('')}${dots.join('')}${ends}</svg>`;
}

const place = (p: PostId) => { const [r, c] = rowCol(p); return isRail(p) ? `the ${p === PLUS ? 'plus' : 'minus'} rail` : `row ${r + 1}, column ${c + 1}`; };
const where = (p: Placed) => (p.part.kind === 'chip' ? `leg 1 at ${place(p.a)}` : p.part.kind === 'transistor' ? `middle leg at ${place(p.a)}, load side at ${place(p.b)}, third leg at ${place(legsOf(p)[2]!)}` : `from ${place(p.a)} to ${place(p.b)}`);
const numberOf = ({ part }: Placed) => /\d+$/.exec(part.name)?.[0] ?? '';
function called(p: Placed, more?: Symbols): string {
  switch (p.part.kind) {
    case 'pack': return `${p.part.volts} V battery, plus side first`;
    case 'wire': return 'Wire';
    case 'switch': return `Switch, ${p.part.on ? 'closed' : 'open'}`;
    case 'bulb': return `${`Bulb ${numberOf(p)}`.trim()}${isBlown(p.part) ? ', blown' : ''}`;
    case 'resistor': return `${showOhms(p.part.ohms)} ohm resistor`;
    case 'led': return `${`LED ${numberOf(p)}`.trim()}${isBlown(p.part) ? ', dead' : ''}, plus side first`;
    case 'motor': return 'Motor';
    case 'trimmer': return `${p.part.most ? 'Dial' : 'Trimmer'}, 0 to ${mostOf(p.part)} ohms`;
    case 'gauge': return 'Gauge, plus side first';
    default: return more?.name(p.part) ?? p.part.name;
  }
}

function symbol(p: Placed, board: Board, more?: Symbols): string {
  const [ax, ay] = at(p.a, p.b), [bx, by] = at(p.b, p.a), long = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / long, uy = (by - ay) / long;
  /** A point this far along from the middle towards b, and this far off to one side. */
  const to = (along: number, off = 0): Point => [(ax + bx) / 2 + ux * along - uy * off, (ay + by) / 2 + uy * along + ux * off];
  const legs = (reach: number) => path(line([ax, ay], to(-reach)) + line(to(reach), [bx, by]));
  const text = (words: string, along: number, off: number) => { const [x, y] = to(along, off); return words && `<text x="${round(x)}" y="${round(y + 8)}">${words}</text>`; };
  const upright = Math.abs(uy) > Math.abs(ux), beside = (off: number) => (upright ? -off : off) * (ux < 0 || uy < 0 ? -1 : 1); // the same side whichever way round it is
  /** Ohms written beside a box. Next to an upright one, a long number starts further out, clear of it. */
  const ohms = (n: number, clear: number) => { const words = `${showOhms(n)} \u03a9`; if (more && upright && words.length > 6) { const [x, y] = to(0, beside(14 + words.length * 4.2)); return `<text class="small" x="${round(x)}" y="${round(y + 5)}">${words}</text>`; } return text(words, 0, beside(upright ? Math.max(54, clear + words.length * 7) : 32)); };
  const box = () => legs(22) + path(`${line(to(-22, -9), to(22, -9), to(22, 9), to(-22, 9))}Z`, 'box');
  const ring = (letter: string) => { const [x, y] = to(0); return `${legs(19)}<circle cx="${round(x)}" cy="${round(y)}" r="19"/>${text(letter, 0, 0)}`; };

  switch (p.part.kind) {
    case 'wire': {
      // a straight line would look joined to any post it crosses, and would hide along a part, so then it goes round
      const [ar, ac] = rowCol(p.a), [br, bc] = rowCol(p.b);
      const goesRound = gcd(Math.abs(ar - br), Math.abs(ac - bc) || 0) > 1 || board.placed.some(q => q.part.kind !== 'wire' && [q.a, q.b].sort().join() === [p.a, p.b].sort().join());
      return path(goesRound ? line([ax, ay], to(-long / 2 + 16, beside(-30)), to(long / 2 - 16, beside(-30)), [bx, by]) : line([ax, ay], [bx, by]));
    }
    case 'motor': return ring('M');
    case 'gauge': return ring('V') + text('+', -32, beside(-16));
    case 'resistor': return box() + ohms(p.part.ohms, 21);
    case 'trimmer': { // the arrow means it can be changed
      const [x, y] = to(0);
      return box() + path(line([x - 20, y + 20], [x + 20, y - 20]) + line([x + 8, y - 18], [x + 20, y - 20], [x + 18, y - 8]), 'through') + ohms(mostOf(p.part), 27);
    }
    case 'led': { // an arrow the way current can go, up against a bar. Two smaller ones are the light coming out
      const light = [-8, 6].map(k => path(line(to(k, beside(20)), to(k + 10, beside(36))) + line(to(k + 9.5, beside(28)), to(k + 10, beside(36)), to(k + 3, beside(32))), 'light'));
      const out = line(to(isBlown(p.part) ? 27 : 14), [bx, by]); // a dead one has a gap
      return path(line([ax, ay], to(-14)) + out) + path(`${line(to(-14, -15), to(14), to(-14, 15))}Z`, 'arrow') + path(line(to(14, -15), to(14, 15)), 'bar') + light.join('') + text(numberOf(p), 0, beside(50));
    }
    case 'pack': return legs(6) + path(line(to(-6, -20), to(-6, 20)), 'plus') + path(line(to(6, -10), to(6, 10)), 'minus') + text('+', -22, beside(-16)) + text(`${p.part.volts} V`, 0, isRail(p.a) ? 48 : beside(upright ? 54 : 38));
    case 'switch': {
      const [l, r] = [to(-20), to(20)];
      return legs(20) + path(line(l, p.part.on ? r : to(14, beside(-20))), 'lever') + [l, r].map(([x, y]) => `<circle class="contact" cx="${round(x)}" cy="${round(y)}" r="6"/>`).join('');
    }
    case 'bulb': {
      const [x, y] = to(0), d = 12;
      const cross = isBlown(p.part) // the thread inside has a gap in it
        ? [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([i, j]) => line([x + i! * d, y + j! * d], [x + i! * 6, y + j! * 6])).join('')
        : line([x - d, y - d], [x + d, y + d]) + line([x - d, y + d], [x + d, y - d]);
      return `${legs(17)}<circle cx="${round(x)}" cy="${round(y)}" r="17"/>${path(cross)}${text(numberOf(p), 0, beside(34))}`;
    }
    default: return more?.symbol(p, { at, to, line, path, legs, text, beside }) ?? '';
  }
}
