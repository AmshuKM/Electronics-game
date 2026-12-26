// The page for building a book light with real parts, on screen and on paper. It sits inside the game, so it works offline and needs no web page of its own.
import { BREADBOARD, pageFor, toBuild, type Hole } from '../gadgets/build';
import type { Board } from '../mat/board';
import { button } from './panel';
import { schematic } from './schematic';

const ALONE = "Use your browser's own menu to print this page.";

/** closed runs each time the page goes away, however that happens. */
export function createGuide(closed: () => void): { readonly isOpen: boolean; open(board: Board): void; close(): void } {
  const section = document.getElementById('guide')!, behind = [document.querySelector('main')!, document.getElementById('top')!, document.getElementById('mat')!];
  const print_ = () => {
    try { window.print(); } catch { section.querySelector('[role="status"]')!.textContent = ALONE; } // some browsers inside other apps have no print, or refuse
  };
  function show(is: boolean) {
    section.hidden = !is;
    for (const el of behind) el.inert = is;
    document.body.classList.toggle('guiding', is);
  }
  function shut() {
    show(false);
    section.replaceChildren();
    closed();
  }
  addEventListener('popstate', () => { if (!section.hidden) shut(); }); // a phone's Back button

  return {
    get isOpen() { return !section.hidden; },
    open(board) {
      section.innerHTML = words(board); // numbers and our own words only
      section.querySelector('.actions')!.prepend(button('Print this page', 'choice main', print_), button('Back to the mat', 'choice', () => this.close()));
      show(true);
      section.scrollTop = 0;
      section.querySelector('h2')!.focus({ preventScroll: true });
      history.pushState({ guide: true }, '');
    },
    close() {
      if (section.hidden) return;
      shut();
      history.back(); // takes away the step that opening added
    },
  };
}

const bold = (text: string) => text.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'), items = (all: string[]) => all.map(text => `<li>${bold(text)}</li>`).join('');

function words(board: Board): string {
  const build = toBuild(board), page = pageFor(build);
  return `<div class="actions"><p>No printer? Keep this page open while you build, or choose Print and then Save as PDF.</p><p role="status"></p></div>
<h2 id="guide-title" tabindex="-1">${page.title}</h2><p>${bold(page.intro)}</p>
${page.differs && `<p class="differs">${page.differs.replace(/^(.+?\.)/, '<b>$1</b>')}</p>`}
<div class="beside"><section><h3>What to buy</h3><table>${page.buy.map(([count, what]) => `<tr><td>${count}</td><td>${what}</td></tr>`).join('')}</table></section>
<div><section><h3>Before you start</h3><ul>${items(page.before)}</ul></section>
<section class="circuit"><h3>The circuit</h3>${schematic(build.board, null, 'build').replace(/viewBox="[^"]+"/, `viewBox="${used(build.board)}"`)}<p>A resistor can go on either side of its LED, and the switch on either side of the battery.</p><p>From The living house, a game about electronics.</p></section></div></div>
<div class="second"><section><h3>One LED and its resistor</h3><div class="picture">${breadboard(build.mah === 1000 ? 'AAA' : 'AA')}<p>The numbers in circles match the steps. Solid wires are red, and dashed ones are black. Holes inside the same dashed shape are joined under the plastic, and every other row works the same way. Use the + and \u2212 columns beside a, and go by the signs printed on your board.</p></div></section>
<section><h3>Put it together</h3><ol>${items(page.steps)}</ol></section></div>
<section><h3>If it doesn't light</h3><ul>${items(page.dark)}</ul></section><section><h3>If it's dim</h3><ul>${items(page.dim)}</ul></section>`;
}

/** Only the part of the drawing that has anything in it, with room for what's written on the right. */
function used(board: Board): string {
  const at = board.placed.flatMap(p => [p.a, p.b]).map(post => (post.match(/\d+/g) ?? []).map(Number)), rows = at.map(([row = 0]) => row), cols = at.map(([, col = 0]) => col);
  const x = 100 * Math.min(...cols), y = 90 * Math.min(...rows);
  return `${x} ${y} ${100 * Math.max(...cols) + 170 - x} ${90 * Math.max(...rows) + 120 - y}`;
}

const COLUMNS: Record<string, number> = { '+': 24, '-': 44, a: 84, b: 104, c: 124, d: 144, e: 164, f: 204, g: 224, h: 244, i: 264, j: 284 }, ROWS = 12;
const place = (hole: Hole): [x: number, y: number] => [COLUMNS[hole[0]!]!, 30 + 20 * Number(hole.slice(1))];

