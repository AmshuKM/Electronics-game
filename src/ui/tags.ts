// Real buttons that sit on the posts and parts, and on the things in the room, so everything works by keyboard, touch and screen reader.
import { gaugeSays, type Says } from '../gadgets/gauge';
import { THINGS, type ThingId } from '../gadgets/house';
import { lower } from '../gadgets/shared';
import { meterShows, showMilliamps, showVolts, type Action, type Game } from '../game/game';
import { between, COLS, post, ROWS, type Placed, type PostId } from '../mat/board';
import type { Spot } from '../scene/matView';
import type { Stage } from '../scene/stage';
import type { Save } from '../save/record';
import { arrange, type Box } from './arrange';
import type { Hands } from './hands';
import { button } from './panel';

const place = (p: PostId) => (p.match(/\d+/g) ?? []).map(Number) as [number, number];
const nameOf = (g: Game, p: PostId) => { const [r, c] = place(p); return g.gadget.labels[p] ? `Post ${g.gadget.labels[p]}` : `Post, row ${r + 1}, column ${c + 1}`; };

interface PartTag { root: HTMLElement; main: HTMLButtonElement; tools: HTMLElement; move: HTMLButtonElement; current: HTMLButtonElement; placed: Placed; side: number }
/** Centred on a point, or with its near edge there: 1 puts it to the right, -1 to the left. */
const setPlace = (el: HTMLElement, at: { x: number; y: number } | null, side = 0) => { if (at) el.style.transform = `translate(${at.x}px, ${at.y}px) translate(${side * 50 - 50}%, -50%)`; };
const sized = (className: 'long' | 'short', text: string) => { const s = document.createElement('span'); s.className = className; s.textContent = text; return s; }; // small screens show only the short ones, and others only the long
const FRACTION: Partial<Record<Says, string>> = { 'a quarter': '\u00bc', half: '\u00bd', 'three quarters': '\u00be' };
const says = (g: Game, { a, b }: Placed) => gaugeSays(g.reading?.volts(a, b) ?? 0);
/** What a part's label says: "6", "68 ohm", "6800" and "4.5 V" on small screens, and what the gauge is showing. On a design brief there may be many side by side, so they're shorter still: "68", "2" and "Bigger". */
function wording(g: Game, placed: Placed, name: string): (string | Node)[] {
  if (placed.part.kind === 'gauge') { const now = says(g, placed), brief = FRACTION[now]; return [sized('long', 'Gauge: '), ...(brief ? [sized('long', now), sized('short', brief)] : [now])]; }
  if (!g.gadget.early) return name.split(/( ohm resistor| pack|Lamp |LED (?=\d))/).map((piece, i) => (i % 2 ? sized('long', piece.replace(' resistor', '')) : piece));
  return name.split(/\d{4}|\d,/.test(name) ? /( ohm resistor)/ : /(bulb | resistor| pack)/i).map((piece, i) => (i % 2 ? sized('long', piece) : piece));
}
/** Whether a part other than a wire stands upright between these two rows. */
const stands = (g: Game, row: number, col: number) => col >= 0 && col < COLS && g.board.placed.some(p => p.part.kind !== 'wire' && between(p, post(row, col), post(row + 1, col)));
/** Which side of an upright part its label goes: to the right, unless something stands there or the meter would be covered. */
function sideOf(g: Game, row: number, col: number): 1 | -1 {
  const last = col === COLS - 1, right = last ? row === ROWS - 2 : !stands(g, row, col + 1);
  return right ? 1 : col > 0 && !stands(g, row, col - 1) ? -1 : last ? -1 : 1;
}

/** How far out an upright part's label starts, for the wider ones, in gaps between posts. */
const CLEAR: Partial<Record<Placed['part']['kind'], number>> = { pack: 0.56, gauge: 0.42, motor: 0.4 };

const FLAT = 0.5; // how far above or below a part lying flat its label goes, in gaps between posts
/** Where a part's label could go on a mat the learner laid out, best first, as steps from the part's own middle. */
function spots({ part, a, b }: Placed, w: number, wide: number, tall: number): [x: number, y: number][] {
  if (place(a)[1] !== place(b)[1]) return part.kind === 'wire' || part.kind === 'switch' ? [[0, -FLAT * tall], [0, FLAT * tall], [0, 0]] : [[0, FLAT * tall], [0, -FLAT * tall], [0, 0]];
  const out = wide * (part.kind === 'bulb' ? 0.32 : 0.24) + w / 2, sides: [number, number][] = [[out, 0], [-out, 0]];
  return part.kind === 'pack' ? [[0, 0], ...sides] : [...sides, [0, 0]];
}

