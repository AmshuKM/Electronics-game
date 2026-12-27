// The card that tells the story, the tray of parts, and everything along the top. In the room, only the card and some buttons.
import { gaugeSays } from '../gadgets/gauge';
import type { RoomCard } from '../gadgets/house';
import { lower } from '../gadgets/shared';
import { STRIPE_COLOURS, stripes } from '../gadgets/stripes';
import { helpFor, meterShows, read, readouts, showOhms, stepOf, tooMany, type Action, type Game, type Gadget } from '../game/game';
import { cellsIn, isSmallPack, mostOf, SENSES, TRIMMER_STEP, type Part, type Placed } from '../mat/board';
import type { Rect } from '../scene/camera';
import { MOST, type Zoom } from '../scene/zoom';
import { swaps, type Hands } from './hands';
import { schematic, type Symbols } from './schematic';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export function button(label: string, className: string, onClick: (e: MouseEvent) => void): HTMLButtonElement {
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

interface Does {
  send(a: Action): void; hold(p: Part | null): void; test(): void; leave(): void; pen(): void; // pen: takes the blue lead in hand, or off the mat
  act(does: RoomCard['buttons'][number]['does'], thing: string): void; startOver(): void; setSound(on: boolean): void; flip(): void; step(times: number): void; whole(): void;
}

/** A slider for something that turns or senses: how far it goes, unless this gadget only needs some of that, where it is, what it's called, what that is in words, and what moving it does. */
function sliderFor(part: Part, { slider, air }: Pick<Gadget, 'slider' | 'air'>): { least?: number; most: number; step: number; at: number; name: string; does: string; says: string; to(at: number, held?: true): Action } {
  const { id } = part;
  if (part.kind !== 'sensor') {
    const most = part.kind === 'trimmer' ? mostOf(part) : 0, ohms = part.kind === 'trimmer' ? part.ohms : 0, name = most > 5000 ? 'Dial' : 'Trimmer';
    return { most, step: Math.max(TRIMMER_STEP, most / 100), at: ohms, name, does: `Turn the ${name.toLowerCase()}`, says: most > 5000 ? `${showOhms(ohms)} ohms.` : `${Math.round((ohms / most) * 100)} percent round.`, to: (at, held) => ({ type: 'set', id, ohms: at, ...(held && { held }) }) };
  }
  const { least, most } = SENSES[part.of], { level } = part, to = (level: number, held?: true): Action => ({ type: 'sense', id, level, ...(held && { held }) });
  if (part.of === 'warmth') return { most, step: 1, ...slider, at: level, name: 'Warmth', does: 'Warm the sensor, or cool it', says: `${air ? 'about ' : ''}${Number(level.toFixed(1))} \u00b0C.`, to };
  if (part.of === 'weight') return { most, step: 0.1, at: level, name: 'Weight', does: 'Put more on the pan, or take some off', says: `${level.toFixed(1)} kg.`, to };
  const times = most / least, LIGHT: [number, string][] = [[0.5, 'Dark'], [5, 'Nearly dark'], [40, 'Dusk'], [200, 'A dim room'], [500, 'A bright room'], [Infinity, 'Daylight']]; // by how many times brighter, as eyes judge it
  return { most: 100, step: 1, at: Math.round((100 * Math.log(level / least)) / Math.log(times)), name: 'Light', does: 'Light the sensor, or shade it', says: `${LIGHT.find(([lux]) => level < lux)![1]}.`, to: (at, held) => to(at === 100 ? most : least * times ** (at / 100), held) };
}

export function createPanel({ send, hold, test, leave, pen, act, startOver, setSound, flip, step, whole }: Does) {
  const card = $('card'), title = $('title'), body = $('body'), message = $('message'), choices = $('choices'), fixes = $('fixes');
  const tray = $('tray'), holding = $('holding'), held = $('held');
  $('stuck').addEventListener('click', () => send({ type: 'stuck' }));
  $('walk').addEventListener('click', () => send({ type: 'walk', on: $('walk').dataset.does === 'on' }));
  $('again').addEventListener('click', () => send({ type: 'again' }));
  $('back').addEventListener('click', leave);
  $('flip').addEventListener('click', flip);
  $('test').addEventListener('click', test);
  $('zoom-in').addEventListener('click', () => step(1.5));
  $('zoom-out').addEventListener('click', () => step(1 / 1.5));
  $('full').addEventListener('click', whole);
  $('sound').addEventListener('click', () => setSound($('sound').classList.contains('off')));
  for (const id of ['start-over', 'about']) {
    const dialog = $<HTMLDialogElement>(id), [close, agree] = dialog.querySelectorAll('button');
    $(`ask-${id}`).addEventListener('click', () => dialog.showModal());
    close!.addEventListener('click', () => dialog.close());
    agree?.addEventListener('click', () => { dialog.close(); startOver(); });
  }
  $('put-back').addEventListener('click', () => hold(null));

  // The trimmer's slider. Until it's let go, only the circuit changes, so the card can't move it from under a finger.
  const slide = $<HTMLInputElement>('slide'), turning = $('turning');
  let knob: Placed | null = null, turns: Gadget | null = null, sliding = '', key = false; // sliding: the trimmer that's still held. key: an arrow key is down, and browsers send "change" at every step of it
  const letGo = () => { const was = sliding; sliding = ''; if (was && knob) send(sliderFor(knob.part, turns!).to(Number(slide.value))); };
  slide.addEventListener('input', () => { if (knob) { sliding = knob.part.id; send(sliderFor(knob.part, turns!).to(Number(slide.value), true)); } });
  slide.addEventListener('change', () => { if (!key) letGo(); });
  slide.addEventListener('keydown', () => { key = true; });
  for (const [on, type] of [[slide, 'keyup'], [slide, 'blur'], [slide, 'pointercancel'], [window, 'blur']] as const) on.addEventListener(type, () => { key = false; letGo(); });
  addEventListener('click', letGo, true); // another finger has pressed something, and on some phones nothing else says so
  $('lift-trimmer').addEventListener('click', () => { if (knob) send({ type: 'lift', id: knob.part.id }); });
  $('done').addEventListener('click', () => hold(null));

  let stepShown = '', trayShown = '', inHand: Part | null = null, extra: Symbols | undefined; // extra: how the parts of a mat with rails are drawn
  /** The tile a part goes back to: its own if it came with the gadget, otherwise the spare it's one of. */
  const tileOf = (part: Part) => {
    const tiles = [...tray.children] as HTMLElement[];
    return tiles.find(b => b.dataset.id === `old:${part.id}`) ?? tiles.find(b => b.dataset.id === part.id.replace(/-\w+$/, '')) ?? tiles[0];
  };

  /** Fills in the card, and announces it if it's new. */
  function showCard(id: string, { heading, words, note = '' }: { heading: string; words: string; note?: string }, buttons: [label: string, act: () => void, main?: boolean][]) {
    const key = [id, heading, words, ...buttons.map(b => b[0])].join('|');
    if (key === stepShown) return;
    const focused = document.activeElement, was = [...choices.children].indexOf(focused!), isFirst = stepShown === '', hadFocus = card.contains(focused), same = title.textContent === heading;
    stepShown = key;
    title.textContent = heading;
    body.replaceChildren(...rich(words));
    $('note').textContent = note;
    if (!isFirst) $('announce').textContent = [`${heading}.`, note, words.replaceAll('**', '')].filter(Boolean).join(' ');
    choices.replaceChildren(...buttons.map(([label, act, main]) => button(label, main ? 'choice main' : 'choice', act)));
    card.scrollTop = 0;
    // the button they pressed has gone, so don't drop them at the top of the page
    if (hadFocus) ((same && (choices.children[was] as HTMLElement | undefined)) || title).focus();
  }

  /** What's been found out so far. A new line is read out, and given back so that it can be scrolled to. */
  function showNotebook(lines: string[]): Element | null {
    const list = $('notebook'), was = [...list.children].map(li => li.textContent!);
    list.hidden = !lines.length;
    if (lines.join('|') === was.join('|')) return null;
    const fresh = lines.filter(l => !was.includes(l));
    list.replaceChildren(...lines.map(l => { const li = document.createElement('li'); li.textContent = l; return li; }));
    if (!fresh.length || (!was.length && fresh.length > 1)) return null; // it's only the same mat again
    write(fresh);
    return list.lastElementChild;
  }
  /** Scrolls the card as far as it takes to see this, above the row that stays in view under it. */
  function bring(line: Element) {
    if (getComputedStyle(line).position === 'fixed') return;
    const { top, bottom } = line.getBoundingClientRect(), above = top - card.getBoundingClientRect().top - 8, below = bottom + 14 - $('foot').getBoundingClientRect().top;
    if (above < 0) card.scrollTop += above; else if (below > 0) card.scrollTop += Math.min(below, above);
  }
  const write = (fresh: string[]) => { $('announce').textContent = `Written down: ${fresh.join(' ')}`; };

  /** Shows what belongs in the room or on the mat, and hides the rest, from the keyboard too. */
  function showPlace(where: 'room' | 'mat') {
    for (const el of document.querySelectorAll<HTMLElement>('[data-in]')) el.hidden = el.dataset.in !== where;
  }
  /** The back is for looking, so nothing that changes the mat can be reached while it's up. */
  function showBack(g: Game | null, flipped: boolean) {
    const back = $('back-of-mat'), button = $('flip');
    if (g) button.hidden = !g.gadget.flips;
    if (flipped) $('tags').hidden = true;
    $('shelf').inert = flipped;
    if (g && flipped) back.innerHTML = schematic(g.board, g.reading, 'schematic', extra); // numbers and fixed words only
    if (back.hidden === !flipped) return;
    back.hidden = !flipped;
    document.body.classList.toggle('flipped', flipped);
    button.textContent = flipped ? 'Flip back' : 'Flip';
    if (g) $('announce').textContent = flipped ? "This is the back of the mat: the same circuit in symbols, just for looking at." : 'This is the front of the mat.';
  }
  const away = new Set<string>(); // messages that have been put away. On a mat with rails, one can lie over the tray. They stay away however often the mat is drawn again
  let anew = false; // something has just been said, even if it's what was said before
  const tell = (text: string) => { const now = away.has(text) ? '' : text; if (message.textContent !== now) message.textContent = now; };
  const putAway = () => { if (document.body.classList.contains('railed') && message.textContent) { away.add(message.textContent); message.textContent = ''; } };
  /** Something is about to be said on purpose, so it's shown even if the same words were put away. With no words given, whatever the game said before is over. */
  const saying = (words?: string) => { anew = true; if (words) away.delete(words); else away.clear(); };
  message.addEventListener('click', putAway);

  function showTray(g: Game) {
    const other = !g.gadget.oldMeter?.(g) ? '' : g.meter === 'old' ? 'Modern meter' : "Grandad's meter", lead = !g.gadget.fine ? '' : g.leads.blue ? 'Blue lead off' : 'Blue lead';
    const tiles = [
      ...g.gadget.spares.map(s => ({ id: s.id, label: s.label, part: s.make(), take: s.make })),
      // "old:", because an original can share its id with the spare that replaces it
      ...g.aside.map(p => ({ id: `old:${p.id}`, label: `Old ${lower(p.name)}`, part: p, take: () => p })),
    ];
    const key = [g.gadget.id, other, lead, ...tiles.map(t => t.id + t.label)].join();
    if (key === trayShown) return;
    trayShown = key;
    const meter = tray.querySelector('[data-id="meter"]'), wasOnMeter = !!meter && meter === document.activeElement, wasOnLead = (document.activeElement as HTMLElement | null)?.dataset.id === 'blue';
    tray.replaceChildren(...tiles.map(t => {
      const b = button('', 'tile', () => {
        if (b.getAttribute('aria-pressed') === 'true') return hold(null);
        hold(t.take());
      });
      b.dataset.id = t.id;
      b.append(icon(t.part, extra), t.label);
      return b;
    }));
    if (lead) {
      const blue = button('', 'tile', pen);
      blue.dataset.id = 'blue';
      blue.append(picture(extra?.lead(ink) ?? ''), lead);
      tray.prepend(blue);
      if (wasOnLead) blue.focus();
    }
    if (!other) return;
    const swap = button('', 'tile', () => send({ type: 'meter' }));
    swap.dataset.id = 'meter';
    swap.setAttribute('aria-label', `Swap to ${other[0] === 'M' ? lower(other) : other}`);
    swap.append(picture(METERS[g.meter === 'old' ? 'modern' : 'old']), other);
    tray.prepend(swap);
    if (!meter) tray.scrollLeft = 0; // it has just come out, so let it be seen
    if (wasOnMeter) swap.focus();
  }

  /** The slider for a trimmer, in the tray's place, with what the gauge and the meter say. True if focus was in it and it has just closed. In the room there's no game, and nothing to turn. */
  function showTurning(g: Game | null, placed: Placed | null): boolean {
    const opening = !!placed && placed.part.id !== knob?.part.id, left = !placed && turning.contains(document.activeElement);
    knob = placed;
    turns = g && g.gadget;
    turning.hidden = !placed;
    tray.style.visibility = placed ? 'hidden' : ''; // it keeps its place, so nothing on the mat moves
    if (opening) card.style.minHeight = `${card.offsetHeight}px`; // on a phone the slider sits on the card, so a shorter card would move it from under a thumb
    if (!placed) card.style.minHeight = '';
    if (!g || !placed) return left;
    const slider = sliderFor(placed.part, g.gadget), gauges = g.board.placed.filter(p => p.part.kind === 'gauge').map(p => gaugeSays(g.reading?.volts(p.a, p.b) ?? 0)), { text, unit } = meterShows(g);
    const says = g.gadget.rails ? [`${slider.name}: ${slider.says}`] : [gauges.length ? `Gauge: ${gauges.join(', ')}.` : '', g.leads.red && g.leads.black ? `Meter: ${text}${unit && ` ${unit}`}.` : ''].filter(Boolean), words = g.gadget.rails ? '' : says.join(' '); // a mat with rails has its meter on show
    $('turned').replaceChildren(...(says.length ? says : ['Trimmer']).flatMap((text, i) => { const whole = document.createElement('span'); whole.textContent = text; return i ? [' ', whole] : [whole]; })); // each stays on one line
    if (opening) { slide.min = String(slider.least ?? 0); slide.max = String(slider.most); slide.step = String(slider.step); slide.setAttribute('aria-label', slider.does); turning.setAttribute('aria-label', slider.name); }
    slide.setAttribute('aria-valuetext', `${slider.says} ${words}`.trim());
    if (Number(slide.value) !== slider.at) slide.value = String(slider.at);
    if (opening) slide.focus({ preventScroll: true });
    return false;
  }

  return {
    showTurning, putAway, saying,
    showRoom({ title: heading, body: words, note, buttons }: RoomCard, say: string) {
      document.body.classList.remove('railed'); card.classList.remove('open', 'asks');
      showPlace('room');
      showBack(null, false);
      showTurning(null, null);
      showCard('room', { heading, words, note }, buttons.map(b => [b.label, () => act(b.does, b.thing), ['open', 'go', 'play', 'mat'].includes(b.does)]));
      fixes.replaceChildren();
      fixes.dataset.for = '';
      tell(say);
    },

    showMat(g: Game, h: Hands, say: string, flipped: boolean, symbols?: Symbols) {
      extra = symbols;
      document.body.classList.toggle('railed', !!g.gadget.rails);
      showPlace('mat');
      showBack(g, flipped);
      const step = stepOf(g), open = !!step.open?.(g), { walk, says } = helpFor(g), stepWas = stepShown;
      card.classList.toggle('open', open); card.classList.toggle('asks', !!g.gadget.walks); // asks: its answers, and the row under them, stay in view however long it gets
      showCard(`${g.gadget.id} ${step.id}`, { heading: read(step.title, g), words: read(step.body, g), ...(open && { note: g.gadget.note }) }, (step.choices ?? []).map((c, index) => [c.label, () => send({ type: 'choose', index })]));
      const said = message.textContent;
      tell(say);
      const written = showNotebook(open ? g.gadget.notebook?.(g) ?? [] : []);
      $('stuck').hidden = !read(step.hints[0], g); // a mat with nothing to get stuck on
      const link = $('walk'), wasOn = document.activeElement === link;
      link.hidden = !says;
      link.textContent = says;
      link.dataset.does = walk ? 'on' : 'off';
      if (wasOn && !says) title.focus();
      $('again').textContent = g.gadget.early || g.gadget.start.length ? 'Reset' : 'Clear';
      const emptied = !g.board.placed.length && (g.before?.board.placed.length ?? 0) > 1; // the mat has just been cleared, so let it be brought back
      const wanted = !g.reading || emptied || g.wiped ? 'undo' : g.board.fuse === 'popped' ? 'fuse' : '';
      if (fixes.dataset.for !== wanted) {
        const hadFocus = fixes.contains(document.activeElement);
        fixes.dataset.for = wanted;
        fixes.replaceChildren(...(wanted === 'undo' ? [button('Undo', 'choice', () => send({ type: 'undo' }))]
          : wanted === 'fuse' ? [button('Press the fuse', 'choice', () => send({ type: 'reset-fuse' }))] : []));
        if (hadFocus) title.focus();
      }

      showTray(g);
      const putDown = !h.holding && holding.contains(document.activeElement) ? inHand : null; // the button they were on is about to go
      inHand = h.holding;
      const from = inHand && tileOf(inHand);
      for (const b of tray.children) if ((b as HTMLElement).dataset.id !== 'meter') b.setAttribute('aria-pressed', String(b === from || (!!h.lead && (b as HTMLElement).dataset.id === 'blue')));
      holding.hidden = !h.holding && !h.lead;
      if (h.lead) held.textContent = 'Blue lead: tap the post it should read. It shares the black one';
      if (h.holding) held.textContent = `${h.holding.name}: ${h.first ? (h.holding.kind === 'transistor' ? 'now tap the post beside it that faces the part it works' : 'now tap the second post') : placing(g, h.holding)}`;

      if (putDown) tileOf(putDown)?.focus();
      $('test').hidden = g.gadget.meter !== 'two leads' || !!h.lead;

      const now = readouts(g);
      for (const [id, what] of [['volts', 'battery'], ['amps', 'current'], ['watts', 'power']] as const) {
        $(id).textContent = now[what];
        $(id).parentElement!.hidden = !g.gadget.readouts.includes(what);
      }
      const news = message.textContent && (anew || message.textContent !== said) ? message : written;
      anew = false;
      if (news && g.gadget.walks && stepWas === stepShown) bring(news); // on a new card, its own words come first
    },

    showSound(on: boolean) {
      $('sound').querySelector('span')!.textContent = on ? 'Sound on' : 'Sound off';
      $('sound').classList.toggle('off', !on);
    },

    showZoom({ by, x, y }: Zoom) {
      const zoomed = by > 1, buttons = [$('full'), $('zoom-out')], left = !zoomed && buttons.includes(document.activeElement as HTMLElement);
      document.body.classList.toggle('zoomed', zoomed);
      for (const b of buttons) b.hidden = !zoomed;
      if (left) $('zoom-in').focus(); // the button they pressed has gone
      $('zoom-in').setAttribute('aria-disabled', String(by === MOST)); // not disabled, which would lose their place
      $('back-of-mat').style.setProperty('--zoom', `scale(${by}) translate(${(0.5 - x) * 100}%, ${(0.5 - y) * 100}%)`);
    },
    /** Where the drawing on the back sits, inside its frame. */
    back(): Rect {
      const back = $('back-of-mat'), { x, y } = back.getBoundingClientRect();
      return { x: x + back.clientLeft, y: y + back.clientTop, width: back.clientWidth, height: back.clientHeight };
    },

    focus: () => title.focus(),
    focusChoice: (index: number) => ((choices.children[index] as HTMLElement | undefined) ?? title).focus(),

    /** The part of the window that's left for the room or the mat. */
    free(): Rect {
      const top = $('top').getBoundingClientRect().bottom, dock = $('dock').getBoundingClientRect();
      const beside = dock.left > innerWidth * 0.4;
      const bottom = !$('shelf').hidden ? $('shelf').getBoundingClientRect().top : beside ? innerHeight : dock.top;
      return { x: 0, y: top, width: beside ? dock.left : innerWidth, height: Math.max(120, bottom - top) };
    },
  };
}

/** How to put down what's in hand. The first post gets the plus side of anything that has one. */
function placing(g: Game, part: Part): string {
  const { kind } = part;
  if (tooMany(g, part)) return `tap the ${g.gadget.rails ? 'battery' : 'pack'} on the mat to swap them`;
  const plus = ['pack', 'led', 'gauge', 'diode'].includes(kind) || (kind === 'capacitor' && part.farads > 1e-6), swap = g.board.placed.some(p => swaps(g, part, p.part.kind));
  if (g.gadget.rails) return `${kind === 'wire' ? 'tap any two posts' : kind === 'chip' ? 'tap a lit post for leg 1' : kind === 'transistor' ? 'tap a post for its middle leg' : plus ? 'tap the post for its plus side, then the other' : 'tap the two posts it goes between'}${swap ? ', or tap one to swap' : ''}`; // short, since on a phone it has to fit in the tray's place
  return `${kind === 'wire' ? 'tap any two posts' : `tap two posts next to each other${plus ? ', plus side first' : ''}`}${swap ? ', or tap a part to swap' : ''}`;
}

const ink = 'stroke="#17302f" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"';
function icon(part: Part, more?: Symbols): SVGElement {
  const volts = part.kind === 'pack' ? part.volts : 0, cells = cellsIn(volts), [body, top] = volts === cells * 1.5 ? ['#e9b02e', '#d63f2b'] : ['#a08d5c', '#8f5f50']; // a tired one is duller
  const drawings: Partial<Record<Part['kind'], string>> = {
    wire: `<g fill="none" stroke-linecap="round"><path d="M9 45q-4-34 22-34t20 20-20 14-12-14 14-8" stroke="#17302f" stroke-width="10"/><path d="M9 45q-4-34 22-34t20 20-20 14-12-14 14-8" stroke="#d63f2b" stroke-width="5.4"/></g>`,
    pack: `<g ${ink}${part.kind === 'pack' && isSmallPack(part) ? ' transform="translate(7.75 10.5) scale(.75)"' : ''}>${Array.from({ length: cells }, (_, i) => {
      const x = 31 - cells * 6.5 + i * 13;
      return `<path d="M${x + 4} 4h5v5h-5z" fill="#c9ced0"/><path d="M${x} 9h13v36H${x}z" fill="${body}"/><path d="M${x} 9h13v11H${x}z" fill="${top}"/>`;
    }).join('')}<path d="M${27 - cells * 6.5} 42h${cells * 13 + 8}v8H${27 - cells * 6.5}z" fill="#26363a"/></g>`,
    bulb: `<g ${ink}><path d="M31 4c-10 0-16 7-16 15 0 7 5 10 7 17h18c2-7 7-10 7-17 0-8-6-15-16-15z" fill="#fff3cf"/><path d="M26 34l-3-13 4 4 4-5 4 5 4-4-3 13" fill="none"/><path d="M22 36h18v7H22zM25 43h12v7H25z" fill="#e9b02e"/></g>`,
    // four of these look alike, so the ohms are written on, small enough that no figure is cut off
    resistor: part.kind === 'resistor' ? `<path d="M3 15h56" stroke="#9aa3a6" stroke-width="3" stroke-linecap="round"/><path d="M15 5q5 0 7 2h18q2-2 7-2 6 0 6 10t-6 10q-5 0-7-2H22q-2 2-7 2-6 0-6-10t6-10z" fill="#e3c796" ${ink}/>${
      stripes(part.ohms).map((s, i) => `<path d="M${[15, 23, 31, 43][i]} 8v14" stroke="${STRIPE_COLOURS[s]}" stroke-width="4.6"/>`).join('')}<text x="31" y="48" text-anchor="middle" font-family="Atkinson Hyperlegible, system-ui, sans-serif" font-weight="700" font-size="${[17, 13.5, 11.5, 10][Math.max(0, Math.floor(Math.log10(part.ohms) + 1e-9) - 3)]}" fill="#17302f">${showOhms(part.ohms)} \u03a9</text>` : '',
    // the longer leg is its plus side
    led: `<g ${ink}><path d="M25 32v19M37 32v11" fill="none" stroke="#9aa3a6" stroke-width="3"/><path d="M19 27V17q0-13 12-13t12 13v10z" fill="#e9f6fb"/><path d="M15 27h31v6H19q-4 0-4-6z" fill="#cfe3ea"/><path d="M27 27v-7l4 3 4-3v7" fill="none" stroke-width="1.8"/></g>`,
    switch: `<g ${ink}><path d="M7 27q0-5 5-5h38q5 0 5 5v14q0 5-5 5H12q-5 0-5-5z" fill="#f0dcb4"/><path d="M18 17l25-6q4-1 4 3v14H18z" fill="#d63f2b"/></g>`,
    motor: `<g ${ink}><path d="M12 36h38v12H12z" fill="#26363a"/><path d="M18 24h26v14H18z" fill="#c9ced0"/><ellipse cx="31" cy="18" rx="24" ry="11" fill="#d63f2b"/><ellipse cx="31" cy="18" rx="16" ry="6.5" fill="#26363a"/><path d="M31 18l-14 3M31 18l15 2M31 18l-7-6M31 18l9-5M31 18v6.500" stroke="#f0dcb4" stroke-width="3" fill="none"/></g>`,
    trimmer: `<g ${ink}><path d="M6 27h50" stroke="#d63f2b" stroke-width="4"/><path d="M12 8q0-3 3-3h32q3 0 3 3v38q0 3-3 3H15q-3 0-3-3z" fill="#2f6fb3"/><circle cx="31" cy="27" r="14" fill="#f0dcb4"/><path d="M31 27L21 36" stroke="#d63f2b" stroke-width="5"/><path d="M31 27l9-9" stroke-width="3.500"/></g>`,
    gauge: `<g ${ink}><path d="M7 8q0-4 4-4h40q4 0 4 4v38q0 4-4 4H11q-4 0-4-4z" fill="#d63f2b"/><path d="M12 10h38v34H12z" fill="#f6e9c8"/><path d="M16 26q15-16 30 0" fill="none" stroke-width="2"/><path d="M31 41l9-17" stroke="#d63f2b" stroke-width="3"/></g><g font-family="sans-serif" font-weight="700" font-size="11" fill="#17302f"><text x="14" y="40">E</text><text x="41" y="40">F</text></g>`,
  };
  return picture(drawings[part.kind] ?? more?.icon(part, ink) ?? '');
}
const METERS = {
  old: `<g ${ink}><path d="M12 7q0-4 4-4h30q4 0 4 4v40q0 4-4 4H16q-4 0-4-4z" fill="#22272a"/><circle cx="31" cy="21" r="14" fill="#f6e9c8"/><path d="M22 18q9-7 18 0" fill="none" stroke-width="2"/><path d="M31 29l-6-12" stroke="#d63f2b" stroke-width="3"/></g><circle cx="31" cy="43" r="4" fill="#f0dcb4"/>`,
  modern: `<g ${ink}><path d="M12 7q0-4 4-4h30q4 0 4 4v40q0 4-4 4H16q-4 0-4-4z" fill="#e9b02e"/><path d="M17 9h28v13H17z" fill="#c5d3b0"/><circle cx="31" cy="37" r="8" fill="#26363a"/><path d="M31 37l-4-5" stroke="#f0dcb4" stroke-width="3"/></g>`,
};
function picture(drawing: string): SVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 62 54');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = drawing; // our own drawings, never learners' or gadgets' text
  return svg;
}
