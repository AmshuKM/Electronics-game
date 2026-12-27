// The Town Hall's bench under the mat: the code in an ordinary text box, the tests as cards, and a chart of the one that's picked.
import { button } from '../../../src/ui/panel';
import { tracksOf, type Page, type PageAction } from '../code/page';
import { drawChart } from './turn';

const $ = (id: string) => document.getElementById(id)!;
const put = (el: HTMLElement, text: string) => { if (el.textContent !== text) el.textContent = text; };

export function createPage(send: (a: PageAction) => void) {
  const code = $('code') as HTMLTextAreaElement, list = $('exams'), verdict = $('verdict'), wave = $('wave');
  code.addEventListener('input', () => send({ type: 'code', text: code.value }));
  $('play').addEventListener('click', () => send({ type: 'send' }));
  let job = '', charted = '';
  return {
    show(g: Page) {
      if (code.value !== g.drawing) code.value = g.drawing;
      if (job !== g.chip.id) {
        code.scrollTop = 0;
        list.replaceChildren(...g.chip.exams.map((e, at) => { const item = document.createElement('li'); item.append(button('', 'tile card exam', () => send({ type: 'pick', at }))); return item; }));
        job = g.chip.id;
      }
      g.chip.exams.forEach((e, i) => {
        const b = list.children[i]!.firstElementChild!, ok = !g.trouble && !g.faults[i], text = `${e.name}|${e.says}`;
        if (b.getAttribute('data-text') !== text) { b.setAttribute('data-text', text); b.replaceChildren(e.name, Object.assign(document.createElement('small'), { textContent: e.says })); }
        b.classList.toggle('pass', ok);
        b.setAttribute('aria-label', `Test: ${e.name}, ${e.says}: ${ok ? 'passes' : 'fails'}`);
        b.setAttribute('aria-pressed', String(i === g.at));
      });
      const fault = g.faults[g.at], { tracks, length } = tracksOf(g), latch = g.made?.latches[0], says = g.trouble ? `Line ${g.trouble.line}: ${g.trouble.says}` : `${fault ? `Beat ${fault.beat + 1}: ${fault.says}.` : `${g.chip.exams[g.at]!.name}: it passes.`}${latch ? ` Warning, line ${latch.line}: ${latch.name} is remembered, because one way through never sets it.` : ''}`;
      put(verdict, says);
      verdict.classList.toggle('bad', !!g.trouble || !!fault);
      const key = JSON.stringify(tracks) + fault?.beat;
      if (key !== charted) { charted = key; drawChart(wave, tracks, length, fault?.beat); }
      // the other benches of cards write here too, so these are written every time
      put($('caption'), `Test: ${g.chip.exams[g.at]!.name}`);
      put($('slice-says'), tracks.map(t => `${t.name}: ${t.spans.map(s => `${s.says || (s.look === 'high' ? 1 : 0)} for ${s.to - s.from}`).join(', ')}`).join('. '));
      const legend = $('key');
      if (legend.dataset.of !== 'code') { legend.dataset.of = 'code'; legend.replaceChildren(); }
    },
  };
}
