// What's in the living room, in the order it's best to mend things, and what the room's card says about it.
import type { Gadget } from '../game/game';
import type { Save } from '../save/record';
import { lamp } from './lamp';
import { lights } from './lights';
import { torch } from './torch';

export type ThingId = 'lamp' | 'lights' | 'torch' | 'train';
export interface Thing { id: ThingId; name: string; many?: true; gadget?: Gadget }
export const THINGS: Thing[] = [
  { id: 'lamp', name: lamp.name, gadget: lamp },
  { id: 'lights', name: lights.name, many: true, gadget: lights },
  { id: 'torch', name: torch.name, gadget: torch },
  { id: 'train', name: 'toy train' }, // this one can't be opened yet
];

const isFixed = (save: Save, thing: Thing) => !!save.gadgets[thing.id]?.fixed;

/** The first thing that can be opened and is still broken. */
export const suggested = (save: Save): ThingId | null => THINGS.find(t => t.gadget && !isFixed(save, t))?.id ?? null;

export interface RoomCard { title: string; body: string; note?: string; buttons: { label: string; does: 'open' | 'toggle'; thing: ThingId }[] }

export function roomCard(save: Save, picked: ThingId | null): RoomCard {
  const named = (id: ThingId | null) => THINGS.find(t => t.id === id), next = named(suggested(save));
  const thing = named(picked);
  if (!thing) {
    const works = ['', 'One thing works again', 'Two things work again', 'Three things work again'][THINGS.filter(t => isFixed(save, t)).length];
    if (!next) return { title: works!, body: 'The toy train is still being made.', buttons: [] };
    return {
      ...(works ? { title: works, body: `Next, the ${next.name}.` }
        : { title: "The reading lamp won't turn on", body: 'Everything in this house has stopped working. Open something up, find out why, and it comes back to life.' }),
      buttons: [{ label: `Open the ${next.name}`, does: 'open', thing: next.id }],
    };
  }
  const { id, name, many, gadget } = thing, it = many ? 'them' : 'it';
  if (!gadget) return { title: `The ${name} isn't ready yet`, body: "It's still being made.", buttons: [] };
  if (isFixed(save, thing)) {
    return {
      title: `The ${name} ${many ? 'work' : 'works'}`, body: '',
      buttons: [{ label: `Turn ${it} ${save.gadgets[id]!.on ? 'off' : 'on'}`, does: 'toggle', thing: id }, { label: `Open ${it} again`, does: 'open', thing: id }],
    };
  }
  const first = next && THINGS.indexOf(next) < THINGS.indexOf(thing) ? next : null;
  return { title: `The ${name}`, body: first ? `This one's easier after the ${first.name}.` : '', note: gadget.note, buttons: [{ label: `Open ${it}`, does: 'open', thing: id }] };
}