export function createTags(stage: Stage, tap: (spot: Spot) => void, send: (a: Action) => void) {
  const layer = document.getElementById('tags')!, view = stage.mat;
  const posts = Array.from({ length: ROWS * COLS }, (_, i) => post(Math.floor(i / COLS), i % COLS)).map(p => {
    const main = button('', 'post', () => tap({ post: p })), pill = document.createElement('span');
    pill.className = 'pill';
    main.append(pill);
    layer.append(main);
    return { p, main, pill };
  });
  const parts = new Map<string, PartTag>();
  let brief = false, scale = 0, chosen = new Map<string, [x: number, y: number]>(); // on a design brief, where each label goes, chosen again when the mat or its size changes

  function makePart(placed: Placed): PartTag {
    const id = placed.part.id, root = document.createElement('div'), tools = document.createElement('span');
    root.className = `part ${placed.part.kind}`;
    const main = button('', 'pill', () => tap({ part: id }));
    const move = button('Move', 'pill small move', () => { tools.hidden = !tools.hidden; });
    move.hidden = placed.part.kind !== 'switch';
    const current = button('Read current', 'pill small', () => send({ type: 'current', id }));
    tools.append(current, button('Lift off', 'pill small', () => send({ type: 'lift', id })), button('Turn round', 'pill small', () => send({ type: 'turn', id })));
    tools.hidden = true;
    tools.className = 'tools';
    root.append(main, move, tools);
    layer.append(root);
    return { root, main, tools, move, current, placed, side: 0 };
  }

  function show(g: Game, h: Hands) {
    const active = document.activeElement, had = [...parts.values()].find(t => t.root.contains(active));
    layer.classList.toggle('placing', !!h.holding);
    brief = !g.gadget.early;
    scale = 0;
    for (const { p, main, pill } of posts) {
      const label = g.gadget.labels[p], volts = g.shown[p], reading = volts === undefined ? '' : `${showVolts(volts)} V`;
      const unit = document.createElement('span'); // dropped on small screens, where labels sit close together
      unit.className = 'unit';
      unit.textContent = ' V';
      const number = volts === undefined ? '' : showVolts(volts);
      const lead = g.leads.red === p ? 'red' : g.leads.black === p ? 'black' : '';
      pill.replaceChildren(lead ? { red: '+', black: '\u2212' }[lead] : label && number ? `${label} ${number}` : label || number, ...(number ? [unit] : []));
      main.classList.toggle('red', lead === 'red');
      main.classList.toggle('black', lead === 'black');
      pill.hidden = !pill.textContent;
      main.classList.toggle('labelled', !!label);
      main.classList.toggle('live', !!reading && Math.abs(volts!) >= 0.05);
      main.classList.toggle('dead', !!reading && Math.abs(volts!) < 0.05);
      main.classList.toggle('first', h.first === p);
      const [row, col] = place(p);
      // the pill goes below when a part comes down onto this post from above, and to the left when another goes on down from it
      const above = stands(g, row - 1, col), both = above && stands(g, row, col);
      main.classList.toggle('below', above && !both);
      main.classList.toggle('left', both);
      main.classList.remove('right');
      main.setAttribute('aria-label', `${nameOf(g, p)}${reading ? `, ${reading}` : ''}${lead ? `, ${lead} lead` : ''}${h.first === p ? ', chosen' : ''}`);
    }

    const seen = new Set(g.board.placed.map(p => p.part.id));
    for (const [id, tag] of parts) if (!seen.has(id)) { tag.root.remove(); parts.delete(id); }
    for (const placed of g.board.placed) {
      const { part } = placed;
      let tag = parts.get(part.id);
      if (!tag) parts.set(part.id, (tag = makePart(placed)));
      tag.placed = placed;
      const [ar, ac] = place(placed.a), [br, bc] = place(placed.b);
      tag.side = part.kind !== 'wire' && ac === bc ? sideOf(g, Math.min(ar, br), ac) : 0;
      const ends = `from ${nameOf(g, placed.a)} to ${nameOf(g, placed.b)}`;
      const told = part.kind === 'wire' && !!part.fault && g.did.has('blamed'), { red, black } = g.leads, { text, unit } = meterShows(g);
      const name = part.kind === 'switch' ? `Switch: ${part.on ? 'on' : 'off'}` : part.kind === 'gauge' ? `Gauge: ${says(g, placed)}` : told ? 'Snapped' : part.name;
      const reading = g.through?.id === part.id ? `: ${showMilliamps(g.through.amps)} mA`
        : part.kind !== 'wire' && red && black && between(placed, red, black) && part.id in g.across ? `${part.kind === 'gauge' ? ',' : ':'} ${text}${unit && ` ${unit}`}` : '';
      if (brief && reading && part.kind !== 'wire') tag.main.replaceChildren(sized('long', `${name.replace(/^LED | ohm resistor$| pack$/g, '')}: `), reading.replace(/^: /, '')); // the leads show which part it is
      else tag.main.replaceChildren(...wording(g, placed, name), part.kind === 'gauge' ? sized('long', reading) : reading); // the gauge's words leave no room for it on a phone
      tag.main.setAttribute('aria-label', `${told ? 'Snapped wire' : name}${reading}, ${part.kind === 'led' || part.kind === 'gauge' ? 'plus side first, ' : ''}${ends}`);
      for (const b of [tag.move, ...tag.tools.querySelectorAll('button')]) b.setAttribute('aria-label', `${b.textContent} ${b === tag.current ? 'through ' : ''}${lower(part.name)}`);
      tag.current.hidden = !g.gadget.amps || part.kind !== 'wire';
      tag.root.classList.toggle('spanned', !!reading);
      tag.root.classList.toggle('match', h.holding?.kind === part.kind);
      tag.root.classList.toggle('told', told);
      if (part.kind === 'trimmer') tag.tools.hidden = true; // it opens a slider instead
      else if (part.kind !== 'switch') tag.tools.hidden = h.selected !== part.id;
      else if (h.holding) tag.tools.hidden = true;
    }
    // if the button they were on has gone, move to whatever is there now rather than losing their place
    if (had && active && (!active.isConnected || active.closest('[hidden]'))) {
      focus(had.placed, h);
    }
    follow();
  }

  /** Goes to a part's label, or to whatever is there now. */
  function focus({ part, a, b }: Placed, h: Hands) {
    // while something is in hand, only labels it could be swapped with can be seen
    const now = [...parts.values()].filter(t => !h.holding || t.placed.part.kind === h.holding.kind).find(t => t.placed.part.id === part.id || (t.placed.a === a && t.placed.b === b));
    (now?.main ?? posts.find(p => p.p === a)!.main).focus({ preventScroll: true });
  }

  /** Keeps every label on its own post or part. */
  function follow() {
    const first = view.where({ post: post(1, 0) }), across = view.where({ post: post(1, 1) }), down = view.where({ post: post(2, 0) });
    if (layer.hidden || !first || !across || !down) return;
    const wide = across.x - first.x, tall = down.y - first.y;
    layer.style.setProperty('--post', `${Math.max(32, Math.min(44, wide * 0.8, tall * 0.9))}px`);
    for (const { p, main } of posts) setPlace(main, view.where({ post: p }));
    const fresh = Math.abs(wide - scale) > 0.5;
    if (fresh && brief) choose(wide, tall);
    for (const { root, tools, placed, side: beside } of parts.values()) {
      const at = middle(placed);
      if (!at) continue;
      const [ar, ac] = place(placed.a), [br, bc] = place(placed.b);
      const found = chosen.get(placed.part.id);
      let side = beside;
      if (brief) {
        side = 0;
        if (found) { at.x += found[0]; at.y += found[1]; }
      } else if (placed.part.kind !== 'wire') {
        if (side) at.x += side * wide * (CLEAR[placed.part.kind] ?? 0.3);
        else if (ar === br) at.y += tall * (['pack', 'resistor'].includes(placed.part.kind) ? -0.62 : 0.55); // these go above, clear of their neighbours' labels
      } else if (root.classList.contains('told')) at.y -= tall * 0.42; // don't cover the break
      else if (root.classList.contains('spanned')) { // a reading goes outside the circuit, clear of the parts' labels
        if (ac === bc) {
          at.x += (side = ac > 0 && ac < COLS / 2 ? -1 : 1) * wide * 0.15;
          at.y -= tall * 0.62;
        } else if (ar === br) at.y += (ar < ROWS / 2 ? -1 : 1) * tall * 0.42;
      }
      setPlace(root, at, side);
      if (!tools.hidden) { // they hang below the label, kept inside the window
        const half = tools.offsetWidth / 2 + 6, middle = at.x + (side * root.offsetWidth) / 2;
        tools.style.left = `calc(50% + ${Math.max(half, Math.min(innerWidth - half, middle)) - middle}px)`;
      }
    }
    if (fresh) { placeLeads(); scale = wide; }
  }
  /** The middle of a part in the window. On a design brief it's worked out from its posts, so a label neither falls with a part being put down nor picks its place in mid-air. */
  function middle({ part, a, b }: Placed) {
    const [from, to] = brief && part.kind !== 'wire' ? [view.where({ post: a }), view.where({ post: b })] : [];
    return from && to ? { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 } : view.where({ part: part.id });
  }
  const boxOf = (el: HTMLElement): Box => { const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; };
  const toSide = (post: HTMLElement, side: string) => { post.classList.remove('below', 'left', 'right'); if (side) post.classList.add(side); };
  /** Puts each lead's mark on a side of its post where it covers no label, or as little as it can. */
  function placeLeads() {
    const leads = posts.filter(({ main }) => main.classList.contains('red') || main.classList.contains('black'));
    if (!leads.length) return;
    const labels = [...parts.values()].filter(t => t.placed.part.kind !== 'wire' || t.root.classList.contains('spanned')).flatMap(t => (t.move.hidden ? [t.main] : [t.main, t.move])).map(boxOf);
    const sides = leads.map(({ main }) => { const usual = ['below', 'left'].find(side => main.classList.contains(side)) ?? ''; return [usual, ...['', 'below', 'left', 'right'].filter(side => side !== usual)]; });
    const could = leads.map(({ main, pill }, i) => sides[i]!.map(side => { toSide(main, side); return boxOf(pill); }));
    arrange(could, labels).forEach((side, i) => toSide(leads[i]!.main, sides[i]![side]!));
  }
  /** Gives every label on a design brief a spot of its own. The switch chooses first, since it's used most, then upright parts, which have fewer places to go. */
  function choose(wide: number, tall: number) {
    const seen = [...parts.values()].filter(t => t.placed.part.kind !== 'wire' || t.root.classList.contains('spanned')), upright = (t: PartTag) => place(t.placed.a)[1] === place(t.placed.b)[1], order = (t: PartTag) => (t.placed.part.kind === 'switch' ? 0 : t.placed.part.kind === 'wire' ? 3 : upright(t) ? 1 : 2);
    seen.sort((a, b) => order(a) - order(b));
    const could = seen.map(({ root, placed }) => { const at = middle(placed) ?? { x: 0, y: 0 }, w = root.offsetWidth, h = root.offsetHeight; return spots(placed, w, wide, tall).map(([x, y]) => ({ x: at.x + x, y: at.y + y, w, h, step: [x, y] as [number, number] })); });
    const picked = arrange(could);
    chosen = new Map(seen.map((t, i) => [t.placed.part.id, could[i]![picked[i]!]!.step]));
  }
  stage.onFrame(follow);

  return { show, focus };
}

/** Labels on the things in the room. */
export function createThings(stage: Stage, pick: (thing: ThingId) => void) {
  const layer = document.getElementById('things')!;
  const tags = THINGS.map(({ id, name, brief }) => {
    const main = button(name[0]!.toUpperCase() + name.slice(1), 'pill', () => pick(id));
    layer.append(main);
    return { id, brief, main };
  });
  const follow = () => { if (!layer.hidden) for (const { id, main } of tags) setPlace(main, stage.room.where(id)); };
  stage.onFrame(follow);
  return {
    show(save: Save, next: ThingId | null, picked: ThingId | null) {
      for (const { id, brief, main } of tags) {
        const [not, is] = brief ? ['not made yet', 'made'] : ['broken', 'mended'], g = save.gadgets[id];
        main.setAttribute('aria-label', `${main.textContent}, ${!g?.fixed ? not : `${is} and ${g.on ? 'on' : 'off'}`}${id === next ? `, best to ${brief ? 'make' : 'mend'} next` : ''}`);
        main.setAttribute('aria-pressed', String(id === picked));
        main.classList.toggle('next', id === next);
      }
      follow();
    },
  };
}
