// What a room is, and where each one comes from. Only one exists at a time, and all but the first are fetched when they're needed.
import type { Bench } from '../bench/bench';
import type { Place, RoomCard } from '../gadgets/house';
import type { Gadget } from '../game/game';
import type { SavedGadget } from '../save/record';
import type { View } from '../scene/camera';
import type { MatView } from '../scene/matView';
import type { RoomScene } from '../scene/roomView';
import type { Hum } from '../ui/hum';
import type { Symbols } from '../ui/schematic';
import type { Strip, StripDoes } from '../ui/strip';
import { living } from './living';

/** What a mat with rails needs that the living room's mats don't. It comes with the first room that has one. */
export interface Kit {
  bench(gadget: Gadget, saved?: SavedGadget): Bench;
  symbols: Symbols;
  strip(does: StripDoes): Strip;
  /** Shows circuits to look back at. closed runs when it goes away. */
  remind(of: NonNullable<Gadget['reminders']>, closed: () => void): void;
  hum(): Hum;
  /** Works something hard out a slice at a time, and says how long it took once it's done. */
  timing(): () => string | null;
}
export interface Room extends Place {
  /** Its scene, made a piece at a time. */
  view(calm: boolean): Generator<void, RoomScene<string>>;
  mat(calm: boolean): MatView & View;
  /** How brightly the room is lit by what's on in it, from 0 to 1. dim: its lamp has come back dim. mended: how many things in it work. */
  warmth(isOn: (id: string) => boolean, dim?: boolean, mended?: number): number;
  kit?: Kit;
  /** A whole evening in a few seconds, from what a design's trial saw: how light it is outside, whether the light over the door is on, and what the card says. at runs from 0 to EVENING. Null if there isn't a whole one to show. */
  evening?(found: unknown, at: number): { lux: number; lit: boolean; card: Omit<RoomCard, 'buttons'> } | null;
  /** A place with only a mat: the thing it opens straight away, and the room that "Back" leads to. */
  only?: { opens: string; back: string };
}

export const EVENING = 20; // seconds
const ROOMS: Record<string, () => Promise<Room>> = { living: async () => living, hallway: () => import('./hallway').then(m => m.hallwayRoom), kitchen: () => import('./kitchen').then(m => m.kitchenRoom) };
/** A room by its name. One this game doesn't have is the living room. */
export const roomCalled = (id: string): Promise<Room> => (ROOMS[Object.hasOwn(ROOMS, id) ? id : 'living']!)();
/** Places with an address of their own, which nothing in the game leads to. */
export const ADDRESSES: Record<string, () => Promise<Room>> = { '#try': () => import('./tryout').then(m => m.tryOutRoom) };
