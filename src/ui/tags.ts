// Real buttons that sit on the posts and parts, and on the things in the room, so everything works by keyboard, touch and screen reader.
import { asOurs, gaugeSays, type Says } from '../gadgets/gauge';
import { cameBack, HOUSE, LIVING, type Place } from '../gadgets/house';
import { lower } from '../gadgets/shared';
import { meterShows, showMilliamps, showVolts, type Action, type Game } from '../game/game';
import { between, chipAt, COLS, isRail, legsOf, MINUS, PLUS, post, rowCol, ROWS, type Placed, type PostId } from '../mat/board';
import type { MatView, Spot } from '../scene/matView';
import type { RoomView } from '../scene/roomView';
import type { Stage } from '../scene/stage';
import type { Save } from '../save/record';
import { arrange, overlap, type Box } from './arrange';
import { swaps, type Hands } from './hands';
import { button } from './panel';

const nameOf = (g: Game, p: PostId) => { const [r, c] = rowCol(p); return isRail(p) ? `${p === PLUS ? 'Plus' : 'Minus'} rail` : g.gadget.labels[p] ? `Post ${g.gadget.labels[p]}` : `Post, row ${r + 1}, column ${c + 1}`; };
/** "leg 6 of the timer chip", for a post with one of its legs on it. */
const legAt = (g: Game, p: PostId) => { const chip = g.board.placed.find(q => q.part.kind === 'chip'), leg = chip ? legsOf(chip).indexOf(p) + 1 : 0; return leg ? `, leg ${leg} of the ${lower(chip!.part.name)}` : ''; };
const upright = ({ a, b }: Placed) => { const [, c] = rowCol(a), [, d] = rowCol(b); return c === d || isRail(a) !== isRail(b); };

interface PartTag { root: HTMLElement; main: HTMLButtonElement; tools: HTMLElement; move: HTMLButtonElement; current: HTMLButtonElement; placed: Placed; side: number }
/** Centred on a point, or with its near edge there: 1 puts it to the right, -1 to the left. */
const setPlace = (el: HTMLElement, at: { x: number; y: number } | null, side = 0) => { if (at) el.style.transform = `translate(${at.x}px, ${at.y}px) translate(${side * 50 - 50}%, -50%)`; };
const sized = (className: 'long' | 'short', text: string) => { const s = document.createElement('span'); s.className = className; s.textContent = text; return s; }; // small screens show only the short ones, and others only the long
const FRACTION: Partial<Record<Says, string>> = { 'a quarter': '\u00bc', half: '\u00bd', 'three quarters': '\u00be' };
const says = (g: Game, { a, b, part }: Placed) => gaugeSays(asOurs(g.reading?.volts(a, b) ?? 0, part.kind === 'gauge' ? part.full : undefined));
/** What a part's label says: "6", "68 ohm", "6800" and "4.5 V" on small screens, and what the gauge is showing. On a design brief there may be many side by side, so they're shorter still: "68", "2" and "Bigger". */
function wording(g: Game, placed: Placed, name: string): (string | Node)[] {
  if (placed.part.kind === 'gauge') { const now = says(g, placed), brief = FRACTION[now]; return [sized('long', 'Gauge: '), ...(brief ? [sized('long', now), sized('short', brief)] : [now])]; }
  const [, numbered] = /^Transistor (\d)$/.exec(name) ?? [];
  if (numbered) return ['Trans', sized('long', 'istor'), sized('short', '.'), ` ${numbered}`];
  if (g.gadget.rails) { const ohm = document.createElement('span'); ohm.className = 'ohm'; ohm.textContent = ' \u03a9'; return [name.replace(/ capacitor| chip| sensor$/, '').replace(' ohm resistor', ''), ...(/ ohm resistor$/.test(name) ? [ohm] : [])]; } // short on any screen, or it would reach over the part beside it. The ohm sign goes where there's no room for it
  if (!g.gadget.early) return name.split(/( ohm resistor| pack|Lamp |LED (?=\d))/).map((piece, i) => (i % 2 ? sized('long', piece.replace(' resistor', '')) : piece));
  return name.split(/\d{4}|\d,/.test(name) ? /( ohm resistor)/ : /(bulb | resistor| pack)/i).map((piece, i) => (i % 2 ? sized('long', piece) : piece));
}
/** Whether a part other than a wire stands upright between these two rows. */
const stands = (g: Game, row: number, col: number) => col >= 0 && col < COLS && g.board.placed.some(p => p.part.kind !== 'wire' && between(p, row < 0 ? PLUS : post(row, col), row === ROWS - 1 ? MINUS : post(row + 1, col)));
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
  if (!upright({ part, a, b })) return part.kind === 'wire' || part.kind === 'switch' ? [[0, -FLAT * tall], [0, FLAT * tall], [0, 0]] : [[0, FLAT * tall], [0, -FLAT * tall], [0, 0]];
  const out = wide * (part.kind === 'bulb' ? 0.32 : 0.24) + w / 2, sides: [number, number][] = [[out, 0], [-out, 0]];
  return part.kind === 'pack' ? [[0, 0], ...sides] : [...sides, [0, 0]];
}

