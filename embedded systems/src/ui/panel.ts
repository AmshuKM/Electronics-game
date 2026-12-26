// The card that tells the story, and everything along the top. In the lighthouse, only the card and some buttons.
import type { Rect } from '../../../src/scene/camera';
import { button } from '../../../src/ui/panel';
import { createBoard } from './board';
import { read, stepOf, type Action, type Game, type MachineId } from '../game/game';
import type { Does, RoomCard } from '../machines/lighthouse';
import { lineOf } from './sheet';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Turns "a **bold** word" into <b> and "some `code`" into <code>, never into raw HTML. */
export function rich(text: string): Node[] {
  return text.split(/(\*\*.+?\*\*|`.+?`)/).filter(Boolean).map(piece => {
    const tag = piece.startsWith('**') ? 'b' : piece.startsWith('`') ? 'code' : null;
    if (!tag) return document.createTextNode(piece);
    const el = document.createElement(tag);
    el.textContent = piece.replaceAll(tag === 'b' ? '**' : '`', '');
    return el;
  });
}

interface Can { send(a: Action): void; leave(): void; does(what: Does, machine: MachineId): void; startOver(): void; setSound(on: boolean): void }

export function createPanel({ send, leave, does, startOver, setSound }: Can) {
  const card = $('card'), title = $('title'), body = $('body'), message = $('message'), choices = $('choices'), checks = $('checks'), board = createBoard();
  let loaded = '';
  $('stuck').addEventListener('click', () => send({ type: 'stuck' }));
  $('again').addEventListener('click', () => send({ type: 'again' }));
  $('back').addEventListener('click', leave);
  $('sound').addEventListener('click', () => setSound($('sound').classList.contains('off')));
  for (const id of ['start-over', 'about']) {
    const dialog = $<HTMLDialogElement>(id), [close, agree] = dialog.querySelectorAll('button');
    $(`ask-${id}`).addEventListener('click', () => dialog.showModal());
    close!.addEventListener('click', () => dialog.close());
    agree?.addEventListener('click', () => { dialog.close(); startOver(); });
  }

  let shown = '';
  /** Fills in the card, and announces it if it's new. */
  function showCard(id: string, heading: string, words: string, note: string, buttons: [label: string, act: () => void, main?: boolean][]) {
    const key = [id, heading, words, ...buttons.map(b => b[0])].join('|');
    if (key === shown) return;
    const focused = document.activeElement, was = [...choices.children].indexOf(focused!), isFirst = shown === '', hadFocus = card.contains(focused), same = title.textContent === heading;
    shown = key;
    title.textContent = heading;
    body.replaceChildren(...rich(words));
    $('note').textContent = note;
    if (!isFirst) $('announce').textContent = [heading.replace(/[^.?!]$/, '$&.'), note, body.textContent].filter(Boolean).join(' ');
    choices.replaceChildren(...buttons.map(([label, act, main]) => button(label, main ? 'choice main' : 'choice', act)));
    card.scrollTop = card.parentElement!.scrollTop = 0;
    // the button they pressed has gone, so don't drop them at the top of the page
    if (hadFocus) ((same && (choices.children[was] as HTMLElement | undefined)) || title).focus({ preventScroll: true });
  }
  /** Shows what belongs in the lighthouse or on the mat, and hides the rest, from the keyboard too. */
  function showPlace(where: 'room' | 'mat') {
    document.body.classList.toggle('at-mat', where === 'mat');
    for (const el of document.querySelectorAll<HTMLElement>('[data-in]')) el.hidden = el.dataset.in !== where;
  }
  const put = (el: HTMLElement, text: string) => { if (el.textContent !== text) el.textContent = text; };

  return {
    showRoom({ title: heading, body: words, note = '', buttons }: RoomCard, say: string) {
      showPlace('room');
      showCard('room', heading, words, note, buttons.map((b, i) => [b.label, () => does(b.does, b.machine), b.does === 'open' || b.does === 'stairs' || (b.does === 'open again' && !i)]));
      put(message, say);
    },
    showMat(g: Game, say: string) {
      showPlace('mat');
      const step = stepOf(g);
      ({ loaded } = g);
      showCard(`${g.machine.id} ${step.id}`, read(step.title, g), read(step.body, g), '', (step.choices ?? []).map((c, index) => [c.breaks && g.broken === c.breaks.part ? c.breaks.mend : c.label, () => (c.leave ? leave() : c.builds ? board.open(loaded) : send({ type: 'choose', index }))]));
      for (const b of choices.children) { const line = /^Line (\d+)$/.exec(b.textContent!)?.[1]; if (line) b.setAttribute('aria-label', `Line ${line}: ${lineOf(g, +line)}`); } // the numbers can't be seen by everybody
      const list = g.machine.brief?.checks(g.trial) ?? [], done = list.map(c => +c.done).join('');
      checks.hidden = !list.length;
      if (checks.dataset.done !== done) {
        checks.dataset.done = done;
        checks.replaceChildren(...list.map(c => {
          const item = document.createElement('li'), so = document.createElement('span');
          item.className = c.done ? 'done' : '';
          so.className = 'unseen';
          so.textContent = c.done ? ': yes' : ': not yet';
          item.append(c.says, so);
          return item;
        }));
      }
      put(message, say);
    },
    /** The numbers that change as the chip runs. */
    live({ chip }: Game) {
      put($('clock'), `${(chip.now / 1e6).toFixed(1)} s`);
      put($('lines'), chip.lines.toLocaleString('en'));
    },
    showSound(on: boolean) {
      put($('sound').querySelector('span')!, on ? 'Sound on' : 'Sound off');
      $('sound').classList.toggle('off', !on);
    },
    focus: () => title.focus({ preventScroll: true }),

    /** The part of the window that's left for the lighthouse or the mat. */
    free(): Rect {
      const top = $('top').getBoundingClientRect().bottom, dock = $('dock').getBoundingClientRect(), strip = $('strip');
      const beside = dock.left > innerWidth * 0.3;
      const bottom = !strip.hidden ? strip.getBoundingClientRect().top : beside ? innerHeight : dock.top;
      return { x: 0, y: top, width: beside ? dock.left : innerWidth, height: Math.max(120, bottom - top) };
    },
  };
}
