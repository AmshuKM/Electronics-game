// What a room is, and where each one comes from. Only one exists at a time, and all but the first are fetched when they're needed.
import type { Bench } from '../bench/bench';
import type { Place } from '../gadgets/house';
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
  /** How brightly the room is lit by what's on in it, from 0 to 1. */
  warmth(isOn: (id: string) => boolean): number;
  kit?: Kit;
  /** A place with only a mat: the thing it opens straight away, and the room that "Back" leads to. */
  only?: { opens: string; back: string };
}

const ROOMS: Record<string, () => Promise<Room>> = { living: async () => living, hallway: () => import('./hallway').then(m => m.hallwayRoom) };
/** A room by its name. One this game doesn't have is the living room. */
export const roomCalled = (id: string): Promise<Room> => (ROOMS[Object.hasOwn(ROOMS, id) ? id : 'living']!)();
/** Places with an address of their own, which nothing in the game leads to. */
export const ADDRESSES: Record<string, () => Promise<Room>> = { '#try': () => import('./tryout').then(m => m.tryOutRoom) };
