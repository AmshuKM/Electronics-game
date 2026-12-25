// The strip: a roll of paper that records each pin, high or low, with the newest at the right-hand edge.
import type { Chip } from '../chip/chip';
import type { Game } from '../game/game';

const WIDE = 600, HIGH = 6, LOW = 34; // the drawing's own units
const y = (level: number) => (level ? HIGH : LOW);

/** The line for one pin. However many changes fall in the same place, they're drawn as one upright stroke. */
export function trace({ edges, now, level }: Pick<Chip, 'edges' | 'now' | 'level'>, pin: number, seconds: number): string {
  const span = seconds * 1e6, at = (t: number) => Math.round(((t - now) / span + 1) * WIDE);
  const seen = edges.filter(e => e.pin === pin && e.at >= now - span);
  let is: number = seen[0] ? 1 - seen[0].level : level(pin), d = `M${Math.max(0, at(0))} ${y(is)}`;
  for (let i = 0; i < seen.length;) {
    const x = at(seen[i]!.at);
    let ends = is;
    while (i < seen.length && at(seen[i]!.at) === x) ends = seen[i++]!.level;
    d += `H${x}V${y(1 - is)}${ends === is ? `V${y(is)}` : ''}`;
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
  let rows: { pin: number; row: HTMLElement; path: Element; ticks: Element; level: HTMLElement; spells: HTMLElement }[] = [], built = '', drawn = '', chip: Chip | null = null;

  function build({ machine }: Game) {
    rows = machine.parts.map(({ name, pin }) => {
      const row = document.createElement('div'), label = document.createElement('p'), who = document.createElement('b'), level = document.createElement('span'), spells = document.createElement('small');
      const path = svg('path'), ticks = svg('path', { class: 'tick' });
      who.textContent = `Pin ${pin}`;
      label.append(who, ` ${name.toLowerCase()} reads `, level, ' ', spells);
      row.append(label, svg('svg', { viewBox: `0 0 ${WIDE} 40`, preserveAspectRatio: 'none', 'aria-hidden': 'true' }, ticks, path));
      return { pin, row, path, ticks, level, spells };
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
      for (const { pin, path, ticks, level, spells } of rows) {
        ticks.setAttribute('d', marks);
        path.setAttribute('d', trace(chip, pin, span));
        const is = String(chip.level(pin)), says = lasted(chip, pin);
        if (level.textContent !== is) level.textContent = is;
        if (spells.textContent !== says) spells.textContent = says;
      }
    },
  };
}
