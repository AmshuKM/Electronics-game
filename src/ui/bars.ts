// The bars along the top of a design brief's mat: what its note asks for, and how the design does. The book light's are worked out here. Any other brings its own.
import type { Bar, Game } from '../game/game';
import { HOT, LIGHT, measure, NIGHTS, now, showNights, shown, stops } from '../gadgets/measure';
import { withSwitches } from '../mat/board';
import { button } from './panel';

const NAMES = { light: ['Light on the page', 'Light'], nights: ['Nights it lasts', 'Nights'], cool: ['Nothing cooking', 'LEDs'], switch: ['Switch', 'Switch'] } as const; // the second is for small screens
type Id = keyof typeof NAMES;

export function barsFor({ board, reading }: Game): Bar[] {
  const m = measure(board, reading), of = (kind: string) => board.placed.filter(p => p.part.kind === kind), off = of('switch').some(p => p.part.kind === 'switch' && !p.part.on);
  const why = board.fuse === 'popped' ? 'until the fuse is pressed' : !of('pack').length ? 'without a battery' : !reading ? "until the mat can be worked out" : off ? "while it's switched off" : 'until current flows';
  const bar = (id: Id, is: Bar['is'], says: string, words: string, fill = 0): Bar => ({ id, name: NAMES[id][0], short: NAMES[id][1], is, says, fill: Math.min(1, fill), full: `${NAMES[id][0]}: ${words}`, ...(id === 'switch' && { flat: true as const }) });
  const wait = (id: Id, needs: string) => bar(id, 'waiting', board.fuse === 'ok' && of('pack').length && reading && off ? 'off' : '\u2013', `nothing to judge ${why}. ${needs}`);
  const judged = (ok: boolean) => (ok ? 'pass' : 'fail'), light = shown(m.light, LIGHT), nights = showNights(m.nights), several = m.switches > 1, hottest = shown(m.hottest, HOT, 'most');
  const works = stops(m) && (m.flows || now(withSwitches(board, true)).flows); // on a loop that isn't finished, there's nothing for it to turn off
  const leak = `${Math.round(m.leak) || 'under 1'} ${Math.round(m.leak) <= 1 ? 'milliamp' : 'milliamps'}`;
  return [
    m.flows ? bar('light', judged(m.light >= LIGHT), light, `${light} milliamps. It needs ${LIGHT}.`, m.light / LIGHT / 2) : wait('light', `It needs ${LIGHT} milliamps.`),
    m.flows ? bar('nights', judged(m.nights >= NIGHTS), nights, `${nights}. It needs ${NIGHTS}.`, m.nights / NIGHTS / 2) : wait('nights', `It needs ${NIGHTS}.`),
    m.dead ? bar('cool', 'fail', `${m.dead} dead`, m.dead > 1 ? `${m.dead} LEDs have died.` : 'an LED has died.', 1)
      : !m.flows ? wait('cool', `${HOT} milliamps is the most an LED can take.`)
        : m.hottest < 0.5 ? bar('cool', 'waiting', '\u2013', `no LED is lit. ${HOT} milliamps is the most one can take.`)
          : bar('cool', judged(m.hottest <= HOT), hottest, `the hottest LED gets ${hottest} milliamps, and ${HOT} is the most.`, m.hottest / HOT / 2),
    !m.switches ? bar('switch', 'waiting', 'none yet', "there isn't one yet.") : works ? bar('switch', 'pass', 'works', several ? 'with every switch off, nothing leaves the battery.' : 'it turns everything off.')
      : stops(m) ? bar('switch', 'waiting', '\u2013', "there's nothing for it to turn off yet.")
        : bar('switch', 'fail', 'leaks', several ? `with every switch off, ${leak} still leaves the battery.` : `${leak} still leaves the battery with it off.`),
  ];
}

const MARKS = { pass: 'M3 9l4 4 8-9', fail: 'M4 4l9 9m0-9l-9 9', waiting: '' }; // a tick or a cross, so colour is never the only sign

/** Each bar is a button that says itself in full, since a phone only has room for the short words. */
export function createBars(tell: (words: string) => void): { show(g: Game | null): void } {
  const list = document.getElementById('bars')!, told = document.getElementById('told')!;
  let tiles: { id: string; tile: HTMLButtonElement }[] = [];
  const lay = (bars: Bar[]) => {
    list.replaceChildren();
    tiles = bars.map(({ id, name, short, flat }) => {
      const item = document.createElement('li'), tile = button('', 'bar', () => tell(tile.getAttribute('aria-label')!));
      tile.dataset.bar = id;
      tile.innerHTML = `<span class="name"><span class="long">${name}</span><span class="short">${short}</span></span><b></b>${flat ? '' : '<i><u></u></i>'}<svg viewBox="0 0 17 17" aria-hidden="true"><path/></svg>`; // our own words only
      item.append(tile);
      list.append(item);
      return { id, tile };
    });
  };
  let shownFor = '';
  return {
    show(g) {
      const all = !g ? null : g.gadget.bars?.(g) ?? (g.gadget.early || g.gadget.rails ? null : barsFor(g)), opening = shownFor !== (g?.gadget.id ?? ''), changed: string[] = [];
      shownFor = g?.gadget.id ?? '';
      list.hidden = !all;
      if (all) {
        if (opening) lay(all);
        for (const { id, is, fill, says, full, flat, quiet } of all) {
          const { tile } = tiles.find(t => t.id === id)!, track = tile.querySelector('u');
          if (tile.getAttribute('aria-label') === full) continue;
          if (!quiet) changed.push(full);
          tile.setAttribute('aria-label', full);
          tile.className = `bar ${id} ${is}${flat ? ' flat' : ''}`;
          tile.querySelector('b')!.textContent = says;
          tile.querySelector('path')!.setAttribute('d', MARKS[is]);
          if (track) track.style.width = `${fill * 100}%`;
        }
      }
      told.textContent = opening ? '' : changed.join(' ');
    },
  };
}