/** finger: what to do as a button on the mat goes down, comes up, or gets a short press from a key. */
export interface Finger { down(id: string): void; up(id: string): void; tap(id: string): void }
const TIGHT = 36; // pixels between two rows. Any less, and labels have to be smaller to lie between them
/** The same on a mat with rails, which is busier: the battery's goes over the edge above its box, and an upright part's can sit a little higher or lower as well. */
function railSpots(p: Placed, w: number, wide: number, tall: number): [x: number, y: number][] {
  if (p.part.kind === 'pack') return [[0, -0.62 * tall]];
  const off = tall < TIGHT ? 0.5 : 0.42; // up against it, since the next row may have one as well. On a very small mat, half way between the rows
  if (!upright(p) && p.part.kind !== 'transistor') return p.part.kind === 'wire' ? spots(p, w, wide, tall) : [[0, -off * tall], [0, off * tall], ...(tall < TIGHT ? [-1, 1].flatMap((y): [number, number][] => [[-0.5 * wide, y * off * tall], [0.5 * wide, y * off * tall]]) : []), [0, 0]];
  const out = wide * ({ bulb: 0.32, motor: 0.4, gauge: 0.4, sounder: 0.34, capacitor: 0.3, button: 0.32, door: 0.34, transistor: 0.28, sensor: 0.3 } as Partial<Record<Placed['part']['kind'], number>>)[p.part.kind]! + w / 2 || wide * 0.22 + w / 2;
  return [0, 0.24, -0.24, 0.42, -0.42, 0.56, -0.56].flatMap((y): [number, number][] => [[out, y * tall], [-out, y * tall]]);
}

