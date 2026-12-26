// What's in every room, in the order it's best to mend things, and what a room's card says about it. The living room's gadgets are here. Every other room brings its own, and the house only knows their names.
import type { Gadget } from '../game/game';
import type { Save } from '../save/record';
import { book } from './book';
import { dimLamp } from './dimlamp';
import { lamp } from './lamp';
import { lights } from './lights';
import { torch } from './torch';
import { train } from './train';

export type ThingId = 'lamp' | 'lights' | 'torch' | 'train' | 'book';
interface Named { id: string; name: string; brief?: true } // brief: something to make, which was never broken
export interface Thing extends Named {
  many?: true; gadget: Gadget;
  /** What it does when it's asked to, for something that looks after itself and isn't turned on and off. It stops by itself after so many seconds, or when it's told to. */
  plays?: { label: string; seconds?: number; stop?: string; voice?: 'chime' | 'buzzer' | 'motor' };
  /** It comes back later on with something else wrong. After that, both its stories can be opened, by these names. */
  back?: { id: string; gadget: Gadget; names: [first: string, again: string] };
}
/** A way out of a room: where its label goes in the scene, and the room it leads to. */
export interface Door { id: string; to: string }
/** The things in a room and its own words. The drawing comes separately. */
export interface Place {
  id: string;
  name: string; // as in "the living room"
  things: Thing[];
  doors: Door[];
  first: { title: string; body: string }; // before anything is mended
  last: string; // when all that's left is something to make
  done: { title: string; body: string };
}
export const THINGS: (Thing & { id: ThingId })[] = [
  { id: 'lamp', name: lamp.name, gadget: lamp, back: { id: dimLamp.id, gadget: dimLamp, names: ['The snapped wire', 'The corroded switch'] } },
  { id: 'lights', name: lights.name, many: true, gadget: lights },
  { id: 'torch', name: torch.name, gadget: torch },
  { id: 'train', name: train.name, gadget: train },
  { id: 'book', name: book.name, brief: true, gadget: book },
];

/** Every room, in order, and the names of what's in it. */
export const HOUSE: { id: string; name: string; things: Named[]; built: boolean }[] = [
  { id: 'living', name: 'living room', things: THINGS, built: true },
  { id: 'hallway', name: 'hallway', built: true, things: [{ id: 'night-light', name: 'night light' }, { id: 'doorbell', name: 'doorbell' }, { id: 'stair-light', name: 'stair light' }, { id: 'door-alarm', name: 'door alarm' }, { id: 'porch-light', name: 'porch light', brief: true }] },
  { id: 'kitchen', name: 'kitchen', built: true, things: [{ id: 'desk-fan', name: 'desk fan' }, { id: 'hand-mixer', name: 'hand mixer' }, { id: 'fridge-alarm', name: 'fridge alarm' }, { id: 'kitchen-scale', name: 'kitchen scale' }, { id: 'cooker-fan', name: 'cooker fan', brief: true }] },
  { id: 'music', name: 'music room', things: [], built: false },
];
const roomOf = (id: string) => HOUSE.find(r => r.id === id);

export const LIVING: Place = {
  id: 'living', name: 'living room', things: THINGS, doors: [{ id: 'door', to: 'hallway' }],
  first: { title: "The reading lamp won't turn on", body: 'Everything in this house has stopped working. Open something up, find out why, and it comes back to life.' },
  last: "One thing left, and it isn't broken. Someone would like a light to read by.",
  done: { title: 'The living room is finished', body: 'Everything works, and the hallway door has opened a crack.' },
};

export const isFixed = (save: Save, thing: { id: string }): boolean => !!save.gadgets[thing.id]?.fixed;
/** Whether everything in a room works. */
export const finished = (save: Save, room: string): boolean => { const things = roomOf(room)?.things ?? []; return things.length > 0 && things.every(t => isFixed(save, t)); };

/** Whether the reading lamp has come back dim and is waiting to be looked at. That's once the hallway is finished, or anything in the kitchen is mended. */
export const cameBack = (save: Save): boolean => isFixed(save, { id: 'lamp' }) && !isFixed(save, dimLamp) && (finished(save, 'hallway') || roomOf('kitchen')!.things.some(t => isFixed(save, t)));

