// The Clock Tower's bench under the mat: a chart of what happens when, the pieces as a row of cards, and what can be done to the one that's picked.
import { button } from '../../../src/ui/panel';
import { HOLDERS, type Holder, type Track } from '../clock/sims';
import { canAdd, canTake, chartOf, type Turn, type TurnAction } from '../clock/turn';

const $ = (id: string) => document.getElementById(id)!;
const put = (el: HTMLElement, text: string) => { if (el.textContent !== text) el.textContent = text; };
const make = (tag: string, className: string, text = '') => Object.assign(document.createElement(tag), { className, textContent: text });
const HOLDS: Record<Holder, [name: string, says: string]> = { none: ['Nothing', 'holds it'], again: ['Writing back', 'every 5 ticks'], small: ['Small loop', 'weaker than the writer'], big: ['Big loop', 'stronger than the writer'] };

/** What each card says: its name, and a line under it. */
function cardsOf({ chip: { works }, pieces }: Turn): [name: string, says: string, kind: string][] {
  let doors = 0;
  if (works.kind === 'keep') return HOLDERS.map(h => [...HOLDS[h], 'piece']);
  return pieces.map((p): [string, string, string] => (p === 'f' ? ['Flip-flop', works.kind === 'cross' ? `number ${++doors}` : 'catches on the beat', 'f'] : p[0] === 'g' ? ['Work', `takes ${p.slice(1)} ticks`, 'piece'] : [`Door ${++doors}`, p === 'h' ? 'opens on high' : 'opens on low', 'piece']));
}

/** Draws what happened, from left to right. "bad" is a tick to point at. */
export function drawChart(chart: HTMLElement, tracks: Track[], length: number, bad?: number) {
  chart.replaceChildren(...tracks.flatMap(({ name, spans }) => {
    const line = make('div', 'track');
    line.append(...spans.map(s => { const bit = make('i', s.look, (s.to - s.from) / length > 0.016 * Math.max(1, s.says.length) ? s.says : ''); bit.style.left = `${(s.from / length) * 100}%`; bit.style.width = `${((s.to - s.from) / length) * 100}%`; return bit; }));
    if (bad !== undefined) { const mark = make('i', 'bad'); mark.style.left = `${(bad / length) * 100}%`; mark.style.width = `${100 / length}%`; line.append(mark); }
    return [make('span', '', name), line];
  }));
}

export function createTurn(send: (a: TurnAction) => void) {
  const list = $('pieces'), knobs = $('knobs'), chart = $('chart');
  const knob = (name: string, act: TurnAction) => { const b = button(name, 'choice tool', () => { if (b.getAttribute('aria-disabled') !== 'true') send(act); }); return b; };
  const go = knob('Run it', { type: 'send' }), flip = knob('Open on the other half', { type: 'flip' }), add = knob('Add a flip-flop', { type: 'add' }), remove = knob('Take out', { type: 'remove' }), slower = knob('Slower clock', { type: 'beat', by: 1 }), quicker = knob('Quicker clock', { type: 'beat', by: -1 }), undo = knob('Undo', { type: 'undo' });
  go.classList.add('go');
  knobs.append(go, flip, add, remove, slower, quicker, undo);
  const able = (b: HTMLElement, is: boolean) => b.setAttribute('aria-disabled', String(!is)); // never really disabled, which would lose somebody's place

  let drawn = '', shown = '', charted = '';
  return {
    show(g: Turn) {
      const { works } = g.chip, beats = 'beats' in works ? works.beats : [], cards = cardsOf(g), { tracks, length } = chartOf(g);
      flip.hidden = works.kind !== 'doors';
      add.hidden = remove.hidden = works.kind !== 'line' && works.kind !== 'cross';
      slower.hidden = quicker.hidden = !beats.length;
      able(add, canAdd(g)); able(remove, canTake(g)); able(quicker, beats.indexOf(g.beat) > 0); able(slower, beats.indexOf(g.beat) < beats.length - 1); able(undo, g.past.length > 0);

      const text = `${g.chip.id} ${cards.join()}`;
      if (text !== drawn) {
        const had = list.contains(document.activeElement);
        list.replaceChildren(...cards.map(([name, says, kind], at) => {
          const item = document.createElement('li'), b = button(name, `tile card ${kind}`, () => send({ type: 'pick', at }));
          b.append(make('small', '', says));
          b.setAttribute('aria-label', `${works.kind === 'line' ? `Piece ${at + 1}: ` : ''}${name}, ${says}`);
          item.append(b);
          return item;
        }));
        if (had) (list.children[g.at]?.firstElementChild as HTMLElement | null)?.focus();
        drawn = text;
      }
      [...list.children].forEach((item, i) => item.firstElementChild!.setAttribute('aria-pressed', String(i === g.at)));

      const key = JSON.stringify(tracks);
      if (key !== charted) {
        charted = key;
        drawChart(chart, tracks, length);
      }
      // the other benches of cards write here too, so these are written every time
      const last = tracks.at(-1)!, muddled = last.spans.filter(s => s.look === 'muddle').length, summary = g.rows.map(r => `${r.name}: ${r.is}`).join('. ');
      put($('caption'), g.sent ? `${g.rows[0]!.name}: ${g.rows[0]!.is}` : 'Not running yet');
      put($('slice-says'), `${cards.map(([name, says]) => `${name}, ${says}`).join('. ')}. ${summary}. ${last.name}: ${last.spans.filter(s => s.says).map(s => (s.look === 'muddle' ? 'a muddle' : s.says)).join(', ')}${muddled ? '' : '.'}`);
      const now = `${text} ${g.at} ${g.sent} ${g.beat}`;
      if (now !== shown) {
        list.children[g.at]?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
        put($('told'), `${cards[g.at]!.slice(0, 2).join(', ')}. ${g.sent ? summary : ''}`);
      }
      shown = now;
      const stuffs = works.kind === 'doors' ? [['open', 'open door'], ['shut', 'shut door']] : [['held', 'something settled'], ['unsure', 'a muddle']], legend = $('key');
      if (legend.dataset.of !== stuffs.join()) {
        legend.dataset.of = stuffs.join();
        legend.replaceChildren(...stuffs.map(([kind, name]) => { const item = document.createElement('li'); item.append(make('i', `stuff ${kind}`), name!); return item; }));
      }
    },
  };
}
