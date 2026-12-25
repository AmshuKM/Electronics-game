// The drawings under the program: the counter that makes fast pulses, what was said on the bus, and the printer's paper. Each only shows when the program has a use for it.
import type { Message } from '../chip/world';
import { wavesOf } from '../chip/world';
import { outputsOf, type Game } from '../game/game';

const $ = (id: string) => document.getElementById(id)!;
const put = (el: Element, text: string) => { if (el.textContent !== text) el.textContent = text; };
const draw = (id: string, d: string) => { const el = $(id); if (el.getAttribute('d') !== d) el.setAttribute('d', d); };
export const hex = (n: number) => `0x${n.toString(16).toUpperCase().padStart(2, '0')}`;

const ROUNDS = 3, WIDE = 300, LOW = 84, TOP = 34, OFF = 118, ON = 98; // the counter's drawing: three times round, with the pin underneath
/** The counter as it climbs and starts again, its level, and what that makes the pin do. A level it never gets to is drawn above it. */
export function counterLines({ wrap, level }: { wrap: number; level: number }): { count: string; level: string; pin: string } {
  const round = WIDE / ROUNDS, part = Math.min(1, level / (wrap + 1)), y = level > wrap + 1 ? 14 : LOW - part * (LOW - TOP), each = Array.from({ length: ROUNDS }, (_, i) => i * round);
  return {
    count: each.map(x => `${x ? 'L' : 'M'}${x} ${LOW}L${x + round} ${TOP}`).join(''),
    level: `M0 ${Math.round(y)}H${WIDE}`,
    pin: `M0 ${part ? ON : OFF}${each.map(x => (part === 1 ? '' : part === 0 ? '' : `${x ? `V${ON}` : ''}H${Math.round(x + part * round)}V${OFF}H${x + round}`)).join('')}${part === 0 || part === 1 ? `H${WIDE}` : ''}`,
  };
}

/** What a message amounted to, in a few short pieces. */
export const piecesOf = ({ address, reads, answered, bytes }: Message): string[] => [hex(address), reads ? 'read' : 'write', answered ? 'answered' : 'nobody answered', ...bytes.map(hex)];
/** The two wires while it went by, the clock above the data. */
export function busLines(m: Message): { scl: string; sda: string } {
  const steps = wavesOf(m), each = WIDE / steps.length, line = (of: 'scl' | 'sda', high: number, low: number) => steps.reduce((d, s, i) => `${d}${i ? 'V' : 'M0 '}${s[of] ? high : low}H${((i + 1) * each).toFixed(1)}`, '');
  return { scl: line('scl', 4, 18), sda: line('sda', 26, 40) };
}

export function createFigures() {
  const counter = $('counter'), bus = $('bus'), printout = $('printout'), printed = $('printed'), said = [...$('said').children] as HTMLElement[];
  let last: Message | undefined, chip: Game['chip'] | null = null;

  function showBus(messages: Message[]) {
    const pair = [messages.at(-2), messages.at(-1)];
    if (last === messages.at(-1)) return;
    last = messages.at(-1);
    said.forEach((row, i) => {
      const m = pair[i];
      row.hidden = !m;
      if (!m) return;
      const pieces = piecesOf(m), [scl, sda] = row.querySelectorAll('path'), lines = busLines(m), words = row.querySelector('p')!;
      scl!.setAttribute('d', lines.scl);
      sda!.setAttribute('d', lines.sda);
      words.replaceChildren(...pieces.map((piece, k) => { const el = document.createElement('span'); el.textContent = piece; el.className = k === 2 ? (m.answered ? 'yes' : 'no') : ''; return el; }));
    });
    put($('bus-quiet'), last ? '' : 'Nothing has been said yet.');
    bus.setAttribute('aria-label', `The bus. ${pair.flatMap(m => (m ? [`${piecesOf(m).join(', ')}.`] : [])).join(' ') || 'Nothing has been said yet.'}`);
  }

  return {
    live(g: Game) {
      const pin = outputsOf(g.machine).flatMap(p => p.pins).find(p => g.chip.counter(p)), count = pin === undefined ? null : g.chip.counter(pin);
      counter.hidden = !/\bpwm_/.test(g.loaded) || g.machine.parts.some(p => p.kind === 'needle'); // a needle already shows how much of the time its pin is on
      printout.hidden = !g.machine.parts.some(p => p.kind === 'printer');
      bus.hidden = !/\bi2c_/.test(g.loaded) || !printout.hidden; // there isn't room for both, and the paper says more
      if (!counter.hidden) {
        const { wrap, level, on } = count ?? { wrap: 0, level: 0, on: false }, lines = counterLines({ wrap, level: on ? level : 0 }), share = Math.round(Math.min(1, level / (wrap + 1)) * 100);
        const says = !count ? 'No pin has been given to the counter yet.' : !on ? "The counter isn't running." : `It counts from 0 to ${wrap}, and the level is ${level}. So pin ${pin} is on ${share === 100 ? 'all' : share === 0 ? 'none' : `for ${share}%`} of the time.`;
        put($('counter-says'), says);
        counter.setAttribute('aria-label', `The counter. ${says}`);
        draw('count-line', count && on ? lines.count : `M0 ${LOW}H${WIDE}`);
        draw('level-line', count ? lines.level : '');
        draw('pin-line', lines.pin);
        counter.classList.toggle('over', !!count && on && level > wrap + 1);
      }
      if (g.chip !== chip) { chip = g.chip; last = undefined; said.forEach(row => { row.hidden = true; }); put($('bus-quiet'), 'Nothing has been said yet.'); }
      if (!bus.hidden && g.chip.messages.length) showBus(g.chip.messages);
      if (!printout.hidden) {
        const text = g.world.printer?.text(g.chip.now) ?? '', lines = text.split('\n').slice(-7).join('\n') || 'Nothing on it yet.';
        if (printed.textContent !== lines) { printed.textContent = lines; printed.classList.toggle('blank', !text); }
      }
    },
  };
}
