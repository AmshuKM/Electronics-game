// The strip: a roll of paper that records each pin, high or low, with the newest at the right-hand edge.
import { before, type Chip } from '../chip/chip';
import type { Game } from '../game/game';

const WIDE = 600, TALL = 40; // the drawing's own units

/** The line for one pin. However many changes fall in the same place, they're drawn as one upright stroke. A part with several pins shares the paper between them. */
export function trace({ edges, now, level }: Pick<Chip, 'edges' | 'now' | 'level'>, pin: number, seconds: number, nth = 0, of = 1): string {
  const y = (is: number) => Number((((nth + 0.85 - 0.7 * is) * TALL) / of).toFixed(1)); // a pin that's switched very fast is drawn at how much of the time it's on
  const span = seconds * 1e6, at = (t: number) => Math.round(((t - now) / span + 1) * WIDE);
  const seen = edges.filter(e => e.pin === pin && e.at >= now - span);
  let is: number = seen[0] ? before(edges, edges.indexOf(seen[0]), pin) : level(pin), d = `M${Math.max(0, at(0))} ${y(is)}`;
  for (let i = 0; i < seen.length;) {
    const x = at(seen[i]!.at);
    let ends = is, least = is, most = is;
    while (i < seen.length && at(seen[i]!.at) === x) { ends = seen[i++]!.level; least = Math.min(least, ends); most = Math.max(most, ends); }
    d += `H${x}${least < Math.min(is, ends) ? `V${y(least)}` : ''}${most > Math.max(is, ends) ? `V${y(most)}` : ''}V${y(ends)}`;
    is = ends;
  }
  return `${d}H${WIDE}`;
}

const long = (micros: number) => {
  const ms = micros / 1000;
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : ms >= 1 ? `${Math.round(ms)} ms` : `${ms.toFixed(2)} ms`;
};
/** How long a pin was last on and off for, counting only spells that are over. */
export function lasted({ edges }: Pick<Chip, 'edges'>, pin: number): string {
  const mine = edges.filter(e => e.pin === pin), last: [off?: number, on?: number] = [];
  for (let i = mine.length - 1; i > 0 && (last[0] === undefined || last[1] === undefined); i--) last[mine[i - 1]!.level] ??= mine[i]!.at - mine[i - 1]!.at;
  return [last[1] === undefined ? '' : `on ${long(last[1])}`, last[0] === undefined ? '' : `off ${long(last[0])}`].filter(Boolean).join(', ');
}

const svg = (tag: string, has: Record<string, string> = {}, ...inside: Element[]) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(has)) el.setAttribute(name, value);
  el.append(...inside);
  return el;
};

export function createStrip() {
  const strip = document.getElementById('strip')!;
  let rows: { pins: number[]; row: HTMLElement; paths: Element[]; ticks: Element; level: HTMLElement; spells: HTMLElement }[] = [], built = '', drawn = '', chip: Chip | null = null;

  function build({ machine }: Game) {
    rows = machine.parts.filter(p => p.kind !== 'probe').map(({ name, pins }) => { // a voltage isn't on or off, so it has no line here
      const row = document.createElement('div'), label = document.createElement('p'), who = document.createElement('b'), level = document.createElement('span'), spells = document.createElement('small');
      const paths = pins.map(() => svg('path')), ticks = svg('path', { class: 'tick' });
      who.textContent = pins.length > 1 ? `Pins ${pins[0]} to ${pins.at(-1)}` : `Pin ${pins[0]}`;
      label.append(who, ` ${name.toLowerCase()} ${pins.length > 1 && name.endsWith('s') ? 'read' : 'reads'} `, level, ' ', spells);
      row.append(label, svg('svg', { viewBox: `0 0 ${WIDE} ${TALL}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' }, ticks, ...paths));
      return { pins, row, paths, ticks, level, spells };
    });
    strip.replaceChildren(...rows.map(r => r.row));
  }

  return {
    draw(g: Game) {
      const key = `${g.chip.now} ${g.chip.edges.length}`;
      if (g.chip === chip && key === drawn) return;
      if (g.machine.id !== built) build(g);
      ({ chip } = g);
      built = g.machine.id;
      drawn = key;
      const span = g.machine.seconds, now = chip.now / 1e6, seconds = Array.from({ length: span + 1 }, (_, i) => Math.floor(now) - i).filter(s => s >= 0 && s > now - span);
      const marks = seconds.map(s => `M${(((s - now) / span + 1) * WIDE).toFixed(1)} 0V40`).join('');
      for (const { pins, paths, ticks, level, spells } of rows) {
        ticks.setAttribute('d', marks);
        pins.forEach((pin, i) => paths[i]!.setAttribute('d', trace(chip!, pin, span, i, pins.length)));
        const levels = pins.map(chip.level), fast = chip.counter(pins[0]!) !== null, is = fast ? `${Math.round(levels[0]! * 100)}%` : levels.join(''), says = pins.length > 1 || fast ? '' : lasted(chip, pins[0]!);
        if (level.textContent !== is) level.textContent = is;
        if (spells.textContent !== says) spells.textContent = says;
      }
    },
  };
}