/** One LED and its resistor, wired up. Every end sits on the hole that its step names. */
function breadboard(cell: string): string {
  const { switch: pins, red, black, on, resistor, led, home } = BREADBOARD, at = (hole: Hole) => place(hole).join();
  const text = (x: number, y: number, what: string, size = 11, anchor = 'middle', kind = '') => `<text${kind && ` class="${kind}"`} x="${x}" y="${y}" font-size="${size}" text-anchor="${anchor}">${what}</text>`;
  const step = (n: number, x: number, y: number, to?: Hole) => `<g class="step">${to ? `<path class="pointer" d="M${x},${y}L${at(to)}"/>` : ''}<circle cx="${x}" cy="${y}" r="9"/>${text(x, y + 4, String(n), 12)}</g>`;
  const wire = (ends: readonly [Hole, Hole], kind: string) => { const [[x, y], [x2, y2]] = ends.map(place) as [[number, number], [number, number]]; return `<path class="${kind}" data-ends="${ends.join(' ')}" d="M${x},${y}Q${(x + x2) / 2},${Math.min(y, y2) - 13} ${x2},${y2}"/>`; };
  const row = (hole: Hole) => place(hole)[1], [rx, ry] = place(resistor[0]), [rx2, ry2] = place(resistor[1]), [lx, ly] = place(led[0]), ly2 = row(led[1]), top = row(pins[0]), dome = [lx + 34, (ly + ly2) / 2] as const;
  const joined = [...new Set([...pins, led[0], led[1]].map(row))].map(y => `<rect class="joined" x="75" y="${y - 7}" width="98" height="14" rx="7"/>`), long = ['+', '-'].map(c => `<rect class="joined" x="${COLUMNS[c]! - 7}" y="41" width="14" height="${20 * ROWS - 2}" rx="7"/>`);
  const holes = Object.entries(COLUMNS).flatMap(([c, x]) => Array.from({ length: ROWS }, (_, i) => `<circle class="hole${c >= 'f' ? ' far' : ''}" data-hole="${c}${i + 1}" cx="${x}" cy="${30 + 20 * (i + 1)}" r="2.4"/>`));
  return `<svg class="breadboard" viewBox="-92 0 404 292" role="img" aria-labelledby="board-title board-words"><title id="board-title">A breadboard with one LED and its resistor</title>
<desc id="board-words">The switch's three pins are in ${pins.join(', ')}. The battery holder's red wire is in ${red}, and its black wire is in the minus column. A red wire joins ${on[0]} to the plus column. The resistor joins the plus column to ${resistor[1]}. The LED's longer leg is in ${led[0]}, and its shorter leg, on its flat side, is in ${led[1]}. A black wire joins ${home[0]} to the minus column.</desc>
<rect class="board" x="8" y="22" width="292" height="264" rx="8"/>${long.join('')}${joined.join('')}${holes.join('')}
${Object.entries(COLUMNS).map(([c, x]) => text(x, 16, c === '-' ? '\u2212' : c, 13)).join('')}${Array.from({ length: ROWS }, (_, i) => text(184, 34 + 20 * (i + 1), String(i + 1), 10)).join('')}
<g data-ends="${pins.join(' ')}"><rect class="body" x="152" y="${top - 9}" width="24" height="58" rx="3"/><rect class="solid" x="158" y="${top + 19}" width="12" height="18"/><path class="pins" d="${pins.map(pin => `M${at(pin)}h0`).join('')}"/></g>
<path class="body" d="M-84,${top}h28v88h-28z"/>${text(-70, top + 16, '+', 15)}${text(-70, top + 48, cell, 12)}${text(-70, top + 82, '\u2212', 15)}
<path class="red" data-ends="${red}" d="M-56,${top + 12}C-10,${top - 34} 50,${top - 26} ${at(red)}"/><path class="black" data-ends="${black}" d="M-56,${top + 78}C-30,${top + 104} 10,${top + 96} ${at(black)}"/>
${wire(on, 'red')}${wire(home, 'black')}
<g data-ends="${resistor.join(' ')}"><path class="leg" d="M${at(resistor[0])}L${at(resistor[1])}"/><g transform="translate(${(rx + rx2) / 2} ${(ry + ry2) / 2}) rotate(${(Math.atan2(ry2 - ry, rx2 - rx) * 180) / Math.PI})"><rect class="body" x="-15" y="-6" width="30" height="12" rx="4"/><path class="stripes" d="M-9,-6v12M-3,-6v12M3,-6v12M10,-6v12"/></g></g>
<g data-ends="${led.join(' ')}"><path class="leg" d="M${at(led[0])}H${dome[0]}M${at(led[1])}H${dome[0]}"/><path class="body" d="M${dome[0] - 11},${dome[1] + 13}a17,17 0 1 1 22,0z"/></g>${text(204, ly + 3, 'longer leg, +', 13, 'start', 'over')}${text(204, ly2 + 5, 'shorter leg,', 13, 'start', 'over')}${text(204, ly2 + 20, 'by the flat side', 12, 'start', 'over')}
${step(1, 206, row(pins[1]))}${step(2, -22, top - 18)}${step(3, -22, top + 96)}${step(4, -22, ry, resistor[0])}${step(5, dome[0], dome[1])}${step(6, -22, ly2 + 14, home[1])}</svg>`;
}
