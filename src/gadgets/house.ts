// What's in a room, in the order it's best to mend things, and what the room's card says about it. The living room is here, and every other room brings its own.
import type { Gadget } from '../game/game';
import type { Save } from '../save/record';
import { book } from './book';
import { lamp } from './lamp';
import { lights } from './lights';
import { torch } from './torch';
import { train } from './train';

export type ThingId = 'lamp' | 'lights' | 'torch' | 'train' | 'book';
export interface Thing { id: string; name: string; many?: true; brief?: true; gadget: Gadget } // brief: something to make, which was never broken
/** The things in a room and its own words. The drawing comes separately. */
export interface Place {
  id: string;
  name: string; // as in "the living room"
  things: Thing[];
  first: { title: string; body: string }; // before anything is mended
  last: string; // when all that's left is something to make
  done: { title: string; body: string };
}
export const THINGS: (Thing & { id: ThingId })[] = [
  { id: 'lamp', name: lamp.name, gadget: lamp },
  { id: 'lights', name: lights.name, many: true, gadget: lights },
  { id: 'torch', name: torch.name, gadget: torch },
  { id: 'train', name: train.name, gadget: train },
  { id: 'book', name: book.name, brief: true, gadget: book },
];

export const LIVING: Place = {
  id: 'living', name: 'living room', things: THINGS,
  first: { title: "The reading lamp won't turn on", body: 'Everything in this house has stopped working. Open something up, find out why, and it comes back to life.' },
  last: "One thing left, and it isn't broken. Someone would like a light to read by.",
  done: { title: 'The living room is finished', body: "Everything works, and the hallway door has opened a crack. That's as far as the house goes for now." },
};

const isFixed = (save: Save, thing: Thing) => !!save.gadgets[thing.id]?.fixed;

/** The first thing that is still broken, or still to make. Null once the room is finished. */
export function suggested(save: Save): ThingId | null;
export function suggested(save: Save, place: Place): string | null;
export function suggested(save: Save, { things } = LIVING): string | null { return things.find(t => !isFixed(save, t))?.id ?? null; }

export interface RoomCard { title: string; body: string; note?: string; buttons: { label: string; does: 'open' | 'toggle'; thing: string }[] }

export function roomCard(save: Save, picked: string | null, place = LIVING): RoomCard {
  const { things } = place, named = (id: string | null) => things.find(t => t.id === id), next = named(suggested(save, place));
  const thing = named(picked);
  if (!thing) {
    const mended = things.filter(t => !t.brief && isFixed(save, t)).length, made = things.find(t => t.brief && isFixed(save, t));
    const works = ['', 'One thing works again', 'Two things work again', 'Three things work again', 'Four things work again', 'Five things work again'][mended] || (made && `The ${made.name} works`);
    if (!next) return { ...place.done, buttons: [] };
    return {
      ...(works ? { title: works, body: next.brief ? place.last : `Next, the ${next.name}.` } : place.first),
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
  const first = next && things.indexOf(next) < things.indexOf(thing) ? next : null;
  return { title: `The ${name}`, body: first ? `This one's easier after the ${first.name}.` : '', note: gadget.note, buttons: [{ label: `Open ${it}`, does: 'open', thing: id }] };
}
