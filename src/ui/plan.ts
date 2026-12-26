// A small floor plan of the house, with what's mended in each room. It opens from anywhere, and every room on it can be gone to by keyboard too.
import { HOUSE, isFixed } from '../gadgets/house';
import type { Save } from '../save/record';

const line = (className: string, words: string) => { const s = document.createElement('span'); s.className = className; s.textContent = words; return s; };

/** notes: something to say about a room besides, by its name in the record. */
export function createPlan(go: (room: string) => void): { show(save: Save, here: string, notes?: Record<string, string>): void } {
  const dialog = document.getElementById('rooms') as HTMLDialogElement, plan = document.getElementById('plan')!;
  dialog.querySelector('.answers button')!.addEventListener('click', () => dialog.close());
  return {
    show(save, here, notes = {}) {
      plan.replaceChildren(...HOUSE.map(({ id, name, things, built }) => {
        const room = document.createElement(built ? 'button' : 'div'), title = document.createElement('b'), names = (is: boolean) => things.filter(t => isFixed(save, t) === is).map(t => t.name).join(', '), works = names(true), left = names(false);
        title.textContent = name[0]!.toUpperCase() + name.slice(1);
        room.append(title);
        if (!built) { room.className = 'unbuilt'; room.append(line('', 'Not built yet')); return room; }
        if (id === here) { room.setAttribute('aria-current', 'true'); room.append(line('here', "You're here")); }
        if (works) room.append(line('', `Working: ${works}.`));
        if (left) room.append(line('', `${works ? 'Still to do' : 'To do'}: ${left}.`));
        if (notes[id]) room.append(line('note', notes[id]!));
        room.addEventListener('click', () => { dialog.close(); go(id); });
        return room;
      }));
      dialog.showModal();
      (plan.querySelector('[aria-current]') as HTMLElement | null)?.focus();
    },
  };
}
