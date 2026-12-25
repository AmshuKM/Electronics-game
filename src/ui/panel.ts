// The card that tells the story, the tray of parts, and the readouts along the top.
import { read, readouts, stepOf, type Action, type Game } from '../game/game';
import type { Part } from '../mat/board';
import type { Rect } from '../scene/matView';
import type { Hands } from './hands';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export function button(label: string, className: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = className;
  b.textContent = label;
  b.addEventListener('click', onClick);
  return b;
}

/** Turns "a **bold** word" into text and <b>, never into raw HTML. */
function rich(text: string): Node[] {
  return text.split('**').map((piece, i) => {
    if (i % 2 === 0) return document.createTextNode(piece);
    const b = document.createElement('b');
    b.textContent = piece;
    return b;
  });
}

export function createPanel(send: (a: Action) => void, hold: (p: Part | null) => void) {
  const card = $('card'), title = $('title'), body = $('body'), message = $('message'), choices = $('choices'), fixes = $('fixes');
  const tray = $('tray'), holding = $('holding'), held = $('held');
  $('stuck').addEventListener('click', () => send({ type: 'stuck' }));
  $('again').addEventListener('click', () => send({ type: 'again' }));
  $('put-back').addEventListener('click', () => {
    const from = inHand && tileOf(inHand);
    hold(null);
    from?.focus();
  });

  let stepShown = '', trayShown = '', inHand: Part | null = null;
  /** The tile a part goes back to: its own if it came with the gadget, otherwise the spare it's one of. */
  const tileOf = (part: Part) => {
    const tiles = [...tray.children] as HTMLElement[];
    return tiles.find(b => b.dataset.id === `old:${part.id}`) ?? tiles.find(b => b.dataset.id === part.id.replace(/-\w+$/, '')) ?? tiles[0];
  };

  function showCard(g: Game) {
    const step = stepOf(g), heading = read(step.title, g), words = read(step.body, g), key = step.id + heading + words;
    if (key === stepShown) return;
    const hadFocus = card.contains(document.activeElement), isFirst = stepShown === '';
    stepShown = key;
    title.textContent = heading;
    body.replaceChildren(...rich(words));
    if (!isFirst) $('announce').textContent = `${heading}. ${words.replaceAll('**', '')}`;
    choices.replaceChildren(...(step.choices ?? []).map((c, index) => button(c.label, 'choice', () => send({ type: 'choose', index }))));
    card.scrollTop = 0;
    if (hadFocus) title.focus(); // the button they pressed has gone, so don't drop them at the top of the page
  }

  function showTray(g: Game) {
    const tiles = [
      ...g.gadget.spares.map(s => ({ id: s.id, label: s.label, part: s.make(), take: s.make })),
      // "old:", because an original can share its id with the spare that replaces it
      ...g.aside.map(p => ({ id: `old:${p.id}`, label: `Old ${p.name[0]!.toLowerCase()}${p.name.slice(1)}`, part: p, take: () => p })),
    ];
    const key = tiles.map(t => t.id).join();
    if (key === trayShown) return;
    trayShown = key;
    tray.replaceChildren(...tiles.map(t => {
      const b = button('', 'tile', () => {
        if (b.getAttribute('aria-pressed') === 'true') return hold(null);
        hold(t.take());
      });
      b.dataset.id = t.id;
      b.append(icon(t.part), t.label);
      return b;
    }));
  }

  return {
    show(g: Game, h: Hands, say: string | null) {
      showCard(g);
      const text = say ?? g.say;
      if (message.textContent !== text) message.textContent = text;
      const wanted = !g.reading ? 'undo' : g.board.fuse === 'popped' ? 'fuse' : '';
      if (fixes.dataset.for !== wanted) {
        const hadFocus = fixes.contains(document.activeElement);
        fixes.dataset.for = wanted;
        fixes.replaceChildren(...(wanted === 'undo' ? [button('Undo', 'choice', () => send({ type: 'undo' }))]
          : wanted === 'fuse' ? [button('Press the fuse', 'choice', () => send({ type: 'reset-fuse' }))] : []));
        if (hadFocus) title.focus();
      }

      showTray(g);
      inHand = h.holding;
      const from = inHand && tileOf(inHand);
      for (const b of tray.children) b.setAttribute('aria-pressed', String(b === from));
      holding.hidden = !h.holding;
      if (h.holding) held.textContent = h.first ? `${h.holding.name}: now tap the second post` : `${h.holding.name}: tap two posts, or tap a part to swap`;

      const { battery, current, power } = readouts(g);
      $('volts').textContent = battery;
      $('amps').textContent = current;
      $('watts').textContent = power;
    },

    /** The part of the window that's left for the mat. */
    free(): Rect {
      const top = $('top').getBoundingClientRect().bottom, dock = $('dock').getBoundingClientRect(), shelf = $('shelf').getBoundingClientRect();
      const beside = dock.left > innerWidth * 0.4;
      return { x: 0, y: top, width: beside ? dock.left : innerWidth, height: Math.max(120, shelf.top - top) };
    },
  };
}

const ink = 'stroke="#17302f" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"';
function icon(part: Part): SVGElement {
  const cells = part.kind === 'pack' ? Math.round(part.volts / 1.5) : 0;
  const drawing = {
    wire: `<g fill="none" stroke-linecap="round"><path d="M9 45q-4-34 22-34t20 20-20 14-12-14 14-8" stroke="#17302f" stroke-width="10"/><path d="M9 45q-4-34 22-34t20 20-20 14-12-14 14-8" stroke="#d63f2b" stroke-width="5.4"/></g>`,
    pack: `<g ${ink}>${Array.from({ length: cells }, (_, i) => {
      const x = 31 - cells * 6.5 + i * 13;
      return `<path d="M${x + 4} 4h5v5h-5z" fill="#c9ced0"/><path d="M${x} 9h13v36H${x}z" fill="#e9b02e"/><path d="M${x} 9h13v11H${x}z" fill="#d63f2b"/>`;
    }).join('')}<path d="M${27 - cells * 6.5} 42h${cells * 13 + 8}v8H${27 - cells * 6.5}z" fill="#26363a"/></g>`,
    bulb: `<g ${ink}><path d="M31 4c-10 0-16 7-16 15 0 7 5 10 7 17h18c2-7 7-10 7-17 0-8-6-15-16-15z" fill="#fff3cf"/><path d="M26 34l-3-13 4 4 4-5 4 5 4-4-3 13" fill="none"/><path d="M22 36h18v7H22zM25 43h12v7H25z" fill="#e9b02e"/></g>`,
    switch: `<g ${ink}><path d="M7 27q0-5 5-5h38q5 0 5 5v14q0 5-5 5H12q-5 0-5-5z" fill="#f0dcb4"/><path d="M18 17l25-6q4-1 4 3v14H18z" fill="#d63f2b"/></g>`,
  }[part.kind];
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 62 54');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = drawing; // our own drawings, never learners' or gadgets' text
  return svg;
}
