// What's in the living room, in the order it's best to mend things, and what the room's card says about it.
import type { Gadget } from '../game/game';
import type { Save } from '../save/record';
import { book } from './book';
import { lamp } from './lamp';
import { lights } from './lights';
import { torch } from './torch';
import { train } from './train';

export type ThingId = 'lamp' | 'lights' | 'torch' | 'train' | 'book';
export interface Thing { id: ThingId; name: string; many?: true; brief?: true; gadget: Gadget } // brief: something to make, which was never broken
export const THINGS: Thing[] = [
  { id: 'lamp', name: lamp.name, gadget: lamp },
  { id: 'lights', name: lights.name, many: true, gadget: lights },
  { id: 'torch', name: torch.name, gadget: torch },
  { id: 'train', name: train.name, gadget: train },
  { id: 'book', name: book.name, brief: true, gadget: book },
];

const isFixed = (save: Save, thing: Thing) => !!save.gadgets[thing.id]?.fixed;

/** The first thing that is still broken, or still to make. Null once the room is finished. */
export const suggested = (save: Save): ThingId | null => THINGS.find(t => !isFixed(save, t))?.id ?? null;

export interface RoomCard { title: string; body: string; note?: string; buttons: { label: string; does: 'open' | 'toggle'; thing: ThingId }[] }

export function roomCard(save: Save, picked: ThingId | null): RoomCard {
  const named = (id: ThingId | null) => THINGS.find(t => t.id === id), next = named(suggested(save));
  const thing = named(picked);
  if (!thing) {
    const mended = THINGS.filter(t => !t.brief && isFixed(save, t)).length, made = THINGS.find(t => t.brief && isFixed(save, t));
    const works = ['', 'One thing works again', 'Two things work again', 'Three things work again', 'Four things work again'][mended] || (made && `The ${made.name} works`);
    if (!next) return { title: 'The living room is finished', body: "Everything works, and the hallway door has opened a crack. That's as far as the house goes for now.", buttons: [] };
    return {
      ...(works ? { title: works, body: next.brief ? "One thing left, and it isn't broken. Someone would like a light to read by." : `Next, the ${next.name}.` }
        : { title: "The reading lamp won't turn on", body: 'Everything in this house has stopped working. Open something up, find out why, and it comes back to life.' }),
      buttons: [{ label: `Open the ${next.name}`, does: 'open', thing: next.id }],
    };
  }
  const { id, name, many, gadget } = thing, it = many ? 'them' : 'it';
  if (isFixed(save, thing)) {
    return {
      title: `The ${name} ${many ? 'work' : 'works'}`, body: '',
      buttons: [{ label: `Turn ${it} ${save.gadgets[id]!.on ? 'off' : 'on'}`, does: 'toggle', thing: id }, { label: `Open ${it} again`, does: 'open', thing: id }],
    };
  }
  const first = next && THINGS.indexOf(next) < THINGS.indexOf(thing) ? next : null;
  return { title: `The ${name}`, body: first ? `This one's easier after the ${first.name}.` : '', note: gadget.note, buttons: [{ label: `Open ${it}`, does: 'open', thing: id }] };
}
