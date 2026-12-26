// Circuits worth another look while designing one: each as the back of its own mat, just for looking at.
import type { Gadget } from '../game/game';
import { button } from './panel';
import { schematic } from './schematic';
import { symbols } from './symbols';

export function remind(of: NonNullable<Gadget['reminders']>, closed: () => void) {
  const dialog = document.createElement('dialog'), title = document.createElement('h2'), all = document.createElement('div');
  dialog.id = 'remind';
  title.id = 'remind-title';
  title.textContent = 'Two circuits to look back at';
  dialog.setAttribute('aria-labelledby', title.id);
  all.className = 'pair';
  all.append(...of.map(({ name, says, placed }, i) => {
    const figure = document.createElement('figure'), picture = document.createElement('div'), words = document.createElement('figcaption'), called = document.createElement('b');
    called.textContent = name;
    words.append(called, ` ${says}`);
    picture.className = 'symbols';
    picture.innerHTML = schematic({ placed, fuse: 'ok' }, null, `remind-${i}`, symbols); // our own circuits, and fixed words
    figure.append(words, picture);
    return figure;
  }));
  dialog.append(title, all, button('Back to the mat', 'choice main', () => dialog.close()));
  dialog.addEventListener('close', () => { dialog.remove(); closed(); });
  document.body.append(dialog);
  dialog.showModal();
}