export function createTags(stage: Stage<MatView, unknown, string>, tap: (spot: Spot) => void, send: (a: Action) => void, finger: Finger) {
  const layer = document.getElementById('tags')!, view = { where: (spot: Spot) => stage.mat.where(spot) }; // the mat changes from room to room
  const posts = [PLUS, ...Array.from({ length: ROWS * COLS }, (_, i) => post(Math.floor(i / COLS), i % COLS)), MINUS].map(p => {
    const main = button('', isRail(p) ? 'post rail' : 'post', e => tap(meant(p, e))), pill = document.createElement('span');
    pill.className = 'pill';
    main.append(pill);
    layer.append(main);
    return { p, main, pill };
  });
  const parts = new Map<string, PartTag>();
  let brief = false, rails = false, full = false, waiting = false, clear = 0, scale = 0, chosen = new Map<string, [x: number, y: number]>(); // on a design brief, where each label goes, chosen again when the mat or its size changes

  // A phone's browser moves a touch to the nearest small button, and says it was there. This is where the finger really was
  let touch: PointerEvent | null = null;
  layer.addEventListener('pointerdown', e => { touch = e.pointerType === 'touch' ? e : null; }, true);
  const far = (p: PostId, x: number, y: number) => { const at = view.where({ post: p }); return !at ? 0 : isRail(p) ? Math.abs(y - at.y) : Math.hypot(x - at.x, y - at.y); };
  /** On a small screen the posts of a mat with rails leave its wires no room of their own. So a tap that's off a post's middle and its letter, and right on a wire, means the wire, unless a post is being waited for. */
  function meant(p: PostId, e: MouseEvent): Spot {
    const { clientX: x, clientY: y } = touch ?? e, wire = rails && !full && !waiting && e.detail && far(p, x, y) > clear && !document.elementFromPoint(x, y)?.closest('.post .pill') ? stage.mat.wireAt(x, y) : null;
    return wire ? { part: wire } : { post: p };
  }
  // and a finger right on a post's middle means that post, whatever label or lead's mark lies over it, or it could open the menu of a part beside it, and the next touch lift that off
  layer.addEventListener('click', e => {
    if (!rails || !touch || !e.detail) return;
    const { clientX: x, clientY: y } = touch, on = posts.find(({ p }) => !isRail(p) && far(p, x, y) <= clear), under = document.elementFromPoint(x, y), label = under?.closest<HTMLElement>('.part .pill'), at = label && boxOf(label);
    if (!on || on.main.contains(e.target as Node) || label?.closest('.tools, .move') || (at && Math.hypot(x - at.x, y - at.y) <= far(on.p, x, y) + 1)) return; // an open menu, or nearer the middle of a label
    e.stopPropagation();
    tap({ post: on.p });
  }, true);

  function makePart(placed: Placed): PartTag {
    const id = placed.part.id, root = document.createElement('div'), tools = document.createElement('span');
    root.className = `part ${placed.part.kind === 'chip' ? 'eight-legs' : placed.part.kind}`; // the buttons along the top are called chips already
    const main = button('', 'pill', () => { if (placed.part.kind !== 'button' || full) tap({ part: id }); });
    if (placed.part.kind === 'button') holdable(main, id);
    const move = button('Move', 'pill small move', () => { tools.hidden = !tools.hidden; });
    move.hidden = !['switch', 'door', 'button'].includes(placed.part.kind);
    const current = button('Read current', 'pill small', () => send({ type: 'current', id }));
    tools.append(current, button('Lift off', 'pill small', () => send({ type: 'lift', id })), button('Turn round', 'pill small', () => send({ type: 'turn', id })));
    tools.hidden = true;
    tools.className = 'tools';
    root.append(main, move, tools);
    layer.append(root);
    return { root, main, tools, move, current, placed, side: 0 };
  }

  /** A button that works for as long as it's held, by a finger, the mouse or the space bar. Enter, and a screen reader's click, are one short press. With something in hand it's only a place to put it. */
  function holdable(main: HTMLButtonElement, id: string) {
    let held = false, key = false;
    const up = () => { if (held) { held = false; finger.up(id); } };
    main.addEventListener('pointerdown', e => { if (full || e.button) return; held = true; try { main.setPointerCapture(e.pointerId); } catch { /* it has gone already */ } finger.down(id); });
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) main.addEventListener(end, up);
    main.addEventListener('contextmenu', e => e.preventDefault()); // a long press on a phone
    main.addEventListener('keydown', e => { if (e.key !== ' ' || full) return; e.preventDefault(); if (!e.repeat && !key) { key = true; finger.down(id); } });
    const keyUp = () => { if (key) { key = false; finger.up(id); } };
    main.addEventListener('keyup', e => { if (e.key === ' ' && !full) { e.preventDefault(); keyUp(); } });
    main.addEventListener('blur', keyUp);
    main.addEventListener('click', e => { if (!full && !e.detail && !held) finger.tap(id); });
  }

  function show(g: Game, h: Hands) {
    const active = document.activeElement, had = [...parts.values()].find(t => t.root.contains(active));
    layer.classList.toggle('placing', !!h.holding || !!h.lead);
    rails = !!g.gadget.rails;
    brief = !g.gadget.early || rails;
    full = !!h.holding || !!h.lead;
    waiting = !!g.leads.red && !g.leads.black;
    scale = 0;
    for (const { p, main, pill } of posts) {
      if (isRail(p)) main.hidden = !rails;
      const label = g.gadget.labels[p], volts = g.shown[p], reading = volts === undefined ? '' : `${showVolts(volts)} V`;
      const unit = document.createElement('span'); // dropped on small screens, where labels sit close together
      unit.className = 'unit';
      unit.textContent = ' V';
      const number = volts === undefined ? '' : showVolts(volts);
      const lead = g.leads.red === p ? 'red' : g.leads.black === p ? 'black' : g.leads.blue === p ? 'blue' : '', second = lead !== 'blue' && g.leads.blue === p;
      pill.replaceChildren(lead ? `${label ? `${label} ` : ''}${{ red: '+', black: '\u2212', blue: '2' }[lead]}${second ? ' 2' : ''}` : label && number ? `${label} ${number}` : label || number, ...(number ? [unit] : []));
      main.classList.toggle('red', lead === 'red');
      main.classList.toggle('black', lead === 'black');
      main.classList.toggle('blue', lead === 'blue');
      pill.hidden = !pill.textContent;
      main.classList.toggle('labelled', !!label);
      main.classList.toggle('live', !!reading && Math.abs(volts!) >= 0.05);
      main.classList.toggle('dead', !!reading && Math.abs(volts!) < 0.05);
      main.classList.toggle('first', h.first === p);
      main.classList.toggle('leg1', h.holding?.kind === 'chip' && chipAt(p) === p);
      main.classList.toggle('off', h.holding?.kind === 'chip' && chipAt(p) !== p);
      const [row, col] = rowCol(p);
      // the pill goes below when a part comes down onto this post from above, and to the left when another goes on down from it
      const above = stands(g, row - 1, col), both = above && stands(g, row, col);
      main.classList.toggle('below', above && !both);
      main.classList.toggle('left', both);
      main.classList.remove('right');
      main.setAttribute('aria-label', `${nameOf(g, p)}${legAt(g, p)}${reading ? `, ${reading}` : ''}${lead ? `, ${lead} lead` : ''}${second ? ', blue lead' : ''}${h.first === p ? ', chosen' : ''}`);
    }

    const seen = new Set(g.board.placed.map(p => p.part.id));
    for (const [id, tag] of parts) if (!seen.has(id)) { tag.root.remove(); parts.delete(id); }
    for (const placed of g.board.placed) {
      const { part } = placed;
      let tag = parts.get(part.id);
      if (!tag) parts.set(part.id, (tag = makePart(placed)));
      tag.placed = placed;
      const [ar, ac] = rowCol(placed.a), [br, bc] = rowCol(placed.b);
      tag.side = part.kind !== 'wire' && ac === bc ? sideOf(g, Math.min(ar, br), ac) : 0;
      const ends = part.kind === 'transistor' ? `middle leg on ${nameOf(g, placed.a)}, facing ${nameOf(g, placed.b)}, third leg on ${nameOf(g, legsOf(placed)[2]!)}` : part.kind === 'chip' ? `leg 1 on ${nameOf(g, placed.a)}` : `from ${nameOf(g, placed.a)} to ${nameOf(g, placed.b)}`;
      const told = part.kind === 'wire' && !!part.fault && g.did.has('blamed'), { red, black } = g.leads, { text, unit } = meterShows(g);
      const boxed = rails && part.kind === 'pack', name = part.kind === 'switch' ? `Switch: ${part.on ? 'on' : 'off'}` : boxed ? `Battery: ${part.off ? 'off' : 'on'}` : part.kind === 'door' ? `Door: ${part.open ? 'open' : 'shut'}` : part.kind === 'gauge' ? `Gauge: ${says(g, placed)}` : told ? 'Snapped' : part.name;
      const reading = rails ? '' : g.through?.id === part.id ? `: ${showMilliamps(g.through.amps)} mA`
        : part.kind !== 'wire' && red && black && between(placed, red, black) && part.id in g.across ? `${part.kind === 'gauge' ? ',' : ':'} ${text}${unit && ` ${unit}`}` : '';
      if (brief && reading && part.kind !== 'wire') tag.main.replaceChildren(sized('long', `${name.replace(/^LED | ohm resistor$| pack$/g, '')}: `), reading.replace(/^: /, '')); // the leads show which part it is
      else tag.main.replaceChildren(...wording(g, placed, name), part.kind === 'gauge' ? sized('long', reading) : reading); // the gauge's words leave no room for it on a phone
      tag.main.setAttribute('aria-label', `${told ? 'Snapped wire' : name}${boxed ? `, ${part.name}` : part.kind === 'button' && part.down ? ', held down' : ''}${reading}, ${['led', 'gauge', 'diode'].includes(part.kind) || (part.kind === 'capacitor' && part.farads > 1e-6) ? 'plus side first, ' : ''}${ends}`);
      for (const b of [tag.move, ...tag.tools.querySelectorAll('button')]) b.setAttribute('aria-label', `${b.textContent} ${b === tag.current ? 'through ' : ''}${lower(part.name)}`);
      tag.current.hidden = !g.gadget.amps || part.kind !== 'wire';
      (tag.tools.lastElementChild as HTMLElement).hidden = part.kind === 'chip'; // it only goes in one way round
      tag.root.classList.toggle('boxed', boxed);
      tag.root.classList.toggle('down', part.kind === 'button' && part.down);
      tag.root.classList.toggle('spanned', !!reading);
      tag.root.classList.toggle('match', !!h.holding && swaps(g, h.holding, part.kind));
      tag.root.classList.toggle('told', told);
      if (part.kind === 'trimmer' || part.kind === 'sensor' || boxed) tag.tools.hidden = true; // it opens a slider instead, or it's the battery box, which stays where it is
      else if (tag.move.hidden) tag.tools.hidden = h.selected !== part.id;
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
    layer.classList.toggle('tight', rails && tall < TIGHT);
    clear = 0.3 * Math.min(wide, tall);
    layer.style.setProperty('--post', `${Math.max(32, Math.min(44, wide * 0.8, tall * 0.9))}px`);
    for (const { p, main } of posts) if (isRail(p)) { if (rails) placeRail(p, main, wide); } else setPlace(main, view.where({ post: p }));
    const fresh = Math.abs(wide - scale) > 0.5;
    if (fresh && brief) choose(wide, tall);
    for (const { root, tools, placed, side: beside } of parts.values()) {
      const at = middle(placed);
      if (!at) continue;
      const [ar, ac] = rowCol(placed.a), [br, bc] = rowCol(placed.b);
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
      if (!tools.hidden) { // they hang below the label, kept inside the window and clear of the buttons that zoom
        const half = tools.offsetWidth / 2 + 6, middle = at.x + (side * root.offsetWidth) / 2, zoom = [...document.querySelectorAll('#zoom button:not([hidden])')].map(b => b.getBoundingClientRect()).filter(r => r.width && r.bottom > at.y && r.top < at.y + 20 + tools.offsetHeight);
        tools.style.left = `calc(50% + ${Math.max(half, Math.min(Math.min(innerWidth, ...zoom.map(r => r.left)) - half, middle)) - middle}px)`;
      }
    }
    if (fresh) { placeLeads(); scale = wide; }
  }
  /** The middle of a part in the window. On a design brief it's worked out from its posts, so a label neither falls with a part being put down nor picks its place in mid-air. */
  function middle({ part, a, b }: Placed) {
    if (rails && part.kind === 'chip') { const l = legsOf({ part, a, b }), from = view.where({ post: l[0]! }), to = view.where({ post: l[6]! }); return from && to && { x: (from.x + to.x) / 2 + (to.x - from.x) * 0.25, y: (from.y + to.y) / 2 }; }
    if (rails && part.kind === 'transistor') return view.where({ post: a });
    if (rails && part.kind !== 'pack' && part.kind !== 'wire') { const from = endOf(a, b), to = endOf(b, a); return from && to && { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }; }
    if (rails) return view.where({ part: part.id });
    const [from, to] = brief && part.kind !== 'wire' ? [view.where({ post: a }), view.where({ post: b })] : [];
    return from && to ? { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 } : view.where({ part: part.id });
  }
  /** Where a part's end is in the window. On a rail it's straight above or below its other end. */
  function endOf(p: PostId, other: PostId) {
    const here = view.where({ post: p }), there = isRail(p) ? view.where({ post: other }) : null;
    return here && there ? { x: there.x, y: here.y } : here;
  }
  /** What a label on a mat with rails mustn't cover: any part, or it would seem to name that one, any post, which count three times over, the rails, and the edges of the window. */
  function inTheWay(wide: number, tall: number): Box[] {
    const bodies = [...parts.values()].filter(t => t.placed.part.kind !== 'wire').flatMap(({ placed }) => {
      const at = middle(placed), { kind } = placed.part;
      return at ? [{ ...at, w: wide * (kind === 'chip' ? 3.4 : kind === 'pack' ? 1.3 : 0.4), h: tall * (kind === 'chip' ? 0.6 : kind === 'pack' ? 0.3 : 0.5) }] : [];
    });
    const feet = posts.filter(({ p }) => !isRail(p)).flatMap(({ p }) => { const at = view.where({ post: p }); return at ? [{ ...at, w: 14, h: 14 }] : []; }); // the middle of each post, so that it can always be tapped
    const letters = posts.filter(({ main, pill }) => main.classList.contains('labelled') && !pill.hidden).map(({ pill }) => boxOf(pill));
    const bars = [PLUS, MINUS].flatMap(p => { const at = view.where({ post: p }); return at ? [{ x: at.x, y: at.y, w: 1e4, h: 10 }] : []; });
    return [...bodies, ...feet, ...feet, ...feet, ...letters, ...letters, ...bars, { x: -500, y: 0, w: 1006, h: 1e4 }, { x: innerWidth + 500, y: 0, w: 1006, h: 1e4 }];
  }
  /** A rail's button is as long as the rail. Its lead's mark goes where the lead does. */
  function placeRail(p: PostId, main: HTMLElement, wide: number) {
    const lead = view.where({ post: p }), row = p === PLUS ? 0 : ROWS - 1, first = view.where({ post: post(row, 0) }), last = view.where({ post: post(row, COLS - 1) });
    if (!lead || !first || !last) return;
    const x = (first.x + last.x) / 2;
    main.style.setProperty('--rail', `${last.x - first.x + wide * 0.8}px`);
    main.style.setProperty('--at', `${lead.x - x}px`);
    setPlace(main, { x, y: lead.y });
  }
  const boxOf = (el: HTMLElement): Box => { const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; };
  const toSide = (post: HTMLElement, side: string) => { post.classList.remove('below', 'left', 'right'); if (side) post.classList.add(side); };
  /** Puts each of these posts' marks on a side of its post where it covers nothing here, or as little as it can. */
  function turn(marks: typeof posts, clearOf: Box[]) {
    const sides = marks.map(({ main }) => { const usual = ['below', 'left'].find(side => main.classList.contains(side)) ?? ''; return [usual, ...['', 'below', 'left', 'right'].filter(side => side !== usual)]; });
    const could = marks.map(({ main, pill }, i) => sides[i]!.map(side => { toSide(main, side); return boxOf(pill); }));
    arrange(could, clearOf).forEach((side, i) => toSide(marks[i]!.main, sides[i]![side]!));
  }
  function placeLeads() {
    const isLead = ({ main }: (typeof posts)[number]) => ['red', 'black', 'blue'].some(lead => main.classList.contains(lead)), leads = posts.filter(isLead);
    const labels = [...parts.values()].filter(t => t.placed.part.kind !== 'wire' || t.root.classList.contains('spanned')).flatMap(t => (t.move.hidden ? [t.main] : [t.main, t.move])).map(boxOf);
    turn(leads, labels);
    if (!rails) return;
    const names = [...parts.values()].filter(t => !['wire', 'chip'].includes(t.placed.part.kind)).map(t => boxOf(t.main)); // a chip's name isn't written on it, so a letter can be
    const under = posts.filter(x => !isLead(x) && x.main.classList.contains('labelled') && !x.pill.hidden && names.some(box => overlap(box, boxOf(x.pill)) > 0));
    for (const letter of under) turn([letter], [...labels, ...posts.filter(x => x !== letter).flatMap(({ p, main }) => { const foot = { ...boxOf(main), h: 20, ...(!isRail(p) && { w: 20 }) }; return [foot, foot, foot]; })]); // a tap on a letter has to be a tap on its own post
  }
  /** Gives every label on a design brief a spot of its own. The switch chooses first, since it's used most, then upright parts, which have fewer places to go. */
  function choose(wide: number, tall: number) {
    const seen = [...parts.values()].filter(t => t.placed.part.kind !== 'wire' || t.root.classList.contains('spanned')).filter(t => t.placed.part.kind !== 'chip'), order = (t: PartTag) => (['switch', 'button', 'door'].includes(t.placed.part.kind) ? 0 : t.placed.part.kind === 'wire' ? 3 : upright(t.placed) ? 1 : 2);
    seen.sort((a, b) => order(a) - order(b));
    const taken = rails ? inTheWay(wide, tall) : [], lay = () => {
      const could = seen.map(({ root, placed }) => { const at = middle(placed) ?? { x: 0, y: 0 }, w = root.offsetWidth, h = root.offsetHeight; return (rails ? railSpots(placed, w, wide, tall) : spots(placed, w, wide, tall)).map(([x, y]) => ({ x: at.x + x, y: at.y + y, w, h, step: [x, y] as [number, number] })); });
      return arrange(could, taken, rails ? 3 : 0).map((best, i) => could[i]![best]!);
    };
    for (const { root } of seen) root.classList.remove('bare');
    let picked = lay();
    if (rails) for (let again = 0; again < 2; again++) { // where a resistor's label covers something, it goes without its ohm sign, and then there may be room for all of them
      const bare = seen.filter((t, i) => t.root.querySelector('.ohm') && !t.root.classList.contains('bare') && [...taken, ...picked.filter((_, j) => j !== i)].some(box => overlap(box, picked[i]!) > 0));
      if (!bare.length) break;
      for (const { root } of bare) root.classList.add('bare');
      picked = lay();
    }
    chosen = new Map(seen.map((t, i) => [t.placed.part.id, picked[i]!.step]));
  }
  stage.onFrame(follow);

  return { show, focus };
}

