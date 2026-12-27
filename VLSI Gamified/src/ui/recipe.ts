// The Foundry's bench under the mat: the recipe as a row of cards, what can be done to the one that's picked, and what can be added.
import { button } from '../../../src/ui/panel';
import { MOST } from '../wafer/pack';
import { isWhole, labelOf, LANDS, picked, TRUE, type Run, type RunAction } from '../wafer/job';
import { describeAll, hasMask, STEPS, timesOf, THIN, type Do, type Slice } from '../wafer/wafer';

const $ = (id: string) => document.getElementById(id)!;
const put = (el: HTMLElement, text: string) => { if (el.textContent !== text) el.textContent = text; };
const LAND = ['to the left', 'true', 'to the right'];

/** The stuffs that a slice has in it, for the key. */
function stuffsIn(slice: Slice): [kind: string, name: string][] {
  const has = (test: (c: Slice[number]) => boolean) => slice.some(test), on = (stuff: string) => has(c => c.on.some(l => l.stuff === stuff));
  const all: [string, string, boolean][] = [
    ['blue', 'blue wire', on('blue')], ['lit', 'lit resist', on('lit')], ['resist', 'resist', on('resist')], ['red', 'red', on('red')],
    ['glass', 'glass', has(c => c.on.some(l => l.stuff === 'glass' && l.tall > THIN))], ['thin', 'thin glass', has(c => c.on.some(l => l.stuff === 'glass' && l.tall === THIN))],
    ['green', 'green silicon', has(c => c.dope === 'green')], ['yellow', 'yellow silicon', has(c => c.dope === 'yellow')], ['well', 'the well', has(c => c.well)], ['silicon', 'silicon', true],
  ];
  return all.filter(a => a[2]).map(([kind, name]) => [kind, name]);
}

export function createRecipe(send: (a: RunAction) => void) {
  const list = $('cards'), tools = $('tools'), adds = $('adds'), more = $('more'), key = $('key');
  const tool = (name: string, act: RunAction) => { const b = button(name, 'choice tool', () => { if (b.getAttribute('aria-disabled') !== 'true') send(act); }); return b; };
  const land = tool('', { type: 'land' }), earlier = tool('Earlier', { type: 'shift', by: -1 }), later = tool('Later', { type: 'shift', by: 1 }), shorter = tool('Shorter', { type: 'time', by: -1 }), longer = tool('Longer', { type: 'time', by: 1 }), take = tool('Take out', { type: 'take' });
  const pieces = document.createElement('span'), smaller = tool('Smaller chips', { type: 'cut', by: 1 }), bigger = tool('Bigger chips', { type: 'cut', by: -1 }), another = tool('Another wafer', { type: 'wafer' }), undo = tool('Undo', { type: 'undo' });
  pieces.className = 'pill';
  tools.append(land, earlier, later, shorter, longer, take, pieces, smaller, bigger, another, undo);
  const able = (b: HTMLElement, is: boolean) => b.setAttribute('aria-disabled', String(!is)); // never really disabled, which would lose somebody's place

  let drawn = '', job = '', shown = '';
  return {
    show(g: Run) {
      const whole = isWhole(g), card = picked(g), { wafer } = g.chip, slice = g.slices[g.at], times = card ? timesOf(card.does) : 0;
      for (const el of [list, more]) el.hidden = whole;
      for (const b of [earlier, later, take]) b.hidden = whole;
      for (const b of [pieces, smaller, bigger, another]) b.hidden = !whole;
      shorter.hidden = longer.hidden = whole || !times;
      land.hidden = wafer === 'whole' || !wafer.slips;
      put(land, `Red lands: ${LAND[g.landed]!}`);
      land.classList.toggle('on', LANDS[g.landed] !== LANDS[TRUE]);
      put(pieces, g.cut === 1 ? 'Each calculator is 1 chip' : `Each calculator is ${g.cut ** 2} chips`);
      able(earlier, g.at > 1); able(later, g.at > 0 && g.at < g.cards.length); able(take, g.at > 0); able(shorter, !!card && card.time > 1); able(longer, !!card && card.time < times);
      able(smaller, g.cut < MOST); able(bigger, g.cut > 1); able(undo, g.past.length > 0);

      const names = ['As it arrives', ...g.cards.map(labelOf)], text = `${g.chip.id} ${names.join()} ${g.idle.join()}`;
      if (!whole && text !== drawn) {
        const had = list.contains(document.activeElement);
        list.replaceChildren(...names.map((name, i) => {
          const item = document.createElement('li'), b = button('', 'tile card', () => send({ type: 'show', at: i })), idle = i > 0 && g.idle[i - 1]!;
          b.append(...(i ? [Object.assign(document.createElement('span'), { className: 'nth', textContent: String(i) })] : []), name);
          if (idle) b.append(Object.assign(document.createElement('small'), { textContent: 'no change' }));
          b.classList.toggle('idle', idle);
          b.setAttribute('aria-label', i ? `Step ${i}: ${name}${idle ? ', no change' : ''}` : 'The wafer as it arrives');
          item.append(b);
          return item;
        }));
        if (had) (list.children[g.at]?.firstElementChild as HTMLElement | null)?.focus();
      }
      if (!whole) [...list.children].forEach((item, i) => item.firstElementChild!.setAttribute('aria-pressed', String(i === g.at)));
      if (job !== g.chip.id && wafer !== 'whole') adds.replaceChildren(...wafer.shelf.map((does: Do) => { const b = button(STEPS[does].name, 'choice tool', () => send({ type: 'add', does })); b.title = STEPS[does].says; if (hasMask(does)) b.classList.add('mask'); return b; }));
      job = g.chip.id;

      const now = `${text} ${g.at} ${g.landed}`;
      if (!whole) { // the other bench of cards uses the same caption, so it's written every time
        const says = card ? `${labelOf(card)}: ${g.idle[g.at - 1] ? 'this changed nothing' : STEPS[card.does].says}.` : 'The wafer as it arrives.';
        put($('slice-says'), describeAll(slice!));
        put($('caption'), says);
        if (now !== shown) {
          list.children[g.at]?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
          put($('told'), says);
        }
      }
      if (whole) { const { wafer: made } = g, thrown = made!.dies.length - made!.good; put($('slice-says'), `This wafer has ${made!.dies.length} chips, and ${thrown} of them ${thrown === 1 ? 'is' : 'are'} spoilt.`); put($('caption'), `Wafer ${g.seen}: ${made!.dies.length} chips, ${thrown} spoilt`); if (`${g.cut} ${g.seen}` !== shown) put($('told'), $('caption').textContent!); }
      shown = whole ? `${g.cut} ${g.seen}` : now;
      drawn = text;

      const stuffs: [string, string][] = whole ? [['good', 'good chip'], ['bad', 'spoilt chip'], ['speck', 'speck']] : stuffsIn(slice!), told = stuffs.map(s => s[0]).join();
      if (key.dataset.of !== told) {
        key.dataset.of = told;
        key.replaceChildren(...stuffs.map(([kind, name]) => { const item = document.createElement('li'), swatch = document.createElement('i'); swatch.className = `stuff ${kind}`; item.append(swatch, name); return item; }));
      }
    },
  };
}