/** The first thing that is still broken, or still to make, and then anything that has come back. Null once the room is finished. */
export function suggested(save: Save): ThingId | null;
export function suggested(save: Save, place: Place): string | null;
export function suggested(save: Save, { things } = LIVING): string | null { return (things.find(t => !isFixed(save, t)) ?? (cameBack(save) ? things.find(t => t.back) : undefined))?.id ?? null; }

/** go: through a door, to the room that's named. play and stop: something that looks after itself. again and mat: once an evening has gone by. */
export interface RoomCard { title: string; body: string; note?: string; buttons: { label: string; does: 'open' | 'toggle' | 'go' | 'play' | 'stop' | 'again' | 'mat'; thing: string }[] }

/** What a door says. One is never locked, only easier later. */
function doorCard(save: Save, place: Place, { to }: Door): RoomCard {
  const { name, built } = roomOf(to)!, title = `The ${name}`;
  if (!built) return { title, body: `${finished(save, place.id) ? 'The door has opened a crack, but the' : 'The'} ${name} isn't built yet. That's as far as the house goes for now.`, buttons: [] };
  return { title, body: finished(save, place.id) || finished(save, to) ? '' : `This one's easier after the ${place.name}.`, buttons: [{ label: 'Go through', does: 'go', thing: to }] };
}

export function roomCard(save: Save, picked: string | null, place = LIVING, playing: ReadonlySet<string> = new Set()): RoomCard {
  const { things } = place, named = (id: string | null) => things.find(t => t.id === id), next = named(suggested(save, place)), door = place.doors.find(d => d.id === picked);
  if (door) return doorCard(save, place, door);
  const thing = named(picked);
  if (!thing) {
    const mended = things.filter(t => !t.brief && isFixed(save, t)).length, made = things.find(t => t.brief && isFixed(save, t));
    const elsewhere = HOUSE.some(r => r.id !== place.id && r.things.some(t => isFixed(save, t)));
    const works = ['', 'One thing works again', 'Two things work again', 'Three things work again', 'Four things work again', 'Five things work again'][mended] || (made && `The ${made.name} works`), way = place.doors.find(d => roomOf(d.to)?.built);
    const through = way ? [{ label: 'Go through', does: 'go', thing: way.to } as const] : [], back = cameBack(save);
    if (!next) return back ? { ...place.done, body: `${place.done.body} And somebody has left a new note in the living room.`, buttons: [...through, { label: 'Go to the living room', does: 'go', thing: 'living' }] } : { ...place.done, buttons: through };
    if (next.back && isFixed(save, next)) return { title: `The ${next.name} has gone dim`, body: "Everything else still works, and there's a new note by the armchair.", note: next.back.gadget.note, buttons: [{ label: `Open the ${next.name}`, does: 'open', thing: next.back.id }, ...through] };
    return {
      ...(works ? { title: works, body: next.brief ? place.last : `Next, the ${next.name}.` } : elsewhere ? { ...place.first, body: place.first.body.replace('this house', 'this room') } : place.first),
      buttons: [{ label: `Open the ${next.name}`, does: 'open', thing: next.id }],
    };
  }
  const { id, name, many, gadget, plays, back } = thing, it = many ? 'them' : 'it';
  if (isFixed(save, thing)) {
    const turn = { label: `Turn ${it} ${save.gadgets[id]!.on ? 'off' : 'on'}`, does: 'toggle', thing: id } as const;
    if (back && cameBack(save)) return { title: `The ${name}`, body: '', note: back.gadget.note, buttons: [{ label: `Open ${it}`, does: 'open', thing: back.id }, turn] };
    if (back && isFixed(save, back)) return { title: `The ${name} works`, body: '', buttons: [turn, { label: back.names[0], does: 'open', thing: id }, { label: back.names[1], does: 'open', thing: back.id }] };
    const again = { label: `Open ${it} again`, does: 'open', thing: id } as const;
    if (plays) return { title: `The ${name} works`, body: '', buttons: [...(!playing.has(id) ? [{ label: plays.label, does: 'play', thing: id } as const] : plays.stop ? [{ label: plays.stop, does: 'stop', thing: id } as const] : []), again] };
    return { title: `The ${name} ${many ? 'work' : 'works'}`, body: '', buttons: [turn, again] };
  }
  const first = next && things.indexOf(next) < things.indexOf(thing) ? next : null;
  return { title: `The ${name}`, body: first ? `This one's easier after the ${first.name}.` : '', note: gadget.note, buttons: [{ label: `Open ${it}`, does: 'open', thing: id }] };
}