/** Labels on the things in the room. */
/** What's so of a thing in the room, for whoever can't see it. */
const stateOf = (save: Save, thing: { id: string; brief?: true; back?: object; plays?: object }) => { const g = save.gadgets[thing.id], [not, is] = thing.brief ? ['not made yet', 'made'] : ['broken', 'mended']; return !g?.fixed ? not : thing.plays ? is! : thing.back && cameBack(save) ? `${g.on ? 'on' : 'off'}, but dim` : `${is} and ${g.on ? 'on' : 'off'}`; };
export function createThings(stage: Stage<unknown, RoomView<string>, string>, pick: (thing: string) => void) {
  const layer = document.getElementById('things')!;
  const make = ({ things, doors }: Place) => [...things, ...doors.map(d => ({ id: d.id, name: HOUSE.find(r => r.id === d.to)!.name, door: true as const }))].map(thing => {
    const { id, name } = thing;
    const main = button(name[0]!.toUpperCase() + name.slice(1), 'pill', () => pick(id));
    layer.append(main);
    return { ...thing, main };
  });
  let place = LIVING, tags = make(place);
  const follow = () => { if (!layer.hidden) for (const { id, main } of tags) setPlace(main, stage.room.where(id)); };
  stage.onFrame(follow);
  return {
    show(save: Save, next: string | null, picked: string | null, now: Place = LIVING) {
      if (now !== place) { layer.replaceChildren(); layer.setAttribute('aria-label', `The ${now.name}`); tags = make((place = now)); }
      for (const thing of tags) {
        const { id, main } = thing;
        main.setAttribute('aria-pressed', String(id === picked));
        if ('door' in thing) { main.setAttribute('aria-label', `${main.textContent} door`); continue; }
        main.setAttribute('aria-label', `${main.textContent}, ${stateOf(save, thing)}${id === next ? `, best to ${thing.brief ? 'make' : 'mend'} next` : ''}`);
        main.classList.toggle('next', id === next);
      }
      follow();
    },
  };
}
